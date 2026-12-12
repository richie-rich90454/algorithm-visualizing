/**
 * sparse-merkle-tree.ts - Sparse Merkle Tree With Inclusion Proofs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sparse Merkle tree is a fixed-depth binary tree with one leaf per possible
 * key position. Most leaves are empty, so every level has a precomputed
 * default hash for an empty subtree. Setting a key hashes its value into a
 * leaf and recomputes the ancestors up to the root. A proof is just the
 * sibling hash at each level: the verifier folds them with the leaf hash and
 * compares against the published root. An empty leaf proves non-inclusion,
 * which makes the structure an authenticated key-value set.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is a small exact teaching model with a 32-bit FNV-1a hash, a shallow
 * tree, and integer keys mapped to leaves by a mask. FNV-1a is not collision
 * resistant and the depth is far too small for security claims.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(depth) per update, proof, or verification
 *   Space: O(2^depth) for the tree, O(depth) for one proof
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree nodes are circles, leaves at the bottom and the root on top.
 *   - The updated path or the proof path is highlighted.
 *   - A verified proof is green; a failed one is red.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SparseMerkleInput {
    depth?: number;
    keys?: number[];
    values?: number[];
    query?: number;
}

/** Deterministic 32-bit FNV-1a over a string (toy hash). */
function hashText(text: string): number {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
}

const short = (value: number): string => (value >>> 0).toString(16).padStart(8, "0").slice(-3);

