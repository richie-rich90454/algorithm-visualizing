/**
 * hash-sort.ts – Hash Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hash sort scatters values into buckets by a hash of the value instead of by
 * value range. Hashing needs no assumption about the distribution, but it also
 * destroys the bucket order, so the scattered buckets cannot simply be
 * concatenated. Each bucket is sorted locally, then a k-way merge repeatedly
 * emits the smallest bucket head. The result is a distribution sort that works
 * for arbitrary integer keys and stays linear when the buckets stay small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + b + Σ |bucket|²) expected, O(n²) worst case
 *   Space: O(n + b) – the buckets plus the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the output prefix followed by the remaining bucket contents.
 *   - The value being scattered is YELLOW (comparing).
 *   - The bucket head chosen for output is PINK (highlight).
 *   - Emitted values are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable within a bucket because insertion sort is stable, but the merge
 *     reorders equal values across buckets.
 *   - Not a comparison-only sort: the bucket index comes from the hash.
 *   - Bucket count is chosen as about the square root of the input size.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current display values.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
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
 * The Hash Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 2, 4, 1, 3];
    const n = arr.length;
    const bucketCount = Math.max(2, Math.floor(Math.sqrt(Math.max(n, 1))));
    const buckets: number[][] = Array.from({ length: bucketCount }, () => []);
    const output: number[] = [];
    const pending = [...arr];
    let step = 0;
    let comparisons = 0;

    const hash = (value: number): number =>
        (Math.imul(Math.trunc(value) || 0, 0x9e3779b1) >>> 0) % bucketCount;

    const display = (): number[] => [...output, ...buckets.flat(), ...pending];

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display(), states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, emitted: output.length, buckets: bucketCount, ...extra },
    });

    // Line 0: the untouched input, before anything is scattered.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Initial array – ${bucketCount} buckets, hashing with h(v) = (v · 2654435761) mod ${bucketCount}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, emitted: output.length, buckets: bucketCount },
    };
    step += 1;

    // Line 1: scatter every value into its hash bucket.
    while (pending.length > 0) {
        const value = pending.shift() as number;
        const bucket = hash(value);
        buckets[bucket]?.push(value);
        const position =
            buckets.slice(0, bucket).reduce((sum, values) => sum + values.length, 0) +
            (buckets[bucket]?.length ?? 1) -
            1;
        yield frame(
            1,
            `Scatter ${value} into bucket ${bucket}.`,
            new Map<number, EntityState>([[output.length + position, "comparing"]]),
            { bucket, value },
        );
        step += 1;
    }

    // Line 2: insertion-sort every bucket.
    for (let bucket = 0; bucket < bucketCount; bucket += 1) {
        const values = buckets[bucket] as number[];
        yield frame(
            2,
            `Sort bucket ${bucket} (${values.length} value(s)) with insertion sort.`,
            new Map(),
            { bucket },
        );
        step += 1;

        for (let i = 1; i < values.length; i += 1) {
            const key = values[i] as number;
            let j = i - 1;
            while (j >= 0) {
                comparisons += 1;
                if ((values[j] as number) <= key) break;
                values[j + 1] = values[j] as number;
                j -= 1;
            }
            values[j + 1] = key;
            yield frame(2, `Bucket ${bucket}: place ${key} at index ${j + 1}.`, new Map(), {
                bucket,
                key,
            });
            step += 1;
        }
    }

    // Lines 3-5: k-way merge of the sorted buckets.
    while (output.length < n) {
        let chosen = -1;
        for (let bucket = 0; bucket < bucketCount; bucket += 1) {
            const values = buckets[bucket] as number[];
            if (values.length === 0) continue;
            comparisons += 1;
            if (chosen === -1 || (values[0] as number) < (buckets[chosen]?.[0] as number)) {
                chosen = bucket;
            }
        }

        const headIndex =
            output.length +
            buckets.slice(0, chosen).reduce((sum, values) => sum + values.length, 0);
        yield frame(
            3,
            `Smallest head is ${buckets[chosen]?.[0]} in bucket ${chosen}.`,
            new Map<number, EntityState>([[headIndex, "highlight"]]),
            { bucket: chosen },
        );
        step += 1;

        const value = (buckets[chosen] as number[]).shift() as number;
        output.push(value);
        yield frame(
            4,
            `Emit ${value} – output grows to ${output.length}.`,
            new Map<number, EntityState>(
                output.map((_, index) => [index, "sorted" as EntityState]),
            ),
            { bucket: chosen, value },
        );
        step += 1;

        const remaining = output.length < n;
        yield frame(
            5,
            remaining
                ? "Buckets still hold values – merge again."
                : "Every bucket is empty – the merge is complete.",
            new Map<number, EntityState>(
                output.map((_, index) => [index, "sorted" as EntityState]),
            ),
            { remaining },
        );
        step += 1;
    }

    // Line 6: the merged output is sorted.
    yield frame(
        6,
        `Done: ${output.join(", ")} is sorted after ${comparisons} comparisons.`,
        new Map<number, EntityState>(output.map((_, index) => [index, "sorted" as EntityState])),
    );
}

/** The Hash Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Hash each value to a bucket, sort the buckets, then merge them. Hashing spreads keys evenly without knowing their range, and the merge restores the global order that hashing scrambled.",
        invariants: [
            "Every scattered value lives in exactly one bucket.",
            "Each bucket is sorted before the merge begins.",
            "The output prefix is the smallest emitted values in sorted order.",
        ],
        correctness:
            "After the scatter and the per-bucket insertion sorts, each bucket is an increasing list and the union of the buckets is the input multiset. The merge always emits the smallest bucket head, so the emitted prefix is a sorted prefix of the multiset. Repeating until all buckets are empty emits every value in order.",
        complexityRationale:
            "Scattering costs O(n). If bucket i has size s_i, insertion sort costs O(s_i²) and the merge scans b heads per output, O(nb). With b ≈ √n and balanced buckets the total is O(n + b + Σ s_i²) expected. Adversarial hashing can put everything in one bucket, giving O(n²) worst case. The buckets and output together hold n values, so space is O(n + b).",
        uses: [
            "Sorting integer keys whose range is unknown or unbounded",
            "Teaching the difference between range-based and hash-based distribution",
            "A building block for external distribution sort",
        ],
        references: [
            "Gilreath and Weems, Hash sort: a linear time sorting algorithm, 2002",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.5",
        ],
        workedExample:
            "For [5, 2, 4, 1, 3] with 2 buckets and h(v) = (v · 2654435761) mod 2, suppose bucket 0 gets [2, 4] and bucket 1 gets [5, 1, 3]. Sorting gives [2, 4] and [1, 3, 5]. The merge compares heads 2 and 1, emits 1, then 2, then 3, 4, 5.",
    },
    id: "hash-sort",
    name: "Hash Sort",
    category: "sorting",
    complexity: { time: "O(n + b + Σs²) expected", space: "O(n + b)" },
    defaultInput: [5, 2, 4, 1, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: A ← input; b ← max(2, ⌊√n⌋); create b empty buckets",
        "for each value v in A: append v to bucket h(v)",
        "for each bucket: insertion-sort it in place",
        "pick k: the nonempty bucket with the smallest head",
        "append head of bucket k to output; remove it",
        "if any bucket is nonempty: go to line 3",
        "done: output is sorted",
    ],
};

export default module;
