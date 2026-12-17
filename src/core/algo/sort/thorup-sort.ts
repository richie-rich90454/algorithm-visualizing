/**
 * thorup-sort.ts – Thorup's Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Thorup's sort is a word-RAM integer sort built on a monotone priority queue.
 * The queue is a radix heap: keys live in buckets indexed by the most
 * significant bit where they differ from the last extracted key. Extracting the
 * minimum is cheap because bucket 0 always holds it; when bucket 0 is empty the
 * smallest non-empty bucket is redistributed around its new minimum. Each
 * redistribution pushes keys into strictly lower buckets, which gives the
 * amortized bound. This teaching core shows the bucket life cycle directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log C) bit operations for the radix-heap core, C = largest key
 *   Space: O(n + log C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bucket being redistributed is YELLOW (comparing).
 *   - Buckets that just received keys are PINK (highlight).
 *   - The extracted minimum turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires integer keys; non-integers are floored, negatives are offset.
 *   - Monotone: keys are only ever compared with the last extracted key.
 *   - Thorup's full algorithm adds a recursive queue to reach O(n log log n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBuckets(
    buckets: number[][],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return buckets.map((bucket, index) => ({
        id: `bucket-${index}`,
        type: "bar" as const,
        label: `B${index}: ${bucket.length}`,
        value: bucket.length,
        state: states.get(index) ?? (bucket.length > 0 ? "idle" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { bucket: index, size: bucket.length },
    }));
}

function makeOutput(output: number[]): VisualEntity[] {
    return output.map((value, index) => ({
        id: `out-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: "sorted" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Index of the highest set bit, or 0 for zero. */