/** Build a sparse tree and prove one key. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SparseMerkleInput | null) ?? {};
    const depth = Math.max(2, Math.min(typeof task.depth === "number" ? Math.trunc(task.depth) : 4, 5));
    const leafCount = 1 << depth;
    const keys = (Array.isArray(task.keys) ? task.keys : [1, 6, 11]).slice(0, 5).map((key) => Math.trunc(key));
    const values = (Array.isArray(task.values) ? task.values : [10, 20, 30]).slice(0, keys.length);
    const query = typeof task.query === "number" ? Math.trunc(task.query) : 6;

    const defaultLeaf = hashText("empty");
    const levels: number[][] = [Array.from({ length: leafCount }, () => defaultLeaf)];
    for (let level = 1; level <= depth; level += 1) {
        const lower = levels[level - 1] ?? [];
        levels.push(Array.from({ length: leafCount >> level }, (_v, index) => hashText(`${lower[2 * index]}|${lower[2 * index + 1]}`)));
    }
    const position = (key: number): number => ((key % leafCount) + leafCount) % leafCount;
    const present = new Map<number, number>();

    const frame = (
        line: number,
        description: string,
        highlighted: Set<string>,
        verdict: EntityState,
        extra: Record<string, number | string | boolean | number[] | number[][]>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        for (let level = 0; level <= depth; level += 1) {
            const count = leafCount >> level;
            for (let index = 0; index < count; index += 1) {
                const id = `node-${level}-${index}`;
                const hash = levels[level]?.[index] ?? 0;
                const occupied = level === 0 && hash !== defaultLeaf;
                const state: EntityState = highlighted.has(id) ? verdict : occupied ? "sorted" : "idle";
                entities.push({
                    id,
                    type: "node",
                    label: level === 0 ? (occupied ? `k${short(hash)}` : "e") : short(hash),
                    value: hash,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        parentId: level < depth ? `node-${level + 1}-${index >> 1}` : "",
                        depth: level,
                        index,
                    },
                });
                if (level < depth) {
                    edges.push({
                        id: `edge-${level}-${index}`,
                        sourceId: id,
                        targetId: `node-${level + 1}-${index >> 1}`,
                        label: "",
                        state: "idle",
                        directed: true,
                    });
                }
            }
        }
        return {
            stepNumber: frames,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                depth,
                leaves: leafCount,
                root: levels[depth]?.[0] ?? 0,
                query,
                queryPosition: position(query),
                present: present.has(position(query)),
                ...extra,
            },
        };
    };

    let frames = 0;
    yield frame(0, `Depth ${depth}: ${leafCount} leaves, mostly empty with a default hash per level.`, new Set(), "active", { proof: [], folded: -1, valid: false });
    frames += 1;

    for (let k = 0; k < keys.length; k += 1) {
        const key = keys[k] ?? 0;
        const leaf = position(key);
        const value = values[k] ?? k;
        levels[0]![leaf] = hashText(`${key}:${value}`);
        present.set(leaf, value);
        yield frame(1, `Place key ${key} with value ${value} at leaf ${leaf}.`, new Set([`node-0-${leaf}`]), "active", { proof: [], folded: -1, valid: false });
        frames += 1;
        let index = leaf;
        for (let level = 1; level <= depth; level += 1) {
            const lower = levels[level - 1] ?? [];
            index >>= 1;
            levels[level]![index] = hashText(`${lower[2 * index]}|${lower[2 * index + 1]}`);
            yield frame(2, `Recompute ancestor ${index} at level ${level} from its two children.`, new Set([`node-${level}-${index}`]), "active", { proof: [], folded: -1, valid: false });
            frames += 1;
        }
    }

    const proof: number[] = [];
    let index = position(query);
    for (let level = 0; level < depth; level += 1) {
        proof.push(levels[level]?.[index ^ 1] ?? 0);
        index >>= 1;
    }
    const highlighted = new Set<string>();
    let cursor = position(query);
    for (let level = 0; level < depth; level += 1) {
        highlighted.add(`node-${level}-${cursor ^ 1}`);
        cursor >>= 1;
    }
    yield frame(3, `Collect the ${depth} sibling hashes on the path of key ${query}.`, highlighted, "path", { proof: proof, folded: -1, valid: false });
    frames += 1;

    let folded = levels[0]?.[position(query)] ?? 0;
    cursor = position(query);
    for (let level = 0; level < depth; level += 1) {
        const sibling = proof[level] ?? 0;
        folded = cursor % 2 === 0 ? hashText(`${folded}|${sibling}`) : hashText(`${sibling}|${folded}`);
        cursor >>= 1;
        yield frame(4, `Fold level ${level}: combine with sibling ${short(sibling)} to get ${short(folded)}.`, new Set([`node-${level + 1}-${cursor}`]), "path", { proof: proof, folded, valid: false });
        frames += 1;
    }

    const root = levels[depth]?.[0] ?? 0;
    yield frame(5, `Folded value ${short(folded)} against root ${short(root)}: ${folded === root ? "match" : "mismatch"}.`, new Set([`node-${depth}-0`]), folded === root ? "sorted" : "error", { proof: proof, folded, valid: folded === root });
    frames += 1;

    yield frame(
        6,
        present.has(position(query))
            ? `Done: key ${query} is present with value ${present.get(position(query))}.`
            : `Done: key ${query} is absent, proven by the empty leaf at ${position(query)}.`,
        new Set([`node-0-${position(query)}`]),
        "sorted",
        { proof: proof, folded, valid: folded === root },
    );
}

/** The sparse Merkle tree module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A key-value map can be authenticated with a tree if every possible key has a fixed home. Empty homes share precomputed hashes, so the tree is cheap despite having exponentially many leaves. Changing one value updates one root-to-leaf path, and a proof is the list of siblings on that path. Because an empty leaf has a known hash, the same proof shows that a key is missing.",
        invariants: [
            "Every internal node hash equals the hash of its two children in order.",
            "An untouched subtree equals the default hash for its level.",
            "Folding a leaf with its path siblings reproduces the root exactly when the proof is honest.",
        ],
        correctness:
            "The tree is built bottom-up, so each parent is a function of its children. A proof supplies the missing sibling at every level; starting from the leaf and applying the same function in the same left-right order reconstructs the unique path to the root. If the result equals the published root, the leaf is the one committed to. A default leaf reconstructs the default path, which proves the key was never set.",
        complexityRationale:
            "An update touches one node per level, so it costs O(depth) hashes. A proof has one sibling per level and verification folds them once, also O(depth). The full tree stores 2^(depth+1) minus one nodes, while a proof needs only O(depth) space.",
        uses: [
            "Authenticated state in blockchains and rollups",
            "Transparency logs with efficient non-inclusion proofs",
            "Certificate revocation and key transparency directories",
        ],
        references: [
            "Merkle, A Certified Digital Signature, CRYPTO 1989",
            "Laurie and Kasper, Revocation Transparency, Google Research, 2012",
        ],
        workedExample:
            "With depth two and one key at leaf three, the leaf holds its hash and leaf two stays default. Their parent is the hash of the two, and the other parent is the default hash of two empty leaves. The root hashes those two parents. A proof for leaf three is the sibling leaf two plus the sibling parent, and folding them in order reproduces the root.",
    },
    id: "sparse-merkle-tree",
    name: "Sparse Merkle Tree",
    category: "cryptography-security",
    complexity: { time: "O(depth)", space: "O(2^depth)" },
    defaultInput: { depth: 4, keys: [1, 6, 11], values: [10, 20, 30], query: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "fix the depth, the hash function, and the default hash of an empty subtree",
        "for each key, place the leaf hash at position key mod 2^depth",
        "recompute every ancestor from its two children up to the root",
        "to prove a key, collect the sibling hash at each level on its path",
        "recompute the leaf hash and fold the siblings upward",
        "a proof is valid when the folded value equals the published root",
        "done: report whether the key is present or the leaf is empty",
    ],
};

export default module;
