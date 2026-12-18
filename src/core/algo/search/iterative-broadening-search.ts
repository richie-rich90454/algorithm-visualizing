/**
 * iterative-broadening-search.ts – Iterative Broadening Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Iterative broadening walks a search tree depth-first while limiting how many
 * children of any node may be entered. With breadth 1 it commits to the single
 * most promising child at every level, like a cautious greedy dive. The limit
 * then doubles and the pass restarts, so each round explores a wider slice of
 * the tree. Unlike beam search it backtracks inside a round, and unlike
 * limited discrepancy search the budget is a per-node width rather than a
 * count of deviations from a preferred path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) worst – the final round can visit the whole tree
 *   Space: O(d) for the recursion stack and path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being visited is YELLOW (comparing).
 *   - Nodes on the current path are PINK (highlight).
 *   - Pruned or finished subtrees are GRAY (visited).
 *   - A matching leaf turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Breadth b never enters more than b children at any node.
 *   - Rounds are independent: every round starts from a clean tree.
 *   - The last round with b ≥ branching factor is exhaustive.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeData {
    nodes: VisualEntity[];
    edges: VisualEdge[];
    leafValue: Map<number, number>;
}

function buildTree(depth: number): TreeData {
    const count = 2 ** (depth + 1) - 1;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const leafValue = new Map<number, number>();
    let nextLeaf = 1;
    for (let id = 0; id < count; id += 1) {
        const d = Math.floor(Math.log2(id + 1));
        const isLeaf = d === depth;
        if (isLeaf) leafValue.set(id, nextLeaf++);
        nodes.push({
            id: `node-${id}`,
            type: "node",
            label: isLeaf ? String(leafValue.get(id)) : String(id),
            value: id,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                depth: d,
                parentId: id === 0 ? "root" : `node-${Math.floor((id - 1) / 2)}`,
            },
        });
        if (id !== 0) {
            const parent = Math.floor((id - 1) / 2);
            edges.push({
                id: `edge-${parent}-${id}`,
                sourceId: `node-${parent}`,
                targetId: `node-${id}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    return { nodes, edges, leafValue };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { target?: number; depth?: number } | null) ?? {};
    const depth = Math.min(Math.max(2, Math.floor(task.depth ?? 4)), 5);
    const target = Math.max(1, Math.floor(task.target ?? 11));
    const tree = buildTree(depth);
    const states = new Map<number, EntityState>();
    const path: number[] = [];
    let step = 0;
    let visited = 0;
    let pruned = 0;
    let breadth = 1;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => {
        for (const node of tree.nodes) {
            const id = Number(node.value);
            node.state = states.get(id) ?? "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: tree.nodes.map((node) => ({ ...node })),
            edges: tree.edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { breadth, visited, pruned, ...extra },
        };
        step += 1;
        return frame;
    };

    yield snap(`Iterative broadening on a depth-${depth} tree, target leaf value ${target}.`, 0);
    yield snap(`Round with breadth ${breadth}: at most ${breadth} child(ren) per node.`, 1);

    function* dfs(id: number, width: number): Generator<VisualFrame, boolean, unknown> {
        const d = Math.floor(Math.log2(id + 1));
        path.push(id);
        for (const ancestor of path) states.set(ancestor, "highlight");
        states.set(id, "comparing");
        visited += 1;
        yield snap(`Visit node ${id} at depth ${d} with breadth ${width}.`, 2, {
            node: id,
            depth: d,
        });

        if (d === depth) {
            const value = tree.leafValue.get(id) as number;
            yield snap(`Leaf ${value}: compare with target ${target}.`, 5, { leaf: value });
            if (value === target) {
                states.set(id, "sorted");
                yield snap(`Leaf ${value} matches the target.`, 6, { leaf: value, found: true });
                return true;
            }
            states.set(id, "visited");
            path.pop();
            return false;
        }

        const children = [2 * id + 1, 2 * id + 2];
        for (let rank = 0; rank < children.length; rank += 1) {
            const child = children[rank] as number;
            if (rank >= width) {
                pruned += 1;
                states.set(child, "visited");
                yield snap(
                    `Child rank ${rank} exceeds breadth ${width}; prune subtree ${child}.`,
                    3,
                    {
                        node: id,
                        rank,
                    },
                );
                continue;
            }
            yield snap(`Enter child rank ${rank} of node ${id}.`, 4, { node: id, rank });
            if (yield* dfs(child, width)) return true;
        }

        states.set(id, "visited");
        path.pop();
        return false;
    }

    let found = false;
    for (breadth = 1; breadth <= 2 && !found; breadth *= 2) {
        if (breadth > 1)
            yield snap(`Round with breadth ${breadth}: at most ${breadth} child(ren) per node.`, 1);
        found = yield* dfs(0, breadth);
    }

    yield snap(
        found
            ? `Found target ${target} in the breadth-limited pass.`
            : `Target ${target} was not reached before the rounds ran out.`,
        7,
        { found },
    );
}

const module: AlgorithmModule = {
    id: "iterative-broadening-search",
    name: "Iterative Broadening Search",
    category: "searching",
    complexity: { time: "O(b^d) worst", space: "O(d)" },
    defaultInput: { target: 11, depth: 4 },
    visualType: "tree",
    run,
    pseudocode: [
        "start: build a complete binary tree of depth d; leaves hold 1..2^d",
        "for breadth b = 1, 2, 4, ...: run a bounded depth-first pass",
        "visit a node and rank its children by the heuristic (left first here)",
        "skip children whose rank exceeds b (they are pruned this round)",
        "otherwise recurse into the child",
        "at a leaf: compare its value with the target",
        "if a leaf matches: stop the round and keep the path",
        "done: report the matching leaf or that every round was exhausted",
    ],
    education: {
        intuition:
            "A cautious search should follow only the best-looking few children of each node. Iterative broadening does exactly that, then widens the allowance and tries again, so cheap narrow passes come first and the expensive exhaustive pass comes last.",
        invariants: [
            "Within a round, no node enters more than b children.",
            "Each round restarts with a clean set of visited nodes.",
            "Increasing b can only add paths, never remove them.",
        ],
        correctness:
            "Any solution path has at most one child per level, so once b reaches the maximum branching factor every path is available and the round is exhaustive. Earlier rounds may miss solutions, but the final round cannot. If the target is absent, every round fails and the algorithm reports absence.",
        complexityRationale:
            "Round b visits at most the nodes of a depth-d tree truncated to b children per node; the last round is O(2^d) for a binary tree. The recursion stack and current path are O(d).",
        uses: [
            "Anytime tree search with a good child ordering",
            "Planning and puzzle solving where a default policy is cheap",
            "Teaching the spectrum between greedy dives and exhaustive search",
        ],
        references: [
            "Ginsberg and Harvey, Iterative Broadening, Artificial Intelligence, 1992",
            "Korf, Artificial Intelligence Search Algorithms, Handbook of Algorithms and Theory of Computation, 1998",
        ],
        workedExample:
            "On a depth-4 tree with 16 leaves and target 11, breadth 1 follows the left spine to leaf 1. Breadth 2 re-enters each node through its two children in order and reaches leaf 11 before touching the right half of the tree.",
    },
};

export default module;
