/**
 * bitmask-tsp.ts – Traveling Salesman Problem (bitmask DP, Held-Karp)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Held-Karp algorithm solves TSP exactly with a bitmask DP:
 *
 *   dp[mask][v] = minimum cost of a tour visiting exactly the cities in
 *                 `mask`, ending at city v.
 *
 * The recurrence extends a tour by one city:
 *   dp[mask | 1<<u][u] = min(dp[mask][v] + cost[v][u]).
 *
 * The answer is the min over dp[all][v] + cost[v][0], closing the cycle.
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n²)
 *   Space: O(2^n · n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The mask being extended is YELLOW (comparing).
 *   - The graph is shown as nodes.
 *   - The best tour edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The exponential-but-tractable "subset DP" template.
 *   - Demonstrates why n ≤ 20 is the practical limit.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The Bitmask TSP generator.
 *
 * @param input `{ graph, vertices, start? }` – a weighted complete-ish graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            vertices?: string[];
            start?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 10],
            ["C", 15],
            ["D", 20],
        ],
        B: [
            ["A", 10],
            ["C", 35],
            ["D", 25],
        ],
        C: [
            ["A", 15],
            ["B", 35],
            ["D", 30],
        ],
        D: [
            ["A", 20],
            ["B", 25],
            ["C", 30],
        ],
    };
    const start = task.start ?? "A";

    const n = vertices.length;
    const startIndex = vertices.indexOf(start);

    // Edge case: zero or one city – the tour is trivial.
    if (n <= 1 || startIndex < 0) {
        const nodes = makeGraphNodes(vertices);
        const edges = makeWeightedEdges(graph);
        yield {
            stepNumber: 0,
            entities: nodes.map((nd) => ({ ...nd })),
            edges: edges.map((e) => ({ ...e })),
            description:
                n === 0 ? "No cities – no tour exists." : `Only one city – tour stays at ${start}.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { bestCost: 0 },
        };
        return;
    }

    // Cost matrix.
    const cost: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(Infinity));
    for (const [from, neighbors] of Object.entries(graph)) {
        const i = vertices.indexOf(from);
        for (const [to, weight] of neighbors) {
            const j = vertices.indexOf(to);
            if (i >= 0 && j >= 0) {
                cost[i][j] = weight;
                cost[j][i] = weight;
            }
        }
    }

    // dp[mask][v]: a Map keyed by `mask,v`.
    const dp = new Map<string, number>();
    const parent = new Map<string, number>();

    const key = (mask: number, v: number): string => `${mask},${v}`;

    // Base: starting city visited, ending at itself, cost 0.
    dp.set(key(1 << startIndex, startIndex), 0);

    let step = 0;

    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    // Frame 0: the graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Held-Karp DP for the TSP on ${vertices.length} cities.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { step },
    };
    step += 1;

    // Iterate over masks in increasing order.
    for (let mask = 1; mask < 1 << n; mask += 1) {
        // Only consider masks containing the start.
        if ((mask & (1 << startIndex)) === 0) {
            continue;
        }
        yield {
            stepNumber: step,
            entities: nodes.map((nn) => ({ ...nn })),
            edges: edges.map((e) => ({ ...e })),
            description: `Mask ${mask.toString(2).padStart(n, "0")} contains the start: relax states ending at each visited city.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { mask },
        };
        step += 1;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) === 0) {
                continue;
            }
            const current = dp.get(key(mask, v));
            if (current === undefined) {
                continue;
            }

            // Extend to every unvisited city u.
            for (let u = 0; u < n; u += 1) {
                if ((mask & (1 << u)) !== 0) {
                    continue;
                }
                const nextMask = mask | (1 << u);
                const nextKey = key(nextMask, u);
                const alt = current + (cost[v]?.[u] ?? Infinity);
                if (alt < (dp.get(nextKey) ?? Infinity)) {
                    dp.set(nextKey, alt);
                    parent.set(nextKey, v);
                    yield {
                        stepNumber: step,
                        entities: nodes.map((nn) => ({ ...nn })),
                        edges: edges.map((e) => ({ ...e })),
                        description: `Relax dp[mask ${nextMask.toString(2).padStart(n, "0")}][${vertices[u]}] = ${alt} via ${vertices[v]}.`,
                        codeLineNumber: 1,
                        layout: "graph",
                        meta: { mask: nextMask, city: u },
                    };
                    step += 1;
                }

                yield {
                    stepNumber: step,
                    entities: nodes.map((nn) => ({ ...nn })),
                    edges: edges.map((e) => ({ ...e })),
                    description: `mask ${mask.toString(2).padStart(n, "0")} ending at ${vertices[v]} → extend to ${vertices[u]} (cost ${alt}).`,
                    codeLineNumber: 3,
                    layout: "graph",
                    meta: { mask },
                };
                step += 1;
            }
        }
    }

    // Reconstruct the best tour.
    const fullMask = (1 << n) - 1;
    let bestCost = Infinity;
    let bestEnd = -1;

    for (let v = 0; v < n; v += 1) {
        if (v === startIndex) {
            continue;
        }
        const closed = (dp.get(key(fullMask, v)) ?? Infinity) + (cost[v]?.[startIndex] ?? Infinity);
        if (closed < bestCost) {
            bestCost = closed;
            bestEnd = v;
        }
    }

    const tour: number[] = [];
    if (bestEnd >= 0) {
        let mask = fullMask;
        let v = bestEnd;
        while (v !== startIndex) {
            tour.push(v);
            const p = parent.get(key(mask, v));
            mask &= ~(1 << v);
            v = p ?? startIndex;
        }
        tour.push(startIndex);
        tour.reverse();
        tour.push(startIndex);
    }

    const tourLabels = tour.map((i) => vertices[i]);

    // Highlight the tour edges.
    for (let i = 0; i < tourLabels.length - 1; i += 1) {
        const a = tourLabels[i];
        const b = tourLabels[i + 1];
        const edge = edges.find(
            (e) =>
                (e.sourceId === `node-${a}` && e.targetId === `node-${b}`) ||
                (e.sourceId === `node-${b}` && e.targetId === `node-${a}`),
        );
        if (edge) {
            edge.state = "sorted";
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Optimal tour ${tourLabels.join(" → ")} with cost ${bestCost}.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { bestCost },
    };
}

/** The Bitmask TSP module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        "intuition": "Held-Karp solves the traveling salesman problem exactly by storing the cheapest tour that visits a subset of cities and ends at a particular city. The subset is a bitmask and the endpoint is recorded separately. Extending a tour by one unvisited city builds larger subsets, and the final step closes the cycle back to the start.",
        "invariants": [
            "dp[mask][v] is the minimum cost of a path from the start visiting exactly mask and ending at v.",
            "The start city is always in mask.",
            "Every extension adds exactly one previously unvisited city."
        ],
        "correctness": "An optimal tour visiting a set and ending at v must arrive from some previous endpoint u in the set without the last city, so trying all u captures the optimal substructure. Processing masks in increasing order makes those values final. Closing with the return edge yields the minimum cycle, which is the TSP optimum.",
        "complexityRationale": "There are O(2^n) masks and O(n) endpoints, each considering O(n) extensions, giving O(2^n * n^2) time. The table stores O(2^n * n) values.",
        "uses": [
            "Exact routing for small delivery or tour instances",
            "A benchmark for approximation algorithms on tiny cases",
            "Teaching subset DP and exponential complexity"
        ],
        "references": [
            "Held and Karp, A dynamic programming approach to sequencing problems (1962)",
            "Cormen et al., Introduction to Algorithms, Chapter 15"
        ],
        "workedExample": "For four cities starting at A, dp grows from {A} to {A,B,C,D}. The best full tour A-B-D-C-A costs 10+25+30+15 = 80, which the DP finds by extending states and closing at A."
    },
    id: "bitmask-tsp",
    name: "Bitmask TSP (Held-Karp)",
    category: "dynamic-programming",
    complexity: { time: "O(2^n·n²)", space: "O(2^n·n)" },
    // A symmetric 4-city instance with a clean tour.
    defaultInput: {
        graph: {
            A: [
                ["B", 10],
                ["C", 15],
                ["D", 20],
            ],
            B: [
                ["A", 10],
                ["C", 35],
                ["D", 25],
            ],
            C: [
                ["A", 15],
                ["B", 35],
                ["D", 30],
            ],
            D: [
                ["A", 20],
                ["B", 25],
                ["C", 30],
            ],
        },
        vertices: ["A", "B", "C", "D"],
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up cost matrix for n cities, dp[mask][v] <- infinity",
        "base dp[1<<start][start] <- 0 for tour starting at start; dp[mask | (1<<u)][u] <- min(dp[mask][v] + cost[v][u])",
        "iterate masks in increasing order containing the start city",
        "extend each reachable state to every unvisited city u",
        "close each full tour with return edge to start city; answer <- min over v of dp[full][v] + cost[v][start] plus tour path",
    ],
};

export default module;
