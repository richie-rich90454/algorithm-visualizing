/**
 * move-zeroes.ts - Stable Partition of Zeros
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Moves every zero to the end while keeping the relative order of the
 * nonzero values. A write pointer marks the next free slot: each nonzero value
 * read is copied there, and the tail is filled with zeros afterward.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one read pass and one fill pass
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value under the read pointer is YELLOW (comparing).
 *   - The write pointer is PINK (highlight).
 *   - A value written forward turns GREEN (sorted).
 *   - Filled zeros are RED (error) only to show where they were placed.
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
    const task = (input as { values?: number[] } | null) ?? {};
    const arr = Array.isArray(task.values) ? [...task.values] : [0, 1, 0, 3, 12];
    let step = 0;
    let writes = 0;
    let read = -1;
    let write = 0;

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
        meta: { writes, read, write, ...extra },
    });

    yield frame(
        new Map(),
        `Move zeros to the end of [${arr.join(", ")}] while keeping the order of the rest.`,
        0,
    );
    step += 1;

    yield frame(
        new Map<number, EntityState>([[0, "highlight"]]),
        "The write pointer starts at position 0.",
        1,
    );
    step += 1;

    for (read = 0; read < arr.length; read += 1) {
        const value = arr[read] as number;
        yield frame(
            new Map<number, EntityState>([
                [read, "comparing"],
                [write, "highlight"],
            ]),
            `Read position ${read} (value ${value}); the write pointer is at ${write}.`,
            2,
            { value },
        );
        step += 1;

        if (value !== 0) {
            arr[write] = value;
            writes += 1;
            yield frame(
                new Map<number, EntityState>([
                    [read, "comparing"],
                    [write, "sorted"],
                ]),
                `Value ${value} is nonzero: write it to position ${write} and advance the pointer.`,
                3,
                { value, from: read, to: write },
            );
            step += 1;
            write += 1;
        }
    }

    const firstZero = write;
    while (write < arr.length) {
        arr[write] = 0;
        yield frame(
            new Map<number, EntityState>([[write, "error"]]),
            `Fill position ${write} with zero.`,
            4,
            { filled: write },
        );
        step += 1;
        write += 1;
    }

    yield frame(
        new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
        `Done: [${arr.join(", ")}]; ${firstZero} nonzero value(s) kept their order.`,
        5,
        { result: [...arr], firstZero },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of deleting zeros and shifting everything left, keep a second pointer that says where the next nonzero value belongs. Reading left to right, copy each nonzero value into that slot. The relative order is preserved because values are written in the order they are read, and whatever remains at the tail must be zeros.",
        invariants: [
            "Before reading index r, positions 0..write-1 hold exactly the nonzero values from 0..r-1 in their original order.",
            "write is never greater than r.",
            "Every position at or after write still holds an unprocessed or duplicate value.",
        ],
        correctness:
            "The invariant is maintained in both cases: a zero is skipped, and a nonzero value is placed at write and write advances. At the end, 0..write-1 contain all nonzero values in order. The tail is then overwritten with zeros, so the final array is the stable partition of the input.",
        complexityRationale:
            "The read pointer visits each index once, and the fill pointer visits the remaining tail once, so the work is O(n). Only two indices and one temporary are stored, so auxiliary space is O(1).",
        uses: [
            "Compacting a buffer by removing sentinel values",
            "Stable filtering in place when memory is tight",
            "Teaching the slow/fast pointer pattern",
        ],
        references: [
            "LeetCode 283, Move Zeroes",
            "Bentley, Programming Pearls, Column 2 (in-place partitioning)",
        ],
        workedExample:
            "For [0, 1, 0, 3, 12] the read pointer writes 1 to position 0, 3 to position 1, and 12 to position 2, then fills positions 3 and 4 with zeros, giving [1, 3, 12, 0, 0].",
    },
    id: "move-zeroes",
    name: "Move Zeroes (Stable Partition)",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { values: [0, 1, 0, 3, 12] },
    visualType: "array",
    run,
    pseudocode: [
        "start with the array a",
        "write ← 0",
        "for read from 0 to n-1",
        "if a[read] is nonzero: a[write] ← a[read]; write ← write + 1",
        "fill a[write .. n-1] with zeros",
        "done: nonzero values keep their order and zeros sit at the end",
    ],
};

export default module;
