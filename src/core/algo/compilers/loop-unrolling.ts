/**
 * loop-unrolling.ts - Loop Unrolling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Unrolling replicates a loop body k times so the branch and the induction
 * variable update run once per k copies instead of once per copy. With a trip
 * count n the transformed code has floor(n / k) full unrolled iterations plus a
 * remainder loop of n mod k iterations. The body operations and their order are
 * unchanged; only the loop overhead per iteration shrinks and the straight-line
 * block grows, which is what schedulers and vectorizers like.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to emit n body copies
 *   Space: O(n) for the unrolled instruction list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per emitted instruction, revealed as it is appended.
 *   - Loop headers are PURPLE (pivot); the newest copy is YELLOW.
 *   - Earlier instructions settle to GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    body?: string[];
    tripCount?: number;
    factor?: number;
}

interface Instruction {
    id: string;
    text: string;
    kind: "header" | "body" | "remainder";
}

const DEFAULT_BODY = ["load a[i]", "add s, a[i]", "store s"];

function normalize(input: unknown): { body: string[]; tripCount: number; factor: number } {
    const task = (input as Task | null) ?? {};
    const body = Array.isArray(task.body)
        ? task.body.filter(
              (line): line is string => typeof line === "string" && line.trim().length > 0,
          )
        : [];
    const tripCount = Number.isFinite(task.tripCount)
        ? Math.max(0, Math.min(64, Math.floor(Number(task.tripCount))))
        : 5;
    const factor = Number.isFinite(task.factor)
        ? Math.max(1, Math.min(8, Math.floor(Number(task.factor))))
        : 2;
    return { body: body.length > 0 ? body : [...DEFAULT_BODY], tripCount, factor };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { body, tripCount, factor } = normalize(input);
    const full = Math.floor(tripCount / factor);
    const remainder = tripCount % factor;
    const program: Instruction[] = [];
    let step = 0;
    let last = "";

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        shown: Instruction[] = program,
    ): VisualFrame => {
        const entities: VisualEntity[] = shown.map((instruction, index) => {
            let state: EntityState = "idle";
            if (instruction.id === last) state = "comparing";
            else if (instruction.kind === "header") state = "pivot";
            else if (index < shown.length - 1) state = "sorted";
            return {
                id: instruction.id,
                type: "cell" as const,
                label: instruction.text,
                value: instruction.text,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { position: index, kind: instruction.kind },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                tripCount,
                factor,
                full,
                remainder,
                instructionCount: program.length,
                ...extra,
            },
        };
    };

    const push = (instruction: Instruction): void => {
        program.push(instruction);
        last = instruction.id;
    };

    const template: Instruction[] = body.map((text, j) => ({
        id: `template-${j}`,
        text,
        kind: "body",
    }));
    yield snap(
        `Original body has ${body.length} statement(s); unroll by ${factor} over ${tripCount} iteration(s).`,
        0,
        {},
        template,
    );
    yield snap(
        `Full unrolled iterations: floor(${tripCount} / ${factor}) = ${full}; remainder: ${tripCount} mod ${factor} = ${remainder}.`,
        1,
    );

    push({ id: "header-unrolled", text: `for u = 0; u < ${full}; u += 1`, kind: "header" });
    yield snap("Emit the header of the unrolled loop.", 2);

    for (let u = 0; u < full; u += 1) {
        yield snap(
            `Unrolled iteration ${u} covers indices ${u * factor}..${u * factor + factor - 1}.`,
            3,
            {
                unrolled: u,
            },
        );
        for (let j = 0; j < factor; j += 1) {
            const index = u * factor + j;
            for (let s = 0; s < body.length; s += 1) {
                push({
                    id: `u${u}-${j}-${s}`,
                    text: `i = ${index}: ${body[s] ?? ""}`,
                    kind: "body",
                });
            }
            yield snap(`Copy ${j} of iteration ${u}: the whole body at i = ${index}.`, 4, {
                unrolled: u,
                copy: j,
                index,
            });
        }
    }

    if (remainder > 0) {
        push({
            id: "header-remainder",
            text: `for r = 0; r < ${remainder}; r += 1`,
            kind: "header",
        });
        yield snap(`Emit the remainder loop header for the last ${remainder} iteration(s).`, 5);
        for (let r = 0; r < remainder; r += 1) {
            const index = full * factor + r;
            for (let s = 0; s < body.length; s += 1) {
                push({
                    id: `rem-${r}-${s}`,
                    text: `i = ${index}: ${body[s] ?? ""}`,
                    kind: "remainder",
                });
            }
            yield snap(`Remainder iteration ${r}: the whole body at i = ${index}.`, 6, {
                remainderIndex: r,
                index,
            });
        }
    } else {
        yield snap("The remainder is zero, so the remainder loop header is skipped.", 5);
        yield snap("No remainder iterations to emit.", 6);
    }

    yield snap(
        `Done: ${tripCount} iteration(s) of a ${body.length}-statement body across ${full} full and ${remainder} remainder iteration(s).`,
        7,
        { bodyCopies: program.filter((instruction) => instruction.kind !== "header").length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A loop pays for its branch and index update on every iteration. Unrolling copies the body k times inside one iteration so that overhead is paid once per k copies. The work is identical, but the processor sees a longer straight-line block that it can schedule, pipeline, and vectorize.",
        invariants: [
            "The unrolled program performs exactly the same body operations in the same order as the original.",
            "Every original iteration index appears exactly once across the full and remainder loops.",
            "The unrolled loop runs floor(n / k) times and the remainder loop runs n mod k times.",
        ],
        correctness:
            "For u in [0, floor(n/k)) and j in [0, k) the index u·k + j ranges over [0, floor(n/k)·k) without repetition, and the remainder loop covers [floor(n/k)·k, n). The body is copied verbatim at each index, so concatenating both loops reproduces the original iteration sequence exactly, only with fewer loop-control instructions.",
        complexityRationale:
            "The transformation emits floor(n/k)·k + n mod k = n body copies plus O(n/k) headers, so both the emitted code and the work are O(n). Keeping the instruction list costs O(n) space.",
        uses: [
            "Reducing branch overhead in hot loops",
            "Exposing instruction-level parallelism to the scheduler",
            "Producing straight-line blocks that vectorizers can widen",
        ],
        references: [
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, loop optimizations chapter",
            "Muchnick, Advanced Compiler Design and Implementation, Chapter on loop transformations",
        ],
        workedExample:
            "With n = 5 and k = 2 the unrolled loop runs twice, covering indices 0-1 and 2-3, and the remainder loop runs once for index 4. Each of the five original iterations appears exactly once, while the branch executes three times instead of five.",
    },
    id: "loop-unrolling",
    name: "Loop Unrolling",
    category: "compilers",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { body: DEFAULT_BODY, tripCount: 5, factor: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the loop body, the trip count n, and the unroll factor k",
        "full <- floor(n / k); remainder <- n mod k",
        "emit the header of the unrolled loop",
        "for u from 0 to full - 1",
        "  for j from 0 to k - 1: emit the body for index u·k + j",
        "if remainder > 0, emit the remainder loop header",
        "  for r from 0 to remainder - 1: emit the body for index full·k + r",
        "done: report the unrolled instruction count",
    ],
};

export default module;
