/**
 * maximum-width-ramp.ts - Maximum Width Ramp
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ramp is a pair i < j with A[i] <= A[j], and its width is j - i. The widest
 * ramp is found in two sweeps. First build a stack of indices whose values are
 * strictly decreasing from bottom to top: index i is pushed only when A[i] is
 * smaller than everything on the stack. Any index not pushed has a smaller
 * index with a value no larger, so it can never be the left end of a wider
 * ramp. Then sweep j from the right; while the top of the stack satisfies
 * A[top] <= A[j], that pair is a ramp, and popping it is safe because moving j
 * left can only shrink the width.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each index is pushed once and popped once
 *   Space: O(n) - the stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Values are drawn as bars.
 *   - Stack members are PINK (highlight).
 *   - The index under inspection is YELLOW (comparing).
 *   - The best ramp so far is PURPLE at the left end (pivot) and GREEN at the
 *     right end (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A strictly decreasing array has width 0: no i < j has A[i] <= A[j].
 *   - A strictly increasing array has width n - 1.
 *   - The stack values are strictly decreasing from bottom to top.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [6, 0, 8, 2, 1, 5];

function readInput(input: unknown): number[] {
    if (!Array.isArray(input)) return [...DEFAULT_INPUT];
    return input.filter(
        (value): value is number => typeof value === "number" && Number.isFinite(value),
    );
}

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = readInput(input);
    const n = values.length;
    const stack: number[] = [];
    let best = 0;
    let bestLeft = 0;
    let bestRight = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number> = {},
        overrides: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const index of stack) states.set(index, "highlight");
        if (best > 0) {
            states.set(bestLeft, "pivot");
            states.set(bestRight, "sorted");
        }
        for (const [index, state] of overrides) states.set(index, state);
        return {
            stepNumber: step,
            entities: makeBars(values, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { best, stackSize: stack.length, ...extra },
        };
    };

    yield frame("Start with the array.", 0);
    step += 1;

    yield frame("Sweep left to right and grow a decreasing stack.", 1);
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const top = stack[stack.length - 1];
        const topValue = top === undefined ? Infinity : (values[top] ?? Infinity);
        const value = values[i] ?? 0;
        if (stack.length === 0 || topValue > value) {
            stack.push(i);
            yield frame(
                `Push ${i} (value ${value}): it is smaller than the current top.`,
                2,
                { i, value },
                new Map<number, EntityState>([[i, "comparing"]]),
            );
        } else {
            yield frame(
                `Skip ${i} (value ${value}): index ${top} already has a smaller value.`,
                2,
                { i, value },
                new Map<number, EntityState>([[i, "comparing"]]),
            );
        }
        step += 1;
    }

    yield frame("Sweep right to left and pop every ramp that ends here.", 3);
    step += 1;

    for (let j = n - 1; j >= 0; j -= 1) {
        const jValue = values[j] ?? 0;
        const top = stack[stack.length - 1];
        yield frame(
            `At j = ${j} (value ${jValue}), compare with the stack top ${top === undefined ? "none" : `${top} (value ${values[top]})`}.`,
            4,
            { i: top ?? -1, j, value: jValue },
            new Map<number, EntityState>([[j, "comparing"]]),
        );
        step += 1;

        while (stack.length > 0) {
            const candidate = stack[stack.length - 1];
            if (candidate === undefined || (values[candidate] ?? 0) > jValue) break;
            stack.pop();
            const width = j - candidate;
            const improved = width > best;
            if (improved) {
                best = width;
                bestLeft = candidate;
                bestRight = j;
            }
            yield frame(
                improved
                    ? `Pop ${candidate}: A[${candidate}] = ${values[candidate]} <= ${jValue}, new best width ${width}.`
                    : `Pop ${candidate}: A[${candidate}] = ${values[candidate]} <= ${jValue}, width ${width} does not improve.`,
                4,
                { i: candidate, j, width },
                new Map<number, EntityState>([[candidate, "comparing"]]),
            );
            step += 1;
        }
    }

    yield frame(`Best width so far is ${best}.`, 5, { i: bestLeft, j: bestRight });
    step += 1;

    yield frame(`Done: the widest ramp is ${best} (${bestLeft} to ${bestRight}).`, 6, {
        i: bestLeft,
        j: bestRight,
        width: best,
    });
}

const module: AlgorithmModule = {
    id: "maximum-width-ramp",
    name: "Maximum Width Ramp",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "read the array A",
        "stack ← empty; sweep i from left to right",
        "push i only if A[i] is smaller than the value on top",
        "best ← 0; sweep j from the right end",
        "while A[stack top] ≤ A[j]: pop i and set best ← max(best, j - i)",
        "keep the widest ramp found",
        "done: report the widest ramp",
    ],
    education: {
        intuition:
            "Only indices that are strictly smaller than everything to their left can be the left end of the widest ramp. Those indices form a decreasing stack. Scanning from the right, the first j that can pair with a stack index gives the widest pair for that index, so it can be popped for good.",
        invariants: [
            "Stack indices increase from bottom to top and their values strictly decrease.",
            "Every index not on the stack has an earlier index with a value no larger, so it cannot beat the stack as a left end.",
            "best is the widest ramp found so far.",
        ],
        correctness:
            "For any ramp (i, j), let i' be the smallest index on the stack with A[i'] <= A[i]. Such an i' exists because i either is on the stack or was dominated by an earlier smaller value. Then (i', j) is a ramp with i' <= i, so its width is at least as large. The right sweep pops i' at some j' >= j, recording a width of at least j' - i' >= j - i. Hence the recorded best is at least every ramp's width, and every recorded pair is itself a ramp, so the maximum is exact.",
        complexityRationale:
            "Each index is pushed at most once and popped at most once, so both sweeps together do O(n) work. The stack holds at most n indices.",
        uses: [
            "Finding the widest pair of ordered prices or readings",
            "Detecting long-lived thresholds in time series",
            "Teaching monotonic stacks",
        ],
        references: [
            "LeetCode 962, Maximum Width Ramp",
            "Sedgewick and Wayne, Algorithms, Section 1.3 (stacks and queues)",
        ],
        workedExample:
            "For [6, 0, 8, 2, 1, 5] the stack is [0, 1] with values 6 then 0. Sweeping from the right, j = 5 has value 5, which pops 1 and gives width 4; 0 stays because 6 > 5. No later j improves on 4.",
    },
};

export default module;
