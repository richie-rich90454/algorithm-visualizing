/**
 * path-oram.ts - Path Oblivious RAM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Path ORAM hides which block a client reads or writes from an untrusted
 * server. The server stores a binary tree of small buckets. The client keeps a
 * position map from block to a random leaf and a stash of blocks that do not
 * fit on the server. Every access reads the whole path to the block's leaf into
 * the stash, serves the request locally, reassigns the block to a fresh random
 * leaf, and then evicts stash blocks back down that path, deepest bucket first.
 * Because the path is chosen uniformly at random and every access touches a
 * full path, the server learns nothing about which block was used.
 *
 * This is a small teaching model with plaintext blocks and a deterministic
 * pseudo-random generator, not a hardened ORAM implementation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) buckets touched per access with bucket size Z
 *   Space: O(n) server blocks plus an O(log n) stash in expectation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per server bucket, labeled with the block ids it holds.
 *   - Bars on the accessed path are yellow; stash bars are shown after them.
 *   - Metadata carries the leaf, the path, the stash, and every bucket.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface OramOp {
    block: number;
    write?: number;
}

interface OramInput {
    blocks?: number;
    ops?: OramOp[];
    seed?: number;
}

/** Deterministic xorshift32 generator used for leaf choices. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0 || 0x9e3779b9;
    return () => {
        state ^= state << 13;
        state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state;
    };
}

/** Depth of a heap-indexed node, with the root at depth zero. */
function depthOf(node: number): number {
    return Math.floor(Math.log2(node + 1));
}

/** Inclusive range of leaves under a heap-indexed node. */
function leafRange(node: number, height: number): [number, number] {
    const depth = depthOf(node);
    const span = 1 << (height - depth);
    const start = (node - ((1 << depth) - 1)) * span;
    return [start, start + span - 1];
}

function makeBars(
    buckets: number[][],
    stash: number[],
    path: Set<number>,
    state: EntityState,
): VisualEntity[] {
    const entities: VisualEntity[] = buckets.map((blocks, node) => ({
        id: `bucket-${node}`,
        type: "bar" as const,
        label: blocks.length === 0 ? "-" : blocks.join(","),
        value: blocks.length,
        state: path.has(node) ? "comparing" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { node, occupancy: blocks.length },
    }));
    stash.forEach((block, slot) => {
        entities.push({
            id: `stash-${slot}`,
            type: "bar" as const,
            label: `s${block}`,
            value: block,
            state: "highlight",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { slot, block },
        });
    });
    return entities;
}

