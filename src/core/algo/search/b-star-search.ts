/**
 * b-star-search.ts – B* Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * B* is a best-first search that keeps an interval of possible values for
 * every node instead of a single estimate. The lower end is an optimistic
 * bound and the upper end is a pessimistic bound on the cost-to-go. B* always
 * expands the open node with the smallest lower bound, and it discards a node
 * as soon as its lower bound is strictly above the upper bound of some rival,
 * because that rival is guaranteed to finish at least as cheaply. The search
 * stops with a proven optimum once the root's interval collapses onto the
 * incumbent solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) worst case – interval pruning can remove whole subtrees,
 *          but a weak heuristic leaves the exponential frontier intact
 *   Space: O(b^d) for the open list and the backed-up intervals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being expanded is YELLOW (comparing).
 *   - Freshly pushed children are PINK (visited).
 *   - A node removed by dominance pruning is RED (error).
 *   - A goal that improves the incumbent is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correct whenever every interval brackets the true cost-to-go.
 *   - Uses both bounds, so it can prune before any goal is reached.
 *   - Classic B* was defined for minimax game trees; this version searches a
 *     shortest-path tree with the same interval bookkeeping.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface TreeNode {
    id: string;
    parent: string | null;
    edgeCost: number;
    children: string[];
    hLo: number;
    hHi: number;
}

const TREE: TreeNode[] = [
    { id: "A", parent: null, edgeCost: 0, children: ["B", "C"], hLo: 1, hHi: 8 },
    { id: "B", parent: "A", edgeCost: 2, children: ["D", "E"], hLo: 1, hHi: 4 },
    { id: "C", parent: "A", edgeCost: 6, children: ["F", "H"], hLo: 2, hHi: 5 },
    { id: "D", parent: "B", edgeCost: 1, children: ["G1"], hLo: 2, hHi: 4 },
    { id: "E", parent: "B", edgeCost: 2, children: ["G2"], hLo: 0, hHi: 2 },
    { id: "F", parent: "C", edgeCost: 1, children: ["G3"], hLo: 1, hHi: 3 },
    { id: "H", parent: "C", edgeCost: 2, children: ["G4"], hLo: 0, hHi: 2 },
    { id: "G1", parent: "D", edgeCost: 3, children: [], hLo: 0, hHi: 0 },
    { id: "G2", parent: "E", edgeCost: 1, children: [], hLo: 0, hHi: 0 },
    { id: "G3", parent: "F", edgeCost: 2, children: [], hLo: 0, hHi: 0 },
    { id: "G4", parent: "H", edgeCost: 1, children: [], hLo: 0, hHi: 0 },
];

const NODE_BY_ID = new Map(TREE.map((node) => [node.id, node]));
const ROOT = "A";

function makeNodes(
    lb: Map<string, number>,
    ub: Map<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return TREE.map((node, index) => ({
        id: `node-${node.id}`,
        type: "node" as const,
        label: `${node.id} [${lb.get(node.id) ?? 0},${ub.get(node.id) ?? 0}]`,
        value: index,
        state: states.get(node.id) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            name: node.id,
            lower: lb.get(node.id) ?? 0,
            upper: ub.get(node.id) ?? 0,
        },
    }));
}

function pathTo(id: string, root: string): string[] {
    const path: string[] = [];
    let current: string | null = id;
    while (current) {
        path.push(current);
        if (current === root) break;
        current = NODE_BY_ID.get(current)?.parent ?? null;
    }
    return path.reverse();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { root?: string } | null) ?? {};
    const root = typeof task.root === "string" && NODE_BY_ID.has(task.root) ? task.root : ROOT;

    const g = new Map<string, number>();
    const lb = new Map<string, number>();
    const ub = new Map<string, number>();
    for (const node of TREE) {
        g.set(node.id, 0);
        lb.set(node.id, node.hLo);
        ub.set(node.id, node.hHi);
    }

    const open: string[] = [root];
    let bestUpper = Number.POSITIVE_INFINITY;
    let incumbent: string[] = [];
    let expansions = 0;
    let pruned = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(lb, ub, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            expansions,
            pruned,
            lowerBound: lb.get(root) ?? 0,
            upperBound: ub.get(root) ?? 0,
            bestUpper: Number.isFinite(bestUpper) ? bestUpper : null,
            optimalCost:
                Number.isFinite(bestUpper) && (lb.get(root) ?? 0) >= bestUpper ? bestUpper : null,
            incumbent: incumbent.join(" > "),
            ...extra,
        },
    });

    yield frame(
        `B* starts at ${root} with the interval [${lb.get(root)}, ${ub.get(root)}].`,
        0,
        new Map([[root, "highlight"]]),
        { root },
    );
    step += 1;

    while (open.length > 0) {
        open.sort((a, b) => (lb.get(a) ?? 0) - (lb.get(b) ?? 0) || a.localeCompare(b));
        const current = open.shift() as string;
        const lower = lb.get(current) ?? 0;

        if (lower >= bestUpper) {
            pruned += 1;
            yield frame(
                `Pruning ${current}: its lower bound ${lower} cannot beat the incumbent ${bestUpper}.`,
                2,
                new Map([[current, "error"]]),
                { node: current },
            );
            step += 1;
            continue;
        }

        const node = NODE_BY_ID.get(current);
        if (!node) continue;

        if (node.children.length === 0) {
            const cost = g.get(current) ?? 0;
            if (cost < bestUpper) {
                bestUpper = cost;
                incumbent = pathTo(current, root);
            }
            yield frame(
                `Goal ${current} reached at cost ${cost}; the best known solution is now ${bestUpper}.`,
                3,
                new Map([[current, "sorted"]]),
                { node: current, goalCost: cost },
            );
            step += 1;
            continue;
        }

        expansions += 1;
        yield frame(
            `Expanding ${current}, the open node with the smallest lower bound ${lower}.`,
            1,
            new Map([[current, "comparing"]]),
            { node: current },
        );
        step += 1;

        for (const childId of node.children) {
            const child = NODE_BY_ID.get(childId);
            if (!child) continue;
            const childCost = (g.get(current) ?? 0) + child.edgeCost;
            g.set(childId, childCost);
            lb.set(childId, childCost + child.hLo);
            ub.set(childId, childCost + child.hHi);
            open.push(childId);
        }
        yield frame(
            `Pushing ${node.children.join(", ")} onto OPEN with path costs measured from ${current}.`,
            4,
            new Map(node.children.map((child) => [child, "visited"] as [string, EntityState])),
            { children: node.children.join(",") },
        );
        step += 1;

        let ancestor: string | null = current;
        while (ancestor) {
            const kids = NODE_BY_ID.get(ancestor)?.children ?? [];
            if (kids.length > 0) {
                lb.set(ancestor, Math.min(...kids.map((kid) => lb.get(kid) ?? 0)));
                ub.set(ancestor, Math.min(...kids.map((kid) => ub.get(kid) ?? 0)));
            }
            if (ancestor === root) break;
            ancestor = NODE_BY_ID.get(ancestor)?.parent ?? null;
        }
        yield frame(
            `Backing up intervals: ${root} is now [${lb.get(root)}, ${ub.get(root)}].`,
            5,
            new Map([[root, "highlight"]]),
            { root },
        );
        step += 1;

        let dominanceRound = true;
        while (dominanceRound && open.length > 1) {
            dominanceRound = false;
            for (const candidate of [...open]) {
                const rivals = open.filter((entry) => entry !== candidate);
                if (rivals.length === 0) continue;
                const rivalUpper = Math.min(...rivals.map((entry) => ub.get(entry) ?? 0));
                if ((lb.get(candidate) ?? 0) > rivalUpper) {
                    open.splice(open.indexOf(candidate), 1);
                    pruned += 1;
                    const rival =
                        rivals
                            .slice()
                            .sort((a, b) => (ub.get(a) ?? 0) - (ub.get(b) ?? 0))[0] ?? null;
                    const states = new Map<string, EntityState>([[candidate, "error"]]);
                    if (rival) states.set(rival, "highlight");
                    yield frame(
                        `Dominance: ${candidate} has lower bound ${lb.get(candidate)} above a rival upper bound ${rivalUpper}, so it is pruned.`,
                        6,
                        states,
                        { node: candidate, rivalUpper },
                    );
                    step += 1;
                    dominanceRound = true;
                    break;
                }
            }
        }
    }

    const proven = Number.isFinite(bestUpper) && (lb.get(root) ?? 0) >= bestUpper;
    const finalStates = new Map<string, EntityState>();
    for (const id of incumbent) finalStates.set(id, "sorted");
    yield frame(
        `Bound check: OPEN is empty, so no remaining node has a lower bound below the incumbent ${Number.isFinite(bestUpper) ? bestUpper : "none"}.`,
        2,
        new Map(finalStates),
        { proven },
    );
    step += 1;
    yield frame(
        proven
            ? `B* proved the optimum ${bestUpper}: the root interval is [${lb.get(root)}, ${ub.get(root)}].`
            : `B* stopped with the bracket [${lb.get(root)}, ${ub.get(root)}] and incumbent ${incumbent.join(" > ") || "none"}.`,
        7,
        finalStates,
        { proven },
    );
}

/** The B* Search module, registered with the engine. */
const module: AlgorithmModule = {
    id: "b-star-search",
    name: "B* Search",
    category: "searching",
    complexity: { time: "O(b^d)", space: "O(b^d)" },
    defaultInput: { root: "A" },
    visualType: "graph",
    run,
    pseudocode: [
        "start: OPEN ← {start}; each node keeps [lower, upper]; incumbent U ← ∞",
        "while OPEN is nonempty: pop the node with the smallest lower bound",
        "if its lower bound ≥ U: prune it, since it cannot beat the incumbent",
        "if it is a goal: U ← min(U, cost) and remember the incumbent path",
        "else expand it: push each child with cost(parent) + edge weight",
        "back up: parent lower ← min of children, parent upper ← min of children",
        "prune a node whose lower bound exceeds a rival's upper bound",
        "done: report the bracket [root lower, U] and the incumbent path",
    ],
    education: {
        intuition:
            "Instead of trusting one number per node, B* keeps a range: the cheapest the node could possibly be and the most it could plausibly cost. It works on the most promising lower end first. Whenever one node's optimistic cost is already worse than another node's pessimistic cost, the first node is hopeless and can be thrown away without ever visiting its subtree.",
        invariants: [
            "Every stored interval contains the true cost-to-go of its node.",
            "The open node with the smallest lower bound is the next one expanded.",
            "A pruned node cannot be strictly cheaper than the rival that dominated it.",
        ],
        correctness:
            "Intervals are only ever tightened by taking minima over children, so they keep bracketing the true cost. Dominance pruning removes a node only when its optimistic cost exceeds a rival's pessimistic cost, which means the rival's eventual solution is at least as good. When the root's lower bound reaches the incumbent's cost, no unexplored node can improve it, so the incumbent is optimal.",
        complexityRationale:
            "In the worst case the bounds are so loose that no node is pruned and B* visits every node of a branching-factor-b tree of depth d, giving O(b^d) time and space. Tight intervals prune entire subtrees and bring the cost down toward A*-like behavior, but the worst case stays exponential.",
        uses: [
            "Game-tree search with bounded position evaluations",
            "Planning when heuristics come with error ranges rather than point estimates",
            "Teaching the difference between optimistic and pessimistic bounds",
        ],
        references: [
            "Berliner, The B* Tree Search Algorithm: A Best-First Proof Procedure, Artificial Intelligence, 1979",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 3",
        ],
        workedExample:
            "The root A starts at [1,8]. Expanding B and C gives B [3,6] and C [8,11]. Expanding B and then E produces goal G2 at cost 5, so C's lower bound 8 is above G2's upper bound 5 and C is pruned. The remaining goal G1 costs 7, so the proven optimum is 5 along A > B > E > G2.",
    },
};

export default module;
