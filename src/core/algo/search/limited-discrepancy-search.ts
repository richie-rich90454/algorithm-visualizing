/**
 * limited-discrepancy-search.ts – Limited Discrepancy Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LDS searches a binary decision tree under the assumption that a good
 * heuristic is usually right. It explores leaves in order of the number of
 * times it had to disagree with that heuristic: the all-preferred path first,
 * then paths with exactly one deviation, then two, and so on. Each round k is
 * a depth-first pass that only accepts leaves reached with exactly k
 * deviations, with branches pruned as soon as the budget cannot be spent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) worst – every leaf may be examined after enough rounds
 *   Space: O(d) for the recursion stack and path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being visited is YELLOW (comparing).
 *   - Nodes on the current path are PINK (highlight).
 *   - Pruned or finished branches are GREY (visited).
 *   - A matching leaf turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Round k examines exactly the leaves with k deviations, each once.
 *   - Finds any leaf whose discrepancy is at most the final round.
 *   - The preferred branch is always the left child in this demo.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeData {
    nodes: VisualEntity[];
    edges: VisualEdge[];
    values: Map<number, number>;
}

function buildTree(depth: number): TreeData {
    const count = 2 ** (depth + 1) - 1;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const values = new Map<number, number>();
    for (let id = 0; id < count; id += 1) {
        const d = Math.floor(Math.log2(id + 1));
        nodes.push({
            id: `node-${id}`,
            type: "node",
            label: d === depth ? String(values.size + 1) : String(id),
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
        if (d === depth) values.set(id, values.size + 1);
        if (id !== 0) {
            const p = Math.floor((id - 1) / 2);
            edges.push({
                id: `edge-${p}-${id}`,
                sourceId: `node-${p}`,
                targetId: `node-${id}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    return { nodes, edges, values };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { target?: number; depth?: number } | null) ?? {};
    const depth = Math.min(Math.max(2, Math.floor(task.depth ?? 3)), 4);
    const target = typeof task.target === "number" ? task.target : 6;

    const tree = buildTree(depth);
    const { nodes, edges, values } = tree;
    const leafCount = 2 ** depth;
    const states = new Map<number, EntityState>();
    const path: number[] = [];

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = Number(node.value);
            node.state = states.get(id) ?? "idle";
        }
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
    };

    yield snap(
        `LDS on a depth-${depth} binary tree, target leaf value ${target}; the left child is preferred.`,
        0,
        { round: 0, leavesExamined: 0 },
    );
    step += 1;

    let leavesExamined = 0;
    let found = false;

    function* dfs(
        id: number,
        remaining: number,
        used: number,
    ): Generator<VisualFrame, boolean, unknown> {
        const d = Math.floor(Math.log2(id + 1));
        if (remaining > depth - d) return false;

        path.push(id);
        for (const ancestor of path) states.set(ancestor, "highlight");
        states.set(id, "comparing");
        yield snap(
            `Round ${used + remaining}: visiting node ${id} at depth ${d} with ${remaining} deviation(s) left.`,
            2,
            { round: used + remaining, node: id, depth: d, remaining },
        );
        step += 1;

        if (d === depth) {
            const value = values.get(id) as number;
            leavesExamined += 1;
            const match = remaining === 0 && value === target;
            states.set(id, match ? "sorted" : "visited");
            path.pop();
            yield snap(
                match
                    ? `Leaf ${value} matches target ${target} with discrepancy ${used}.`
                    : `Leaf ${value} does not match target ${target} (discrepancy ${used}).`,
                3,
                { round: used + remaining, leaf: value, discrepancy: used, leavesExamined },
            );
            step += 1;
            return match;
        }

        const left = 2 * id + 1;
        const right = 2 * id + 2;
        if (yield* dfs(left, remaining, used)) {
            return true;
        }
        if (remaining > 0 && (yield* dfs(right, remaining - 1, used + 1))) {
            return true;
        }

        states.set(id, "visited");
        path.pop();
        return false;
    }

    for (let k = 0; k <= depth && !found; k += 1) {
        yield snap(
            `Round ${k}: accept only leaves reached with exactly ${k} deviation(s) from the heuristic path.`,
            1,
            { round: k, leavesExamined },
        );
        step += 1;
        found = yield* dfs(0, k, 0);
    }

    yield snap(
        found
            ? `Target ${target} reached; LDS stops early after ${leavesExamined} leaf/leaves.`
            : `Target ${target} is not in the tree; ${leavesExamined} of ${leafCount} leaves examined.`,
        4,
        { round: depth, leavesExamined, found },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a heuristic usually points the right way, the best solution is likely the path that disagrees with it only a few times. LDS searches the decision tree in order of disagreement count, so promising low-discrepancy regions are covered before the search degenerates into a blind sweep.",
        invariants: [
            "Round k visits only leaves whose path takes exactly k non-preferred branches.",
            "Every leaf is visited at most once across all rounds.",
            "Branches that cannot spend their remaining budget before reaching a leaf are pruned.",
        ],
        correctness:
            "A leaf with discrepancy j lies on a path with exactly j non-preferred choices, so it is enumerated in round j. Rounds run in increasing order, hence a target at discrepancy j is found no later than round j. If it is absent, every round up to the tree depth enumerates all leaves exactly once and reports failure.",
        complexityRationale:
            "Round k explores the O(C(d,k)) leaves with k deviations plus their shared internal paths, so all rounds together are O(2^d) node visits in the worst case, the same as exhaustive search, but low-discrepancy solutions are found much earlier. The recursion stack and current path are O(d) space.",
        uses: [
            "Heuristic tree search where a good move ordering exists",
            "Planning and scheduling with a strong default policy",
            "Anytime search: the first rounds give quick candidate solutions",
        ],
        references: [
            "Harvey and Ginsberg, Limited Discrepancy Search, IJCAI 1995",
            "Korf, Depth-First Heuristic Search, Artificial Intelligence 2000",
        ],
        workedExample:
            "On a depth-3 tree whose leaves are 1..8 and target 6 (path right-left-right), round 0 tries leaf 1, round 1 tries the three one-deviation leaves, and round 2 reaches leaf 6 with two deviations before any three-deviation leaf is touched.",
    },
    id: "limited-discrepancy-search",
    name: "Limited Discrepancy Search",
    category: "searching",
    complexity: { time: "O(2^d) worst", space: "O(d)" },
    defaultInput: { target: 6, depth: 3 },
    visualType: "tree",
    run,
    pseudocode: [
        "build the binary decision tree; left child is the heuristic choice",
        "for discrepancy limit k = 0, 1, 2, ...:",
        "  depth-first visit with a budget of k deviations: the preferred child spends nothing, the other spends one; prune when the budget exceeds the depth left",
        "  examine a leaf: accept it only when the budget is spent and the value matches",
        "done: return the matching leaf or report absence",
    ],
};

export default module;
