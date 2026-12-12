/**
 * operator-strength-reduction.ts - Operator Strength Reduction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A loop induction variable changes by a constant each iteration. When it is
 * multiplied by a constant, the product is itself an induction variable: it
 * starts at i0 * c and grows by c * s. Replacing the multiplication with an
 * addition trades an expensive operator for a cheap one without changing the
 * value the loop observes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n loop iterations simulated
 *   Space: O(n) for the per-iteration report
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per loop iteration shows i, the replacement t, and i * c.
 *   - The iteration being rewritten is YELLOW (comparing).
 *   - Verified iterations turn GREEN (sorted) because t equals i * c.
 *   - meta carries the factor, the step, and every reported value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    start: number;
    step: number;
    count: number;
    factor: number;
}

const DEFAULT_TASK: Task = { start: 1, step: 3, count: 8, factor: 5 };

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const int = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return {
        start: int(task.start, DEFAULT_TASK.start),
        step: int(task.step, DEFAULT_TASK.step),
        count: Math.max(1, Math.min(24, int(task.count, DEFAULT_TASK.count))),
        factor: int(task.factor, DEFAULT_TASK.factor),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { start, step, count, factor } = normalize(input);
    const delta = factor * step;
    const iValues: number[] = [];
    const tValues: number[] = [];
    const originals: number[] = [];
    const verified = new Set<number>();
    let i = start;
    let t = start * factor;
    let active = -1;
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: count }, (_, k) => {
            let state: EntityState = "idle";
            if (k === active) {
                state = "comparing";
            } else if (verified.has(k)) {
                state = "sorted";
            }
            return {
                id: `iter-${k}`,
                type: "cell" as const,
                label: `k=${k}`,
                value: originals[k] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: k,
                    i: iValues[k] ?? 0,
                    t: tValues[k] ?? 0,
                    original: originals[k] ?? 0,
                    verified: verified.has(k),
                },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                factor,
                step,
                delta,
                iValues: [...iValues],
                tValues: [...tValues],
                originals: [...originals],
                verified: [...verified].sort((a, b) => a - b),
                ...extra,
            },
        };
    };

    yield frame(
        `Induction variable i starts at ${start} and changes by ${step}; find its affine use i * ${factor}.`,
        0,
        { i, t },
    );
    yield frame(`The use t = i * ${factor} is a candidate: a multiply whose left operand is an induction variable.`, 1, {
        i,
        t,
    });
    yield frame(`Before the loop, initialize the replacement t = ${start} * ${factor} = ${t}.`, 2, { i, t });

    for (let k = 0; k < count; k += 1) {
        active = k;
        iValues[k] = i;
        tValues[k] = t;
        originals[k] = i * factor;

        yield frame(`Iteration ${k}: replace i * ${factor} with t = ${t}.`, 3, { iteration: k, i, t });
        yield frame(
            `Check t = ${t} against i * ${factor} = ${originals[k]}: ${t === originals[k] ? "equal" : "MISMATCH"}.`,
            4,
            { iteration: k, i, t, original: originals[k] },
        );
        if (t === originals[k]) {
            verified.add(k);
        }
        t += delta;
        yield frame(`Increment t by ${factor} * ${step} = ${delta}, so t = ${t} for the next iteration.`, 5, {
            iteration: k,
            t,
        });
        i += step;
        yield frame(`Increment i by ${step}, so i = ${i}.`, 6, { iteration: k, i });
    }

    active = -1;
    yield frame(
        `Done: ${verified.size} of ${count} multiplies replaced by an addition, and every value matched.`,
        7,
        { replaced: verified.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Multiplying an induction variable by a constant produces another induction variable. Instead of paying for the multiply every iteration, compute the product once before the loop and add the constant increment afterward. The observed values never change, only the operator that produces them.",
        invariants: [
            "Before each iteration k, t equals (start + k * step) * factor.",
            "t changes by exactly factor * step per iteration, matching the change in i * factor.",
            "Every iteration whose product was verified is recorded as such.",
            "i advances by step per iteration, exactly as in the original loop.",
        ],
        correctness:
            "Let i_k = start + k * step. The replacement is defined by t_0 = start * factor and t_{k+1} = t_k + factor * step. By induction t_k = start * factor + k * factor * step = (start + k * step) * factor = i_k * factor, so at every iteration the replacement equals the multiply it replaces. The final count of verified iterations therefore equals the number of iterations whose value was preserved.",
        complexityRationale:
            "The transformation itself is O(1) work per iteration: one addition for t and one for i. Simulating n iterations costs O(n) time, and storing the report for each iteration costs O(n) space.",
        uses: [
            "Replacing array index multiplies with pointer increments in hot loops",
            "Turning polynomial evaluation into repeated addition",
            "A canonical example of induction variable analysis in optimizing compilers",
        ],
        references: [
            "A. Aho, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 10",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 13",
            "K. Cooper, L. Torczon, Engineering a Compiler, Chapter 9",
        ],
        workedExample:
            "With start 1, step 3, factor 5, and 8 iterations, i takes 1, 4, 7, ... and i * 5 takes 5, 20, 35, .... The replacement starts at 5 and grows by 15, giving exactly the same sequence, so all eight multiplies are replaced and every one is verified.",
    },
    id: "operator-strength-reduction",
    name: "Operator Strength Reduction",
    category: "compilers",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "grid",
    run,
    pseudocode: [
        "find an induction variable i that changes by a constant s each iteration",
        "find an affine use t = i * c of that induction variable",
        "before the loop, initialize the replacement t = i0 * c",
        "inside the loop, replace i * c with t",
        "verify t equals i * c on this iteration",
        "increment t by c * s so it equals the next i * c",
        "increment i by s",
        "done: the multiply is replaced by an addition",
    ],
};

export default module;
