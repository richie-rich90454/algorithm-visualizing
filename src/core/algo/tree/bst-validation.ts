/**
 * bst-validation.ts - Check whether a binary tree is a binary search tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary search tree requires every node in the left subtree to be smaller
 * than its ancestor and every node in the right subtree to be larger. Comparing
 * each node only with its direct parent is not enough: a deep node can violate
 * a far-away ancestor. The correct check carries an open interval (low, high)
 * down the recursion, tightening the high bound on left edges and the low bound
 * on right edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every node is visited once
 *   Space: O(n) for the explicit stack and the frame snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being checked is YELLOW (comparing).
 *   - Nodes that passed are GREEN (sorted).
 *   - A node outside its bounds is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A tree is a BST exactly when its inorder walk is strictly increasing.
 *   - The root starts with the open bounds (-infinity, +infinity).
 *   - Bounds are exclusive: a duplicate key is also a violation.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface NodeSpec {
    id?: string;
    key?: number;
    left?: string | null;
    right?: string | null;
}

interface Task {
    root?: string;
    nodes?: NodeSpec[];
}

const DEFAULT_NODES: NodeSpec[] = [
    { id: "A", key: 10, left: "B", right: "C" },
    { id: "B", key: 5, left: "D", right: "E" },
    { id: "C", key: 15, left: "F", right: "G" },
    { id: "D", key: 2 },
    { id: "E", key: 12 },
    { id: "F", key: 11 },
    { id: "G", key: 20 },
];
const DEFAULT_ROOT = "A";

function cleanNodes(
    raw: unknown,
): Array<{ id: string; key: number; left: string | null; right: string | null }> {
    const out: Array<{ id: string; key: number; left: string | null; right: string | null }> = [];
    if (!Array.isArray(raw)) {
        return out;
    }
    const seen = new Set<string>();
    for (const item of raw) {
        if (typeof item !== "object" || item === null) {
            continue;
        }
        const spec = item as NodeSpec;
        if (typeof spec.id !== "string" || spec.id.length === 0 || seen.has(spec.id)) {
            continue;
        }
        if (typeof spec.key !== "number" || !Number.isFinite(spec.key)) {
            continue;
        }
        seen.add(spec.id);
        out.push({
            id: spec.id,
            key: spec.key,
            left: typeof spec.left === "string" && spec.left.length > 0 ? spec.left : null,
            right: typeof spec.right === "string" && spec.right.length > 0 ? spec.right : null,
        });
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const cleaned = cleanNodes(task.nodes);
    const nodes = cleaned.length > 0 ? cleaned : cleanNodes(DEFAULT_NODES);
    const ids = nodes.map((node) => node.id);
    const idSet = new Set(ids);

    const keyOf = new Map<string, number>(nodes.map((node) => [node.id, node.key]));
    const leftOf = new Map<string, string | null>();
    const rightOf = new Map<string, string | null>();
    const parentMap = new Map<string, string | null>(ids.map((id) => [id, null]));
    for (const node of nodes) {
        const left = node.left !== null && idSet.has(node.left) ? node.left : null;
        const right = node.right !== null && idSet.has(node.right) ? node.right : null;
        leftOf.set(node.id, left);
        rightOf.set(node.id, right);
        if (left !== null && parentMap.get(left) === null) {
            parentMap.set(left, node.id);
        }
        if (right !== null && parentMap.get(right) === null) {
            parentMap.set(right, node.id);
        }
    }
    const requestedRoot = typeof task.root === "string" ? task.root : DEFAULT_ROOT;
    const root = idSet.has(requestedRoot)
        ? requestedRoot
        : (ids.find((id) => parentMap.get(id) === null) ?? ids[0] ?? "");

    const stateOf = new Map<string, EntityState>(ids.map((id) => [id, "unvisited"]));
    const boundsOf = new Map<string, { low: number; high: number }>();
    const violations: string[] = [];
    let checked = 0;
    let step = 0;

    const boundLabel = (value: number): number | string =>
        Number.isFinite(value) ? value : value > 0 ? "+inf" : "-inf";

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, ids).map((node) => {
            const bound = boundsOf.get(node.label);
            return {
                ...node,
                label: `${node.label}:${keyOf.get(node.label) ?? "?"}`,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: {
                    ...node.metadata,
                    key: keyOf.get(node.label) ?? 0,
                    low: bound ? boundLabel(bound.low) : "-inf",
                    high: bound ? boundLabel(bound.high) : "+inf",
                },
            };
        }),
        edges: makeTreeEdges(parentMap, ids).map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    yield snapshot("Read the binary tree and the key stored at every node.", 0, {
        nodes: ids.length,
    });
    step += 1;

    const stack: Array<{ id: string; low: number; high: number }> = [];
    if (root.length > 0) {
        stack.push({ id: root, low: Number.NEGATIVE_INFINITY, high: Number.POSITIVE_INFINITY });
    }
    yield snapshot(`Push the root ${root} with the open bounds (-inf, +inf).`, 1, {
        root,
        stack: stack.map((entry) => entry.id),
    });
    step += 1;

    // Guard against cyclic or shared child links so the walk always terminates.
    const expanded = new Set<string>();
    while (stack.length > 0) {
        const entry = stack.pop();
        if (!entry || expanded.has(entry.id)) {
            continue;
        }
        expanded.add(entry.id);
        const key = keyOf.get(entry.id) ?? 0;
        boundsOf.set(entry.id, { low: entry.low, high: entry.high });
        stateOf.set(entry.id, "comparing");
        checked += 1;
        yield snapshot(
            `Pop ${entry.id} with key ${key} and bounds (${String(boundLabel(entry.low))}, ${String(boundLabel(entry.high))}).`,
            2,
            {
                node: entry.id,
                key,
                low: boundLabel(entry.low),
                high: boundLabel(entry.high),
            },
        );
        step += 1;

        if (!(entry.low < key && key < entry.high)) {
            violations.push(entry.id);
            stateOf.set(entry.id, "error");
            yield snapshot(
                `${entry.id} with key ${key} is outside its bounds, so it violates the search order.`,
                3,
                { node: entry.id, key, violation: true },
            );
        } else {
            stateOf.set(entry.id, "sorted");
            yield snapshot(`${entry.id} with key ${key} lies inside its bounds.`, 3, {
                node: entry.id,
                key,
                violation: false,
            });
        }
        step += 1;

        const right = rightOf.get(entry.id) ?? null;
        const left = leftOf.get(entry.id) ?? null;
        if (right !== null) {
            stack.push({ id: right, low: key, high: entry.high });
            yield snapshot(`Push right child ${right} with lower bound ${key}.`, 4, {
                node: right,
                low: key,
                high: boundLabel(entry.high),
            });
            step += 1;
        }
        if (left !== null) {
            stack.push({ id: left, low: entry.low, high: key });
            yield snapshot(`Push left child ${left} with upper bound ${key}.`, 5, {
                node: left,
                low: boundLabel(entry.low),
                high: key,
            });
            step += 1;
        }
    }

    const valid = violations.length === 0;
    yield snapshot(
        valid
            ? `All ${checked} nodes respect their bounds: the tree is a BST.`
            : `Violations at ${violations.join(", ")}: the tree is not a BST.`,
        6,
        { valid, violations: [...violations], checked },
    );
}

const module: AlgorithmModule = {
    id: "bst-validation",
    name: "BST Validation (Bounds)",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree and the key at each node",
        "start at the root with bounds (-infinity, +infinity)",
        "pop a node together with its allowed bounds",
        "if the key is outside the bounds, record a violation",
        "push the right child with lower bound key",
        "push the left child with upper bound key",
        "return valid when every node was checked",
    ],
    education: {
        intuition:
            "A node in a BST must be larger than every ancestor it descends from on a right edge and smaller than every ancestor it descends from on a left edge. Carrying an allowed interval down the tree captures all of those constraints at once.",
        invariants: [
            "Every stacked node carries an open interval that contains exactly the keys allowed at that position.",
            "A left child inherits the parent's low bound and receives the parent's key as its high bound.",
            "A right child inherits the parent's high bound and receives the parent's key as its low bound.",
        ],
        correctness:
            "Suppose the algorithm reports no violation. Every node was popped with an interval derived from its ancestors, and its key was strictly inside that interval, so it is greater than every ancestor reached by a right edge and smaller than every ancestor reached by a left edge. That is exactly the BST property. Conversely, if the tree is a BST, every node lies inside the interval implied by its ancestors, so no violation is reported. The bounds are exclusive, which also rejects duplicate keys.",
        complexityRationale:
            "Each node is pushed at most once and popped at most once, so the loop runs O(n) times. The stack, the bounds map, and the state map each hold O(n) entries; the frames add O(n) per snapshot for the entity list.",
        uses: [
            "Validating search trees after bulk updates",
            "Debugging tree rotations and rebalancing code",
            "Teaching why parent-only comparisons are insufficient",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 12 (binary search trees)",
            "Sedgewick and Wayne, Algorithms, Section 3.2 (binary search trees)",
        ],
        workedExample:
            "Root A has key 10, left child B has key 5, and B has right child E with key 12. A's bounds are (-inf, +inf), so B is checked against (-inf, 10). E, as B's right child, inherits B's high bound 10 and receives low bound 5, so its interval is (5, 10). E's key 12 is outside that interval, which is the violation the algorithm reports.",
    },
};

export default module;
