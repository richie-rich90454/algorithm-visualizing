/**
 * penny-sort.ts – Penny Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Penny Sort is an external sort: it assumes the data does not fit in memory
 * and is organized around sequential runs. A small buffer is kept in memory
 * and the smallest buffered value is written to the current run. Each freed
 * slot is refilled with the next input value; a value that is at least as
 * large as the last output can join the same run, while a smaller value is
 * saved for the next run. When the buffer empties the run is closed, and the
 * resulting runs are merged in passes until only one remains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – O(n log R) for run generation and merging
 *   Space: O(b) memory plus O(n) on the external tape, b = buffer size
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value just written to the output tape is YELLOW (comparing).
 *   - A value that joins the buffer is PINK (highlight).
 *   - A value deferred to the next run flashes RED (swapped).
 *   - A finished run or merged span turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each run is sorted, which is exactly what the merge phase needs.
 *   - Runs are often far longer than the buffer on partly ordered data.
 *   - The algorithm only reads and writes sequentially, so it suits tapes
 *     and disks as well as memory.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** How many values the in-memory buffer can hold. */
const BUFFER_SIZE = 3;

/**
 * Build the bar entities for one frame.
 *
 * @param arr The output tape in display order.
 * @param states Optional index to state overrides.
 * @returns The bars with zeroed positions for the layout engine.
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

/** Insert a value into a sorted buffer. */
function insertSorted(buffer: number[], value: number): void {
    buffer.push(value);
    buffer.sort((a, b) => a - b);
}