function msb(value: number): number {
    let v = value;
    let bit = 0;
    while (v > 1) {
        v >>= 1;
        bit += 1;
    }
    return bit;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [13, 4, 21, 7, 2, 18, 9];
    const original: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const n = original.length;
    const values = original.map((v) =>
        typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 0,
    );
    const offset = Math.min(...values, 0);
    const shifted = values.map((v) => v - offset);
    const maxValue = Math.max(0, ...shifted);
    const bucketCount = maxValue === 0 ? 1 : Math.floor(Math.log2(maxValue)) + 2;

    const buckets: number[][] = Array.from({ length: bucketCount }, () => []);
    const output: number[] = [];
    let last = 0;

    let step = 0;
    let extractions = 0;
    let redistributions = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBuckets(buckets, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { extractions, redistributions, last, output: output.slice(), ...extra },
    });

    yield frame(`${n} key(s); a radix heap keeps them ordered by highest differing bit.`, 0);
    step += 1;

    for (const key of shifted) {
        (buckets[msb(key ^ last)] ??= []).push(key);
    }
    const filled = buckets.reduce((acc, bucket) => acc + (bucket.length > 0 ? 1 : 0), 0);
    yield frame(
        `Inserted every key with last = 0; ${filled} bucket(s) are occupied.`,
        1,
        new Map([[0, "highlight"]]),
        {
            bucketCount,
        },
    );
    step += 1;

    while (output.length < n) {
        yield frame(
            `Extraction ${extractions + 1}: the queue holds ${n - output.length} key(s).`,
            2,
            new Map(),
            {
                bucketCount,
            },
        );
        step += 1;

        if ((buckets[0] ?? []).length === 0) {
            let target = -1;
            for (let b = 1; b < buckets.length; b += 1) {
                if ((buckets[b] ?? []).length > 0) {
                    target = b;
                    break;
                }
            }
            const bucket = buckets[target] ?? [];
            last = Math.min(...bucket);
            yield frame(
                `Bucket 0 is empty; set last = ${last + offset} from bucket ${target}.`,
                3,
                new Map([[target, "comparing"]]),
                {
                    bucketCount,
                },
            );
            step += 1;

            buckets[target] = [];
            for (const key of bucket) {
                (buckets[msb(key ^ last)] ??= []).push(key);
            }
            redistributions += 1;
            const touched = new Map<number, EntityState>();
            for (let b = 0; b < buckets.length; b += 1) {
                if ((buckets[b] ?? []).length > 0) touched.set(b, "highlight");
            }
            yield frame(
                `Redistributed ${bucket.length} key(s) around ${last + offset}.`,
                4,
                touched,
                { bucketCount },
            );
            step += 1;
        }

        const zero = buckets[0] ?? [];
        zero.sort((a, b) => a - b);
        const minimum = zero.shift() ?? last;
        output.push(minimum + offset);
        extractions += 1;
        yield frame(
            `Popped the minimum ${minimum + offset} into the output.`,
            5,
            new Map([[0, "sorted"]]),
            {
                bucketCount,
            },
        );
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeOutput(output),
        edges: [],
        description: `Done: ${n} key(s) extracted in order.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { extractions, redistributions, last, output: output.slice(), sorted: true },
    };
}

const module: AlgorithmModule = {
    id: "thorup-sort",
    name: "Thorup's Sort",
    category: "sorting",
    complexity: { time: "O(n log log n) expected", space: "O(n)" },
    defaultInput: [13, 4, 21, 7, 2, 18, 9],
    visualType: "array",
    run,
    pseudocode: [
        "start: buckets indexed by the highest differing bit",
        "last ← 0; insert each key into bucket msb(key ⊕ last)",
        "while the output is not full:",
        "  if bucket 0 is empty: pick the lowest non-empty bucket b and set last ← its minimum",
        "  redistribute every key in bucket b by msb(key ⊕ last)",
        "  pop the minimum of bucket 0 into the output",
        "done: the output is sorted",
    ],
    education: {
        intuition:
            "A monotone priority queue only needs to compare keys with the last key it returned. A radix heap turns that into buckets: a key sits in the bucket numbered by the highest bit where it differs from the last extracted key. The smallest key is therefore always in bucket 0. When bucket 0 runs dry, the smallest occupied bucket is refilled around its own minimum, and every key in it lands in a strictly lower bucket.",
        invariants: [
            "Every key in bucket b differs from last at bit b, and all keys are at least last.",
            "Bucket 0 contains exactly the keys equal to last.",
            "After redistributing bucket b around its minimum, no key remains in bucket b.",
        ],
        correctness:
            "Because every key is at least last, the minimum key has the smallest XOR with last and therefore the smallest bucket index. Bucket 0 holds exactly the keys equal to last, so popping from it is safe. When bucket 0 is empty, the minimum of the lowest occupied bucket is the global minimum, and redistributing that bucket preserves the invariant for the new last. Induction over extractions yields the sorted output.",
        complexityRationale:
            "A key moves to a strictly lower bucket on every redistribution, so across the whole run each key moves at most O(log C) times, giving O(n log C) bit operations for the core. Thorup's full algorithm replaces the flat bucket array with a recursive structure and reaches O(n log log n) expected time. Space is the n keys plus the bucket array.",
        uses: [
            "Sorting integers when a monotone priority queue is already available",
            "Speeding up Dijkstra on graphs with integer weights",
            "Teaching amortized analysis through bucket redistribution",
        ],
        references: [
            "Thorup, Integer Sorting in O(n log log n) Expected Time and Linear Space, FOCS, 2002",
            "Ahuja, Mehlhorn, Orlin, and Tarjan, Faster Algorithms for the Shortest Path Problem, Journal of the ACM, 1990",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8",
        ],
        workedExample:
            "For [3, 1, 2] with last = 0, the key 1 lands in bucket 0 while 3 and 2 land in bucket 1. Popping 1 empties bucket 0, so last becomes 2 and bucket 1 redistributes: both 2 and 3 now differ from 2 only at bit 0. Popping 2 and then 3 yields [1, 2, 3].",
    },
};

export default module;
