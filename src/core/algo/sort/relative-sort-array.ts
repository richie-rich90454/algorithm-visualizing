/**
 * relative-sort-array.ts - Relative Sort Array
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reorder an array so that values appear in the same relative order as a
 * second array, with every value not mentioned in that order placed at the end
 * in ascending order. Duplicates stay together.
 *
 * Counting beats comparison sorting here: tally each value once, then walk the
 * desired order emitting as many copies as were counted, and finally emit the
 * leftover values from smallest to largest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m + u log u), where u is the number of leftover distinct values
 *   Space: O(n) for the counts and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being counted is YELLOW (comparing).
 *   - Values emitted from the desired order are PINK (highlight).
 *   - Leftover values emitted in ascending order are BLUE (active).
 *   - The finished array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The output is a permutation of the input.
 *   - Duplicates of a desired value are emitted together.
 *   - Values absent from the desired order are ascending at the tail.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RelativeTask {
    arr: number[];
    order: number[];
}

const DEFAULT_TASK: RelativeTask = {
    arr: [2, 3, 1, 3, 2, 4, 6, 7, 9, 2, 19],
    order: [2, 1, 4, 3, 9, 6],
};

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

/** Read the numeric fields of the task, falling back to the default input. */
function readTask(input: unknown): RelativeTask {
    if (input && typeof input === "object" && !Array.isArray(input)) {
        const record = input as { arr?: unknown; order?: unknown };
        if (Array.isArray(record.arr) && Array.isArray(record.order)) {
            const arr = record.arr
                .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
                .map((v) => Math.trunc(v));
            const order = record.order
                .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
                .map((v) => Math.trunc(v));
            return { arr, order };
        }
    }
    return { arr: [...DEFAULT_TASK.arr], order: [...DEFAULT_TASK.order] };
}

/**
 * The Relative Sort Array generator.
 *
 * @param input An object { arr, order } of numeric arrays.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = readTask(input);
    const arr = task.arr;
    const order: number[] = [];
    const seen = new Set<number>();
    for (const value of task.order) {
        if (!seen.has(value)) {
            seen.add(value);
            order.push(value);
        }
    }

    let step = 0;
    let emitted = 0;

    const frame = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { emitted, distinct: order.length, ...extra },
    });

    yield frame(arr, new Map(), "Relative sort starts with the array and the desired order.", 0);
    step += 1;

    const counts = new Map<number, number>();
    for (let index = 0; index < arr.length; index += 1) {
        const value = arr[index] as number;
        const next = (counts.get(value) ?? 0) + 1;
        counts.set(value, next);
        yield frame(
            arr,
            new Map<number, EntityState>([[index, "comparing"]]),
            `Counting ${value}: seen ${next} time(s).`,
            1,
            { value },
        );
        step += 1;
    }

    const output: number[] = [];
    for (const wanted of order) {
        const copies = counts.get(wanted) ?? 0;
        for (let copy = 0; copy < copies; copy += 1) {
            output.push(wanted);
            emitted += 1;
            yield frame(
                output,
                new Map<number, EntityState>([[output.length - 1, "highlight"]]),
                `Emitting ${wanted} from the desired order.`,
                2,
                { value: wanted },
            );
            step += 1;
        }
        counts.delete(wanted);
    }

    const leftovers = [...counts.keys()].sort((a, b) => a - b);
    for (const value of leftovers) {
        const copies = counts.get(value) ?? 0;
        for (let copy = 0; copy < copies; copy += 1) {
            output.push(value);
            emitted += 1;
            yield frame(
                output,
                new Map<number, EntityState>([[output.length - 1, "active"]]),
                `Emitting leftover ${value} in ascending order.`,
                3,
                { value },
            );
            step += 1;
        }
    }

    yield frame(
        output,
        new Map<number, EntityState>(
            output.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: ${output.length} value(s) reordered.`,
        4,
    );
}

const module: AlgorithmModule = {
    id: "relative-sort-array",
    name: "Relative Sort Array",
    category: "sorting",
    complexity: { time: "O(n + m + u log u)", space: "O(n)" },
    defaultInput: DEFAULT_TASK,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array and the desired order",
        "count how many times each value occurs",
        "walk the desired order, emitting every copy of each value",
        "then walk the remaining values in ascending order",
        "done: the array follows the desired order",
    ],
    education: {
        intuition:
            "The desired order already tells us the relative rank of some values. Tallying avoids repeatedly searching the array: one pass counts everything, and then the output is written by draining the counts in the requested sequence and finally in sorted order.",
        invariants: [
            "The counts always equal the number of unemitted copies of each value.",
            "Every emitted value appears exactly as many times as it was counted.",
            "Leftover values are emitted in increasing order.",
        ],
        correctness:
            "Each copy of a desired value is emitted while walking the desired order, so their relative order matches it. Values not in the order stay in the count map and are drained in ascending order at the tail. Since every counted copy is emitted exactly once, the output is a permutation of the input with the required order.",
        complexityRationale:
            "Counting costs O(n), walking the desired order costs O(m), and sorting u leftover distinct values costs O(u log u). The count map and the output hold O(n) entries.",
        uses: [
            "Applying a business-defined priority order to records",
            "Reordering enum-valued columns",
            "Teaching counting sort as a reordering tool",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (counting sort)",
            "Sedgewick and Wayne, Algorithms, Section 2.1 (sorting applications)",
        ],
        workedExample:
            "For arr = [2, 3, 1, 3, 2, 4, 6, 7, 9, 2, 19] and order = [2, 1, 4, 3, 9, 6], the counts give three 2s, then 1, 4, two 3s, 9, and 6. The leftovers 7 and 19 finish in ascending order: [2, 2, 2, 1, 4, 3, 3, 9, 6, 7, 19].",
    },
};

export default module;
