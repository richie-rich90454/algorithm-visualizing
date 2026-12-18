/**
 * beam-search.ts – Beam Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Searches level by level like breadth-first search, but keeps only the top
 * w candidates (the beam width) by heuristic at each level and prunes the
 * rest. A wide beam behaves like best-first search; a beam of width 1 is
 * pure hill climbing. Pruning keeps memory tiny but can discard the branch
 * that actually leads to the goal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(w·b·d) – w survivors times branching factor times depth
 *   Space: O(w) – only the current beam plus its candidates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Fresh candidates are YELLOW (comparing).
 *   - Survivors kept for the next level are PINK (highlight).
 *   - The goal turns GREEN (sorted) when it survives the beam.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete and suboptimal – pruning is a gamble, width tunes the odds.
 *   - The workhorse behind machine-translation decoders with wide beams.
 *   - Compare with greedy best-first: both chase h, only the beam is capped.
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
    const task = (input as { start?: string; goal?: string; width?: number } | null) ?? {};
    const start = typeof task.start === "string" && NODES.includes(task.start) ? task.start : "A";
    const goal = typeof task.goal === "string" && NODES.includes(task.goal) ? task.goal : "G";
    const width = typeof task.width === "number" && task.width >= 1 ? Math.floor(task.width) : 2;
    let step = 0;
    let level = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(new Map([[start, "comparing"]])),
        edges: [],
        description: `Beam search (width ${width}) from ${start} to ${goal}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { level, start, goal, width },
    };
    step += 1;
    let beam = [start];
    const seen = new Set<string>([start]);
    if (start === goal) {
        yield {
            stepNumber: step,
            entities: makeNodes(new Map([[goal, "sorted"]])),
            edges: [],
            description: `Goal ${goal} is the start node.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { level, start, goal, width },
        };
        return;
    }
    while (beam.length > 0 && step < 13) {
        const candidates = [
            ...new Set(beam.flatMap((n) => neighbors(n)).filter((n) => !seen.has(n))),
        ];
        if (candidates.length > 0) {
            const candStates = new Map<string, EntityState>(
                candidates.map((n) => [n, "comparing"] as [string, EntityState]),
            );
            yield {
                stepNumber: step,
                entities: makeNodes(candStates),
                edges: [],
                description: `Level ${level + 1} candidates: ${candidates.join(", ")}.`,
                codeLineNumber: 1,
                layout: "graph",
                meta: { level, start, goal, width },
            };
            step += 1;
        }
        candidates.sort((x, y) => (H[x] as number) - (H[y] as number));
        beam = candidates.slice(0, width);
        for (const n of beam) seen.add(n);
        level += 1;
        yield {
            stepNumber: step,
            entities: makeNodes(),
            edges: [],
            description: `Advancing to level ${level} with ${beam.length} survivor(s).`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { level, start, goal, width },
        };
        step += 1;
        const beamStates = new Map<string, EntityState>(
            beam.map((n) => [n, "highlight"] as [string, EntityState]),
        );
        if (beam.includes(goal)) {
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[goal, "sorted"]])),
                edges: [],
                description: `Goal ${goal} survived the beam at level ${level}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { level, start, goal, width },
            };
            return;
        }
        if (beam.length === 0) break;
        yield {
            stepNumber: step,
            entities: makeNodes(beamStates),
            edges: [],
            description: `Level ${level} beam keeps the best ${width}: ${beam.join(", ")}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { level, start, goal, width },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: makeNodes(),
        edges: [],
        description:
            beam.length > 0
                ? "Stopped after the step cap – result undecided."
                : `Goal ${goal} was pruned from the beam after ${level} level(s).`,
        codeLineNumber: 3,
        layout: "graph",
        meta: { level, start, goal, width },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Beam search explores level by level like breadth-first search but keeps only the w best candidates at each level, ranked by a heuristic. A wide beam approaches best-first search; a beam of width 1 is greedy hill climbing.",
        invariants: [
            "At every level the beam contains at most w nodes.",
            "Kept nodes are the highest-ranked candidates among all generated children.",
        ],
        correctness:
            "Beam search is an incomplete heuristic method: it is not guaranteed to find the optimal or even any goal, because pruning can discard the only viable path. Its guarantee is that it explores the locally most promising w nodes by the chosen score.",
        complexityRationale:
            "Each of d levels expands w nodes with branching factor b, so O(w * b * d) time. Only the beam and its children are stored, O(w) space.",
        uses: [
            "Machine translation and language generation decoding",
            "Speech recognition hypothesis pruning",
            "Real-time planning under tight memory",
        ],
        references: [
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 3",
            "Lowerre, The Harpy Speech Recognition System, Carnegie Mellon University, 1976",
        ],
        workedExample:
            "With beam width 2, expand start A into B and C; if B and C score best among level-one nodes, keep both and prune the rest. Repeat until the goal G is generated or the beam is exhausted.",
    },
    id: "beam-search",
    name: "Beam Search",
    category: "searching",
    complexity: { time: "O(w × b × d)", space: "O(w)" },
    defaultInput: { start: "A", goal: "G", width: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with beam ← {start} and width ← w as the survivor limit",
        "collect every unvisited neighbor of the beam as candidates",
        "sort candidates by heuristic h and keep only the best w",
        "if goal is among the survivors: return it as found; done: report that it was pruned away",
        "advance one level with the survivors as the new beam",
    ],
};

export default module;
