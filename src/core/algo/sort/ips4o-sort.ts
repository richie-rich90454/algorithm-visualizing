/**
 * ips4o-sort.ts - IPS4o (In-place Parallel Super Scalar Samplesort)
 *
 * A teaching version of the sequential core of IPS4o. It oversamples the
 * segment, derives sorted splitters, classifies every value into a bucket by
 * binary search, and permutes the values in place with bucket pointers until
 * each bucket holds exactly its own elements. The buckets are then sorted
 * recursively. Unlike classic samplesort it never allocates a second array of
 * n elements, so the interesting work is the in-place multiway distribution.
 *
 * Time O(n log n) expected, space O(log n) for the recursion, not stable.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const INSERTION_CUTOFF = 10;
const MAX_BUCKETS = 8;
const MAX_DEPTH = 32;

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
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [13, 5, 9, 2, 16, 7, 1, 11, 4, 14, 8, 3, 12, 6, 15, 10];
    const n = arr.length;
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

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
        meta: { n, comparisons, swaps, ...extra },
    });

    function* insertionSort(
        lo: number,
        hi: number,
        depth: number,
    ): Generator<VisualFrame, void, unknown> {
        for (let i = lo + 1; i < hi; i += 1) {
            const value = arr[i] as number;
            let j = i - 1;
            while (j >= lo) {
                comparisons += 1;
                if ((arr[j] as number) <= value) {
                    break;
                }
                arr[j + 1] = arr[j] as number;
                yield frame(
                    new Map<number, EntityState>([
                        [j, "comparing"],
                        [j + 1, "swapped"],
                    ]),
                    `Insertion: shift ${arr[j + 1]} one slot right.`,
                    1,
                    { lo, hi, depth },
                );
                step += 1;
                j -= 1;
            }
            arr[j + 1] = value;
            yield frame(
                new Map<number, EntityState>([[j + 1, "highlight"]]),
                `Insertion: place ${value} at slot ${j + 1}.`,
                1,
                { lo, hi, depth },
            );
            step += 1;
        }
    }

    function* sortRange(
        lo: number,
        hi: number,
        depth: number,
    ): Generator<VisualFrame, void, unknown> {
        const len = hi - lo;
        if (len <= 1) {
            return;
        }
        if (len <= INSERTION_CUTOFF || depth >= MAX_DEPTH) {
            yield frame(
                new Map(),
                `Segment [${lo}, ${hi}) is small or deep; finish it with insertion sort.`,
                1,
                {
                    lo,
                    hi,
                    depth,
                },
            );
            step += 1;
            yield* insertionSort(lo, hi, depth);
            return;
        }

        const sampleCount = Math.min(len, MAX_BUCKETS * 2);
        const sampleIndices: number[] = [];
        for (let s = 0; s < sampleCount; s += 1) {
            sampleIndices.push(lo + Math.floor(((s + 0.5) * len) / sampleCount));
        }
        yield frame(
            new Map<number, EntityState>(sampleIndices.map((index) => [index, "highlight"])),
            `Oversample ${sampleCount} evenly spaced values from [${lo}, ${hi}).`,
            2,
            { lo, hi, depth },
        );
        step += 1;

        const sampleValues = sampleIndices
            .map((index) => arr[index] as number)
            .sort((a, b) => a - b);
        const chosen: number[] = [];
        for (let b = 1; b < MAX_BUCKETS; b += 1) {
            chosen.push(sampleValues[Math.floor((b * sampleCount) / MAX_BUCKETS)] as number);
        }
        const splitters = [...new Set(chosen)].sort((a, b) => a - b);
        if (splitters.length === 0) {
            yield frame(
                new Map(),
                "All samples are equal; insertion sort settles this segment.",
                2,
                {
                    lo,
                    hi,
                    depth,
                },
            );
            step += 1;
            yield* insertionSort(lo, hi, depth);
            return;
        }
        const bucketCount = splitters.length + 1;
        yield frame(
            new Map(),
            `Use ${splitters.length} distinct splitters: ${splitters.join(", ")}.`,
            1,
            {
                lo,
                hi,
                depth,
                splitters: splitters.slice(),
            },
        );
        step += 1;

        const bucketOf = (value: number): number => {
            let low = 0;
            let high = splitters.length;
            while (low < high) {
                const mid = (low + high) >> 1;
                comparisons += 1;
                if ((splitters[mid] as number) <= value) {
                    low = mid + 1;
                } else {
                    high = mid;
                }
            }
            return low;
        };

        const counts = new Array<number>(bucketCount).fill(0);
        for (let i = lo; i < hi; i += 1) {
            const b = bucketOf(arr[i] as number);
            counts[b] = (counts[b] ?? 0) + 1;
        }
        yield frame(new Map(), `Classified ${len} values into buckets: ${counts.join(", ")}.`, 2, {
            lo,
            hi,
            depth,
            bucketSizes: counts.slice(),
        });
        step += 1;

        let largest = 0;
        for (const c of counts) {
            largest = Math.max(largest, c);
        }
        if (largest === len) {
            yield frame(
                new Map(),
                "Every value landed in one bucket; insertion sort settles this segment.",
                1,
                {
                    lo,
                    hi,
                    depth,
                },
            );
            step += 1;
            yield* insertionSort(lo, hi, depth);
            return;
        }

        const start = new Array<number>(bucketCount).fill(0);
        let acc = lo;
        for (let b = 0; b < bucketCount; b += 1) {
            start[b] = acc;
            acc += counts[b] as number;
        }
        const end = start.map((value, b) => value + (counts[b] as number));
        yield frame(new Map(), `Bucket boundaries: ${start.join(", ")}.`, 2, { lo, hi, depth });
        step += 1;

        const next = start.slice();
        for (let b = 0; b < bucketCount; b += 1) {
            while ((next[b] as number) < (end[b] as number)) {
                const pos = next[b] as number;
                const value = arr[pos] as number;
                const target = bucketOf(value);
                if (target === b) {
                    next[b] = pos + 1;
                    continue;
                }
                const dest = next[target] as number;
                const other = arr[dest] as number;
                arr[dest] = value;
                arr[pos] = other;
                swaps += 1;
                next[target] = dest + 1;
                yield frame(
                    new Map<number, EntityState>([
                        [pos, "swapped"],
                        [dest, "swapped"],
                    ]),
                    `Move ${value} into bucket ${target} at slot ${dest}.`,
                    3,
                    { lo, hi, depth, bucket: target },
                );
                step += 1;
            }
        }

        for (let b = 0; b < bucketCount; b += 1) {
            const bucketLo = start[b] as number;
            const bucketHi = end[b] as number;
            if (bucketHi - bucketLo > 1) {
                yield frame(
                    new Map<number, EntityState>([
                        [bucketLo, "highlight"],
                        [bucketHi - 1, "highlight"],
                    ]),
                    `Recurse into bucket ${b} spanning [${bucketLo}, ${bucketHi}).`,
                    4,
                    { lo: bucketLo, hi: bucketHi, depth: depth + 1 },
                );
                step += 1;
                yield* sortRange(bucketLo, bucketHi, depth + 1);
            }
        }
    }

    yield frame(new Map(), "IPS4o: treat the whole array as one segment.", 0);
    step += 1;
    yield* sortRange(0, n, 0);
    const done = new Map<number, EntityState>(
        arr.map((_, index) => [index, "sorted"] as [number, EntityState]),
    );
    yield frame(
        done,
        `Sorted ${n} values with ${comparisons} bucket probes and ${swaps} in-place moves.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "ips4o-sort",
    name: "IPS4o Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(log n)" },
    defaultInput: [13, 5, 9, 2, 16, 7, 1, 11, 4, 14, 8, 3, 12, 6, 15, 10],
    visualType: "array",
    run,
    pseudocode: [
        "start with the whole array as one segment",
        "if a segment is small or too deep, finish it with insertion sort; otherwise oversample evenly spaced values, sort the samples, and keep the distinct splitters that define the buckets",
        "classify every value into a bucket by binary search and compute each bucket's start and end offsets",
        "permute in place with bucket pointers until every bucket is filled",
        "recurse into every bucket that still has work",
        "done: every segment is ordered, so the array is sorted",
    ],
    education: {
        intuition:
            "Sampling a few values tells you where the data is dense, which makes far better bucket boundaries than fixed digits or a single pivot. IPS4o sorts an oversampled set, keeps the splitters, and scatters every value into the matching bucket. The twist is that the scatter is done in place: bucket pointers chase each value to its bucket and swap, so no full-size output buffer is needed.",
        invariants: [
            "Splitters are sorted and distinct, so bucket indices are well defined and increasing with the value.",
            "After distribution, bucket b occupies exactly [start[b], end[b]) and contains exactly the values classified into b.",
            "Elements before a bucket pointer are already in their final bucket; elements after it are not yet placed.",
            "Every recursive call works on a strict subrange, so the recursion terminates.",
        ],
        correctness:
            "Classification uses binary search on the sorted splitters, so each value has one well-defined bucket. Counting gives the exact size of every bucket, and the prefix sums give disjoint destination ranges that cover the segment. During the permutation, an element that is already in its bucket advances its pointer; otherwise it is swapped with the first unplaced slot of its target bucket. Since the target bucket cannot be full while one of its elements is still unplaced, the swap always lands in a free slot. When every pointer reaches its end, each bucket holds exactly its own values. Recursively sorting the buckets therefore sorts the segment, and the base cases are handled by insertion sort.",
        complexityRationale:
            "With a constant oversampling factor, the splitters partition the data roughly evenly with high probability, so the recursion has O(log n) expected depth. Each level classifies n values with O(log k) probes and performs O(n) swaps, giving O(n log n) expected time. The in-place distribution uses O(1) extra memory per level, and the recursion stack is O(log n); insertion sort handles the small base cases. Space is therefore O(log n).",
        uses: [
            "Parallel sorting of large arrays on shared-memory machines",
            "Sorting when the key distribution is unknown but sampling is cheap",
            "Teaching in-place multiway partitioning without an output buffer",
        ],
        references: [
            "Axtmann, Wittmann, Ferraioli, Sanders, In-Place Parallel Super Scalar Samplesort (IPS4o), European Symposium on Algorithms, 2017",
            "Sanders and Winkel, Super Scalar Sample Sort, European Symposium on Algorithms, 2004",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3] with splitters [2, 4], upper-bound classification gives buckets {1}, {2, 3}, and {4, 5}, with sizes 1, 2, 2 and boundaries 0, 1, 3, 5. Bucket pointers swap 5 with the 3 in bucket 1, then 3 with the 1 in bucket 0, and finally 4 with the 5 in bucket 2, leaving [1, 3, 5, 2, 4]. Sorting the two nontrivial buckets yields [1, 2, 3, 4, 5].",
    },
};

export default module;
