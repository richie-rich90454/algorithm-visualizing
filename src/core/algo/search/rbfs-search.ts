/**
 * rbfs-search.ts – Recursive Best-First Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Recursive best-first search is A* in linear space. It recurses down the
 * most promising child while remembering each sibling's f-value as the
 * backtrack limit for that subtree. When every child of the current node
 * exceeds the limit, the recursion unwinds – forgetting the subtree except
 * for its best f-value – and the parent tries the next-best alternative.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) – forgotten subtrees get re-expanded after backtracking
 *   Space: O(d) – only the current path plus sibling limits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The child recursed into is YELLOW (comparing), its parent PINK.
 *   - Backtracked nodes flash PINK (highlight) with the blown limit.
 *   - The goal turns GREEN (sorted) with its optimal cost and path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal and complete with an admissible heuristic, like A* and IDA*.
 *   - The limit-inheritance rule is the whole lesson: min(limit, sibling f).
 *   - Harder to trace than IDA*, but it never repeats whole rounds.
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
const H: Record<string, number> = { A: 5, B: 3, C: 4, D: 2, G: 0 };

function makeNodes(states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return NODES.map((id, i) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: `${id}(h=${H[id]})`,
        value: i,
        state: states.get(id) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { name: id, heuristic: H[id] },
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
    let calls = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(new Map([[start, "comparing"]])),
        edges: [],
        description: `RBFS from ${start} to ${goal} with limit ∞.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { calls, start, goal },
    };
    step += 1;
    type Frame = {
        node: string;
        g: number;
        limit: number;
        childIdx: number;
        kids: Array<[string, number]>;
    };
    const stack: Frame[] = [
        { node: start, g: 0, limit: Number.POSITIVE_INFINITY, childIdx: 0, kids: neighbors(start) },
    ];
    const path = [start];
    let solutionCost = -1;
    while (stack.length > 0 && step < 13) {
        const top = stack[stack.length - 1] as Frame;
        calls += 1;
        if (top.node === goal) {
            solutionCost = top.g;
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[goal, "sorted"]])),
                edges: [],
                description: `Goal ${goal} reached with cost ${top.g}. Path: ${path.join("→")}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { calls, start, goal, cost: top.g },
            };
            step += 1;
            break;
        }
        if (top.childIdx >= top.kids.length) {
            stack.pop();
            path.pop();
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[top.node, "highlight"]])),
                edges: [],
                description: `Backtracking from ${top.node} past limit ${top.limit === Number.POSITIVE_INFINITY ? "∞" : top.limit}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { calls, start, goal },
            };
            step += 1;
            continue;
        }
        const [nb, cost] = top.kids[top.childIdx] as [string, number];
        top.childIdx += 1;
        const f = top.g + cost + (H[nb] as number);
        const alt =
            top.childIdx < top.kids.length
                ? top.g +
                  (top.kids[top.childIdx] as [string, number])[1] +
                  (H[(top.kids[top.childIdx] as [string, number])[0]] as number)
                : top.limit;
        const childLimit = Math.min(top.limit, alt);
        yield {
            stepNumber: step,
            entities: makeNodes(
                new Map([
                    [nb, "comparing"],
                    [top.node, "highlight"],
                ] as Array<[string, EntityState]>),
            ),
            edges: [],
            description: `Recursing into ${nb} (f=${f}) with limit ${childLimit === Number.POSITIVE_INFINITY ? "∞" : childLimit}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { calls, start, goal },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeNodes(new Map([[nb, "visited"]])),
            edges: [],
            description: `Child ${nb} limit capped at ${childLimit === Number.POSITIVE_INFINITY ? "∞" : childLimit}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { calls, start, goal, childLimit },
        };
        step += 1;
        if (f > top.limit) continue;
        stack.push({
            node: nb,
            g: top.g + cost,
            limit: childLimit,
            childIdx: 0,
            kids: neighbors(nb),
        });
        path.push(nb);
    }
    const capped = stack.length > 0;
    yield {
        stepNumber: step,
        entities: makeNodes(),
        edges: [],
        description:
            solutionCost >= 0
                ? `Done: optimal cost ${solutionCost} for ${goal}.`
                : capped
                  ? `Search budget exhausted after ${calls} recursive call(s) – the result is undecided.`
                  : `Done: goal ${goal} is unreachable after ${calls} recursive call(s).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { calls, start, goal, undecided: capped && solutionCost < 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Recursive best-first search is A star in linear space. It follows the most promising child but remembers each sibling's f-value as a backup limit; when all children exceed the limit it unwinds, keeping only the best f for the forgotten subtree.",
        invariants: [
            "Each stack frame stores the f-value of the best forgotten alternative.",
            "The current path never exceeds its inherited f-limit.",
        ],
        correctness:
            "With an admissible heuristic, backing up the minimum exceeded f-value preserves the information needed to resume the best path later, so RBFS finds an optimal goal when memory is sufficient.",
        complexityRationale:
            "Forgotten subtrees are re-expanded, so time can be O(b^d) despite good heuristics. Only the recursion path and sibling limits are stored, O(d) space.",
        uses: [
            "Optimal search with limited memory",
            "Puzzle solving where A star exhausts memory",
            "Teaching memory-bounded search trade-offs",
        ],
        references: [
            "Korf, Real-Time Heuristic Search and the Pathfinding Search Problem, AI Magazine, 1990",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 3",
        ],
        workedExample:
            "From A, explore child B with f=4 while sibling C has f=6 backed up; if B's subtree grows past 6, unwind and explore C, regenerating B's best path later if C fails.",
    },
    id: "rbfs-search",
    name: "RBFS Search",
    category: "searching",
    complexity: { time: "O(b^d)", space: "O(d)" },
    defaultInput: { start: "A", goal: "G" },
    visualType: "graph",
    run,
    pseudocode: [
        "start with limit ← ∞ at the start node and path ← [start]",
        "recurse into the child with smallest f = g+cost+h",
        "cap each child limit at min(parent limit, best sibling f); backtrack when none fits",
        "if the popped node = goal: report its cost and path",
        "done: report the optimum or that the goal is unreachable",
    ],
};

export default module;
