/**
 * hat-trie.ts - HAT-trie
 *
 * A HAT-trie is a cache-conscious string dictionary: internal nodes are array
 * hashes that route on the next character, while leaves are sorted buckets that
 * answer membership with a binary search. An overfull bucket "bursts" into a
 * new array hash, so short shared prefixes stay packed and long keys get
 * distributed lazily.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Bucket {
    kind: "bucket";
    id: number;
    depth: number;
    keys: string[];
    parentId: number | null;
    edgeLabel: string;
}

interface Hash {
    kind: "hash";
    id: number;
    depth: number;
    children: Map<string, Node>;
    parentId: number | null;
    edgeLabel: string;
}

type Node = Bucket | Hash;

const THRESHOLD = 3;

const lowerBound = (keys: string[], key: string): number => {
    let lo = 0;
    let hi = keys.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((keys[mid] as string) < key) lo = mid + 1;
        else hi = mid;
    }
    return lo;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: string[]; query?: string } | null) ?? {};
    const words = (Array.isArray(task.words) ? task.words : ["car", "cat", "dog", "dot", "cow"]).map(String);
    const query = typeof task.query === "string" ? task.query : "cat";

    let nextId = 1;
    const firstBucket: Bucket = {
        kind: "bucket",
        id: 0,
        depth: 0,
        keys: [],
        parentId: null,
        edgeLabel: "",
    };
    let root: Node = firstBucket;
    const nodeById = new Map<number, Node>([[0, root]]);
    let buckets = 1;
    let hashes = 0;
    let step = 0;

    const makeBucket = (depth: number, parentId: number | null, edgeLabel: string): Bucket => {
        const bucket: Bucket = { kind: "bucket", id: nextId++, depth, keys: [], parentId, edgeLabel };
        nodeById.set(bucket.id, bucket);
        buckets += 1;
        return bucket;
    };

    const snapshot = (hot: Map<number, EntityState> = new Map()): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const walk = (node: Node): void => {
            const size = node.kind === "hash" ? node.children.size : node.keys.length;
            entities.push({
                id: `node-${node.id}`,
                type: "node" as const,
                label: node.kind === "hash" ? `#${node.depth}` : node.keys.join(",") || "empty",
                value: size,
                state: hot.get(node.id) ?? (node.kind === "hash" ? "idle" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: node.parentId ?? "root",
                    depth: node.depth,
                    kind: node.kind,
                    size,
                },
            });
            if (node.kind === "hash") {
                for (const [ch, child] of node.children) {
                    edges.push({
                        id: `edge-${node.id}-${child.id}`,
                        sourceId: `node-${node.id}`,
                        targetId: `node-${child.id}`,
                        label: ch === "" ? "end" : ch,
                        state: "idle",
                        directed: true,
                    });
                    walk(child);
                }
            }
        };
        walk(root);
        return { entities, edges };
    };

    const frame = (
        line: number,
        description: string,
        hot: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const { entities, edges } = snapshot(hot);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { buckets, hashes, ...meta },
        };
    };

    yield frame(0, "HAT-trie starts as one empty sorted bucket at the root.", new Map(), {
        keys: 0,
    });

    function* burst(bucket: Bucket): Generator<VisualFrame, void, unknown> {
        const parent = bucket.parentId === null ? null : nodeById.get(bucket.parentId);
        const hash: Hash = {
            kind: "hash",
            id: nextId++,
            depth: bucket.depth,
            children: new Map(),
            parentId: bucket.parentId,
            edgeLabel: bucket.edgeLabel,
        };
        if (parent && parent.kind === "hash") parent.children.set(bucket.edgeLabel, hash);
        else if (bucket.parentId === null) root = hash;
        nodeById.delete(bucket.id);
        nodeById.set(hash.id, hash);
        buckets -= 1;
        hashes += 1;
        yield frame(3, `Bucket of ${bucket.keys.length} words at depth ${bucket.depth} bursts into an array hash.`, new Map([[hash.id, "pivot"]]), {
            burstDepth: bucket.depth,
        });
        for (const word of bucket.keys) {
            const ch = word.length > bucket.depth ? word[bucket.depth] : "";
            let child = hash.children.get(ch);
            if (!child) {
                child = makeBucket(bucket.depth + 1, hash.id, ch);
                hash.children.set(ch, child);
            }
            if (child.kind === "bucket") child.keys.push(word);
        }
        for (const child of hash.children.values()) if (child.kind === "bucket") child.keys.sort();
        yield frame(3, `Array hash routes ${hash.children.size} distinct next characters.`, new Map([[hash.id, "active"]]), {
            branches: hash.children.size,
        });
        for (const child of hash.children.values()) {
            if (child.kind === "bucket" && child.keys.length > THRESHOLD) yield* burst(child);
        }
    }

    function* insert(word: string): Generator<VisualFrame, void, unknown> {
        let node: Node = root;
        const path: number[] = [];
        while (node.kind === "hash") {
            path.push(node.id);
            const ch = word.length > node.depth ? word[node.depth] : "";
            const hot = new Map<number, EntityState>(path.map((id) => [id, "active"]));
            const child = node.children.get(ch);
            yield frame(1, `Insert "${word}": at depth ${node.depth} follow branch "${ch === "" ? "end" : ch}".`, hot, { word });
            if (!child) {
                const bucket = makeBucket(node.depth + 1, node.id, ch);
                node.children.set(ch, bucket);
                node = bucket;
                break;
            }
            node = child;
        }
        const bucket = node as Bucket;
        const position = lowerBound(bucket.keys, word);
        yield frame(2, `Insert "${word}": binary search the sorted bucket [${bucket.keys.join(", ")}] at depth ${bucket.depth}.`, new Map([[bucket.id, "comparing"]]), {
            word,
            position,
        });
        if (bucket.keys[position] === word) {
            yield frame(2, `"${word}" is already stored; the bucket is unchanged.`, new Map([[bucket.id, "highlight"]]), { word });
            return;
        }
        bucket.keys.splice(position, 0, word);
        yield frame(1, `Inserted "${word}" in sorted order into its bucket.`, new Map([[bucket.id, "active"]]), { word });
        if (bucket.keys.length > THRESHOLD) yield* burst(bucket);
    }

    for (const word of words) {
        yield* insert(word);
    }

    function* search(word: string): Generator<VisualFrame, boolean, unknown> {
        let node: Node = root;
        const path: number[] = [];
        while (node.kind === "hash") {
            path.push(node.id);
            const ch = word.length > node.depth ? word[node.depth] : "";
            const child = node.children.get(ch);
            const hot = new Map<number, EntityState>(path.map((id) => [id, "active"]));
            if (!child) {
                yield frame(4, `Search "${word}": depth ${node.depth} has no "${ch === "" ? "end" : ch}" branch, so it is absent.`, hot, { word, found: false });
                return false;
            }
            yield frame(4, `Search "${word}": follow branch "${ch === "" ? "end" : ch}".`, hot, { word });
            node = child;
        }
        const bucket = node as Bucket;
        const position = lowerBound(bucket.keys, word);
        const found = bucket.keys[position] === word;
        yield frame(4, `Binary search the leaf bucket: "${word}" is ${found ? "present" : "absent"}.`, new Map([[bucket.id, found ? "sorted" : "error"]]), { word, found });
        return found;
    }

    const found = yield* search(query);

    const stored: string[] = [];
    const collect = (node: Node): void => {
        if (node.kind === "bucket") stored.push(...node.keys);
        else for (const child of node.children.values()) collect(child);
    };
    collect(root);
    stored.sort();
    yield frame(5, `Counted ${buckets} buckets, ${hashes} hash nodes, and ${stored.length} stored words.`, new Map(), {
        buckets,
        hashes,
        stored: stored.length,
    });
    yield frame(6, `Done: "${query}" ${found ? "found" : "not found"}; the HAT-trie stores ${stored.length} words.`, new Map(), {
        query,
        found,
        storedKeys: stored,
    });
}

const module: AlgorithmModule = {
    id: "hat-trie",
    name: "HAT-trie",
    category: "data-structures",
    complexity: { time: "O(k) average", space: "O(n)" },
    defaultInput: { words: ["car", "cat", "dog", "dot", "cow"], query: "cat" },
    visualType: "tree",
    run,
    pseudocode: [
        "start with one bucket holding all keys",
        "walk array-hash branches by the next character",
        "binary search the sorted bucket for the key",
        "burst an overfull bucket into an array hash",
        "search a query down the trie into its bucket",
        "count buckets, hash nodes, and stored keys",
        "done: HAT-trie holds the keys with lookup answer",
    ],
    education: {
        intuition:
            "A HAT-trie blends hashing and tries. Each internal node is an array hash indexed by the next character, and each leaf is a sorted array of keys that share a prefix. Small groups stay in one compact bucket where a binary search is cheap; only when a bucket grows past a threshold does it burst into finer branches. This keeps memory dense and cache-friendly.",
        invariants: [
            "Every key lives in exactly one bucket.",
            "A bucket at depth d holds only keys sharing the first d characters.",
            "Each array-hash branch is labeled by the character consumed at its depth.",
            "Bucket keys stay sorted, so membership is a binary search.",
        ],
        correctness:
            "Insertion descends the array hash one character at a time, exactly matching the shared prefix, and places the key in the unique bucket for that prefix. Bursting partitions a bucket by the next character, which preserves the invariant that each key remains reachable by its own prefix path. Lookup follows the same path and then binary searches the bucket, so it finds a key exactly when that key was inserted.",
        complexityRationale:
            "A lookup touches at most one node per key character and then does a binary search inside one bucket. With bounded bucket size after bursting, the cost is O(k) expected for a key of length k, and O(n) space holds every key once plus the trie nodes.",
        uses: [
            "In-memory string dictionaries and symbol tables",
            "Autocomplete and prefix indexes",
            "Fast read-mostly key sets in caches and routers",
        ],
        references: [
            "N. Askitis and R. Sinha, \"HAT-trie: A Cache-conscious Trie-based Data Structure for Strings\", ACSC 2007",
            "S. Heinz, J. Zobel, and H. E. Williams, \"Burst Tries: A Fast, Efficient Data Structure for String Keys\", ACM TOIS 2002",
        ],
        workedExample:
            "Insert car, cat, dog, dot, cow with threshold 3. The root bucket fills to four keys and bursts on the first character into c and d branches. Inserting cow follows c then bursts that branch on a versus o. Searching cat follows c, then a, and binary searches the small bucket to find it.",
    },
};

export default module;
