/**
 * greedy-best-first-search.ts – Greedy Best-First Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chases the goal using only a heuristic h that estimates distance to go. It
 * keeps a frontier ordered by h and always expands the node that *looks*
 * closest, ignoring the path cost paid so far. That makes it fast and often
 * lucky, but it can be lured down a dead end and it does not guarantee the
 * cheapest – or even a particularly short – path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^m) worst – the heuristic can mislead it across the graph
 *   Space: O(b^m) – visited set plus frontier in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being expanded is YELLOW (comparing).
 *   - Visited nodes stay PINK (highlight); labels show each h value.
 *   - The goal turns GREEN (sorted) when first expanded.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete and suboptimal in general – speed trades against guarantees.
 *   - A* is literally this idea plus the path cost: f = g + h.
 *   - Perfect contrast with uniform-cost search, which ignores h instead.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NODES = ["A", "B", "C", "D", "G"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "G"],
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

function neighbors(id: string): string[] {
    return EDGES.filter(([from]) => from === id).map(([, to]) => to);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: string; goal?: string } | null) ?? {};
    const start = typeof task.start === "string" && NODES.includes(task.start) ? task.start : "A";
    const goal = typeof task.goal === "string" && NODES.includes(task.goal) ? task.goal : "G";
    let step = 0;
    let expansions = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(),
        edges: [],
        description: `Greedy best-first from ${start} to ${goal}; expanding lowest h.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { expansions, start, goal },
    };
    step += 1;
    const visited = new Set<string>();
    let frontier = [start];
    let found = false;
    while (frontier.length > 0 && step < 13) {
        frontier.sort((x, y) => (H[x] as number) - (H[y] as number));
        const current = frontier.shift() as string;
        if (visited.has(current)) continue;
        visited.add(current);
        expansions += 1;
        const states = new Map<string, EntityState>([[current, "comparing"]]);
        for (const v of visited) {
            if (v !== current) states.set(v, "highlight");
        }
        if (current === goal) {
            found = true;
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[goal, "sorted"]])),
                edges: [],
                description: `Reached goal ${goal} after ${expansions} expansions.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { expansions, start, goal },
            };
            step += 1;
            break;
        }
        yield {
            stepNumber: step,
            entities: makeNodes(states),
            edges: [],
            description: `Expanding ${current} (h=${H[current]}); frontier adds ${neighbors(current).join(", ") || "none"}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { expansions, start, goal, current },
        };
        step += 1;
        for (const nb of neighbors(current)) {
            if (!visited.has(nb)) frontier.push(nb);
        }
        yield {
            stepNumber: step,
            entities: makeNodes(new Map(frontier.map((v) => [v, "highlight" as EntityState]))),
            edges: [],
            description: `Frontier re-sorted by h: ${[...frontier].sort((x, y) => (H[x] as number) - (H[y] as number)).join(", ") || "empty"}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { expansions, start, goal, frontier: [...frontier].join(",") },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: makeNodes(),
        edges: [],
        description: found
            ? `Done: goal ${goal} reached after ${expansions} expansions.`
            : `Done: goal ${goal} is unreachable after ${expansions} expansions.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { expansions, start, goal, found },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Greedy best-first search orders its frontier only by a heuristic estimate of distance to the goal. It always expands the node that looks closest, ignoring the cost already paid, so it is fast but can be led astray.",
        invariants: [
            "The frontier is ordered by heuristic value h.",
            "Each expanded node is the current minimum-h node.",
        ],
        correctness:
            "Greedy best first is not optimal and not complete in general: it may follow a misleading heuristic into a dead end. It does guarantee expanding the locally best-looking node at each step.",
        complexityRationale:
            "In the worst case it may explore most of the graph, O(b^m) time where b is branching and m is maximum depth. The frontier and visited set use O(b^m) space.",
        uses: [
            "Route planning when a good heuristic is known",
            "Game AI pathfinding under time limits",
            "Baseline for comparing with A star",
        ],
        references: [
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 3",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths, IEEE Transactions on Systems Science and Cybernetics, 1968",
        ],
        workedExample:
            "From A with goal G, if node B has a lower heuristic than node C, expand B first even if the path to B is longer; if B is a dead end, the search backtracks to C only after wasted work.",
    },
    id: "greedy-best-first-search",
    name: "Greedy Best-First Search",
    category: "searching",
    complexity: { time: "O(b^m)", space: "O(b^m)" },
    defaultInput: { start: "A", goal: "G" },
    visualType: "graph",
    run,
    pseudocode: [
        "start with frontier ← {start} ordered by heuristic h",
        "while frontier is nonempty: pop the node with smallest h",
        "if popped node = goal: report it as the found goal",
        "else expand it, push unvisited neighbors, and re-sort by h",
        "done: report the goal or that it was never reached",
    ],
};

export default module;
