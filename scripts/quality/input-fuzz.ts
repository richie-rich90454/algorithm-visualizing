/**
 * input-fuzz.ts - Catalog-wide runtime robustness harness.
 *
 * frame-check.ts validates the shape of the default run. This harness pushes
 * each module past its happy path: it runs the generator on the default input
 * and on small, type-preserving degenerate variants (empty array, empty
 * object, zero, one-element array, negative number, very large number), and
 * checks the runtime contract on every frame:
 *
 *   1. Termination - a hard frame cap stops a runaway generator, and a
 *      watchdog stops a generator that loops without yielding.
 *   2. No throws - `run` must never throw, whatever the (shape-valid) input.
 *   3. Sequencing - stepNumber is the zero-based frame index.
 *   4. Pseudocode range - codeLineNumber indexes the module's listing.
 *   5. Finiteness - entity geometry is finite and no numeric meta value is
 *      NaN. Infinity sentinels in meta (unreachable distances and the like)
 *      are counted separately, not reported as findings.
 *   6. Determinism - running the same input twice yields identical frames.
 *
 * Modules are checked in child processes (bounded pool) so a hang can be
 * killed and reported instead of wedging the harness. Reports only; it never
 * edits a module. Exits 1 when there is any finding so it can gate CI.
 *
 * Run with: bun scripts/quality/input-fuzz.ts
 * Debug single-process (no watchdog): bun scripts/quality/input-fuzz.ts --inline
 */

import { availableParallelism } from "node:os";
import { writeSync } from "node:fs";
import { MANIFEST, LOADERS } from "../../src/core/manifest.ts";
import type { AlgorithmModule, VisualFrame } from "../../src/types";

/** Hard cap so a non-terminating generator fails instead of hanging. The
 *  longest known default run is ~19k frames (magic-hexagon), so 20k keeps
 *  legitimate long runs from being flagged. Degenerate variants get a tighter
 *  cap: they are fuzz inputs, and letting a few of them run 20k frames each
 *  multiplies the catalog sweep without finding anything new. */
const DEFAULT_FRAME_CAP = 20_000;
const VARIANT_FRAME_CAP = 5_000;

/** Modules per child process. Small enough to keep the pool balanced. */
const CHUNK = 32;

/** Child processes in the pool. */
const WORKERS = Math.min(8, availableParallelism());

/** No output from a child for this long means the current module is stuck. */
const TIMEOUT_MS = Number(process.env.FUZZ_TIMEOUT_MS ?? 30_000);

/** Wall-clock budget per case. A variant can terminate at the frame cap while
 *  still taking minutes (e.g. a large input where each frame is expensive), so
 *  the cap alone does not bound the sweep. Exceeding the budget is reported,
 *  not silently skipped. */
const CASE_BUDGET_MS = Number(process.env.FUZZ_CASE_BUDGET_MS ?? 5_000);

/** A child emits a heartbeat this often while it is still producing frames,
 *  so a slow-but-progressing module is not mistaken for a hang. */
const HEARTBEAT_MS = 2_000;

/** Examples kept per module and finding kind. */
const DETAIL_LIMIT = 3;

/** Module ids printed per kind in the summary. */
const PRINT_ID_LIMIT = 30;

/** Value used by the "very large number" variant. Kept moderate so a size
 *  parameter cannot allocate gigabytes and take the whole harness down. */
const LARGE_NUMBER = 1_000;

/** Meta values walked per frame before we stop looking for non-finite numbers. */
const META_NODE_LIMIT = 200_000;

/** Line prefix for the parent/child protocol; module output cannot spoof it
 *  by accident. */
const MARKER = "@@FUZZ:";

/** Meta Infinity sentinels are counted under this kind, then excluded from the
 *  findings and the exit code. */
const SENTINEL_KIND = "infinite-meta-sentinel";

type Rule =
    | "empty-array"
    | "empty-object"
    | "zero"
    | "one-element-array"
    | "negative-number"
    | "large-number";

const RULES: Rule[] = [
    "empty-array",
    "empty-object",
    "zero",
    "one-element-array",
    "negative-number",
    "large-number",
];

