/**
 * flajolet-martin.ts – Flajolet-Martin Cardinality Sketch
 *
 * The Flajolet-Martin sketch estimates the number of distinct items in a
 * stream with a handful of bits per bucket. Each item is hashed; the bucket is
 * chosen from the low bits and the position of the first set bit in the
 * remaining bits sets one bit of that bucket's bitmap. If R is the position of
 * the lowest zero bit in a bitmap, then 2^R is an estimator of the number of
 * distinct items seen by that bucket, because seeing n distinct items tends to
 * set bits up to about log2(n). Averaging 2^R over buckets and dividing by the
 * constant phi ≈ 0.77351 corrects the estimator's bias.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(items) hashing plus O(buckets) for the estimate
 *   Space: O(buckets) machine words
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per bucket, labeled with its current R value.
 *   - The bucket touched by the current item is YELLOW (comparing).
 *   - Buckets that already have a nonzero bitmap are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Duplicate items never change the sketch.
 *   - The sketch is a fixed-size summary of an arbitrarily long stream.
 *   - The estimate is probabilistic; more buckets reduce the variance.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface FlajoletMartinInput {
    items?: string[];
    buckets?: number;
}

const PHI = 0.77351;

const DEFAULT_ITEMS: string[] = [
    ...Array.from({ length: 40 }, (_, index) => `word-${index}`),
    "word-0",
    "word-7",
    "word-13",
    "word-21",
    "word-34",
];

function fnv1a(text: string): number {
    let hash = 0x811c9dc5;
    for (const character of text) {
        hash ^= character.codePointAt(0) ?? 0;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function trailingZeros(value: number): number {
    let bits = value >>> 0;
    let zeros = 0;
    while (zeros < 32 && (bits & 1) === 0) {
        zeros += 1;
        bits >>>= 1;
    }
    return zeros;
}

function lowestZeroBit(bitmap: number): number {
    let bits = bitmap >>> 0;
    let position = 0;
    while (position < 32 && (bits & 1) === 1) {
        position += 1;
        bits >>>= 1;
    }
    return position;
}

/** The Flajolet-Martin generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FlajoletMartinInput | null) ?? {};
    const items = task.items ?? DEFAULT_ITEMS;
    const bucketCount = Math.max(1, Math.trunc(task.buckets ?? 16));

    const bitmaps = new Array<number>(bucketCount).fill(0);
    const seen = new Set<string>();
    let step = 0;

    const frame = (
        description: string,
        line: number,
        activeBucket: number | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let bucket = 0; bucket < bucketCount; bucket += 1) {
            const bitmap = bitmaps[bucket] ?? 0;
            const rank = lowestZeroBit(bitmap);
            entities.push({
                id: `bucket-${bucket}`,
                type: "cell",
                label: `${bucket}:${rank}`,
                value: rank,
                state:
                    bucket === activeBucket ? "comparing" : bitmap !== 0 ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { bucket, bitmap: bitmap >>> 0, rank },
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                buckets: bucketCount,
                items: seen.size,
                ...extra,
            },
        };
    };

    yield frame("Bitmaps cleared – every bucket still has R = 0.", 0, null);
    step += 1;

    let first = true;
    for (const item of items) {
        const hash = fnv1a(item);
        const bucket = hash % bucketCount;
        const remaining = Math.floor(hash / bucketCount) >>> 0;
        const rank = trailingZeros(remaining);
        const bit = 1 << Math.min(rank, 31);

        if (first) {
            yield frame(`Processing the first item "${item}".`, 1, null);
            step += 1;
            yield frame(
                `Hash of "${item}" is ${hash}; low bits choose bucket ${bucket}.`,
                2,
                bucket,
                { hash, bucket },
            );
            step += 1;
            yield frame(
                `The remaining bits have ${rank} trailing zero(s), so bit ${rank} is the candidate.`,
                3,
                bucket,
                { rank },
            );
            step += 1;
            first = false;
        }

        const before = bitmaps[bucket] ?? 0;
        bitmaps[bucket] = (before | bit) >>> 0;
        seen.add(item);
        yield frame(
            `"${item}" sets bit ${rank} in bucket ${bucket} (bitmap ${(bitmaps[bucket] ?? 0).toString(2)}).`,
            4,
            bucket,
            { hash, bucket, rank },
        );
        step += 1;
    }

    const ranks = bitmaps.map((bitmap) => lowestZeroBit(bitmap));
    yield frame(`Every item hashed – R values are [${ranks.join(", ")}].`, 5, null, {
        rValues: ranks.join(","),
    });
    step += 1;

    const totalPower = ranks.reduce((sum, rank) => sum + 2 ** rank, 0);
    const estimate = Math.round(totalPower / PHI);
    yield frame(
        `Sum of 2^R over ${bucketCount} buckets is ${totalPower}; dividing by phi gives about ${estimate} distinct items.`,
        6,
        null,
        { estimate, distinct: seen.size },
    );
    step += 1;

    yield frame(
        `Done – the sketch estimates ${estimate} distinct items from ${items.length} observations.`,
        7,
        null,
        { estimate, distinct: seen.size },
    );
}

/** The Flajolet-Martin module, registered with the engine. */
const module: AlgorithmModule = {
    id: "flajolet-martin",
    name: "Flajolet-Martin Sketch",
    category: "data-structures",
    complexity: { time: "O(items) hashing", space: "O(buckets)" },
    defaultInput: { items: DEFAULT_ITEMS, buckets: 16 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize m bucket bitmaps to zero",
        "for each item x in the stream",
        "  h ← hash(x); b ← h mod m",
        "  k ← number of trailing zeros in the remaining bits",
        "  set bit k in bitmap b",
        "after the stream: R[b] ← position of the lowest zero bit in bitmap b",
        "estimate ← (mean of 2^R[b]) / phi",
        "done: report the estimated number of distinct items",
    ],
    education: {
        intuition:
            "Imagine flipping fair coins until the first head. Getting k tails before a head has probability 2^-(k+1), so if the longest run of tails seen is k, about 2^(k+1) trials probably happened. Flajolet-Martin applies the same idea to hashed items: the trailing zeros of a hash act like coin flips, and the largest rank observed estimates the logarithm of the number of distinct items. A bitmap per bucket records which ranks have appeared, and the lowest zero bit is the largest rank plus one.",
        invariants: [
            "The bitmap of a bucket is the bitwise OR of the ranks of all items mapped to it.",
            "Duplicate items leave every bitmap unchanged.",
            "R = position of the lowest zero bit is at least the largest set rank plus one.",
        ],
        correctness:
            "For a random hash, an item sets bit k with probability 2^-(k+1) independently. After n distinct items, bit k is still zero with probability about (1 - 2^-(k+1))^n ≈ exp(-n / 2^(k+1)). The lowest zero bit therefore sits near log2(n), and 2^R concentrates around a constant multiple of n. Averaging several independent buckets reduces the variance, and dividing by phi removes the constant bias.",
        complexityRationale:
            "Each item is hashed once and touches one bit, so the stream costs O(items). The state is one machine word per bucket, O(buckets) space, no matter how many items arrive. Recovering R and the estimate scans the buckets once.",
        uses: [
            "Counting distinct visitors or addresses in network traffic",
            "Database query planning, where distinct-value estimates pick join orders",
            "Fixed-memory telemetry on high-volume event streams",
        ],
        references: [
            "P. Flajolet and G. N. Martin, Probabilistic Counting Algorithms for Data Base Applications, JCSS 1985",
            "P. Flajolet, E. Fusy, O. Gandouet, and F. Meunier, HyperLogLog: The Analysis of a Near-Optimal Cardinality Estimation Algorithm, AofA 2007",
        ],
        workedExample:
            "With two buckets, suppose bucket 0 has seen ranks 0, 1, and 2, so its bitmap is 111 and R = 3. Bucket 1 has seen ranks 0 and 2, so its bitmap is 101 and R = 1. The mean of 2^R is (8 + 2) / 2 = 5, and dividing by 0.77351 estimates about 6 distinct items.",
    },
};

export default module;
