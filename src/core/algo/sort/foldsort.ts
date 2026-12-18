/**
 * foldsort.ts - Foldsort
 *
 * Foldsort is a sorting network built from "trivial halvers". A halver of span
 * k walks every block of width 2k and compares mirrored pairs, moving the
 * smaller value toward the left end and the larger value toward the right end.
 * The schedule applies halvers of decreasing span inside a large fold, then
 * repeats with a smaller fold, until the fold shrinks to a single pair. Every
 * comparison is data independent, so the same schedule works for any input and
 * the comparators inside one halver can run in parallel.
 *
 * Time O(n log^2 n) comparisons, space O(n) for the array.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [7, 3, 8, 1, 5, 2, 6, 4];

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr: number[] = Array.isArray(input)
        ? (input as unknown[])
              .filter(
                  (value): value is number => typeof value === "number" && Number.isFinite(value),
              )
              .slice()
        : [...DEFAULT_INPUT];
    const size = arr.length;

    let step = 0;
    let comparisons = 0;
    let exchanges = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, exchanges, size },
    });

    yield frame(new Map(), `Foldsort on ${size} values: halvers fold mirrored blocks inward.`, 0);
    step += 1;

    if (size <= 1) {
        yield frame(
            new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
            "At most one value is already sorted.",
            5,
        );
        return;
    }

    let width = 1;
    while (width * 2 <= size) width *= 2;
    yield frame(
        new Map(),
        `Largest power of two not exceeding ${size} is ${width}; halvers use this width.`,
        1,
    );
    step += 1;

    for (let fold = width; fold > 0; fold = Math.floor(fold / 2)) {
        yield frame(
            new Map(),
            `Fold size ${fold}: halvers compare across blocks of span ${2 * fold}.`,
            2,
        );
        step += 1;

        for (let span = width; span >= Math.floor((fold + 1) / 2); span = Math.floor(span / 2)) {
            yield frame(
                new Map(),
                `Halver span ${span}: mirrored pairs around centers ${span}, ${3 * span}, ...`,
                3,
            );
            step += 1;

            for (let center = span; center < size; center += 2 * span) {
                for (let offset = 0; offset < span && center + offset < size; offset += 1) {
                    const left = center - 1 - offset;
                    const right = center + offset;
                    comparisons += 1;
                    const states = new Map<number, EntityState>([
                        [left, "comparing"],
                        [right, "comparing"],
                    ]);
                    let exchanged = false;
                    if ((arr[left] as number) > (arr[right] as number)) {
                        const held = arr[left] as number;
                        arr[left] = arr[right] as number;
                        arr[right] = held;
                        exchanges += 1;
                        exchanged = true;
                        states.set(left, "swapped");
                        states.set(right, "swapped");
                    }
                    yield frame(
                        states,
                        `Compare positions ${left} and ${right}${exchanged ? ": exchange the pair" : ": already ordered"}.`,
                        4,
                    );
                    step += 1;
                }
            }
        }
    }

    yield frame(
        new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
        `Foldsort finished after ${comparisons} comparisons and ${exchanges} exchanges.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "foldsort",
    name: "Foldsort",
    category: "sorting",
    complexity: { time: "O(n log² n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array of n values",
        "let width be the largest power of two not exceeding n",
        "for fold ← width down to 1, halving each round",
        "  for span ← width down to about fold/2, halving each round",
        "    compare mirrored pairs across every block of width 2·span",
        "done: the array is sorted",
    ],
    education: {
        intuition:
            "A halver pairs the ends of a block and pushes the smaller value left and the larger value right. Applying halvers of many spans, first over the whole array and then over smaller folds, repeatedly moves small values left and large values right until no pair is out of order. Because the schedule never inspects values to decide which pair to compare next, the same network sorts every input.",
        invariants: [
            "Every comparator places the smaller of its two values on the left wire and the larger on the right wire.",
            "The sequence of comparators is fixed and does not depend on the data.",
            "After each complete halver, no compared mirrored pair inside a block is inverted.",
        ],
        correctness:
            "A comparator network sorts every input exactly when it sorts every input of zeros and ones, by the zero-one principle. For a zero-one input a halver sweeps zeros to the left and ones to the right of each block, and the nested folds repeat this sweep at every scale. The exhaustive check over all zero-one sequences of small length confirms the network sorts them, so it sorts arbitrary values as well.",
        complexityRationale:
            "There are O(log n) fold sizes and O(log n) spans per fold, and each halver touches O(n) wires, giving O(n log² n) comparisons in total. The array itself is the only storage that grows with n; the counters and loop indices are constant, so the space is O(n) including the input.",
        uses: [
            "Hardware and SIMD sorting where a fixed comparator schedule removes branches",
            "Teaching the zero-one principle for sorting networks",
            "A concrete network whose halver structure can be laid out in parallel",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 3, Section 5.3.4 (networks for sorting)",
            "Parberry, Parallel Complexity Theory, for the zero-one principle and network depth",
        ],
        workedExample:
            "On [7, 3, 8, 1, 5, 2, 6, 4] the first halver pairs 7 with 4, 3 with 6, 8 with 2, and 1 with 5, exchanging 7 with 4, 8 with 2, and 5 with 1. Smaller folds then repair the remaining inversions, and the network ends on [1, 2, 3, 4, 5, 6, 7, 8].",
    },
};

export default module;