/** The Path ORAM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OramInput | null) ?? {};
    const blockCount = Math.max(2, Math.min(16, Math.floor(Number(task.blocks ?? 8)) || 8));
    const height = Math.max(1, Math.ceil(Math.log2(blockCount)));
    const leaves = 1 << height;
    const nodeCount = (1 << (height + 1)) - 1;
    const capacity = 4;
    const random = makeRandom(Math.floor(Number(task.seed ?? 12345)) || 12345);

    const buckets: number[][] = Array.from({ length: nodeCount }, () => []);
    const positions: number[] = [];
    const stash = new Set<number>();
    const data: number[] = Array.from({ length: blockCount }, (_, block) => block * 10);

    for (let block = 0; block < blockCount; block += 1) {
        const leaf = random() % leaves;
        positions.push(leaf);
        const node = leaves - 1 + leaf;
        if (buckets[node]!.length < capacity) {
            buckets[node]!.push(block);
        } else {
            stash.add(block);
        }
    }

    const ops: OramOp[] =
        Array.isArray(task.ops) && task.ops.length > 0
            ? task.ops.map((op) => ({
                  block: Math.max(0, Math.min(blockCount - 1, Math.floor(Number(op.block ?? 0)))),
                  ...(typeof op.write === "number" ? { write: Math.floor(op.write) } : {}),
              }))
            : [
                  { block: 0 },
                  { block: 3, write: 99 },
                  { block: 5 },
                  { block: 0 },
                  { block: 7, write: 7 },
                  { block: 3 },
                  { block: 1 },
                  { block: 6, write: 66 },
                  { block: 5 },
                  { block: 2 },
              ];

    let maxStash = stash.size;
    let step = 0;

    const meta = (extra: Record<string, unknown>) => ({
        height,
        leaves,
        capacity,
        positions: [...positions],
        data: [...data],
        stash: [...stash],
        stashSize: stash.size,
        maxStash,
        buckets: buckets.map((bucket) => [...bucket]),
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeBars(buckets, [...stash], new Set(), "idle"),
        edges: [],
        description: `Initialized ${blockCount} block(s) over ${leaves} leaves with a stash of ${stash.size}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta({ phase: "init", access: -1 }),
    };
    step += 1;

    for (let access = 0; access < ops.length; access += 1) {
        const op = ops[access]!;
        const leaf = positions[op.block]!;
        const path: number[] = [];
        for (let node = leaves - 1 + leaf; node >= 0; node = (node - 1) >> 1) {
            path.push(node);
            if (node === 0) break;
        }
        const pathSet = new Set(path);

        for (const node of path) {
            for (const block of buckets[node]!) stash.add(block);
            buckets[node] = [];
        }
        maxStash = Math.max(maxStash, stash.size);
        yield {
            stepNumber: step,
            entities: makeBars(buckets, [...stash], pathSet, "idle"),
            edges: [],
            description: `Access ${access}: read the path to leaf ${leaf} for block ${op.block} into the stash.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ phase: "read-path", access, block: op.block, leaf }),
        };
        step += 1;

        const value = data[op.block]!;
        if (typeof op.write === "number") {
            data[op.block] = op.write;
            yield {
                stepNumber: step,
                entities: makeBars(buckets, [...stash], pathSet, "idle"),
                edges: [],
                description: `Applied write of ${op.write} to block ${op.block} (previous value ${value}).`,
                codeLineNumber: 2,
                layout: "array",
                meta: meta({ phase: "serve", access, block: op.block, leaf, readValue: value }),
            };
        } else {
            yield {
                stepNumber: step,
                entities: makeBars(buckets, [...stash], pathSet, "idle"),
                edges: [],
                description: `Served read of block ${op.block}: value ${value}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: meta({ phase: "serve", access, block: op.block, leaf, readValue: value }),
            };
        }
        step += 1;

        const newLeaf = random() % leaves;
        positions[op.block] = newLeaf;
        yield {
            stepNumber: step,
            entities: makeBars(buckets, [...stash], pathSet, "idle"),
            edges: [],
            description: `Reassigned block ${op.block} to the fresh leaf ${newLeaf}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({ phase: "relocate", access, block: op.block, leaf: newLeaf }),
        };
        step += 1;

        for (const node of path) {
            const [start, end] = leafRange(node, height);
            while (buckets[node]!.length < capacity) {
                let chosen = -1;
                for (const block of stash) {
                    const target = positions[block]!;
                    if (target >= start && target <= end) {
                        chosen = block;
                        break;
                    }
                }
                if (chosen < 0) break;
                stash.delete(chosen);
                buckets[node]!.push(chosen);
                yield {
                    stepNumber: step,
                    entities: makeBars(buckets, [...stash], pathSet, "idle"),
                    edges: [],
                    description: `Evicted block ${chosen} from the stash into bucket ${node} (leaf range ${start}-${end}).`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: meta({ phase: "evict", access, block: op.block, node }),
                };
                step += 1;
            }
            if (buckets[node]!.length >= capacity) {
                yield {
                    stepNumber: step,
                    entities: makeBars(buckets, [...stash], pathSet, "idle"),
                    edges: [],
                    description: `Bucket ${node} is full at ${capacity}; continue with the next bucket toward the root.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: meta({ phase: "evict-full", access, block: op.block, node }),
                };
                step += 1;
            }
        }
        maxStash = Math.max(maxStash, stash.size);
        yield {
            stepNumber: step,
            entities: makeBars(buckets, [...stash], pathSet, "idle"),
            edges: [],
            description: `Eviction pass complete for access ${access}; the stash holds ${stash.size} block(s).`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta({ phase: "evict-done", access, block: op.block }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(buckets, [...stash], new Set(), "sorted"),
        edges: [],
        description: `Done after ${ops.length} access(es): the server saw only random leaves and the stash peaked at ${maxStash}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta({ phase: "done", access: ops.length - 1 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The server knows which memory cells were touched, so a naive encrypted store still leaks the access pattern. Path ORAM reshapes every access into the same operation: touch one entire root-to-leaf path chosen at random. Blocks drift around the tree and wait in a small client stash, so the real block is always somewhere on that path but its location carries no information.",
        invariants: [
            "Every block appears exactly once across the server buckets and the stash.",
            "The leaf touched on each access is chosen uniformly at random.",
            "A block is stored only on the path to its current position leaf.",
            "The client's data values are unchanged by eviction, which only moves blocks.",
        ],
        correctness:
            "Before an access the block is on the path to its position leaf by invariant three, so reading that path into the stash always finds it. Eviction only relocates blocks to nodes that are ancestors of their assigned leaves, preserving the invariant. Since the next leaf is independent of the block and uniform, the sequence of paths seen by the server is independent of the access sequence, which is the obliviousness guarantee.",
        complexityRationale:
            "A path has height plus one buckets, each touched once per access, so the server work is O(log n) bucket operations. The stash stays O(log n) with high probability for constant bucket size, and the position map is O(n) client storage in this simple version.",
        uses: [
            "Private cloud storage that hides access patterns",
            "Secure processors and enclaves with untrusted memory",
            "Oblivious data structures and private information retrieval",
        ],
        references: [
            "Stefanov, van Dijk, Shi, Fletcher, Ren, Yu, Devadas, Path ORAM: An Extremely Simple Oblivious RAM Protocol, CCS 2013",
            "Goldreich and Ostrovsky, Software Protection and Simulation on Oblivious RAMs, 1996",
        ],
        workedExample:
            "Suppose block 3 sits at leaf 6. An access reads the four buckets from the root to leaf 6 into the stash, serves the value, moves block 3 to leaf 1, and evicts. The server saw leaf 6, then a later access to leaf 1, with no way to tell which block moved.",
    },
    id: "path-oram",
    name: "Path ORAM",
    category: "cryptography-security",
    complexity: { time: "O(log n) buckets per access", space: "O(n) server, O(log n) stash" },
    defaultInput: {
        blocks: 8,
        seed: 12345,
        ops: [
            { block: 0 },
            { block: 3, write: 99 },
            { block: 5 },
            { block: 0 },
            { block: 7, write: 7 },
            { block: 3 },
            { block: 1 },
            { block: 6, write: 66 },
            { block: 5 },
            { block: 2 },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "store every block in a bucket of the server tree and remember its leaf on the client",
        "for an access, read every bucket on the path to the block's leaf into the stash",
        "serve the read or apply the write on the client",
        "move the block to a fresh uniformly random leaf",
        "evict from the stash back down the path, deepest bucket first, until nothing fits",
        "done: the server saw only a random leaf and the client holds the result",
    ],
};

export default module;
