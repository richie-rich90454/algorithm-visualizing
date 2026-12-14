/**
 * verkle-tree.ts – Verkle Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Verkle tree is an authenticated dictionary shaped like a Merkle tree but
 * with a crucial difference: every internal node compresses all of its child
 * commitments into a single short commitment using a vector commitment. In a
 * Merkle tree a proof carries one hash per sibling at every level; in a Verkle
 * tree it carries one opening per level, so proofs stay small as the branching
 * factor grows.
 *
 * Keys are fixed-width base-4 paths (two digits here, so 16 possible keys).
 * A leaf commits to its key and value. An internal node with child
 * commitments c[0..3] commits to the evaluation of the polynomial
 * c[0] + c[1]·x + c[2]·x² + c[3]·x³ at a fixed point x = 5, modulo a prime.
 * That linear combination is a toy stand-in for a real Pedersen or KZG
 * vector commitment; the proof structure is the same.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / lookup: O(depth) = O(key width)
 *   Proof:           O(depth) commitments, independent of branching factor
 *   Space:           O(number of nodes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are drawn with the tree layout; edges are labeled by the base-4
 *     digit that selects the child.
 *   - Leaves are labeled "key:value", internal nodes by their commitment.
 *   - The insertion path is YELLOW (active), siblings in a proof are BLUE
 *     (comparing), and a verified path is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A node's commitment depends only on its children.
 *   - Changing a leaf changes every commitment on its path to the root.
 *   - A proof is accepted only when every level rebuilds the stored parent.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

/** Prime modulus for the toy vector commitment. */
const FIELD = 1_000_003;

/** Evaluation point of the child-commitment polynomial. */
const WEIGHT = 5;

/** Base-4 digits in a key, i.e. the depth of the tree. */
const KEY_DIGITS = 2;

/** Branching factor: one child per base-4 digit. */
const FANOUT = 4;

/** A task for the Verkle tree generator. */
interface VerkleTask {
    entries?: [number, number][];
    query?: number;
    claimedValue?: number;
}

/** One node of the Verkle tree. */
interface VerkleNode {
    path: string;
    depth: number;
    children: (string | null)[];
    commitment: number;
    key: number | null;
    value: number | null;
}

/** Commit to a key/value pair at a leaf. */
function leafCommitment(key: number, value: number): number {
    return (key * 131 + value * 17 + 1) % FIELD;
}

/** Commit to the vector of child commitments. */
function parentCommitment(children: number[]): number {
    let acc = 0;
    let power = 1;
    for (const child of children) {
        acc = (acc + child * power) % FIELD;
        power = (power * WEIGHT) % FIELD;
    }
    return acc;
}

/** Normalize an arbitrary integer key into the 16-key domain. */
function normalizeKey(key: number): number {
    return ((Math.trunc(key) % FANOUT ** KEY_DIGITS) + FANOUT ** KEY_DIGITS) % FANOUT ** KEY_DIGITS;
}

/** Base-4 digits of a normalized key, most significant first. */
function keyDigits(key: number): number[] {
    const digits: number[] = [];
    let rest = key;
    for (let i = 0; i < KEY_DIGITS; i += 1) {
        digits.unshift(rest % FANOUT);
        rest = Math.floor(rest / FANOUT);
    }
    return digits;
}

