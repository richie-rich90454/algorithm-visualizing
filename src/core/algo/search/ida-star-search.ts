/**
 * ida-star-search.ts – IDA* Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Iterative-deepening A* gets A*'s optimality with only linear memory. It
 * runs depth-first search bounded by an f-cost threshold (starting at h of
 * the start node), cutting off any path whose f = g + h exceeds it. When a
 * round ends without the goal, the threshold rises to the smallest cutoff
 * seen, and the search repeats – each round re-explores, but memory stays
 * proportional to the path depth.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) – rounds re-expand nodes, like iterative deepening
 *   Space: O(d) – only the current depth-first path plus the threshold
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes expanded inside the threshold are YELLOW (comparing).
 *   - Cutoff nodes over the threshold are PINK (highlight).
 *   - The goal turns GREEN (sorted) with its optimal cost and path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal and complete with an admissible heuristic, like A*.
 *   - The threshold schedule is the lesson: min-cutoff guarantees progress.
 *   - Re-expansion is the price paid for linear memory.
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
    let threshold = H[start] as number;

    yield {
        stepNumber: step,
        entities: makeNodes(new Map([[start, "comparing"]])),
        edges: [],
        description: `IDA* from ${start} to ${goal}; initial threshold f=${threshold}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { threshold, start, goal },
    };
    step += 1;
    let rounds = 0;
    let unreachable = false;
    for (let round = 0; round < 3 && step < 12; round += 1) {
        rounds = round + 1;
        let nextThreshold = Number.POSITIVE_INFINITY;
        const stack: Array<[string, number, string[]]> = [[start, 0, []]];
        while (stack.length > 0 && step < 12) {
            const [current, g, path] = stack.pop() as [string, number, string[]];
            const f = g + (H[current] as number);
            if (f > threshold) {
                nextThreshold = Math.min(nextThreshold, f);
                yield {
                    stepNumber: step,
                    entities: makeNodes(new Map([[current, "highlight"]])),
                    edges: [],
                    description: `Cut off ${current} (f=${f} > threshold ${threshold}).`,
                    codeLineNumber: 3,
                    layout: "graph",
                    meta: { threshold, start, goal },
                };
                step += 1;
                continue;
            }
            const nextPath = [...path, current];
            if (current === goal) {
                yield {
                    stepNumber: step,
                    entities: makeNodes(new Map([[goal, "sorted"]])),
                    edges: [],
                    description: `Goal ${goal} reached with cost ${g} at threshold ${threshold}. Path: ${nextPath.join("→")}.`,
                    codeLineNumber: 2,
                    layout: "graph",
                    meta: { threshold, start, goal, cost: g, path: nextPath },
                };
                return;
            }
            yield {
                stepNumber: step,
                entities: makeNodes(new Map([[current, "comparing"]])),
                edges: [],
                description: `Expanding ${current} (g=${g}, f=${f}) within threshold ${threshold}.`,
                codeLineNumber: 1,
                layout: "graph",
                meta: { threshold, start, goal },
            };
            step += 1;
            const nbs = neighbors(current);
            for (let i = nbs.length - 1; i >= 0; i -= 1) {
                const [nb, cost] = nbs[i] as [string, number];
                stack.push([nb, g + cost, nextPath]);
            }
        }
        if (nextThreshold === Number.POSITIVE_INFINITY) {
            if (stack.length === 0) unreachable = true;
            break;
        }
        if (stack.length > 0) {
            // The frame budget cut this round short, so the threshold schedule can no longer be trusted.
            break;
        }
        threshold = nextThreshold;
        yield {
            stepNumber: step,
            entities: makeNodes(),
            edges: [],
            description: `Raising threshold to ${threshold} for round ${round + 2}.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { threshold, start, goal },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: makeNodes(),
        edges: [],
        description: unreachable
            ? `No path from ${start} to ${goal} exists in the graph.`
            : `Undecided: the search stopped after ${rounds} threshold round(s) at threshold ${threshold}.`,
        codeLineNumber: 2,
        layout: "graph",
        meta: { threshold, start, goal },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "IDA star runs depth-first search with an f-cost threshold, starting at the heuristic estimate of the start node. Paths whose f exceeds the cutoff are cut off; when a round ends without the goal, the threshold rises to the smallest cutoff seen.",
        invariants: [
            "Every path explored so far has f-cost at most the current threshold.",
            "The threshold strictly increases between iterations.",
        ],
        correctness:
            "If the heuristic is admissible, the first goal found at a given threshold is optimal, and escalating thresholds ensures all cheaper paths are explored first. Re-exploration is wasteful but preserves optimality.",
        complexityRationale:
            "Each iteration can expand O(b^d) nodes and repeated iterations re-expand them, so O(b^d) total in practice. Only the current path and threshold are kept, O(d) space.",
        uses: [
            "Puzzle solving with tight memory",
            "Optimal search when A star would run out of space",
            "Robotics planning on small state spaces",
        ],
        references: [
            "Korf, Iterative-Deepening A*: A Simple and Efficient Optimal Search Algorithm, University of California Irvine, 1985",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 3",
        ],
        workedExample:
            "From A with h(A)=2, the first cutoff is 2; paths with f above 2 are cut and the next cutoff becomes the smallest cut value, say 4. The second iteration explores those paths and reaches G with optimal cost.",
    },
    id: "ida-star-search",
    name: "IDA* Search",
    category: "searching",
    complexity: { time: "O(b^d)", space: "O(d)" },
    defaultInput: { start: "A", goal: "G" },
    visualType: "graph",
    run,
    pseudocode: [
        "start with threshold ← h(start) over the weighted graph",
        "run depth-first search cutting paths with f = g+h > threshold",
        "if goal pops within threshold: return its cost and path; done if unreachable",
        "track nextThreshold ← smallest f that exceeded the threshold",
        "raise threshold ← nextThreshold and repeat the round",
    ],
};

export default module;
