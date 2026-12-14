/**
 * recsplit-mphf.ts – RecSplit Minimal Perfect Hash
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RecSplit builds a minimal perfect hash function (MPHF): a bijection from n
 * keys onto the slots 0..n-1. Keys are first scattered into buckets. Each
 * bucket is then split recursively: a node tries seeds s = 0, 1, 2, ... and
 * routes every key to child hash(key, s) mod fanout. The first seed whose
 * largest child is smaller than the node is kept, the seed is stored, and the
 * children are split the same way until a node holds a single key. Leaves are
 * numbered in depth-first order, so the concatenation of buckets is a
 * permutation of all slots.
 *
 * A query replays the stored seeds: bucket from the global hash, then one
 * child choice per level, then the leaf's slot. No keys need to be stored to
 * answer a query, only the seeds and the leaf offsets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Space:  O(n) bits plus one seed per internal node
 *   Query:  O(log n) expected hash evaluations
 *   Build:  O(n) expected with a good hash
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bucket nodes are roots; split nodes are their descendants.
 *   - A node's label is its key count, a leaf's label is "key→slot".
 *   - The node being split is YELLOW (active), accepted children are BLUE
 *     (comparing), and assigned leaves are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every key occurs in exactly one leaf.
 *   - Leaves consume consecutive slots, so the map is minimal and perfect.
 *   - A stored seed reproduces the exact split used during construction.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

/** Maximum seeds tried before a node becomes a multi-key leaf. */
const MAX_SEED = 256;

/** Number of children of a split node. */
const DEFAULT_FANOUT = 4;

/** A task for the RecSplit generator. */
interface RecSplitTask {
    keys?: string[];
    bucketSize?: number;
    fanout?: number;
}

/** One node of the recursive split forest. */
interface SplitNode {
    id: string;
    bucket: number;
    path: string;
    keys: string[];
    seed: number;
    children: (string | null)[];
    childSizes: number[];
    slot: number;
}

/** A deterministic 32-bit string hash. */
function hashString(text: string, seed: number): number {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
        h ^= h >>> 13;
    }
    h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
}

