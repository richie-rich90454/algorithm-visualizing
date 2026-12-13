/**
 * group-the-people-given-the-group-size.ts - Group the People Given the Group Size
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Person i asks to be in a group of exactly groupSizes[i] people. Because a
 * group's size is fixed by everyone inside it, people can be bucketed by the
 * size they asked for, and each bucket can be cut into consecutive chunks of
 * that size. A valid input guarantees every bucket length is a multiple of its
 * size, so no one is left over.
 *
 * Buckets are visited in first-occurrence order and members keep their input
 * order, which makes the emitted groups deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one pass to bucket, one pass to cut
 *   Space: O(n) - the buckets and the emitted groups
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every person is a bar whose height is the requested group size.
 *   - The person being bucketed is YELLOW (comparing).
 *   - The bucket being cut is PINK (highlight).
 *   - People already placed in a group are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every person appears in exactly one group.
 *   - A group of size s contains exactly s people, all of whom asked for s.
 *   - If a bucket length is not a multiple of its size, the last group is short;
 *     the problem statement rules this out.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [3, 3, 3, 3, 3, 1, 3];

function readInput(input: unknown): number[] {
    if (!Array.isArray(input)) return [...DEFAULT_INPUT];
    return input
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value))
        .filter((value) => value >= 1);
}

function makeBars(
    sizes: number[],
    groupOf: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return sizes.map((size, index) => ({
        id: `person-${index}`,
        type: "bar" as const,
        label: String(size),
        value: size,
        state: states.get(index) ?? ((groupOf[index] ?? -1) >= 0 ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, groupSize: size, group: groupOf[index] ?? -1 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const sizes = readInput(input);
    const groupOf = sizes.map(() => -1);
    const buckets = new Map<number, number[]>();
    const groups: number[][] = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(sizes, groupOf, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { groupCount: groups.length, groups, ...extra },
    });

    yield frame("Start with each person's requested group size.", 0);
    step += 1;

    for (let index = 0; index < sizes.length; index += 1) {
        const size = sizes[index] ?? 1;
        const members = buckets.get(size) ?? [];
        members.push(index);
        buckets.set(size, members);
        yield frame(
            `Person ${index} wants groups of ${size}; bucket ${size} now holds ${members.length}.`,
            1,
            new Map<number, EntityState>([[index, "comparing"]]),
            { bucket: size, bucketSize: members.length },
        );
        step += 1;
    }

    for (const [size, members] of buckets) {
        const bucketStates = new Map<number, EntityState>(
            members.map((member) => [member, "highlight"] as [number, EntityState]),
        );
        yield frame(
            `Bucket ${size} has ${members.length} people; cut it into chunks of ${size}.`,
            2,
            bucketStates,
            {
                bucket: size,
            },
        );
        step += 1;

        for (let start = 0; start < members.length; start += size) {
            const chunk = members.slice(start, start + size);
            const groupIndex = groups.length;
            groups.push(chunk);
            chunk.forEach((member) => {
                groupOf[member] = groupIndex;
            });
            const chunkStates = new Map<number, EntityState>(
                chunk.map((member) => [member, "sorted"] as [number, EntityState]),
            );
            yield frame(
                `Group ${groupIndex}: [${chunk.join(", ")}] all asked for ${size}.`,
                3,
                chunkStates,
                { group: groupIndex, bucket: size },
            );
            step += 1;
        }
    }

    const placed = groupOf.filter((group) => group >= 0).length;
    yield frame(`All ${placed} people are placed in ${groups.length} group(s).`, 4, new Map(), {
        placed,
    });
    step += 1;

    const allSorted = new Map<number, EntityState>(sizes.map((_, index) => [index, "sorted"]));
    yield frame(`Done: ${groups.length} group(s) cover everyone exactly once.`, 5, allSorted, {
        placed,
    });
}

const module: AlgorithmModule = {
    id: "group-the-people-given-the-group-size",
    name: "Group the People Given the Group Size",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "read each person's requested group size",
        "bucket people by the size they asked for",
        "for each bucket, walk its members in chunks of that size",
        "emit each chunk as one group",
        "every person is placed in exactly one group",
        "done: report all groups",
    ],
    education: {
        intuition:
            "A group is defined by one number: the size everyone in it asked for. So the people who asked for size s can only ever group with each other, and any s of them form a valid group. Bucketing by size and slicing each bucket into chunks of s therefore places everyone with no searching.",
        invariants: [
            "Every bucket contains only people who asked for that bucket's size.",
            "Each emitted group has size equal to the requested size (except a malformed final chunk).",
            "A person is assigned to a group exactly once, and only from their own bucket.",
        ],
        correctness:
            "People in bucket s all requested size s, so any s of them form a legal group. Slicing the bucket covers all of its members with no overlap. Across buckets the members are disjoint and together they are everyone, so the emitted groups partition the input. For valid input every bucket length is a multiple of s, so every group has exactly s members.",
        complexityRationale:
            "Bucketing touches each of the n people once. Slicing walks each bucket once more, so the total is O(n). The buckets hold all n indices and the groups hold all n indices again, giving O(n) space.",
        uses: [
            "Forming teams or study groups from size requests",
            "Packing items into fixed-capacity containers",
            "Teaching hash-map bucketing and partitioning",
        ],
        references: ["LeetCode 1282, Group the People Given the Group Size They Belong To"],
        workedExample:
            "For [3, 3, 3, 3, 3, 1, 3] the size-3 bucket is [0, 1, 2, 3, 4, 6] and the size-1 bucket is [5]. Cutting the first bucket gives [0, 1, 2] and [3, 4, 6]; the second gives [5].",
    },
};

export default module;
