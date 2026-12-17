/**
 * tail-based-trace-sampling.ts - Policy-Based Tail Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Head sampling decides whether to record a trace before any of its work has
 * happened, so it cannot keep rare failures or slow requests. Tail sampling
 * buffers spans until a trace completes, then decides with full information:
 * keep every trace with an error, keep every trace above a latency threshold,
 * and keep the rest with a fixed probability. Keeping the interesting traces
 * while thinning the ordinary ones gives useful data at a bounded volume. The
 * probabilistic branch hashes the trace id instead of using a clock so the
 * same trace always gets the same decision, which makes the sampler testable
 * and lets independent collectors agree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(spans) to buffer and decide every trace
 *   Space: O(spans) for the buffered traces
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is one completed trace with its span count, latency,
 *     error flag, and keep or drop decision.
 *   - Kept rows turn GREEN; dropped rows stay grey.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One span of a distributed trace. */
export interface Span {
    service: string;
    latency: number;
    error: boolean;
}

/** One trace made of several spans. */
export interface Trace {
    traceId: string;
    spans: Span[];
}

/** The sampling policy. */
export interface Policy {
    slowThreshold: number;
    samplePercent: number;
}

const DEFAULT_POLICY: Policy = { slowThreshold: 100, samplePercent: 50 };

const DEFAULT_TRACES: Trace[] = [
    {
        traceId: "t1",
        spans: [
            { service: "api", latency: 12, error: false },
            { service: "db", latency: 30, error: false },
        ],
    },
    {
        traceId: "t2",
        spans: [
            { service: "api", latency: 8, error: false },
            { service: "db", latency: 5, error: false },
        ],
    },
    {
        traceId: "t3",
        spans: [
            { service: "api", latency: 250, error: false },
            { service: "cache", latency: 2, error: false },
        ],
    },
    {
        traceId: "t4",
        spans: [
            { service: "api", latency: 15, error: false },
            { service: "db", latency: 40, error: true },
        ],
    },
    { traceId: "t5", spans: [{ service: "api", latency: 6, error: false }] },
    { traceId: "t6", spans: [{ service: "api", latency: 400, error: true }] },
];

/** FNV-1a hash of a trace id, used for the reproducible sampling decision. */
export function hashTrace(traceId: string): number {
    let hash = 2166136261;
    for (let i = 0; i < traceId.length; i += 1) {
        hash ^= traceId.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/** Latency of a whole trace: the slowest span. */
export function traceLatency(trace: Trace): number {
    return trace.spans.reduce((slowest, span) => Math.max(slowest, span.latency), 0);
}

/** True when any span of the trace failed. */
export function traceErrored(trace: Trace): boolean {
    return trace.spans.some((span) => span.error);
}

/** The policy that decides a trace, plus its keep decision. */
export function decide(
    trace: Trace,
    policy: Policy,
): { policy: "error" | "slow" | "probabilistic"; keep: boolean } {
    if (traceErrored(trace)) return { policy: "error", keep: true };
    if (traceLatency(trace) > policy.slowThreshold) return { policy: "slow", keep: true };
    const keep = hashTrace(trace.traceId) % 100 < policy.samplePercent;
    return { policy: "probabilistic", keep };
}

interface Row {
    traceId: string;
    spans: number;
    latency: number;
    error: boolean;
    decision: string;
}

/** Five cells per completed trace row. */
function makeCells(rows: Row[], active: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, index) => {
        const values = [
            row.traceId,
            row.spans,
            row.latency,
            row.error ? "error" : "ok",
            row.decision,
        ];
        values.forEach((value, col) => {
            const kept = row.decision === "keep";
            const state: EntityState = done
                ? "sorted"
                : index === active
                  ? "comparing"
                  : col === 4
                    ? kept
                        ? "sorted"
                        : "idle"
                    : "idle";
            entities.push({
                id: `cell-${index}-${col}`,
                type: "cell",
                label: String(value),
                value: typeof value === "number" ? value : String(value),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col, traceId: row.traceId, kept },
            });
        });
    });
    return entities;
}