/**
 * The Verkle tree generator.
 *
 * @param input `{ entries, query, claimedValue }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VerkleTask | null) ?? {};
    const entries: [number, number][] = Array.isArray(task.entries)
        ? task.entries.slice(0, 12)
        : [
              [5, 11],
              [6, 3],
              [9, 7],
              [14, 2],
          ];
    const query = typeof task.query === "number" ? normalizeKey(task.query) : 9;
    const nodes = new Map<string, VerkleNode>();
    let step = 0;

    const ensure = (path: string, depth: number): VerkleNode => {
        const existing = nodes.get(path);
        if (existing) {
            return existing;
        }
        const node: VerkleNode = {
            path,
            depth,
            children: new Array<string | null>(FANOUT).fill(null),
            commitment: 0,
            key: null,
            value: null,
        };
        nodes.set(path, node);
        return node;
    };

    const root = ensure("", 0);

    const childCommitments = (path: string): number[] => {
        const node = nodes.get(path);
        const result = new Array<number>(FANOUT).fill(0);
        if (!node) {
            return result;
        }
        node.children.forEach((childPath, index) => {
            if (childPath !== null) {
                result[index] = nodes.get(childPath)?.commitment ?? 0;
            }
        });
        return result;
    };

    const recompute = (): void => {
        for (let depth = KEY_DIGITS; depth >= 0; depth -= 1) {
            for (const node of nodes.values()) {
                if (node.depth === depth && depth < KEY_DIGITS) {
                    node.commitment = parentCommitment(childCommitments(node.path));
                }
            }
        }
    };

    const entityFor = (node: VerkleNode, state: EntityState): VisualEntity => {
        const label =
            node.depth === 0
                ? "root"
                : node.depth === KEY_DIGITS
                  ? `${node.key ?? "?"}:${node.value ?? "?"}`
                  : `C${node.commitment}`;
        const metadata: Record<string, number | string | boolean> = {
            depth: node.depth,
            path: node.path,
            commitment: node.commitment,
        };
        if (node.path !== "") {
            metadata.parentId = node.path.slice(0, -1);
        }
        return {
            id: `node:${node.path}`,
            type: "node",
            label,
            value: node.commitment,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata,
        };
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const paths = [...nodes.keys()].sort();
        const entities: VisualEntity[] = paths.map((path) => {
            const node = nodes.get(path) as VerkleNode;
            return entityFor(node, states.get(path) ?? "unvisited");
        });
        const edges: VisualEdge[] = [];
        for (const path of paths) {
            const node = nodes.get(path) as VerkleNode;
            node.children.forEach((childPath, digit) => {
                if (childPath === null) {
                    return;
                }
                edges.push({
                    id: `edge:${path}->${childPath}`,
                    sourceId: `node:${path}`,
                    targetId: `node:${childPath}`,
                    label: String(digit),
                    state: states.get(childPath) ?? "unvisited",
                    directed: false,
                });
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                rootCommitment: root.commitment,
                nodeCount: nodes.size,
                field: FIELD,
                weight: WEIGHT,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Verkle tree – the root starts with four empty child commitments.", 0);

    for (const entry of entries) {
        const key = normalizeKey(entry[0] ?? 0);
        const value = Math.trunc(entry[1] ?? 0);
        const digits = keyDigits(key);
        let path = "";
        let node = root;
        const states = new Map<string, EntityState>();
        for (let depth = 0; depth < KEY_DIGITS; depth += 1) {
            const digit = digits[depth] as number;
            const childPath = path + String(digit);
            const child = ensure(childPath, depth + 1);
            node.children[digit] = childPath;
            states.set(childPath, "active");
            path = childPath;
            node = child;
        }
        yield emit(
            `Insert key ${key}: descend digits ${digits.join(", ")}, creating any missing node.`,
            1,
            states,
            { key, value, path },
        );

        node.key = key;
        node.value = value;
        node.commitment = leafCommitment(key, value);
        yield emit(
            `The leaf commits to key and value together: (${key}, ${value}) maps to ${node.commitment}.`,
            2,
            new Map([[path, "sorted"]]),
            { key, value, leafCommitment: node.commitment },
        );

        recompute();
        yield emit(
            `Recompute commitments bottom-up: each parent is the child vector evaluated at x = ${WEIGHT}. Root is ${root.commitment}.`,
            3,
            new Map([[path, "active"]]),
            { key, rootCommitment: root.commitment },
        );
    }

    const queryDigits = keyDigits(query);
    const level1Path = String(queryDigits[0]);
    const leafPath = queryDigits.join("");
    const claimedValue =
        typeof task.claimedValue === "number"
            ? Math.trunc(task.claimedValue)
            : (nodes.get(leafPath)?.value ?? 0);

    const rootSiblings = childCommitments("");
    const levelSiblings = childCommitments(level1Path);
    const proofStates = new Map<string, EntityState>();
    for (let digit = 0; digit < FANOUT; digit += 1) {
        const rootChild = root.children[digit];
        if (rootChild !== null) {
            proofStates.set(rootChild, digit === queryDigits[0] ? "active" : "comparing");
        }
        const levelChild = nodes.get(level1Path)?.children[digit];
        if (levelChild) {
            proofStates.set(levelChild, digit === queryDigits[1] ? "active" : "comparing");
        }
    }
    yield emit(
        `Prove key ${query}: collect the sibling commitments on the path root → ${level1Path} → ${leafPath}.`,
        4,
        proofStates,
        {
            query,
            claimedValue,
            path: queryDigits,
            rootSiblings,
            levelSiblings,
        },
    );

    const claimedLeaf = leafCommitment(query, claimedValue);
    yield emit(
        `Open the leaf with the claimed value ${claimedValue}: its commitment is ${claimedLeaf}.`,
        5,
        new Map([[leafPath, "comparing"]]),
        { query, claimedValue, claimedLeaf },
    );

    const rebuiltLevelChildren = levelSiblings.map((value, index) =>
        index === queryDigits[1] ? claimedLeaf : value,
    );
    const rebuiltLevel = parentCommitment(rebuiltLevelChildren);
    const levelExpected = nodes.get(level1Path)?.commitment ?? 0;
    yield emit(
        `Rebuild level ${level1Path} from the opened child plus its siblings: ${rebuiltLevel} (stored ${levelExpected}).`,
        6,
        new Map([[level1Path, "comparing"]]),
        {
            query,
            level: level1Path,
            rebuilt: rebuiltLevel,
            expected: levelExpected,
            matches: rebuiltLevel === levelExpected,
        },
    );

    const rebuiltRootChildren = rootSiblings.map((value, index) =>
        index === queryDigits[0] ? rebuiltLevel : value,
    );
    const rebuiltRoot = parentCommitment(rebuiltRootChildren);
    yield emit(
        `Rebuild the root from the level commitment plus its siblings: ${rebuiltRoot} (stored ${root.commitment}).`,
        6,
        new Map([["", "comparing"]]),
        {
            query,
            level: "root",
            rebuilt: rebuiltRoot,
            expected: root.commitment,
            matches: rebuiltRoot === root.commitment,
        },
    );

    const verified = rebuiltLevel === levelExpected && rebuiltRoot === root.commitment;
    yield emit(
        verified
            ? `Every level matched – the proof that key ${query} holds ${claimedValue} is accepted.`
            : `A level failed to match – the proof that key ${query} holds ${claimedValue} is rejected.`,
        7,
        new Map(
            verified
                ? [
                      ["", "sorted"],
                      [level1Path, "sorted"],
                      [leafPath, "sorted"],
                  ]
                : [
                      ["", "error"],
                      [level1Path, "error"],
                      [leafPath, "error"],
                  ],
        ),
        { query, claimedValue, verified },
    );

    yield emit(
        `Done – root commitment ${root.commitment}, ${nodes.size} nodes, proof ${verified ? "accepted" : "rejected"}.`,
        8,
        new Map(),
        { query, claimedValue, verified, nodes: nodes.size },
    );
}

/** The Verkle tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Verkle tree keeps the authenticated-dictionary shape of a Merkle tree but replaces each internal node's list of child hashes with one short vector commitment. A parent commits to the whole vector of child commitments at once, so a membership proof only needs to open one child per level instead of shipping every sibling hash. Wide nodes therefore stay cheap to prove, which is why Verkle tries are attractive for blockchain state.",
        invariants: [
            "Every node commitment is a function of its children only.",
            "A leaf commitment binds the key and the value together.",
            "At each proof level, the opened child plus the supplied siblings rebuild exactly the stored parent commitment.",
            "The root commitment is unchanged by anything outside the opened path.",
        ],
        correctness:
            "The argument is an induction on depth. The leaf opening claims a commitment for the key/value pair. If that claim is right, the level verifier combines it with the authentic siblings and obtains the stored level commitment. Repeating the same step at the root yields the stored root commitment, so an accepted proof exhibits a path from the claimed leaf to the authentic root. A wrong value changes the leaf commitment and, with a binding vector commitment, cannot reproduce the parent; the toy linear commitment here can collide, but it shows the same verification equation.",
        complexityRationale:
            "The tree height is fixed by the key width, so insertion and lookup touch one node per digit, O(depth). A proof contains one opening per level rather than one hash per sibling, so its size is O(depth) even when the branching factor is large. Space is O(number of stored leaves) because each key occupies one path.",
        uses: [
            "Ethereum state commitments and stateless clients",
            "Authenticated key-value stores with short proofs",
            "Verifiable databases and transparency logs",
        ],
        references: [
            "J. Kuszmaul, Verkle Trees, 2014",
            "V. Buterin, Verkle Trees and Stateless Clients, Ethereum research notes, 2021",
            "D. Boneh, B. Bünz, and B. Fisch, Batching Techniques for Accumulators with Applications to IOPs and Stateless Blockchains, CRYPTO 2019",
            "J. Katz and Y. Lindell, Introduction to Modern Cryptography, 3rd edition",
        ],
        workedExample:
            "Insert keys 5, 6, 9, and 14 with values 11, 3, 7, and 2. Key 9 is digits (2, 1), so it lives under root child 2 and level child 1. To prove key 9, the verifier receives the other three commitments at the root, the other three at level 2, and the claimed leaf value. Rebuilding level 2 from the leaf and its siblings must equal the stored level commitment, and rebuilding the root from that result and the root siblings must equal the stored root. Changing 7 to 8 changes the leaf commitment and breaks the chain.",
    },
    id: "verkle-tree",
    name: "Verkle Tree",
    category: "data-structures",
    complexity: { time: "O(depth) proof", space: "O(n)" },
    defaultInput: {
        entries: [
            [5, 11],
            [6, 3],
            [9, 7],
            [14, 2],
        ],
        query: 9,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize the root with four empty child commitments",
        "for each key, descend by base-4 digits and create missing nodes",
        "store the value at the leaf and commit to key and value",
        "recompute each parent as Σ child[i]·w^i mod p",
        "to prove a key, collect the sibling commitments on its path",
        "recompute the leaf commitment from the claimed value",
        "rebuild each parent from the opened child and its siblings",
        "accept the proof when every rebuilt level matches",
        "done: report the root commitment and the proof result",
    ],
};

export default module;