/**
 * The Penny Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const source = Array.isArray(input) ? [...(input as number[])] : [5, 1, 4, 2, 8, 3, 7, 6];

    let step = 0;
    let writes = 0;
    let runCount = 0;

    const display = [...source];
    let produced = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(display, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { writes, runs: runCount, buffer: BUFFER_SIZE, ...extra },
        };
        step += 1;
        return frame;
    };

    // Frame 0: the input waiting on the tape.
    yield emit("Initial input on the external tape.", 0);

    // ------------------------------------------------------------------
    // Phase 1: replacement selection turns the input into sorted runs.
    // ------------------------------------------------------------------
    const pending = [...source];
    let carry: number[] = [];
    const runs: number[][] = [];

    while (pending.length > 0 || carry.length > 0) {
        const buffer = [...carry].sort((a, b) => a - b);
        carry = [];
        const run: number[] = [];
        let lastOutput = Number.NEGATIVE_INFINITY;

        // Prime the buffer from the input.
        while (buffer.length < BUFFER_SIZE && pending.length > 0) {
            insertSorted(buffer, pending.shift() as number);
        }

        while (buffer.length > 0) {
            const smallest = buffer.shift() as number;
            run.push(smallest);
            display[produced] = smallest;
            produced += 1;
            writes += 1;
            yield emit(
                `Run ${runCount}: wrote ${smallest} to the output tape.`,
                1,
                new Map<number, EntityState>([[produced - 1, "comparing"]]),
                { run: runCount },
            );
            lastOutput = smallest;

            if (pending.length > 0) {
                const next = pending.shift() as number;
                if (next >= lastOutput) {
                    insertSorted(buffer, next);
                    yield emit(
                        `${next} is at least ${lastOutput}, so it joins this run's buffer.`,
                        2,
                        new Map<number, EntityState>([[produced - 1, "highlight"]]),
                        { run: runCount, buffered: next },
                    );
                } else {
                    carry.push(next);
                    yield emit(
                        `${next} is below ${lastOutput}, so it waits for the next run.`,
                        3,
                        new Map<number, EntityState>([[produced - 1, "swapped"]]),
                        { run: runCount, deferred: next },
                    );
                }
            }
        }

        runs.push(run);
        runCount += 1;
        yield emit(
            `Closed run ${runCount - 1} with ${run.length} value(s).`,
            4,
            new Map<number, EntityState>(),
            { run: runCount - 1 },
        );
    }

    // ------------------------------------------------------------------
    // Phase 2: merge the runs pairwise until a single run remains.
    // ------------------------------------------------------------------
    let active = runs.map((run) => [...run]);
    while (active.length > 1) {
        const next: number[][] = [];
        let write = 0;
        for (let pair = 0; pair < active.length; pair += 2) {
            const left = active[pair] ?? [];
            const right = active[pair + 1];
            if (right === undefined) {
                next.push(left);
                for (const value of left) {
                    display[write] = value;
                    write += 1;
                }
                continue;
            }
            const merged: number[] = [];
            let i = 0;
            let j = 0;
            while (i < left.length || j < right.length) {
                const takeLeft =
                    j >= right.length || (i < left.length && (left[i] ?? 0) <= (right[j] ?? 0));
                const value = takeLeft ? (left[i++] as number) : (right[j++] as number);
                merged.push(value);
                display[write] = value;
                write += 1;
                yield emit(
                    `Merge pass: wrote ${value} to the tape.`,
                    5,
                    new Map<number, EntityState>([[write - 1, "comparing"]]),
                    { pass: active.length },
                );
            }
            next.push(merged);
        }
        active = next;
    }

    // Final frame: one sorted run covers the tape.
    const sortedStates = new Map<number, EntityState>(display.map((_, index) => [index, "sorted"]));
    yield emit(
        `Sorted ${display.length} values into ${runCount} run(s) and merged them.`,
        6,
        sortedStates,
        {
            sorted: true,
        },
    );
}

/** The Penny Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "penny-sort",
    name: "Penny Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(b)" },
    // Mixed order so replacement selection produces several runs.
    defaultInput: [5, 1, 4, 2, 8, 3, 7, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start: load the input into an external buffer",
        "pop the smallest buffered value into the current run",
        "refill the buffer with the next input value",
        "send a value below the last output to the next run",
        "close the run when the buffer empties",
        "merge runs in passes until one run remains",
        "done: the single remaining run is sorted",
    ],
    education: {
        intuition:
            "External sorting is about sequential access, not random access. Keep a tiny buffer, always emit its minimum, and refill the hole with the next input item. If the new item is not smaller than what was just emitted it can stay in the same run; otherwise it must wait. The runs come out sorted and are then merged like sorted files on tape.",
        invariants: [
            "The current run is sorted because every output is the buffer minimum.",
            "Every buffered value is at least the last value emitted into the current run.",
            "Deferred values are smaller than the last output, so they start the next run.",
        ],
        correctness:
            "By induction the current run is nondecreasing: each emitted value is the minimum of the buffer, and only values greater than or equal to it are put back. When the buffer empties, all remaining input is either deferred or still unread, and the next run starts fresh. The runs partition the input and each is sorted, so pairwise merging (which is the standard sorted-merge argument) ends with one sorted run containing every element.",
        complexityRationale:
            "Run generation writes each element once and maintains a buffer of size b, costing O(n log b). Pairwise merging halves the number of runs per pass and copies each element once per pass, for O(n log R) where R is the number of runs. Since R is at most n, the total is O(n log n). Only the buffer and one run pair are held in memory, O(b), while the tape holds O(n).",
        uses: [
            "Sorting files larger than main memory",
            "Merging sorted logs and database spill files",
            "Teaching sequential-access algorithms on tapes and disks",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.4 (external sorting)",
            "Gray, Sort Benchmark Home Page: the Penny Sort category",
            "CLRS, Introduction to Algorithms, Chapter 2 (merging sorted sequences)",
        ],
        workedExample:
            "Input [5, 1, 4, 2, 8, 3, 7, 6] with a buffer of 3. Prime with 5, 1, 4; emit 1 and refill 2 (2 >= 1). Emit 2 and refill 8 (8 >= 2). Emit 4 and refill 3 (3 < 4, defer 3). Emit 5 and refill 7. Emit 7 and refill 6. Emit 8; the buffer empties and run [1, 2, 4, 5, 7, 8] closes. The deferred 3 and 6 form the next run, and merging the two runs gives [1, 2, 3, 4, 5, 6, 7, 8].",
    },
};

export default module;