interface Bucket {
    kind: string;
    moduleId: string;
    count: number;
    examples: string[];
}

const buckets = new Map<string, Bucket>();

function report(kind: string, moduleId: string, label: string, detail: string): void {
    const key = `${moduleId}\u0000${kind}`;
    let bucket = buckets.get(key);
    if (!bucket) {
        bucket = { kind, moduleId, count: 0, examples: [] };
        buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.examples.length < DETAIL_LIMIT) {
        bucket.examples.push(`${label}: ${detail}`);
    }
}

function mergeBucket(incoming: Bucket): void {
    const key = `${incoming.moduleId}\u0000${incoming.kind}`;
    const bucket = buckets.get(key);
    if (!bucket) {
        buckets.set(key, { ...incoming, examples: [...incoming.examples] });
        return;
    }
    bucket.count += incoming.count;
    for (const example of incoming.examples) {
        if (bucket.examples.length >= DETAIL_LIMIT) {
            break;
        }
        if (!bucket.examples.includes(example)) {
            bucket.examples.push(example);
        }
    }
}

function clone<T>(value: T): T {
    try {
        return structuredClone(value);
    } catch {
        return value;
    }
}

function canonical(value: unknown): string | null {
    try {
        return JSON.stringify(value);
    } catch {
        return null;
    }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

/** Apply a rule to the first matching node in pre-order, rebuilding only the
 *  path to it. Returns null when the rule does not apply anywhere. */
function mutate(value: unknown, rule: Rule, depth = 0): unknown {
    if (depth > 64) {
        return null;
    }
    if (rule === "empty-array" && Array.isArray(value) && value.length > 0) {
        return [];
    }
    if (rule === "one-element-array" && Array.isArray(value) && value.length > 1) {
        return [value[0]];
    }
    if (rule === "empty-object" && isPlainObject(value) && Object.keys(value).length > 0) {
        return {};
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        if (rule === "zero" && value !== 0) {
            return 0;
        }
        if (rule === "negative-number" && value >= 0) {
            return value === 0 ? -1 : -value;
        }
        if (rule === "large-number" && value < LARGE_NUMBER) {
            return LARGE_NUMBER;
        }
    }
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i += 1) {
            const next = mutate(value[i], rule, depth + 1);
            if (next !== null) {
                const copy = value.slice();
                copy[i] = next;
                return copy;
            }
        }
    } else if (isPlainObject(value)) {
        for (const key of Object.keys(value)) {
            const next = mutate(value[key], rule, depth + 1);
            if (next !== null) {
                return { ...value, [key]: next };
            }
        }
    }
    return null;
}

interface FuzzCase {
    label: string;
    input: unknown;
}

function buildCases(defaultInput: unknown): FuzzCase[] {
    const base = clone(defaultInput);
    const cases: FuzzCase[] = [{ label: "default", input: base }];
    const seen = new Set<string>();
    const baseKey = canonical(base);
    if (baseKey !== null) {
        seen.add(baseKey);
    }
    for (const rule of RULES) {
        const input = mutate(base, rule);
        if (input === null) {
            continue;
        }
        const key = canonical(input);
        if (key !== null && seen.has(key)) {
            continue;
        }
        if (key !== null) {
            seen.add(key);
        }
        cases.push({ label: rule, input });
    }
    return cases;
}

function checkFiniteNumbers(value: unknown, moduleId: string, label: string, where: string): void {
    const stack: unknown[] = [value];
    let visited = 0;
    while (stack.length > 0) {
        if (visited >= META_NODE_LIMIT) {
            return;
        }
        visited += 1;
        const item = stack.pop();
        if (typeof item === "number") {
            if (Number.isNaN(item)) {
                report("non-finite-meta", moduleId, label, `${where}: NaN`);
            } else if (!Number.isFinite(item)) {
                // ±Infinity in meta is a sentinel (e.g. unreachable distance),
                // not a defect: entity geometry is checked separately above.
                report(SENTINEL_KIND, moduleId, label, `${where}: ${String(item)}`);
            }
        } else if (Array.isArray(item)) {
            for (const entry of item) {
                stack.push(entry);
            }
        } else if (item && typeof item === "object") {
            for (const entry of Object.values(item as Record<string, unknown>)) {
                stack.push(entry);
            }
        }
    }
}

