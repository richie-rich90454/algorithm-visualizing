/**
 * insertion-sorting-network.ts - Insertion Sorting Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sorting network is a fixed schedule of compare-exchange gates: which wires
 * are compared never depends on the data. This network is built by insertion.
 * Stage i takes wire i and bubbles it left through wires i-1, i-2, ..., 0 with
 * a compare-exchange at every step. After stage i the prefix 0..i is ordered,
 * and after the last stage the whole array is ordered.
 *
 * The difference from ordinary insertion sort is the execution model: the
 * network always performs every gate, even when a pair is already ordered.
 * There is no early exit and no data-dependent branch, which is what makes
 * networks attractive for hardware and SIMD implementations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) comparators - n(n-1)/2 of them, always executed
 *   Space: O(1) auxiliary in place
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two wires of the current gate are YELLOW (comparing).
 *   - A gate that exchanges its pair flashes RED (swapped).
 *   - A gate that leaves its pair alone is PINK (highlight).
 *   - The ordered prefix after each stage is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Data oblivious: the comparator sequence is identical for every input.
 *   - Stable: equal pairs are never exchanged because the gate uses a strict
 *     greater-than comparison.
 *   - Depth is O(n^2) because the gates inside a stage are dependent; the
 *     network is easy to unroll but not deep-optimal.
 *   - Correctness follows from the insertion invariant, not from luck.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with zeroed positions.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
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

/**
 * The Insertion Sorting Network generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy - the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 4, 1, 8, 5, 3];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, swaps, ...extra },
    });

    yield frame(
        new Map(),
        "Initial array - the comparator schedule is fixed before any data is seen.",
        0,
    );
    step += 1;

    const pair = (a: number, b: number, state: EntityState): Map<number, EntityState> =>
        new Map<number, EntityState>([
            [a, state],
            [b, state],
        ]);

    const prefix = (length: number, extra: Map<number, EntityState>): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let index = 0; index < length; index += 1) {
            states.set(index, "sorted");
        }
        for (const [index, state] of extra) {
            states.set(index, state);
        }
        return states;
    };

    // Stage i inserts wire i into the already ordered prefix 0..i-1.
    for (let i = 1; i < n; i += 1) {
        for (let j = i; j > 0; j -= 1) {
            const left = j - 1;
            const right = j;
            const a = arr[left] as number;
            const b = arr[right] as number;
            comparisons += 1;

            yield frame(
                pair(left, right, "comparing"),
                `Stage ${i}: compare-exchange wires ${left} and ${right}.`,
                1,
                {
                    gate: `${left}-${right}`,
                },
            );
            step += 1;

            if (a > b) {
                arr[left] = b;
                arr[right] = a;
                swaps += 1;
                yield frame(
                    pair(left, right, "swapped"),
                    `${a} > ${b} - swap, the larger value moves right.`,
                    2,
                    {
                        gate: `${left}-${right}`,
                    },
                );
            } else {
                yield frame(
                    pair(left, right, "highlight"),
                    `${a} ≤ ${b} - the pair is already ordered.`,
                    3,
                    {
                        gate: `${left}-${right}`,
                    },
                );
            }
            step += 1;
        }

        yield frame(
            prefix(i + 1, new Map()),
            `Stage ${i} complete - the prefix 0..${i} is ordered.`,
            4,
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
        `Network finished after ${comparisons} comparators and ${swaps} exchanges.`,
        5,
    );
}

/** The Insertion Sorting Network module, registered with the engine. */
const module: AlgorithmModule = {
    id: "insertion-sorting-network",
    name: "Insertion Sorting Network",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    defaultInput: [7, 2, 9, 4, 1, 8, 5, 3],
    visualType: "array",
    run,
    pseudocode: [
        "for i ← 1 to n-1: insert wire i into the ordered prefix 0..i-1",
        "for j ← i down to 1: compare-exchange wires j-1 and j",
        "if A[j-1] > A[j]: swap them (the larger value moves right)",
        "otherwise keep the pair (already ordered)",
        "after stage i the prefix 0..i is ordered",
        "done: all n wires sorted by a fixed comparator schedule",
    ],
    education: {
        intuition:
            "Think of a hardware circuit with n wires and a fixed list of compare-exchange gates. Stage i treats wire i like a new card and bubbles it left through every earlier wire. Because each gate puts the larger value on the right, the new value ends up in the correct place inside the prefix.",
        invariants: [
            "Before stage i, the prefix 0..i-1 is sorted.",
            "During stage i, after comparing wires j-1 and j, the suffix j..i of the prefix is sorted and contains the i-j+1 largest values seen so far in the prefix.",
            "After stage i, the prefix 0..i is sorted.",
        ],
        correctness:
            "The stage invariant is exactly the inner loop of insertion sort: each compare-exchange moves the maximum of the pair rightward, so after the gate at j the segment j..i is ordered and holds the largest values of 0..i. When j reaches 1 the whole prefix 0..i is ordered. By induction on i, the final prefix 0..n-1 is the sorted array.",
        complexityRationale:
            "Stage i performs i gates, so the total is 1 + 2 + ... + (n-1) = n(n-1)/2 comparators, which is O(n^2) time and O(1) extra space. The gates within a stage are dependent, so the network depth is also O(n^2); a bitonic or AKS network trades simplicity for much smaller depth.",
        uses: [
            "Comparator networks in hardware and FPGA pipelines",
            "SIMD and GPU kernels that prefer branch-free fixed schedules",
            "Teaching the difference between an algorithm and its data-oblivious circuit",
        ],
        references: [
            "D. E. Knuth, The Art of Computer Programming, Vol. 3, Section 5.3.4 (Networks for Sorting)",
            "CLRS, Introduction to Algorithms, Chapter 27 (Sorting Networks)",
        ],
        workedExample:
            "On [3, 1, 2], stage 1 compares (0,1): 3 > 1, swap -> [1, 3, 2]. Stage 2 compares (1,2): 3 > 2, swap -> [1, 2, 3], then (0,1): 1 <= 2, keep. The fixed schedule was (0,1), (1,2), (0,1) regardless of the values.",
    },
};

export default module;
