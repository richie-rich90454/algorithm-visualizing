/**
 * ollivier-ricci-curvature.ts – Ollivier-Ricci Curvature of Graph Edges
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Curvature asks whether two nearby vertices have neighborhoods that are
 * closer or farther apart than the vertices themselves. Ollivier's definition
 * puts a lazy random-walk measure on every vertex – half the mass at the
 * vertex, the other half spread uniformly over its neighbors – and compares
 * two measures with the Wasserstein-1 (earth mover) distance W1:
 *
 *   κ(u, v) = 1 − W1(μ_u, μ_v) / d(u, v)
 *
 * On an edge d(u, v) = 1. Positive curvature means the neighborhoods overlap
 * more than average (triangles pull mass together), negative curvature means
 * they diverge (tree-like branching). The average over all edges is a global
 * shape summary used in network analysis and graph machine learning.
 *
 * The transport problem is solved exactly as a small min-cost flow with
 * successive shortest augmenting paths over the graph's shortest-path metric.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · n · (n + E) · transport) with BFS distances and SPFA
 *   Space: O(n^2) for the distance matrix and residual network
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two endpoints of the current edge are YELLOW (comparing).
 *   - Their neighbors, whose measures are transported, are ORANGE (visited).
 *   - The measured edge is BLUE (active), and finished edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - On a complete graph K_n every edge has κ = 1 − (n−2)/(2(n−1)).
 *   - Triangles pull neighborhoods together, so dense graphs tend to have
 *     higher curvature than sparse, tree-like ones.
 *   - Curvature is symmetric: κ(u, v) = κ(v, u).
 *   - The average over edges is invariant under relabeling the vertices.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const ALPHA = 0.5;
const EPS = 1e-12;

interface FlowEdge {
    to: number;
    rev: number;
    cap: number;
    cost: number;
}

function addEdge(graph: FlowEdge[][], from: number, to: number, cap: number, cost: number): void {
    const forward: FlowEdge = { to, rev: graph[to]?.length ?? 0, cap, cost };
    const backward: FlowEdge = { to: from, rev: graph[from]?.length ?? 0, cap: 0, cost: -cost };
    graph[from]?.push(forward);
    graph[to]?.push(backward);
}

function minCostFlow(graph: FlowEdge[][], source: number, sink: number, required: number): number {
    const size = graph.length;
    let flow = 0;
    let cost = 0;
    while (flow < required - EPS) {
        const dist = Array.from({ length: size }, () => Number.POSITIVE_INFINITY);
        const inQueue = Array.from({ length: size }, () => false);
        const prevNode = Array.from({ length: size }, () => -1);
        const prevEdge = Array.from({ length: size }, () => -1);
        dist[source] = 0;
        const queue = [source];
        inQueue[source] = true;
        while (queue.length > 0) {
            const u = queue.shift() as number;
            inQueue[u] = false;
            const edges = graph[u] ?? [];
            for (let i = 0; i < edges.length; i += 1) {
                const edge = edges[i] as FlowEdge;
                if (
                    edge.cap > EPS &&
                    (dist[u] as number) + edge.cost < (dist[edge.to] as number) - 1e-15
                ) {
                    dist[edge.to] = (dist[u] as number) + edge.cost;
                    prevNode[edge.to] = u;
                    prevEdge[edge.to] = i;
                    if (!inQueue[edge.to]) {
                        queue.push(edge.to);
                        inQueue[edge.to] = true;
                    }
                }
            }
        }
        if (prevNode[sink] === -1) break;
        let push = required - flow;
        for (let v = sink; v !== source; v = prevNode[v] as number) {
            const edge = graph[prevNode[v] as number]?.[prevEdge[v] as number] as FlowEdge;
            push = Math.min(push, edge.cap);
        }
        for (let v = sink; v !== source; v = prevNode[v] as number) {
            const u = prevNode[v] as number;
            const edge = graph[u]?.[prevEdge[v] as number] as FlowEdge;
            edge.cap -= push;
            (graph[v]?.[edge.rev] as FlowEdge).cap += push;
            cost += push * edge.cost;
        }
        flow += push;
    }
    return cost;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E"],
        E: ["D"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const neighbors: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, tos] of Object.entries(adjacency)) {
        const i = index.get(from);
        if (i === undefined) continue;
        for (const to of tos) {
            const j = index.get(to);
            if (j === undefined || i === j) continue;
            neighbors[i]?.add(j);
            neighbors[j]?.add(i);
        }
    }
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (const j of [...(neighbors[i] ?? [])].sort((a, b) => a - b)) {
            if (j > i) edges.push([i, j]);
        }
    }

    // All-pairs shortest paths by BFS.
    const distance: number[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => Number.POSITIVE_INFINITY),
    );
    for (let s = 0; s < n; s += 1) {
        distance[s]![s] = 0;
        const queue = [s];
        for (let q = 0; q < queue.length; q += 1) {
            const u = queue[q] as number;
            for (const w of neighbors[u] ?? []) {
                if ((distance[s]?.[w] ?? Number.POSITIVE_INFINITY) === Number.POSITIVE_INFINITY) {
                    distance[s]![w] = (distance[s]?.[u] ?? 0) + 1;
                    queue.push(w);
                }
            }
        }
    }

    const measure = (v: number): number[] => {
        const mass = Array.from({ length: n }, () => 0);
        const degree = neighbors[v]?.size ?? 0;
        if (degree === 0) {
            mass[v] = 1;
            return mass;
        }
        mass[v] = (mass[v] as number) + ALPHA;
        for (const w of neighbors[v] ?? []) {
            mass[w] = (mass[w] as number) + (1 - ALPHA) / degree;
        }
        return mass;
    };

    const wasserstein = (a: number[], b: number[]): number => {
        const source = n;
        const sink = n + 1;
        const network: FlowEdge[][] = Array.from({ length: n + 2 }, () => []);
        for (let v = 0; v < n; v += 1) {
            if ((a[v] as number) > EPS) addEdge(network, source, v, a[v] as number, 0);
            if ((b[v] as number) > EPS) addEdge(network, v, sink, b[v] as number, 0);
        }
        for (let u = 0; u < n; u += 1) {
            if ((a[u] as number) <= EPS) continue;
            for (let v = 0; v < n; v += 1) {
                if ((b[v] as number) <= EPS) continue;
                const cost = Number.isFinite(distance[u]?.[v])
                    ? (distance[u]?.[v] as number)
                    : 1_000_000;
                addEdge(network, u, v, 1, cost);
            }
        }
        return minCostFlow(network, source, sink, 1);
    };

    const nodes = makeGraphNodes(vertices);
    const baseEdges: VisualEdge[] = edges.map(([a, b]) => ({
        id: `edge-${vertices[a]}-${vertices[b]}`,
        sourceId: `node-${vertices[a]}`,
        targetId: `node-${vertices[b]}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));

    let step = 0;
    const render = (
        description: string,
        line: number,
        current: [number, number] | null,
        done: Set<number>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            const v = index.get(node.label) ?? 0;
            let state: EntityState = "unvisited";
            if (current !== null) {
                if (v === current[0] || v === current[1]) state = "comparing";
                else if (neighbors[current[0]]?.has(v) || neighbors[current[1]]?.has(v))
                    state = "visited";
            }
            if (done.has(v)) state = "sorted";
            return { ...node, state };
        }),
        edges: baseEdges.map((edge) => {
            const a = index.get(edge.sourceId.slice(5)) ?? 0;
            const b = index.get(edge.targetId.slice(5)) ?? 0;
            const isCurrent =
                current !== null &&
                ((a === current[0] && b === current[1]) || (a === current[1] && b === current[0]));
            return {
                ...edge,
                state: isCurrent ? "active" : done.has(a) && done.has(b) ? "path" : "idle",
            };
        }),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield render("Start: no edge has been measured yet.", 0, null, new Set(), {
        edges: edges.length,
    });

    yield render("Shortest-path distances are ready for the transport step.", 1, null, new Set(), {
        edges: edges.length,
        diameter: Math.max(0, ...distance.flatMap((row) => row.filter((d) => Number.isFinite(d)))),
    });

    const curvatures: number[] = [];
    const touched = new Set<number>();
    for (const [u, v] of edges) {
        yield render(
            `Compare the neighborhood measures of ${vertices[u]} and ${vertices[v]}.`,
            2,
            [u, v],
            touched,
            { edge: `${vertices[u]}-${vertices[v]}` },
        );
        const w1 = wasserstein(measure(u), measure(v));
        yield render(
            `Transporting μ(${vertices[u]}) to μ(${vertices[v]}) costs W1 = ${w1.toFixed(4)}.`,
            3,
            [u, v],
            touched,
            { edge: `${vertices[u]}-${vertices[v]}`, w1 },
        );
        const kappa = 1 - w1 / Math.max(1, distance[u]?.[v] ?? 1);
        curvatures.push(kappa);
        touched.add(u);
        touched.add(v);
        yield render(
            `κ(${vertices[u]}, ${vertices[v]}) = 1 − ${w1.toFixed(4)} = ${kappa.toFixed(4)}.`,
            4,
            [u, v],
            touched,
            { edge: `${vertices[u]}-${vertices[v]}`, curvature: kappa },
        );
    }

    const average =
        curvatures.length > 0 ? curvatures.reduce((s, k) => s + k, 0) / curvatures.length : 0;
    yield render(`Done – mean Ollivier-Ricci curvature ${average.toFixed(4)}.`, 5, null, touched, {
        averageCurvature: average,
        curvatures: curvatures.map((k) => Math.round(k * 1e6) / 1e6),
        edgeList: edges.map(([a, b]) => `${vertices[a]}-${vertices[b]}`).join(","),
    });
}

const module: AlgorithmModule = {
    id: "ollivier-ricci-curvature",
    name: "Ollivier-Ricci Curvature",
    category: "graph",
    complexity: { time: "O(E * n * (n + E) * transport)", space: "O(n^2)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["C", "E"],
            E: ["D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "place half the mass on each vertex and spread the rest over its neighbors",
        "compute all-pairs shortest-path distances",
        "for every edge (u, v), compare the two neighborhood measures",
        "transport the mass with minimum total distance (Wasserstein-1)",
        "curvature of the edge = 1 − transport cost / distance(u, v)",
        "done: average the edge curvatures",
    ],
    education: {
        intuition:
            "Put a token distribution around each endpoint of an edge: half stays put and half spreads to the neighbors. If the two distributions are easy to merge – because triangles bring their supports together – the transport cost is below the edge length and the curvature is positive. In a tree the transport must follow the unique path, so branching can push the curvature down. Averaging over edges gives a local-to-global shape descriptor.",
        invariants: [
            "Each measure has total mass one.",
            "The Wasserstein-1 distance is symmetric and satisfies the triangle inequality.",
            "On an edge, the distance between the endpoints is one, so κ = 1 − W1.",
            "Curvature depends only on the graph metric and the lazy walk parameter, not on vertex order.",
        ],
        correctness:
            "Wasserstein-1 on a finite metric space is the optimum of a transportation linear program, which the min-cost flow computes exactly: source arcs carry the supply, sink arcs the demand, and vertex-to-vertex arcs cost the shortest-path distance. Successive shortest augmenting paths are correct because each augmentation along a residual shortest path preserves optimality. The curvature formula is then Ollivier's definition applied to each edge.",
        complexityRationale:
            "Breadth-first search from every vertex costs O(n(n + E)). For each of E edges, the transportation network has O(n) nodes and O(n^2) arcs, and there are O(n) augmentations, each run of SPFA costing O(n^2) in this dense network. Memory is dominated by the distance matrix, which is n by n.",
        uses: [
            "Detecting bottlenecks and communities in complex networks",
            "Analyzing the geometry of brain, social, and biological graphs",
            "Graph machine learning layers built on discrete curvature",
            "Comparing model graphs and random graph ensembles",
        ],
        references: [
            "Y. Ollivier, Ricci curvature of Markov chains on metric spaces, Journal of Functional Analysis 256 (2009)",
            "J. Jost and S. Liu, Ollivier's Ricci curvature, local clustering and curvature-dimension inequalities, 2014",
            "A. Samal et al., Comparative analysis of two discretizations of Ricci curvature for complex networks, Scientific Reports 8 (2018)",
        ],
        workedExample:
            "On K3, each measure is 1/2 at the vertex and 1/4 at each other vertex. The difference is 1/4 at u minus 1/4 at v, so the optimal transport moves 1/4 across distance one and W1 = 1/4. Hence κ = 1 − 1/4 = 3/4 on every edge. On a three-vertex path a-b-c, for edge a-b the measure difference is 1/4 at a minus 1/4 at c, which must travel one step to b and one more to c: W1 = 1/2 and κ = 1/2.",
    },
};

export default module;
