/**
 * branch-and-bound-search.ts – Branch and Bound Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the cheapest start-to-goal path by depth-first branching with an
 * optimistic bound. It keeps the cost of the best complete solution found so
 * far; any partial path whose cost already meets or beats that bound is
 * pruned, because extending it can only get worse. Each new best solution
 * tightens the bound, so pruning accelerates as the search proceeds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) worst – a weak early bound prunes almost nothing
 *   Space: O(d) – only the explicit depth-first stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Branching nodes are YELLOW (comparing).
 *   - Pruned nodes flash RED (swapped) with the violated bound.
 *   - New best paths flash PINK; the optimum ends GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal and complete for non-negative costs; bound starts at infinity.
 *   - The bound-tightening race is the lesson: good solutions prune hard.
 *   - Same idea powers integer-programming and combinatorial optimizers.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NODES = ["A", "B", "C", "D", "G"];
const EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["A", "C", 4],
    ["B", "D", 2],
    ["C", "D", 1],
    ["D", "G", 3],
];

function makeNodes(states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return NODES.map((id, i) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: id,
        value: i,
        state: states.get(id) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { name: id },
    }));
}

function neighbors(id: string): Array<[string, number]> {
    return EDGES.filter(([from]) => from === id).map(
        ([, to, cost]) => [to, cost] as [string, number],
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: string; goal?: string } | null) ?? {};
    const start = typeof task.start === "string" && NODES.includes(task.start) ? task.start : "A";
    const goal = typeof task.goal === "string" && NODES.includes(task.goal) ? task.goal : "G";
    let step = 0;
    let pruned = 0;
    let bound = Number.POSITIVE_INFINITY;
    let bestPath: string[] = [];

    yield {
        stepNumber: step,
        entities: makeNodes(new Map([[start, "comparing"]])),
        edges: [],
        description: `Branch and bound from ${start} to ${goal}; bound starts at ∞.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { bound: "inf", start, goal },
    };
    step += 1;
    const stack: Array<[string, number, string[]]> = [[start, 0, [start]]];
    while (stack.length > 0 && step < 12) {
        const [current, cost, path] = stack.pop() as [string, number, string[]];
        yield {
            stepNumber: step,
            entities: makeNodes(new Map([[current, "comparing"]])),
            edges: [],
            description: `Popped ${path.join("→")} with cost ${cost}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: {
                bound: bound === Number.POSITIVE_INFINITY ? "inf" : bound,
                pruned,
                start,
                goal,
            },
        };
        step += 1;
        if (cost >= bound) {
            pruned += 1;
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[current, "swapped"]])),
                edges: [],
                description: `Pruning ${current}: partial cost ${cost} ≥ bound ${bound}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { bound, pruned, start, goal },
            };
            step += 1;
            continue;
        }
        if (current === goal) {
            bound = cost;
            bestPath = path;
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[goal, "highlight"]])),
                edges: [],
                description: `New best path ${path.join("→")} with cost ${cost}. Bound drops to ${bound}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { bound, pruned, start, goal },
            };
            step += 1;
            continue;
        }
        yield {
            stepNumber: step,
            entities: makeNodes(new Map([[current, "comparing"]])),
            edges: [],
            description: `Branching from ${current} (cost ${cost}, bound ${bound === Number.POSITIVE_INFINITY ? "∞" : bound}).`,
            codeLineNumber: 3,
            layout: "graph",
            meta: {
                bound: bound === Number.POSITIVE_INFINITY ? "inf" : bound,
                pruned,
                start,
                goal,
            },
        };
        step += 1;
        const nbs = neighbors(current);
        for (let i = nbs.length - 1; i >= 0; i -= 1) {
            const [nb, c] = nbs[i] as [string, number];
            if (!path.includes(nb)) stack.push([nb, cost + c, [...path, nb]]);
        }
    }
    yield {
        stepNumber: step,
        entities: makeNodes(new Map(bestPath.map((n) => [n, "sorted"] as [string, EntityState]))),
        edges: [],
        description:
            bestPath.length > 0
                ? `Optimal path ${bestPath.join("→")} costs ${bound}; pruned ${pruned} branch(es).`
                : `Goal ${goal} is unreachable; pruned ${pruned} branch(es) with no solution.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { bound: bound === Number.POSITIVE_INFINITY ? "inf" : bound, pruned, start, goal },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Branch and bound explores paths depth first but tracks the cheapest complete solution found so far. Any partial path whose cost already reaches that bound is pruned, because extending it cannot improve the answer.",
        invariants: [
            "The best bound equals the cost of the cheapest goal path seen so far.",
            "Every expanded partial path has cost below the current bound.",
        ],
        correctness:
            "Pruning is safe because path costs are nondecreasing, so a partial path at or above the best bound cannot lead to a cheaper solution. Exhausting all unpruned paths therefore leaves the optimal path as the best found.",
        complexityRationale:
            "Without effective pruning the search visits O(b^d) paths of depth d; a tight bound cuts large subtrees in practice. The depth-first stack uses O(d) space.",
        uses: [
            "Traveling-salesman and combinatorial optimization",
            "Knapsack and scheduling solvers",
            "Any search where a lower bound is cheap to compute",
        ],
        references: [
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 3",
            "Lawler and Wood, Branch-and-Bound Methods: A Survey, Operations Research, 1966",
        ],
        workedExample:
            "From A toward G, suppose a complete path costs 9; a partial path A-B already at cost 9 is pruned because adding edges cannot beat 9. A cheaper path A-D-G with cost 7 then becomes the bound.",
    },
    id: "branch-and-bound-search",
    name: "Branch and Bound Search",
    category: "searching",
    complexity: { time: "O(b^d) worst", space: "O(d)" },
    defaultInput: { start: "A", goal: "G" },
    visualType: "graph",
    run,
    pseudocode: [
        "start with bound ← ∞ and an empty best path",
        "pop a partial path with cost from the depth-first stack",
        "if node = goal: bound ← cost and record the new best path",
        "else branch to each unvisited neighbor with cost+edge; prune branches at or above the bound",
        "done: return best path and bound or report goal unreachable",
    ],
};

export default module;