interface RunContext {
    moduleId: string;
    label: string;
    pseudocode: string[] | null;
    /** Called periodically while frames are still being produced. */
    heartbeat?: () => void;
}

function checkFrame(frame: VisualFrame, index: number, context: RunContext): void {
    const { moduleId, label, pseudocode } = context;
    if (!frame || typeof frame !== "object") {
        report("invalid-frame", moduleId, label, `frame ${index}: not an object`);
        return;
    }
    if (frame.stepNumber !== index) {
        report("step-number", moduleId, label, `frame ${index}: stepNumber ${frame.stepNumber}`);
    }
    const line = frame.codeLineNumber;
    if (line !== undefined) {
        if (!Number.isInteger(line) || line < 0) {
            report("code-line", moduleId, label, `frame ${index}: codeLineNumber ${line}`);
        } else if (pseudocode && pseudocode.length > 0 && line >= pseudocode.length) {
            report(
                "code-line",
                moduleId,
                label,
                `frame ${index}: codeLineNumber ${line} >= ${pseudocode.length} lines`,
            );
        }
    }
    if (Array.isArray(frame.entities)) {
        for (const entity of frame.entities) {
            if (!entity || typeof entity !== "object") {
                report("invalid-frame", moduleId, label, `frame ${index}: entity is not an object`);
                continue;
            }
            for (const key of ["x", "y", "width", "height"] as const) {
                if (!Number.isFinite(entity[key])) {
                    report(
                        "non-finite-geometry",
                        moduleId,
                        label,
                        `frame ${index}: ${entity.id}.${key}`,
                    );
                }
            }
        }
    } else {
        report("invalid-frame", moduleId, label, `frame ${index}: entities is not an array`);
    }
    if (frame.meta && typeof frame.meta === "object") {
        checkFiniteNumbers(frame.meta, moduleId, label, `frame ${index} meta`);
    }
}

/** Compact per-frame fingerprint. Frames are large, so only the hash is kept
 *  to compare a second run against the first. */
function digest(value: unknown): number {
    return Bun.hash(canonical(value) ?? "");
}

interface DrainResult {
    frames: number;
    /** True when the cap or the time budget stopped the generator. */
    stopped: boolean;
}

/** Drain one generator, checking or recording each frame. */
function drain(
    module: AlgorithmModule,
    context: RunContext,
    input: unknown,
    frameCap: number,
    onFrame: (frame: VisualFrame, index: number) => void,
): DrainResult {
    const generator = module.run(clone(input));
    const started = performance.now();
    let lastBeat = started;
    let index = 0;
    for (;;) {
        const now = performance.now();
        if (now - started > CASE_BUDGET_MS) {
            report(
                "time-budget",
                context.moduleId,
                context.label,
                `stopped after ${Math.round(now - started)}ms at frame ${index}`,
            );
            return { frames: index, stopped: true };
        }
        if (context.heartbeat && now - lastBeat >= HEARTBEAT_MS) {
            context.heartbeat();
            lastBeat = now;
        }
        const step = generator.next();
        if (step.done) {
            return { frames: index, stopped: false };
        }
        if (index >= frameCap) {
            report(
                "cap-exceeded",
                context.moduleId,
                context.label,
                `stopped at ${frameCap} frames`,
            );
            return { frames: index, stopped: true };
        }
        onFrame(step.value, index);
        index += 1;
    }
}

/** Run a case twice, sequentially: the contract compares two independent
 *  runs, and interleaving them would flag modules with instance counters. */