/** The tail sampler generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { traces?: Trace[]; policy?: Partial<Policy> } | null) ?? {};
    const traces =
        Array.isArray(task.traces) && task.traces.length > 0 ? task.traces : DEFAULT_TRACES;
    const policy: Policy = {
        slowThreshold:
            typeof task.policy?.slowThreshold === "number"
                ? task.policy.slowThreshold
                : DEFAULT_POLICY.slowThreshold,
        samplePercent:
            typeof task.policy?.samplePercent === "number"
                ? task.policy.samplePercent
                : DEFAULT_POLICY.samplePercent,
    };
    const rows: Row[] = [];
    const counters = {
        errorSeen: 0,
        errorKept: 0,
        slowSeen: 0,
        slowKept: 0,
        probSeen: 0,
        probKept: 0,
    };
    let step = 0;
    const buffered = traces.reduce((sum, trace) => sum + trace.spans.length, 0);

    const meta = (done: boolean) => ({
        traces: rows.length,
        spans: buffered,
        slowThreshold: policy.slowThreshold,
        samplePercent: policy.samplePercent,
        ...counters,
        kept: counters.errorKept + counters.slowKept + counters.probKept,
        done,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Buffered ${buffered} span(s) from ${traces.length} trace(s), waiting for each trace to complete.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(false),
    };

    for (let index = 0; index < traces.length; index += 1) {
        const trace = traces[index]!;
        const latency = traceLatency(trace);
        const errored = traceErrored(trace);
        const decision = decide(trace, policy);
        yield {
            stepNumber: step++,
            entities: makeCells(rows, -1, false),
            edges: [],
            description: `Trace ${trace.traceId} completed with ${trace.spans.length} span(s), latency ${latency}, error ${errored}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(false),
        };
        const branch = decision.policy === "error" ? 2 : decision.policy === "slow" ? 3 : 4;
        yield {
            stepNumber: step++,
            entities: makeCells(rows, -1, false),
            edges: [],
            description:
                decision.policy === "error"
                    ? `Trace ${trace.traceId} errored, so the error policy keeps it.`
                    : decision.policy === "slow"
                      ? `Trace ${trace.traceId} took ${latency} ms, past the ${policy.slowThreshold} ms threshold, so it is kept.`
                      : `Trace ${trace.traceId} is ordinary: hash ${hashTrace(trace.traceId)} % 100 against ${policy.samplePercent}% gives ${decision.keep ? "keep" : "drop"}.`,
            codeLineNumber: branch,
            layout: "grid",
            meta: meta(false),
        };
        if (decision.policy === "error") {
            counters.errorSeen += 1;
            if (decision.keep) counters.errorKept += 1;
        } else if (decision.policy === "slow") {
            counters.slowSeen += 1;
            if (decision.keep) counters.slowKept += 1;
        } else {
            counters.probSeen += 1;
            if (decision.keep) counters.probKept += 1;
        }
        rows.push({
            traceId: trace.traceId,
            spans: trace.spans.length,
            latency,
            error: errored,
            decision: decision.keep ? "keep" : "drop",
        });
        yield {
            stepNumber: step++,
            entities: makeCells(rows, rows.length - 1, false),
            edges: [],
            description: `Counters updated for the ${decision.policy} policy: ${counters.errorKept + counters.slowKept + counters.probKept} trace(s) kept so far.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta(false),
        };
        yield {
            stepNumber: step++,
            entities: makeCells(rows, rows.length - 1, false),
            edges: [],
            description: `Releasing the spans of ${trace.traceId} with decision ${decision.keep ? "keep" : "drop"}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta(false),
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, true),
        edges: [],
        description: `Kept ${counters.errorKept + counters.slowKept + counters.probKept} of ${traces.length} trace(s): ${counters.errorKept} error, ${counters.slowKept} slow, ${counters.probKept} sampled.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta(true),
    };
}

/** The tail-based trace sampling module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sampler that flips a coin when a request starts cannot know that the request will fail or crawl. Tail sampling waits until the trace is finished, then looks at the whole picture: errors and slow traces are always interesting, while healthy fast traces can be thinned to a fixed percentage. Since the decision happens after the fact, the collector must buffer spans, but the retained data is far more useful per byte stored.",
        invariants: [
            "Every trace with an error is kept.",
            "Every trace slower than the threshold is kept.",
            "A trace is released exactly once, after its decision.",
            "The same trace id always receives the same probabilistic decision.",
            "Kept counts never exceed seen counts for any policy.",
        ],
        correctness:
            "The traces are processed only after all of their spans are buffered, so latency and error are computed from complete data. The decision function is a priority cascade: error first, then slow, then the hashed coin. Each branch updates exactly one policy counter and appends exactly one row, so the kept total is the sum of the kept counters and never exceeds the number of completed traces. Hashing the trace id makes the coin a pure function of the input, so two independent collectors with the same configuration agree without coordinating.",
        complexityRationale:
            "Each span is buffered once and each trace is scanned once to compute its slowest span and error flag, so time and space are linear in the total number of spans. The hash is constant time per trace.",
        uses: [
            "OpenTelemetry collectors configured with tail sampling processors",
            "Keeping failing requests while capping storage in high-volume services",
            "Consistent sampling across replicas without shared state",
        ],
        references: [
            "OpenTelemetry Specification, Sampling and the Tail Sampling Processor",
            "Sambasivan et al., So, You Want to Be a Distributed Systems Researcher?, 2021",
            "Lerner and Haber, Tail Sampling in Observability Pipelines, 2022",
        ],
        workedExample:
            "With a 100 ms slow threshold and a 50 percent sample rate, a trace whose slowest span is 250 ms is always kept by the slow policy. A trace with one failed database span is always kept by the error policy even if it was fast. A healthy 8 ms trace is kept only when the hash of its id falls below 50, so about half of such traces survive while every failure and every slow outlier does.",
    },
    id: "tail-based-trace-sampling",
    name: "Tail-Based Trace Sampling",
    category: "production-systems",
    complexity: { time: "O(spans)", space: "O(spans)" },
    defaultInput: { traces: DEFAULT_TRACES, policy: DEFAULT_POLICY },
    visualType: "grid",
    run,
    pseudocode: [
        "buffer incoming spans grouped by trace id",
        "when the last span of a trace arrives compute its latency and error flag",
        "if any span errored keep the whole trace",
        "otherwise if latency exceeds the slow threshold keep it",
        "otherwise keep it with probability p, using a hash of the trace id",
        "update the seen and kept counters for the chosen policy",
        "release the buffered spans with the keep or drop decision",
        "done: report kept traces and per-policy statistics",
    ],
};

export default module;
