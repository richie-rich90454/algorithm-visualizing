/**
 * gabow-scaling.ts – Gabow's Bit-Scaling Shortest Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Solves single-source shortest paths with nonnegative integer weights by
 * looking at one bit of every weight at a time, from the most significant bit
 * down. Distances from the previous level are used as vertex potentials, which
 * makes every reduced edge cost nonnegative. Each level therefore runs an
 * ordinary Dijkstra on the reduced costs and folds the result back into the
 * real distances. Early levels operate on tiny integer weights, so the whole
 * computation is only a logarithmic number of Dijkstra passes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V^2 + E) log W) – one array-based Dijkstra per weight bit
 *   Space: O(V + E) – distances, potentials, and the graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being settled is YELLOW (comparing), finished ones GREEN.
 *   - The edge being relaxed is BLUE (active).
 *   - The final shortest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correct for nonnegative integer weights; W is the largest weight.
 *   - The potential argument is the reason reduced costs never go negative.
 *   - Scales smoothly from 0/1 weights up to the full bit width.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

type WeightedAdj = Record<string, Array<[string, number]>>;

function plainDijkstra(
    vertices: string[],
    graph: WeightedAdj,
    start: string,
    weight: (u: string, v: string, w: number) => number,
): Map<string, number> {
    const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
    const done = new Set<string>();
    if (!vertices.includes(start)) return dist;
    dist.set(start, 0);
    while (done.size < vertices.length) {
        let u: string | null = null;
        let best = Infinity;
        for (const v of vertices) {
            if (!done.has(v) && (dist.get(v) as number) < best) {
                best = dist.get(v) as number;
                u = v;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [v, w] of graph[u] ?? []) {
            const nd = (dist.get(u) as number) + weight(u, v, w);
            if (nd < (dist.get(v) ?? Infinity)) dist.set(v, nd);
        }
    }
    return dist;
}

/**
 * Pure Gabow scaling: shortest distances from `start` for nonnegative
 * integer weights.
 *
 * @param graph Weighted adjacency list.
 * @param start Source vertex.
 */
