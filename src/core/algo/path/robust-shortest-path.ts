/**
 * robust-shortest-path.ts – Robust Shortest Path (Min-Max Regret)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chooses a route when edge weights are uncertain and each scenario (say rush
 * hour versus night) has its own weights. Rather than optimizing one scenario,
 * it minimizes the worst-case *regret*: for every candidate path it measures
 * how much worse that path is than the best possible path in each scenario,
 * takes the maximum over scenarios, and keeps the path with the smallest such
 * value. On a tiny graph all simple paths are enumerated, so the chosen route
 * is exactly the min-max-regret optimum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · P) – k scenarios times P simple paths (exponential worst case)
 *   Space: O(n + k·P) for the path list; the search itself is O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate path under evaluation is YELLOW (comparing).
 *   - The best path so far is CYAN (path).
 *   - Nodes outside both are IDLE.
 *   - The final frame keeps only the winning path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Minimizes worst-case regret instead of any single scenario's cost.
 *   - A compromise path can beat both scenario-optimal paths.
 *   - Exact only because the demo graph is small enough to enumerate.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

export type RobustEdge = [string, string, number, number];

interface Candidate {
    path: string[];
    costs: number[];
    regret: number;
}

interface Analysis {
    candidates: Candidate[];
    optimum: number[];
    best: Candidate;
}

function enumerate(
    nodes: string[],
    edges: RobustEdge[],
    start: string,
    target: string,
): Analysis | null {
    const adj = new Map<string, Array<{ to: string; weights: [number, number] }>>();
    for (const n of nodes) adj.set(n, []);
    for (const [u, v, w1, w2] of edges) {
        adj.get(u)?.push({ to: v, weights: [w1, w2] });
    }
    const raw: Array<{ path: string[]; costs: number[] }> = [];
    const MAX_PATHS = 100000;
    const dfs = (u: string, path: string[], costs: number[]): void => {
        if (raw.length >= MAX_PATHS) return;
        if (u === target) {
            raw.push({ path: [...path], costs: [...costs] });
            return;
        }
        for (const edge of adj.get(u) ?? []) {
            if (path.includes(edge.to)) continue;
            path.push(edge.to);
            dfs(
                edge.to,
                path,
                costs.map((c, i) => c + (edge.weights[i] ?? 0)),
            );
            path.pop();
        }
    };
    dfs(start, [start], [0, 0]);
    if (raw.length === 0) return null;

    const optimum = [0, 1].map((s) => Math.min(...raw.map((p) => p.costs[s] as number)));
    const candidates: Candidate[] = raw.map((p) => ({
        path: p.path,
        costs: p.costs,
        regret: Math.max(...p.costs.map((c, s) => c - (optimum[s] as number))),
    }));
    const best = [...candidates].sort(
        (a, b) => a.regret - b.regret || a.path.join("-").localeCompare(b.path.join("-")),
    )[0] as Candidate;
    return { candidates, optimum, best };
}

/** Pure min-max-regret shortest path, or null when no route exists. */
export function robustShortestPath(
    nodes: string[],
    edges: RobustEdge[],
    start: string,
    target: string,
): { path: string[]; costs: number[]; regret: number } | null {
    const analysis = enumerate(nodes, edges, start, target);
    if (!analysis) return null;
    return { path: analysis.best.path, costs: analysis.best.costs, regret: analysis.best.regret };
}

function pathNodes(path: string[]): Set<string> {
    return new Set(path);
}