function runCase(module: AlgorithmModule, context: RunContext, input: unknown): void {
    const frameCap = context.label === "default" ? DEFAULT_FRAME_CAP : VARIANT_FRAME_CAP;
    const digests: number[] = [];
    try {
        const first = drain(module, context, input, frameCap, (frame, index) => {
            checkFrame(frame, index, context);
            digests.push(digest(frame));
        });
        if (first.stopped) {
            return;
        }
        let reported = false;
        const second = drain(module, context, input, frameCap, (frame, index) => {
            if (reported || index >= digests.length) {
                return;
            }
            if (digest(frame) !== digests[index]) {
                reported = true;
                report("non-deterministic", context.moduleId, context.label, `frame ${index} differs`);
            }
        });
        if (!second.stopped && second.frames !== first.frames) {
            report(
                "non-deterministic",
                context.moduleId,
                context.label,
                `runs ended at different frames (${first.frames} vs ${second.frames})`,
            );
        }
    } catch (error) {
        report(
            "threw",
            context.moduleId,
            context.label,
            error instanceof Error ? error.message.split("\n")[0]! : String(error),
        );
    }
}

type SliceEvent =
    | { type: "progress"; index: number; label: string }
    | { type: "findings"; buckets: Bucket[] };

/** Check manifest indices [start, end). Findings are flushed per module so a
 *  killed child loses at most the module that hung. */
async function runSlice(
    start: number,
    end: number,
    emit: (event: SliceEvent) => void,
): Promise<void> {
    for (let index = start; index < end; index += 1) {
        emit({ type: "progress", index, label: "default" });
        const meta = MANIFEST[index]!;
        const loader = LOADERS[meta.id];
        if (!loader) {
            report("missing-loader", meta.id, "default", "no loader registered");
        } else {
            try {
                const module = (await loader()).default;
                if (typeof module.run !== "function") {
                    report("invalid-module", meta.id, "default", "run is not a function");
                } else {
                    const pseudocode = Array.isArray(module.pseudocode) ? module.pseudocode : null;
                    for (const fuzzCase of buildCases(module.defaultInput)) {
                        emit({ type: "progress", index, label: fuzzCase.label });
                        runCase(
                            module,
                            {
                                moduleId: meta.id,
                                label: fuzzCase.label,
                                pseudocode,
                                heartbeat: () =>
                                    emit({
                                        type: "progress",
                                        index,
                                        label: fuzzCase.label,
                                    }),
                            },
                            fuzzCase.input,
                        );
                    }
                }
            } catch (error) {
                report(
                    "import-failed",
                    meta.id,
                    "default",
                    error instanceof Error ? error.message.split("\n")[0]! : String(error),
                );
            }
        }
        if (buckets.size > 0) {
            const flushed = [...buckets.values()];
            buckets.clear();
            emit({ type: "findings", buckets: flushed });
        }
    }
}

interface Task {
    start: number;
    end: number;
}

function readWithTimeout(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    ms: number,
): Promise<ReadableStreamReadResult<Uint8Array> | "timeout"> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve("timeout"), ms);
        reader.read().then(
            (result) => {
                clearTimeout(timer);
                resolve(result);
            },
            (error) => {
                clearTimeout(timer);
                reject(error);
            },
        );
    });
}

const queue: Task[] = [];
for (let start = 0; start < MANIFEST.length; start += CHUNK) {
    queue.push({ start, end: Math.min(start + CHUNK, MANIFEST.length) });
}

async function runChild(task: Task): Promise<void> {
    const child = Bun.spawn({
        cmd: [
            process.execPath,
            import.meta.path,
            "--worker",
            String(task.start),
            String(task.end),
        ],
        stdout: "pipe",
        stderr: "pipe",
        env: process.env,
    });
    const reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let index = task.start;
    let label = "default";
    let timedOut = false;
    try {
        for (;;) {
            const chunk = await readWithTimeout(reader, TIMEOUT_MS);
            if (chunk === "timeout") {
                timedOut = true;
                report(
                    "timeout",
                    MANIFEST[index]?.id ?? `index-${index}`,
                    label,
                    `no output for ${TIMEOUT_MS}ms (generator likely loops without yielding)`,
                );
                break;
            }
            if (chunk.done) {
                break;
            }
            buffer += decoder.decode(chunk.value, { stream: true });
            let newline = buffer.indexOf("\n");
            while (newline !== -1) {
                const line = buffer.slice(0, newline);
                buffer = buffer.slice(newline + 1);
                if (line.startsWith(MARKER)) {
                    const payload = line.slice(MARKER.length);
                    if (payload.startsWith("P ") || payload.startsWith("H ")) {
                        const parts = payload.split(" ");
                        index = Number(parts[1]);
                        label = parts[2] ?? "default";
                    } else if (payload.startsWith("F ")) {
                        for (const bucket of JSON.parse(payload.slice(2)) as Bucket[]) {
                            mergeBucket(bucket);
                        }
                    }
                }
                newline = buffer.indexOf("\n");
            }
        }
    } finally {
        child.kill();
    }
    const code = await child.exited;
    if (!timedOut && code !== 0) {
        const stderr = (await new Response(child.stderr).text()).trim();
        const detail = stderr.split("\n").slice(-2).join(" ") || `child exited ${code}`;
        report("worker-crashed", MANIFEST[index]?.id ?? `index-${index}`, label, detail);
    }
    if ((timedOut || code !== 0) && index + 1 < task.end) {
        queue.push({ start: index + 1, end: task.end });
    }
}