/**
 * The RecSplit generator.
 *
 * @param input `{ keys, bucketSize, fanout }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RecSplitTask | null) ?? {};
    const keys: string[] = Array.isArray(task.keys)
        ? task.keys.slice(0, 24).map((key) => String(key))
        : ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"];
    const n = keys.length;
    const fanout = Math.max(2, Math.min(Math.trunc(task.fanout ?? DEFAULT_FANOUT), 8));
    const bucketSize = Math.max(1, Math.trunc(task.bucketSize ?? 4));
    const bucketCount = Math.max(1, Math.ceil(n / bucketSize));
    const buckets: string[][] = Array.from({ length: bucketCount }, () => []);
    for (const key of keys) {
        (buckets[hashString(key, 0) % bucketCount] as string[]).push(key);
    }

    const nodes: SplitNode[] = [];
    const nodeById = new Map<string, SplitNode>();
    let step = 0;

    const states = new Map<string, EntityState>();

    const entities = (): VisualEntity[] => {
        const list: VisualEntity[] = [];
        buckets.forEach((bucket, index) => {
            list.push({
                id: `b-${index}`,
                type: "node",
                label: `B${index}:${bucket.length}`,
                value: bucket.length,
                state: states.get(`b-${index}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { bucket: index, depth: 0, size: bucket.length },
            });
        });
        for (const node of nodes) {
            list.push({
                id: node.id,
                type: "node",
                label:
                    node.keys.length === 1
                        ? `${node.keys[0] ?? "?"}→${node.slot}`
                        : String(node.keys.length),
                value: node.keys.length,
                state: states.get(node.id) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: node.path === "" ? `b-${node.bucket}` : `${node.bucket}:${node.path.slice(0, -1)}`,
                    bucket: node.bucket,
                    path: node.path,
                    depth: node.path.length + 1,
                    seed: node.seed,
                    size: node.keys.length,
                },
            });
        }
        return list;
    };

    const edges = (): VisualEdge[] => {
        const list: VisualEdge[] = [];
        for (const node of nodes) {
            node.children.forEach((childId, digit) => {
                if (childId === null) {
                    return;
                }
                if (!nodeById.has(childId)) {
                    return;
                }
                list.push({
                    id: `e-${node.id}-${digit}`,
                    sourceId: node.id,
                    targetId: childId,
                    label: String(digit),
                    state: states.get(childId) ?? "unvisited",
                    directed: true,
                });
            });
        }
        return list;
    };

    const nodeTable = (): MetaValue[] =>
        nodes.map((node) => ({
            id: node.id,
            bucket: node.bucket,
            path: node.path,
            seed: node.seed,
            children: node.children.map((child) => child ?? ""),
            keys: [...node.keys],
            slot: node.slot,
        }));

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: edges(),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                buckets: buckets.map((bucket) => [...bucket]),
                nodes: nodeTable(),
                fanout,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Hash ${n} keys into ${bucketCount} bucket${bucketCount === 1 ? "" : "s"} with the global seed 0.`,
        0,
        { keyCount: n },
    );

    function* split(bucket: number, path: string, bucketKeys: string[]): Generator<VisualFrame, void, unknown> {
        const node: SplitNode = {
            id: `${bucket}:${path}`,
            bucket,
            path,
            keys: [...bucketKeys],
            seed: -1,
            children: new Array<string | null>(fanout).fill(null),
            childSizes: new Array<number>(fanout).fill(0),
            slot: -1,
        };
        nodes.push(node);
        nodeById.set(node.id, node);

        if (bucketKeys.length <= 1) {
            states.set(node.id, "sorted");
            yield emit(
                `Bucket ${bucket} reached a single key at ${node.id}; it becomes a leaf.`,
                4,
                { bucket, path, size: bucketKeys.length },
            );
            return;
        }

        let chosenSeed = -1;
        let chosen: string[][] = [];
        for (let seed = 0; seed < MAX_SEED; seed += 1) {
            const children: string[][] = Array.from({ length: fanout }, () => []);
            for (const key of bucketKeys) {
                (children[hashString(key, seed) % fanout] as string[]).push(key);
            }
            const largest = Math.max(...children.map((child) => child.length));
            const accepted = largest < bucketKeys.length && (largest <= Math.ceil(bucketKeys.length / 2) || seed >= 24);
            if (seed < 4 || accepted) {
                yield emit(
                    `Node ${node.id}: seed ${seed} gives child sizes [${children.map((child) => child.length).join(", ")}]${accepted ? " – accepted." : "."}`,
                    2,
                    { bucket, path, seed, sizes: children.map((child) => child.length), accepted },
                );
            }
            if (accepted) {
                chosenSeed = seed;
                chosen = children;
                break;
            }
        }
        if (chosenSeed < 0) {
            // shortcut: no seed separated the keys so the node becomes a leaf with a linear scan, upgrade to a longer seed search for large buckets.
            chosenSeed = 0;
            chosen = [bucketKeys.slice(), ...Array.from({ length: fanout - 1 }, () => [])];
            node.seed = chosenSeed;
            node.childSizes = chosen.map((child) => child.length);
            node.slot = -2;
            states.set(node.id, "error");
            yield emit(
                `No seed separated the keys at ${node.id}; keep them in one leaf with a linear scan.`,
                4,
                { bucket, path, size: bucketKeys.length },
            );
            return;
        }

        node.seed = chosenSeed;
        node.childSizes = chosen.map((child) => child.length);
        states.set(node.id, "active");
        for (let digit = 0; digit < fanout; digit += 1) {
            if ((chosen[digit] as string[]).length > 0) {
                node.children[digit] = `${bucket}:${path}${digit}`;
            }
        }
        yield emit(
            `Keep seed ${chosenSeed} at ${node.id}; split into [${node.childSizes.join(", ")}] and recurse.`,
            3,
            { bucket, path, seed: chosenSeed, sizes: node.childSizes },
        );

        for (let digit = 0; digit < fanout; digit += 1) {
            const child = chosen[digit] as string[];
            if (child.length === 0) {
                continue;
            }
            states.set(node.children[digit] as string, "comparing");
            yield emit(
                `Recurse on child ${digit} of ${node.id} with ${child.length} key${child.length === 1 ? "" : "s"}.`,
                4,
                { bucket, path: `${path}${digit}`, size: child.length },
            );
            yield* split(bucket, `${path}${digit}`, child);
        }
    }

    for (let bucket = 0; bucket < bucketCount; bucket += 1) {
        const bucketKeys = buckets[bucket] as string[];
        if (bucketKeys.length === 0) {
            continue;
        }
        states.set(`b-${bucket}`, "active");
        yield emit(
            `Bucket ${bucket} starts with ${bucketKeys.length} key${bucketKeys.length === 1 ? "" : "s"} at its root.`,
            1,
            { bucket, size: bucketKeys.length },
        );
        yield* split(bucket, "", bucketKeys);
    }

    const assignment: Record<string, number> = {};
    let nextSlot = 0;
    for (let bucket = 0; bucket < bucketCount; bucket += 1) {
        const leaves = nodes.filter((node) => node.bucket === bucket && node.keys.length > 0 && node.children.every((child) => child === null));
        for (const leaf of leaves) {
            leaf.slot = nextSlot;
            states.set(leaf.id, "sorted");
            leaf.keys.forEach((key, index) => {
                assignment[key] = leaf.slot + index;
            });
            nextSlot += leaf.keys.length;
            yield emit(
                `Assign leaf ${leaf.id} the slots ${leaf.slot}..${leaf.slot + leaf.keys.length - 1} for [${leaf.keys.join(", ")}].`,
                5,
                { bucket, path: leaf.path, slot: leaf.slot, keys: [...leaf.keys] },
            );
        }
    }

    yield emit(
        `Store the ${nodes.length} node seeds and the ${n} leaf slots; no key is needed to query.`,
        6,
        { assignment, nodeCount: nodes.length },
    );

    const queryKey = keys[0] ?? "apple";
    let queryBucket = hashString(queryKey, 0) % bucketCount;
    let queryPath = "";
    let queryNode = nodeById.get(`${queryBucket}:`);
    let querySlot = -1;
    let guard = 0;
    while (queryNode && queryNode.children.some((child) => child !== null) && guard <= nodes.length) {
        const digit = hashString(queryKey, queryNode.seed) % fanout;
        queryPath += digit;
        const nextId = queryNode.children[digit];
        yield emit(
            `Query ${queryKey}: at ${queryNode.id} seed ${queryNode.seed} selects child ${digit}.`,
            7,
            { query: queryKey, bucket: queryBucket, path: queryPath, digit },
        );
        queryNode = nextId ? nodeById.get(nextId) : undefined;
        guard += 1;
    }
    if (queryNode) {
        const index = queryNode.keys.indexOf(queryKey);
        querySlot = index >= 0 ? queryNode.slot + index : -1;
    }
    yield emit(
        `Query ${queryKey} lands in ${queryNode?.id ?? "nothing"} at slot ${querySlot}.`,
        7,
        { query: queryKey, slot: querySlot, path: `${queryBucket}:${queryPath}` },
    );

    yield emit(
        `Done – ${n} keys map to ${nextSlot} distinct slots, a minimal perfect hash.`,
        8,
        { assignment, slots: nextSlot, keyCount: n },
    );
}

/** The RecSplit module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A perfect hash function maps a known key set into a range with no collisions, and it is minimal when the range has exactly one slot per key. RecSplit gets there by divide and conquer: scatter keys into buckets, then repeatedly split each bucket with a seed whose hash distributes the keys more evenly than the parent. When a node holds one key, the depth-first order of leaves hands out consecutive slots. The stored seeds are enough to replay any query.",
        invariants: [
            "Every key belongs to exactly one leaf.",
            "A stored seed at a node reproduces the exact child of every key in that node.",
            "Leaves consume consecutive slots, so the total is exactly n.",
            "The query path is determined by stored seeds alone.",
        ],
        correctness:
            "The global hash places each key in exactly one bucket. Within a bucket, a node's split is a function of the key and the stored seed, so every key descends into exactly one child, and a split is only accepted when each child is strictly smaller than the parent. The recursion therefore terminates at leaves, and the leaves partition the bucket's keys. Assigning slots in depth-first order gives each key a distinct integer, and the slot counter ends at n, so the mapping is a bijection onto 0..n-1. Replaying the same seeds during a query follows the same path, so it returns the same slot.",
        complexityRationale:
            "Each split evaluation hashes every key in the node once, and the accepted splits shrink the key sets geometrically, so the expected build work is linear with a good hash. The structure stores one seed per internal node and one offset per leaf, O(n) bits in a compressed encoding. A query performs one hash per level, and the tree height is O(log n) expected.",
        uses: [
            "Minimal perfect hashing in read-only databases",
            "Compressed dictionaries and key-value stores",
            "File formats that need direct addressing of a fixed key set",
        ],
        references: [
            "E. Esposito, T. M. Graf, and S. Vigna, RecSplit: Minimal Perfect Hashing via Recursive Splitting, ALENEX 2020",
            "F. C. Botelho, Y. Kohayakawa, and N. Ziviani, A Practical Minimal Perfect Hashing Method, WEA 2005",
            "D. Lemire, O. Kaser, and K. Aizu, Consistently Faster and Smaller Compressed Hash Tables with SIMD, 2016",
        ],
        workedExample:
            "Take four keys in one bucket. Seed 0 might give child sizes [3, 1, 0, 0], whose largest child 3 is not smaller than 2, so it is rejected. Seed 1 gives [1, 1, 1, 1], which is accepted. Each child is a leaf with one key, and depth-first order assigns slots 0, 1, 2, 3. A query hashes the key to the bucket, then applies seed 1 to choose its child, and returns that child's slot.",
    },
    id: "recsplit-mphf",
    name: "RecSplit Minimal Perfect Hash",
    category: "data-structures",
    complexity: { time: "O(log n) expected query", space: "O(n) bits" },
    defaultInput: {
        keys: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
        bucketSize: 4,
        fanout: 4,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "hash each key into one of B buckets",
        "for each bucket, start with all its keys at the root",
        "try seeds s = 0, 1, 2, ... splitting by hash(key, s) mod fanout",
        "keep the first seed whose largest child is smaller than the node",
        "recurse on every non-empty child, stopping at a single key",
        "assign leaves consecutive slots in depth-first order",
        "store one seed per internal node and one offset per leaf",
        "to query, replay the stored seeds and return the leaf slot",
        "done: every key maps to a distinct slot in [0, n)",
    ],
};

export default module;
