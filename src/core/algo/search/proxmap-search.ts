/**
 * proxmap-search.ts – Proxmap Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Proxmap search preprocesses a static array into buckets. A key is mapped to
 * a bucket by linear interpolation between the minimum and maximum keys, not
 * by a hash function. Counting the keys per bucket and prefix-summing the
 * counts gives each bucket a contiguous region, and every key is copied into
 * its region. A later lookup computes the target's bucket in constant time
 * and scans only that short region, so no comparison is ever made outside it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to build, O(1 + bucket size) expected per search
 *   Space: O(n) for the proxmap array and bucket table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the keys in proxmap order, labeled by value.
 *   - The bucket being built or searched is PINK (highlight), the key under
 *     comparison is YELLOW (comparing), and a hit turns GREEN (sorted).
 *   - Keys outside the active bucket are DIM (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a static array; insertions would invalidate the bucket map.
 *   - Works for any numeric keys, including duplicates and negative values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(
    values: number[],
    states: Map<number, EntityState> = new Map(),
    buckets: number[] = [],
): VisualEntity[] {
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
        metadata: { index, bucket: buckets[index] ?? -1 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; target?: number } | null) ?? {};
    const array = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [12, 4, 20, 7, 15, 3, 18, 9, 25, 11];
    const target = typeof task.target === "number" ? task.target : 18;
    const n = array.length;

    let step = 0;
    const emit = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        buckets: number[] = [],
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(values, states, buckets),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { target, size: n, ...extra },
        };
        step += 1;
        return frame;
    };

    if (n === 0) {
        const empty: VisualEntity[] = [
            {
                id: "empty",
                type: "cell" as const,
                label: "empty array",
                value: "empty",
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            },
        ];
        yield {
            stepNumber: step,
            entities: empty,
            edges: [],
            description: "The array is empty; nothing to index or search.",
            codeLineNumber: 0,
            layout: "array",
            meta: { target, size: 0, found: false, foundIndex: -1 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: empty,
            edges: [],
            description: `Done: ${target} is absent.`,
            codeLineNumber: 9,
            layout: "array",
            meta: { target, size: 0, found: false, foundIndex: -1, absent: true },
        };
        return;
    }

    const min = Math.min(...array);
    const max = Math.max(...array);
    const span = max - min || 1;
    const bucketOf = (key: number): number =>
        Math.max(0, Math.min(n - 1, Math.floor(((n - 1) * (key - min)) / span)));

    yield emit(array, new Map(), `Indexing ${n} keys with min=${min} and max=${max}.`, 0, [], {
        min,
        max,
    });

    const originalBuckets = array.map(bucketOf);
    for (let index = 0; index < n; index += 1) {
        const key = array[index] ?? 0;
        const bucket = originalBuckets[index] ?? 0;
        const states = new Map<number, EntityState>([[index, "comparing"]]);
        yield emit(array, states, `Key ${key} maps to bucket ${bucket}.`, 1, originalBuckets);
    }

    const counts = Array.from({ length: n }, () => 0);
    for (const bucket of originalBuckets) {
        counts[bucket] = (counts[bucket] ?? 0) + 1;
    }
    yield emit(
        counts,
        new Map(
            counts.map(
                (count, bucket) =>
                    [bucket, count > 0 ? "highlight" : "idle"] as [number, EntityState],
            ),
        ),
        `Bucket counts: [${counts.join(", ")}].`,
        2,
        counts.map((_, bucket) => bucket),
        { counts },
    );

    const starts = Array.from({ length: n }, () => 0);
    let running = 0;
    for (let bucket = 0; bucket < n; bucket += 1) {
        starts[bucket] = running;
        running += counts[bucket] ?? 0;
    }
    yield emit(
        starts,
        new Map(starts.map((_, bucket) => [bucket, "visited"] as [number, EntityState])),
        `Bucket starts after prefix sums: [${starts.join(", ")}].`,
        3,
        starts.map((_, bucket) => bucket),
        { starts, counts },
    );

    const proxmap = Array.from({ length: n }, () => 0);
    const proxmapBuckets = Array.from({ length: n }, () => 0);
    const cursor = [...starts];
    for (let index = 0; index < n; index += 1) {
        const key = array[index] ?? 0;
        const bucket = originalBuckets[index] ?? 0;
        const position = cursor[bucket] ?? 0;
        proxmap[position] = key;
        proxmapBuckets[position] = bucket;
        cursor[bucket] = position + 1;
        const states = new Map<number, EntityState>([[position, "highlight"]]);
        yield emit(
            proxmap,
            states,
            `Place ${key} at position ${position} inside bucket ${bucket}.`,
            4,
            proxmapBuckets,
        );
    }

    // Search phase.
    const targetBucket = bucketOf(target);
    const regionStart = starts[targetBucket] ?? 0;
    const regionEnd = regionStart + (counts[targetBucket] ?? 0);
    const regionStates = new Map<number, EntityState>();
    for (let position = 0; position < n; position += 1) {
        regionStates.set(
            position,
            position >= regionStart && position < regionEnd ? "highlight" : "unvisited",
        );
    }
    yield emit(
        proxmap,
        regionStates,
        `Target ${target} maps to bucket ${targetBucket}, covering positions [${regionStart}, ${regionEnd - 1}].`,
        5,
        proxmapBuckets,
        { targetBucket, regionStart, regionEnd },
    );

    let foundIndex = -1;
    for (let position = regionStart; position < regionEnd; position += 1) {
        const key = proxmap[position] ?? 0;
        const states = new Map(regionStates);
        states.set(position, "comparing");
        yield emit(
            proxmap,
            states,
            `Compare proxmap[${position}] = ${key} with ${target}.`,
            6,
            proxmapBuckets,
            { position },
        );

        if (key === target) {
            foundIndex = position;
            const hitStates = new Map(regionStates);
            hitStates.set(position, "sorted");
            yield emit(
                proxmap,
                hitStates,
                `Match: ${target} sits at proxmap position ${position}.`,
                7,
                proxmapBuckets,
                { position },
            );
            break;
        }
    }

    if (foundIndex >= 0) {
        yield emit(
            proxmap,
            regionStates,
            `Bucket ${targetBucket} contains ${target} at position ${foundIndex}.`,
            8,
            proxmapBuckets,
            {
                found: true,
                foundIndex,
            },
        );
    } else {
        yield emit(
            proxmap,
            regionStates,
            `No match to remember: bucket ${targetBucket} does not contain ${target}.`,
            7,
            proxmapBuckets,
            {
                found: false,
            },
        );
        yield emit(
            proxmap,
            regionStates,
            `Bucket ${targetBucket} is exhausted; ${target} is absent.`,
            8,
            proxmapBuckets,
            {
                found: false,
                foundIndex: -1,
                absent: true,
            },
        );
    }

    yield emit(
        proxmap,
        new Map(foundIndex >= 0 ? [[foundIndex, "sorted"] as [number, EntityState]] : []),
        foundIndex >= 0
            ? `Done: ${target} found at proxmap position ${foundIndex}.`
            : `Done: ${target} is absent.`,
        9,
        proxmapBuckets,
        { found: foundIndex >= 0, foundIndex },
    );
}

const module: AlgorithmModule = {
    id: "proxmap-search",
    name: "Proxmap Search",
    category: "searching",
    complexity: { time: "O(n) build, O(1 + bucket) search", space: "O(n)" },
    defaultInput: { array: [12, 4, 20, 7, 15, 3, 18, 9, 25, 11], target: 18 },
    visualType: "array",
    run,
    pseudocode: [
        "find the minimum and maximum keys in the array",
        "map each key to a bucket by linear interpolation",
        "count how many keys fall in each bucket",
        "turn the counts into starting offsets for every bucket",
        "place each key into its bucket region of the proxmap array",
        "map the target to its bucket the same way",
        "scan only that bucket region comparing keys with the target",
        "on a match, remember the position and stop",
        "after the scan, report the match or the absence",
        "done: report the index or the absence",
    ],
    education: {
        intuition:
            "If keys are spread roughly evenly, their numeric value already tells you where they belong. Proxmap search turns that observation into an index: interpolate every key into one of n buckets, count the bucket sizes, and lay the keys out contiguously by bucket. A lookup then jumps straight to one short region instead of scanning the whole array, and the region is guaranteed to contain the target if it exists.",
        invariants: [
            "The bucket index is monotone non-decreasing in the key.",
            "Every key stored in a bucket region maps to that bucket.",
            "Bucket regions are disjoint and cover the whole proxmap array.",
        ],
        correctness:
            "Because the interpolation map is monotone, all keys equal to the target land in the target's bucket. The placement step writes every key into exactly its own bucket region, so scanning that region examines every key that could equal the target. If the scan finds no match, no key anywhere maps to that bucket, hence the target is absent. Clustering can make one bucket large, which hurts speed but never correctness.",
        complexityRationale:
            "Finding the extremes, counting, prefix-summing, and placing each take one pass over n keys, so the build is O(n). A lookup does O(1) arithmetic and then scans the target bucket, which is O(1) expected for evenly spread keys and O(n) worst case when all keys cluster in one bucket. The proxmap array and bucket table use O(n) space.",
        uses: [
            "Static dictionaries and read-only lookup tables",
            "Indexing numeric keys in embedded and database engines",
            "Teaching how interpolation and bucketing replace hashing",
            "Range queries on roughly uniform numeric data",
        ],
        references: [
            "Standish, Data Structures, Algorithms, and Software Principles in C, Addison-Wesley, 1995",
            "Sedgewick and Wayne, Algorithms, Section 3.5 on hashing alternatives",
        ],
        workedExample:
            "For [12, 4, 20, 7, 15, 3, 18, 9, 25, 11] the extremes are 3 and 25, so bucket(key) = floor(9·(key-3)/22). The key 18 maps to bucket 6, and only the keys in that bucket are compared when searching for 18, which finds it immediately.",
    },
};

export default module;
