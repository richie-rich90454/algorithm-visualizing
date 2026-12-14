/**
 * tree-serialization.ts - Round-trip a binary tree through a token string.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary tree is written as a preorder sequence in which every empty child
 * is recorded as a null marker. That marker is what makes the encoding
 * unambiguous: shape is no longer implied by the labels, so a single pass can
 * rebuild the tree by consuming one token per node and recursing left then
 * right. The module serializes a small tree, then deserializes the token list
 * and checks that the rebuilt tree is identical to the original.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one token per node and per empty child
 *   Space: O(n) - the token list and the rebuilt tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being written or rebuilt is YELLOW (comparing).
 *   - Tokens already emitted belong to GREEN nodes (sorted).
 *   - Rebuilt edges are CYAN (path); empty children are RED markers (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A tree with n nodes produces exactly 2n + 1 tokens.
 *   - The preorder token list uniquely determines the tree.
 *   - Deserialization consumes the list exactly once.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface NodeSpec {
    id?: string;
    left?: string | null;
    right?: string | null;
}

interface Task {
    root?: string;
    nodes?: NodeSpec[];
}

const DEFAULT_NODES: NodeSpec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D" },
    { id: "C", right: "E" },
    { id: "D" },
    { id: "E" },
];
const DEFAULT_ROOT = "A";
const NULL_TOKEN = "#";

interface Prepared {
    ids: string[];
    root: string;
    left: Map<string, string | null>;
    right: Map<string, string | null>;
    parent: Map<string, string | null>;
}

function prepare(rawNodes: unknown, rawRoot: unknown): Prepared {
    const specs: Array<{ id: string; left: string | null; right: string | null }> = [];
    const seen = new Set<string>();
    if (Array.isArray(rawNodes)) {
        for (const item of rawNodes) {
            if (item === null || typeof item !== "object") {
                continue;
            }
            const spec = item as NodeSpec;
            if (typeof spec.id !== "string" || spec.id.length === 0 || seen.has(spec.id)) {
                continue;
            }
            seen.add(spec.id);
            specs.push({
                id: spec.id,
                left: typeof spec.left === "string" ? spec.left : null,
                right: typeof spec.right === "string" ? spec.right : null,
            });
        }
    }

    const byId = new Map(specs.map((spec) => [spec.id, spec]));
    const order = specs.map((spec) => spec.id);
    const parent = new Map<string, string | null>(order.map((id) => [id, null]));
    const requested = typeof rawRoot === "string" && byId.has(rawRoot) ? rawRoot : order[0] ?? "";

    const reachable = new Set<string>();
    const left = new Map<string, string | null>();
    const right = new Map<string, string | null>();

    const walk = (id: string): void => {
        if (reachable.has(id)) {
            return;
        }
        reachable.add(id);
        const spec = byId.get(id);
        const l = spec?.left && byId.has(spec.left) && !reachable.has(spec.left) ? spec.left : null;
        const r = spec?.right && byId.has(spec.right) && !reachable.has(spec.right) ? spec.right : null;
        left.set(id, l);
        right.set(id, r);
        if (l !== null) {
            parent.set(l, id);
            walk(l);
        }
        if (r !== null) {
            parent.set(r, id);
            walk(r);
        }
    };

    if (requested.length > 0) {
        walk(requested);
    }

    const ids = order.filter((id) => reachable.has(id));
    return { ids, root: requested, left, right, parent };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const tree = prepare(task.nodes ?? DEFAULT_NODES, task.root ?? DEFAULT_ROOT);

    const stateOf = new Map<string, EntityState>(tree.ids.map((id) => [id, "unvisited"]));
    const rebuiltParent = new Map<string, string | null>();
    const rebuiltLeft = new Map<string, string | null>();
    const rebuiltRight = new Map<string, string | null>();
    const tokens: string[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        rebuilt = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(tree.parent, tree.ids).map((node) => {
            const id = String(node.value);
            return { ...node, state: stateOf.get(id) ?? "unvisited" };
        }),
        edges: (rebuilt
            ? makeTreeEdges(rebuiltParent, tree.ids.filter((id) => rebuiltParent.has(id)))
            : makeTreeEdges(tree.parent, tree.ids)
        ).map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { tokens: [...tokens], ...meta },
    });

    yield snapshot(`Read the binary tree rooted at ${tree.root} with ${tree.ids.length} node(s).`, 0, {
        nodes: tree.ids.length,
    });
    step += 1;

    function* serialize(id: string | null): Generator<VisualFrame, void, unknown> {
        if (id === null) {
            tokens.push(NULL_TOKEN);
            yield snapshot(`Empty child: write the null marker ${NULL_TOKEN}.`, 1);
            step += 1;
            return;
        }
        tokens.push(id);
        stateOf.set(id, "comparing");
        yield snapshot(`Write the label ${id}.`, 2);
        step += 1;
        yield snapshot(`Serialize the left subtree of ${id}.`, 3);
        step += 1;
        yield* serialize(tree.left.get(id) ?? null);
        yield snapshot(`Serialize the right subtree of ${id}.`, 4);
        step += 1;
        yield* serialize(tree.right.get(id) ?? null);
        stateOf.set(id, "sorted");
    }

    yield* serialize(tree.root.length > 0 ? tree.root : null);

    let index = 0;

    function* rebuild(parentId: string | null): Generator<VisualFrame, string | null, unknown> {
        const token = tokens[index];
        index += 1;
        yield snapshot(`Read token ${index}: ${token ?? "none"}.`, 5);
        step += 1;
        if (token === NULL_TOKEN || token === undefined) {
            yield snapshot("The null marker closes this branch.", 6);
            step += 1;
            return null;
        }
        rebuiltParent.set(token, parentId);
        stateOf.set(token, "comparing");
        yield snapshot(`Create node ${token}.`, 7);
        step += 1;
        const l = yield* rebuild(token);
        if (l !== null) {
            rebuiltLeft.set(token, l);
        }
        const r = yield* rebuild(token);
        if (r !== null) {
            rebuiltRight.set(token, r);
        }
        stateOf.set(token, "path");
        return token;
    }

    if (tokens.length > 0) {
        yield* rebuild(null);
    }

    const shape = (id: string | null): string =>
        id === null ? NULL_TOKEN : `${id}(${shape(tree.left.get(id) ?? null)},${shape(tree.right.get(id) ?? null)})`;

    const rebuiltShape = (id: string | null): string =>
        id === null
            ? NULL_TOKEN
            : `${id}(${rebuiltShape(rebuiltLeft.get(id) ?? null)},${rebuiltShape(rebuiltRight.get(id) ?? null)})`;
    const roundTrip = shape(tree.root) === rebuiltShape(tree.root);

    for (const id of tree.ids) {
        stateOf.set(id, roundTrip ? "path" : "error");
    }
    yield snapshot(
        `Token string ${tokens.join(" ")} rebuilds ${roundTrip ? "the same tree" : "a different tree"}.`,
        8,
        { roundTrip, tokenCount: tokens.length },
        true,
    );
}

const module: AlgorithmModule = {
    id: "tree-serialization",
    name: "Binary Tree Serialization",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree and its root",
        "if the node is empty, write the null marker",
        "otherwise write the node label",
        "serialize the left subtree",
        "serialize the right subtree",
        "to rebuild, read the next token",
        "a null marker closes this branch",
        "otherwise create the node and rebuild left then right",
        "report the token string and the rebuilt tree",
    ],
    education: {
        intuition:
            "A preorder walk alone loses shape, because a node with one child is ambiguous. Writing a null marker for every empty child restores that information: the token list becomes a complete description of both labels and structure, and the same recursive pattern that wrote it can read it back.",
        invariants: [
            "Every subtree consumes a contiguous prefix of the remaining tokens.",
            "A real node is followed by the tokens of its left subtree and then its right subtree.",
            "After deserialization the token index equals the token count.",
        ],
        correctness:
            "Induction on the tree height shows that serialize writes the marker for an empty tree or the label followed by the encoding of both children. For deserialization, the first token decides the case: a marker returns the empty tree, and a label creates a node whose children are rebuilt from the next two encoded subtrees. Because each subtree consumes exactly its own tokens, the rebuilt tree has the same labels in the same left-right positions, so the round trip is the identity.",
        complexityRationale:
            "A tree with n nodes has n labels and n + 1 empty children, so it emits 2n + 1 tokens. Serialization and deserialization each touch every token once, and both the token list and the rebuilt parent map hold O(n) entries.",
        uses: [
            "Persisting a tree to disk or a database column",
            "Sending a tree over a wire format",
            "Cloning or memoizing recursive structures",
        ],
        references: [
            "Wirth, Algorithms + Data Structures = Programs, on binary tree representations",
            "CLRS, Introduction to Algorithms, binary search tree chapter",
        ],
        workedExample:
            "Root A with left B and right C, where B has left D and C has right E, serializes as A B D # # # C # E # #. Reading it back creates A, then its left subtree B with left D, then its right subtree C with right E, matching the original exactly.",
    },
};

export default module;