function pathEdges(path: string[]): Set<string> {
    const set = new Set<string>();
    for (let i = 0; i + 1 < path.length; i += 1) set.add(`${path[i]}-${path[i + 1]}`);
    return set;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            nodes?: string[];
            edges?: RobustEdge[];
            start?: string;
            target?: string;
        } | null) ?? {};
    const edges: RobustEdge[] = task.edges ?? [
        ["A", "B", 1, 3],
        ["A", "C", 3, 1],
        ["B", "D", 1, 3],
        ["B", "C", 1, 1],
        ["C", "D", 3, 1],
    ];
    const nodes = task.nodes ?? [...new Set(edges.flatMap(([u, v]) => [u, v]))].sort();
    const start = task.start ?? "A";
    const target = task.target ?? "D";

    const baseNodes = makeGraphNodes(nodes);
    const baseEdges: VisualEdge[] = edges.map(([u, v, w1, w2]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `${w1}/${w2}`,
        state: "idle",
        directed: true,
    }));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        candidate: string[],
        best: string[],
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const candNodes = pathNodes(candidate);
        const bestNodes = pathNodes(best);
        const candEdges = pathEdges(candidate);
        const bestEdges = pathEdges(best);
        const nodeState = (label: string): EntityState =>
            bestNodes.has(label) ? "path" : candNodes.has(label) ? "comparing" : "idle";
        const edgeState = (u: string, v: string): EntityState =>
            bestEdges.has(`${u}-${v}`) ? "path" : candEdges.has(`${u}-${v}`) ? "comparing" : "idle";
        return {
            stepNumber: step,
            entities: baseNodes.map((n) => ({ ...n, state: nodeState(String(n.value)) })),
            edges: baseEdges.map((e) => ({
                ...e,
                state: edgeState(e.sourceId.replace("node-", ""), e.targetId.replace("node-", "")),
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield frame(
        `Robust shortest path from ${start} to ${target} over two scenarios; edge labels are cost in scenario 1 / scenario 2.`,
        0,
        [],
        [],
        { candidates: 0 },
    );
    step += 1;

    const analysis = enumerate(nodes, edges, start, target);
    if (!analysis) {
        yield frame("No route exists from the start to the target.", 4, [], [], { candidates: 0 });
        return;
    }

    let bestSoFar: string[] = [];
    let bestRegret = Infinity;
    yield frame(
        `Scenario optima over ${analysis.candidates.length} candidate path(s): [${analysis.optimum.join(", ")}].`,
        1,
        [],
        [],
        { candidates: analysis.candidates.length, optimum: analysis.optimum },
    );
    step += 1;
    for (let i = 0; i < analysis.candidates.length; i += 1) {
        const candidate = analysis.candidates[i] as Candidate;
        const isBest = candidate.regret < bestRegret;
        if (isBest) {
            bestRegret = candidate.regret;
            bestSoFar = candidate.path;
        }
        yield frame(
            `Candidate ${candidate.path.join("→")}: costs [${candidate.costs.join(", ")}], regret ${candidate.regret}${isBest ? " – new best" : ""}.`,
            isBest ? 3 : 2,
            candidate.path,
            bestSoFar,
            {
                candidates: i + 1,
                regret: candidate.regret,
                costs: candidate.costs,
                bestPath: bestSoFar.join("-"),
            },
        );
        step += 1;
    }

    yield frame(
        `Best min-max-regret route is ${analysis.best.path.join("→")} with regret ${analysis.best.regret} and costs [${analysis.best.costs.join(", ")}].`,
        4,
        analysis.best.path,
        analysis.best.path,
        {
            candidates: analysis.candidates.length,
            regret: analysis.best.regret,
            costs: analysis.best.costs,
            optimum: analysis.optimum,
            answer: analysis.best.regret,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When you cannot know which scenario will happen, optimizing one of them can look foolish in the other. Min-max regret asks a fairer question: whatever happens, how much worse than the best possible am I? Choosing the path with the smallest worst-case answer hedges against uncertainty without assuming a probability distribution.",
        invariants: [
            "Regret of a path is never negative, since no path beats the optimum in any scenario.",
            "The recorded best has the smallest regret among all candidates examined so far.",
            "Every simple path from start to target is enumerated exactly once.",
        ],
        correctness:
            "With nonnegative weights some shortest path is simple, so enumerating all simple paths contains the optimum of every scenario. For the finite candidate set, computing each path's per-scenario excess over that minimum and taking the maximum yields its exact worst-case regret. Scanning all candidates and keeping the minimum therefore returns the exact min-max-regret path; ties are broken deterministically by path name.",
        complexityRationale:
            "There can be exponentially many simple paths P, and each is scored against k scenarios, giving O(k·P) time. Storing the candidates costs O(k·P) space, while the depth-first enumeration itself only needs O(n) stack space.",
        uses: [
            "Route planning with uncertain travel times",
            "Portfolio and supply-chain choices under competing scenarios",
            "Decision making without reliable probabilities",
        ],
        references: [
            "Kouvelis and Yu, Robust Discrete Optimization and Its Applications, Kluwer, 1997",
            "Ben-Tal, El Ghaoui, and Nemirovski, Robust Optimization, Princeton University Press, 2009",
        ],
        workedExample:
            "With A→B→D costing (2,6), A→C→D costing (6,2), and A→B→C→D costing (5,5), each scenario's optimum is 2. Regrets are 4, 4, and 3, so the compromise path A→B→C→D wins despite being optimal in neither scenario.",
    },
    id: "robust-shortest-path",
    name: "Robust Shortest Path (Min-Max Regret)",
    category: "shortest-path",
    complexity: { time: "O(k·P)", space: "O(n + k·P)" },
    defaultInput: {
        edges: [
            ["A", "B", 1, 3],
            ["A", "C", 3, 1],
            ["B", "D", 1, 3],
            ["B", "C", 1, 1],
            ["C", "D", 3, 1],
        ],
        start: "A",
        target: "D",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate every simple path from the start to the target",
        "for each scenario: the optimum is the minimum cost over all candidate paths",
        "for each path P and scenario s: excess ← cost(P,s) − opt[s]",
        "regret(P) ← maximum excess; keep the path with the smallest regret",
        "done: return the min-max-regret route and its per-scenario costs",
    ],
};

export default module;
