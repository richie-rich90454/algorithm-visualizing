/**
 * rotate-array.ts - Rotate Array by Reversal
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rotates an array right by k positions using three reversals:
 *
 *     reverse(0, n-1); reverse(0, k-1); reverse(k, n-1)
 *
 * Reversing the whole array moves the last k values to the front but in
 * reverse order, and each of the two follow-up reversals repairs one part.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each element is swapped at most once per reversal
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being reversed is YELLOW (comparing).
 *   - The pair just swapped flashes RED (swapped).
 *   - The rotated result turns GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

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
    const task = (input as { values?: number[]; k?: number } | null) ?? {};
    const arr = Array.isArray(task.values) ? [...task.values] : [1, 2, 3, 4, 5, 6, 7];
    const n = arr.length;
    const rawK = typeof task.k === "number" && Number.isFinite(task.k) ? Math.trunc(task.k) : 3;
    const k = n === 0 ? 0 : ((rawK % n) + n) % n;
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    let phase = "start";

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, swaps, phase, k, ...extra },
    });

    const reverseRange = function* (lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        while (lo < hi) {
            comparisons += 1;
            yield frame(
                new Map<number, EntityState>([
                    [lo, "comparing"],
                    [hi, "comparing"],
                ]),
                `Reverse: compare a[${lo}] = ${arr[lo]} with a[${hi}] = ${arr[hi]}.`,
                4,
                { lo, hi },
            );
            const left = arr[lo] as number;
            arr[lo] = arr[hi] as number;
            arr[hi] = left;
            swaps += 1;
            yield frame(
                new Map<number, EntityState>([
                    [lo, "swapped"],
                    [hi, "swapped"],
                ]),
                `Swap them, then move lo to ${lo + 1} and hi to ${hi - 1}.`,
                5,
                { lo, hi },
            );
            lo += 1;
            hi -= 1;
        }
    };

    yield frame(new Map(), `Rotate [${arr.join(", ")}] right by ${rawK}; normalize k to ${k}.`, 0, {
        rawK,
        n,
    });
    step += 1;

    phase = "whole";
    yield frame(new Map(), `Reverse the whole array (indices 0..${n - 1}).`, 1, {
        lo: 0,
        hi: n - 1,
    });
    step += 1;
    for (const next of reverseRange(0, n - 1)) {
        yield next;
        step += 1;
    }

    phase = "prefix";
    yield frame(new Map(), `Reverse the first ${k} elements (indices 0..${k - 1}).`, 2, {
        lo: 0,
        hi: k - 1,
    });
    step += 1;
    for (const next of reverseRange(0, k - 1)) {
        yield next;
        step += 1;
    }

    phase = "suffix";
    yield frame(new Map(), `Reverse the remaining ${n - k} elements (indices ${k}..${n - 1}).`, 3, {
        lo: k,
        hi: n - 1,
    });
    step += 1;
    for (const next of reverseRange(k, n - 1)) {
        yield next;
        step += 1;
    }

    phase = "done";
    yield frame(
        new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
        `Done: [${arr.join(", ")}] is rotated right by ${k}.`,
        6,
        { result: [...arr] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Reversing the whole array puts the last k values first, but each block comes out backwards. Reversing the first k values fixes that block, and reversing the rest fixes the other block, so three cheap reversals do the rotation without extra memory.",
        invariants: [
            "After the first reversal, the array is the reverse of the original.",
            "After the second reversal, the first k positions hold the original last k values in their original order.",
            "After the third reversal, the remaining positions hold the original first n-k values in order.",
        ],
        correctness:
            "Write the original array as A B with A of length n-k and B of length k. The rotation we want is B A. Reversing everything gives rev(B) rev(A); reversing the first k elements turns rev(B) into B; reversing the last n-k elements turns rev(A) into A. The concatenation is B A, which is exactly the right rotation by k.",
        complexityRationale:
            "Each reversal swaps pairs until its two pointers meet, so the three reversals together touch each element a constant number of times: O(n) time. The swaps happen in place with two indices and one temporary, so auxiliary space is O(1).",
        uses: [
            "Rotating a circular buffer or ring without allocating a second array",
            "Shifting records in embedded or memory-constrained code",
            "Teaching the reduction from rotation to reversal",
        ],
        references: [
            "Bentley, Programming Pearls, Section 2.3 (array rotation)",
            "Gries, The Science of Programming, derivation of the reversal algorithm",
        ],
        workedExample:
            "For [1, 2, 3, 4, 5, 6, 7] and k = 3, reversing everything gives [7, 6, 5, 4, 3, 2, 1]. Reversing the first three gives [5, 6, 7, 4, 3, 2, 1], and reversing the last four gives [5, 6, 7, 1, 2, 3, 4].",
    },
    id: "rotate-array",
    name: "Rotate Array by Reversal",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { values: [1, 2, 3, 4, 5, 6, 7], k: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the array a and k ← k mod n",
        "reverse the whole array",
        "reverse the first k elements",
        "reverse the last n-k elements",
        "helper reverse(lo, hi): swap a[lo] and a[hi]",
        "move lo right and hi left until lo >= hi",
        "done: a is rotated right by k positions",
    ],
};

export default module;
