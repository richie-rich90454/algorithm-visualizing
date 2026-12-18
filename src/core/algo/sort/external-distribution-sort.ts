/**
 * external-distribution-sort.ts – External Distribution Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This is least-significant-digit radix sorting done as an external sort. The
 * data lives on disk as a list of sorted-relative-to-the-current-digit runs.
 * Each pass reads every record once, drops it into one of ten digit buckets
 * held in a small memory buffer, and flushes buckets back to disk in bucket
 * order. Because a bucket preserves the order in which records arrived, every
 * pass is stable, and after the most significant digit the runs concatenate
 * into one sorted file. The model tracks records on disk and records moved
 * through memory, the two costs an external algorithm actually cares about.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d · n) for d decimal digits
 *   Space: O(n) on disk, O(radix) memory buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current concatenation of disk runs is drawn as bars.
 *   - The record being distributed is YELLOW (comparing).
 *   - Records already placed into a bucket are RED (swapped).
 *   - A finished pass is GREEN (sorted by the processed digits).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: records keep their order inside each bucket.
 *   - Works when the data does not fit in memory: only one record and one
 *     bucket buffer per digit need to be resident.
 *   - Assumes non-negative integer values, as radix sorts usually do.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of digit buckets. */
const RADIX = 10;

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with initial positions.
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
 * The External Distribution Sort generator.
 *
 * @param input The array of non-negative integers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const source = Array.isArray(input)
        ? [...(input as number[])].map((value) => Math.trunc(Number(value)))
        : [170, 45, 75, 90, 802, 24, 2, 66];

    let step = 0;
    let reads = 0;
    let writes = 0;
    let pass = 0;

    // Disk starts with one run holding every record.
    let runs: number[][] = [source];

    // Shift by the minimum so negative values get ordinary nonnegative digits.
    const min = source.length > 0 ? Math.min(...source) : 0;
    const maxValue = source.reduce((max, value) => Math.max(max, value - min), 0);

    // Frame 0: the untouched input on disk.
    yield {
        stepNumber: step,
        entities: makeBars(source),
        edges: [],
        description: "Initial array – one run on disk, no digit processed yet.",
        codeLineNumber: 0,
        layout: "array",
        meta: { pass, reads, writes, runs: runs.length },
    };
    step += 1;

    for (let exp = 1; exp <= maxValue; exp *= RADIX) {
        pass += 1;

        const buckets: number[][] = Array.from({ length: RADIX }, () => []);
        const remaining: number[] = runs.flat();
        let distributed = 0;

        // Read records one at a time and append each to its digit bucket.
        for (const run of runs) {
            for (const value of run) {
                reads += 1;
                const digit = Math.floor((value - min) / exp) % RADIX;
                buckets[digit]!.push(value);
                distributed += 1;

                const placed = buckets.flat();
                const rest = remaining.slice(distributed);
                const display = placed.concat(rest);
                const states = new Map<number, EntityState>();
                states.set(placed.length - 1, "swapped");

                yield {
                    stepNumber: step,
                    entities: makeBars(display, states),
                    edges: [],
                    description: `Pass ${pass}: record ${value} has digit ${digit} – appended to bucket ${digit}.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: { pass, reads, writes, runs: runs.length },
                };
                step += 1;
            }
        }

        // Flush nonempty buckets back to disk as new runs.
        runs = buckets.filter((bucket) => bucket.length > 0);
        writes += runs.flat().length;

        const passStates = new Map<number, EntityState>();
        runs.flat().forEach((_, index) => passStates.set(index, "sorted"));
        yield {
            stepNumber: step,
            entities: makeBars(runs.flat(), passStates),
            edges: [],
            description: `Pass ${pass} complete – ${runs.length} runs sorted by the last ${pass} digit(s).`,
            codeLineNumber: 2,
            layout: "array",
            meta: { pass, reads, writes, runs: runs.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(runs.flat(), passStates),
            edges: [],
            description: `Digit ${pass} done – repeating for the next decimal place.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { pass, reads, writes, runs: runs.length },
        };
        step += 1;
    }

    // Final frame: concatenating the runs gives the sorted file.
    const sorted = runs.flat();
    const sortedStates = new Map<number, EntityState>();
    sorted.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(sorted, sortedStates),
        edges: [],
        description: `External sort finished after ${pass} passes, ${reads} reads and ${writes} writes.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { pass, reads, writes, runs: runs.length, values: [...sorted] },
    };
}

/** The External Distribution Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "external-distribution-sort",
    name: "External Distribution Sort",
    category: "sorting",
    complexity: { time: "O(d · n)", space: "O(n) disk, O(radix) memory" },
    defaultInput: [170, 45, 75, 90, 802, 24, 2, 66],
    visualType: "array",
    run,
    pseudocode: [
        "start: one disk run holds every record",
        "for each decimal place exp = 1, 10, 100, ...:; read the next record and append it to bucket[digit(value, exp)]",
        "flush buckets 0..9 to disk in order as new runs",
        "repeat for the next digit",
        "done: concatenating the runs gives the sorted file",
    ],
    education: {
        intuition:
            "When the data is too big for memory, move it in passes. Each pass sends every record to one of ten buckets by a single digit, then writes the buckets back in order. One pass fixes the least significant digit, the next fixes the next digit, and after the last pass everything is ordered.",
        invariants: [
            "After pass k, the records are ordered by their last k digits.",
            "Records with equal processed digits keep their previous relative order.",
            "Every record is on disk exactly once between passes.",
        ],
        correctness:
            "Each pass is a stable partition by one digit. Stability means that after pass k the file is sorted by the suffix of k digits: the new digit is the primary key and the previous order breaks ties. After the most significant digit the whole number is the key, so the file is sorted.",
        complexityRationale:
            "There are d digits, and every pass reads and writes all n records, so the I/O cost is O(d·n). Only one record plus one buffer per bucket must be in memory, so memory is O(radix) while the data occupies O(n) disk. For fixed-width keys d is constant, giving linear I/O.",
        uses: [
            "Sorting files larger than RAM",
            "Database and log record ordering",
            "Teaching stable distribution passes",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.4.6",
            "Vitter, External Memory Algorithms and Data Structures (2001)",
        ],
        workedExample:
            "Input [12, 3, 21]. Units pass: 12→bucket 2, 3→bucket 3, 21→bucket 1, giving [21, 12, 3]. Tens pass: 21→bucket 2, 12→bucket 1, 3→bucket 0, giving [3, 12, 21], which is sorted.",
    },
};

export default module;