export function gabowScaling(graph: WeightedAdj, start: string): Map<string, number> {
    const vertices = Object.keys(graph);
    if (!vertices.includes(start)) return new Map();
    let maxWeight = 0;
    for (const neighbors of Object.values(graph)) {
        for (const [, w] of neighbors) maxWeight = Math.max(maxWeight, w);
    }
    const bits = maxWeight === 0 ? 1 : Math.floor(Math.log2(maxWeight)) + 1;

    let dist = new Map<string, number>();
    for (let level = bits - 1; level >= 0; level -= 1) {
        const divisor = 2 ** level;
        if (level === bits - 1) {
            dist = plainDijkstra(vertices, graph, start, (_u, _v, w) => Math.floor(w / divisor));
        } else {
            const potential = dist;
            const reduced = plainDijkstra(
                vertices,
                graph,
                start,
                (u, v, w) =>
                    Math.floor(w / divisor) +
                    (potential.get(u) as number) -
                    (potential.get(v) as number),
            );
            dist = new Map(
                vertices.map((v) => [
                    v,
                    (reduced.get(v) as number) + (potential.get(v) as number),
                ]),
            );
        }
    }
    return dist;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: WeightedAdj; start?: string } | null) ?? {};
    const graph: WeightedAdj = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 1],
        ],
        B: [["D", 1]],
        C: [
            ["B", 2],
            ["D", 8],
        ],
        D: [["E", 2]],
        E: [],
    };
    const start = task.start ?? "A";

    const vertices = Object.keys(graph);
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setEdge = (u: string, v: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${u}` && x.targetId === `node-${v}`);
        if (e) e.state = s;
    };

    let step = 0;
    let maxWeight = 0;
    for (const neighbors of Object.values(graph)) {
        for (const [, w] of neighbors) maxWeight = Math.max(maxWeight, w);
    }
    const bits = maxWeight === 0 ? 1 : Math.floor(Math.log2(maxWeight)) + 1;

    const snap = (
        description: string,
        line: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield snap(
        `Gabow scaling from ${start}: ${bits} weight bit(s), largest weight ${maxWeight}.`,
        0,
        { level: bits - 1, bits },
    );
    step += 1;

    let dist = new Map<string, number>();

    function* dijkstraPass(
        level: number,
        weight: (u: string, v: string, w: number) => number,
        potentials: Map<string, number> | null,
    ): Generator<VisualFrame, Map<string, number>, unknown> {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
        setN(start, "comparing");
        yield snap(
            potentials
                ? `Level ${level}: reweight edges with the previous distances as potentials; all reduced costs are nonnegative.`
                : `Level ${level}: only the top weight bit matters, so every edge costs 0 or 1.`,
            1,
            { level, bits, start },
        );
        step += 1;

        const d = new Map<string, number>(vertices.map((v) => [v, Infinity]));
        const done = new Set<string>();
        d.set(start, 0);
        while (done.size < vertices.length) {
            let u: string | null = null;
            let best = Infinity;
            for (const v of vertices) {
                if (!done.has(v) && (d.get(v) as number) < best) {
                    best = d.get(v) as number;
                    u = v;
                }
            }
            if (u === null) break;
            done.add(u);
            setN(u, "sorted");
            yield snap(`Level ${level}: settle ${u} at reduced distance ${d.get(u)}.`, 2, {
                level,
                bits,
                vertex: u,
                distance: d.get(u) as number,
            });
            step += 1;

            for (const [v, w] of graph[u] ?? []) {
                const cost = weight(u, v, w);
                const nd = (d.get(u) as number) + cost;
                if (nd < (d.get(v) ?? Infinity)) {
                    d.set(v, nd);
                    setN(v, "comparing");
                    setEdge(u, v, "active");
                    yield snap(
                        `Level ${level}: relax ${u} → ${v}, reduced cost ${cost}, distance ${nd}.`,
                        3,
                        { level, bits, edge: `${u}-${v}`, cost, distance: nd },
                    );
                    step += 1;
                }
            }
        }

        if (potentials) {
            yield snap(
                `Level ${level}: reduced search complete; folding distances back with the potentials.`,
                4,
                { level, bits },
            );
            step += 1;
        }
        return d;
    }

    for (let level = bits - 1; level >= 0; level -= 1) {
        const divisor = 2 ** level;
        if (level === bits - 1) {
            dist = yield* dijkstraPass(level, (_u, _v, w) => Math.floor(w / divisor), null);
        } else {
            const potential = dist;
            const reduced = yield* dijkstraPass(
                level,
                (u, v, w) =>
                    Math.floor(w / divisor) +
                    (potential.get(u) as number) -
                    (potential.get(v) as number),
                potential,
            );
            dist = new Map(
                vertices.map((v) => [v, (reduced.get(v) as number) + (potential.get(v) as number)]),
            );
        }
        for (const v of vertices) {
            if ((dist.get(v) as number) < Infinity) setN(v, "sorted");
        }
        yield snap(
            `Level ${level} done – distances so far: ${vertices
                .map((v) => `${v}=${dist.get(v) === Infinity ? "∞" : dist.get(v)}`)
                .join(", ")}.`,
            4,
            { level, bits, distances: vertices.map((v) => `${v}:${dist.get(v)}`).join(",") },
        );
        step += 1;
    }

    const target = vertices[vertices.length - 1] as string;
    const predecessor = new Map<string, string>();
    for (const u of vertices) {
        for (const [v, w] of graph[u] ?? []) {
            if ((dist.get(u) as number) + w === dist.get(v)) predecessor.set(v, u);
        }
    }
    const seen = new Set<string>();
    let cur: string | null = target;
    while (cur !== null && !seen.has(cur)) {
        seen.add(cur);
        setN(cur, "path");
        cur = predecessor.get(cur) ?? null;
    }
    yield snap(
        `Final distances from ${start}: ${vertices.map((v) => `${v}=${dist.get(v)}`).join(", ")}.`,
        5,
        { level: 0, bits, answer: dist.get(target) as number },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Weights are just binary numbers. Solve the problem first for the top bit only, then add the next bit and repair the solution. Old distances serve as potentials that keep every reduced cost nonnegative, so each repair is again a plain Dijkstra. After the last bit the distances are exact.",
        invariants: [
            "After level i, dist[v] is the shortest distance using only the weight bits down to i.",
            "At the start of a level, every reduced cost w_i(u,v) + dist[u] - dist[v] is nonnegative.",
            "Unreachable vertices keep distance infinity throughout.",
        ],
        correctness:
            "The base level uses weights 0/1, which Dijkstra solves exactly. For the inductive step, let d be shortest for the weights of level i+1. Reweighting an edge by w_i(u,v) + d[u] - d[v] is nonnegative because d[v] ≤ d[u] + w_{i+1}(u,v) ≤ d[u] + w_i(u,v). The reduced distance r from the source satisfies d_i[v] = r[v] + d[v], since every path's reduced cost telescopes to its true cost minus d[v]. Dijkstra finds r exactly, so d_i is exact for level i. Descending to level 0 gives the true shortest distances.",
        complexityRationale:
            "There are at most log2(W)+1 levels. Each runs an array-based Dijkstra costing O(V^2 + E) time, so the total is O((V^2 + E) log W). Distances, potentials, and the graph need O(V + E) space.",
        uses: [
            "Shortest paths with bounded integer weights",
            "The scaling idea behind modern near-linear SSSP algorithms",
            "Graphs where a bucket or radix implementation would otherwise need W buckets",
        ],
        references: [
            "Gabow, Scaling Algorithms for Network Problems, Journal of Computer and System Sciences, 1985",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications",
        ],
        workedExample:
            "On A→B (4), A→C (1), C→B (2), B→D (1), C→D (8), D→E (2), the top bit treats weights as 0/1 and gives all vertices distance 0. Adding each lower bit repairs these distances with Dijkstra on nonnegative reduced costs until the true values A=0, C=1, B=3, D=4, E=6 remain.",
    },
    id: "gabow-scaling",
    name: "Gabow's Scaling Shortest Path",
    category: "shortest-path",
    complexity: { time: "O((V^2 + E) log W)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 1],
            ],
            B: [["D", 1]],
            C: [
                ["B", 2],
                ["D", 8],
            ],
            D: [["E", 2]],
            E: [],
        },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize distances to infinity except the source at zero",
        "for each weight bit from most significant to least:",
        "  if the top bit: run Dijkstra on the 0/1 weights",
        "  else: reduced cost(u,v) ← w(u,v) + dist[u] − dist[v] ≥ 0",
        "  run Dijkstra on reduced costs to get r[v]",
        "  repair distances: dist[v] ← r[v] + dist[v], done: dist holds exact shortest distances",
    ],
};

export default module;