const started = performance.now();

const workerArg = process.argv.indexOf("--worker");
if (workerArg !== -1) {
    const start = Number(process.argv[workerArg + 1]);
    const end = Number(process.argv[workerArg + 2]);
    // Synchronous writes: a heartbeat must reach the parent even while the
    // event loop is blocked by the module being checked.
    const emit = (line: string): void => {
        writeSync(1, `${MARKER}${line}\n`);
    };
    await runSlice(start, end, (event) => {
        if (event.type === "progress") {
            emit(`P ${event.index} ${event.label}`);
        } else {
            emit(`F ${JSON.stringify(event.buckets)}`);
        }
    });
    process.exit(0);
}

if (process.argv.includes("--inline")) {
    await runSlice(0, MANIFEST.length, (event) => {
        if (event.type === "findings") {
            for (const bucket of event.buckets) {
                mergeBucket(bucket);
            }
        }
    });
} else {
    await Promise.all(
        Array.from({ length: Math.min(WORKERS, queue.length) }, async () => {
            for (;;) {
                const task = queue.shift();
                if (!task) {
                    return;
                }
                await runChild(task);
            }
        }),
    );
}

const elapsed = ((performance.now() - started) / 1000).toFixed(1);
const allFindings = [...buckets.values()].sort(
    (a, b) => a.moduleId.localeCompare(b.moduleId) || a.kind.localeCompare(b.kind),
);
const sentinelTotal = allFindings
    .filter((finding) => finding.kind === SENTINEL_KIND)
    .reduce((sum, finding) => sum + finding.count, 0);
const findings = allFindings.filter((finding) => finding.kind !== SENTINEL_KIND);
const modulesWithFindings = new Set(findings.map((finding) => finding.moduleId));
const total = findings.reduce((sum, finding) => sum + finding.count, 0);

for (const finding of findings) {
    const suffix = finding.count > 1 ? ` x${finding.count}` : "";
    console.log(
        `FAIL ${finding.moduleId}: ${finding.kind}${suffix} (${finding.examples.join("; ")})`,
    );
}

const byKind = new Map<string, { count: number; ids: Set<string> }>();
for (const finding of findings) {
    let entry = byKind.get(finding.kind);
    if (!entry) {
        entry = { count: 0, ids: new Set() };
        byKind.set(finding.kind, entry);
    }
    entry.count += finding.count;
    entry.ids.add(finding.moduleId);
}

console.log("");
console.log(`Modules checked: ${MANIFEST.length}`);
console.log(`Modules with findings: ${modulesWithFindings.size}`);
console.log(`Findings: ${total}`);
for (const [kind, entry] of [...byKind].sort((a, b) => b[1].count - a[1].count)) {
    const ids = [...entry.ids].sort();
    const shown = ids.slice(0, PRINT_ID_LIMIT).join(", ");
    const more = ids.length > PRINT_ID_LIMIT ? `, +${ids.length - PRINT_ID_LIMIT} more` : "";
    console.log(`  ${kind}: ${entry.count} in ${ids.length} modules (${shown}${more})`);
}
console.log(`Infinity meta sentinels (excluded, not findings): ${sentinelTotal}`);
console.log(`Runtime: ${elapsed}s`);

if (findings.length > 0) {
    process.exitCode = 1;
}
