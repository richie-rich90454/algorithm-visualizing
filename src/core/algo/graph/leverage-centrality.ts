/**
 * leverage-centrality.ts - Leverage Centrality
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Leverage centrality measures how much a vertex's neighbors depend on it.
 * For a vertex v of degree k_v, each neighbor u contributes
 * (k_v - k_u) / (k_v + k_u), and the score is the average of those terms:
 *
 *     L(v) = (1 / k_v) * sum over u in N(v) of (k_v - k_u) / (k_v + k_u)
 *
 * A positive score means v tends to be the better-connected end of its
 * relationships, so its neighbors lean on it. A negative score means v is
 * surrounded by vertices with more alternatives. Isolated vertices score 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) after the adjacency is built
 *   Space: O(V + E) for the adjacency and the scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being scored is YELLOW (comparing).
 *   - Its neighbors are PINK (highlight) while their term is added.
 *   - Scored vertices turn GREEN (sorted); the rest stay GRAY (unvisited).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    edges?: Array<[string, string]>;
}

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["D", "F"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges =
        Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : DEFAULT_EDGES;
    const edgesIn = rawEdges.filter(
        (pair) =>
            Array.isArray(pair) &&
            typeof pair[0] === "string" &&
            typeof pair[1] === "string" &&
            pair[0] !== pair[1],
    );
    const labels = [...new Set(edgesIn.flatMap(([a, b]) => [a, b]))].sort();

    const adjacency: Record<string, Set<string>> = {};
    for (const label of labels) {
        adjacency[label] = new Set<string>();
    }
    for (const [a, b] of edgesIn) {
        adjacency[a]?.add(b);
        adjacency[b]?.add(a);
    }
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) {
        simpleAdjacency[label] = [...(adjacency[label] ?? [])].sort();
    }

    const degree = new Map<string, number>(
        labels.map((label) => [label, adjacency[label]?.size ?? 0]),
    );
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) {
        edge.directed = false;
    }

    const scored = new Set<string>();
    const scores = new Map<string, number>();
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue,
        active: string | null,
        neighbors: string[] = [],
    ): VisualFrame => {
        const neighborSet = new Set(neighbors);
        const entities = nodes.map((node) => {
            let state: EntityState = scored.has(node.label) ? "sorted" : "unvisited";
            if (node.label === active) {
                state = "comparing";
            } else if (neighborSet.has(node.label)) {
                state = "highlight";
            }
            return { ...node, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge, state: "idle" })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                scores: Object.fromEntries(
                    [...scores].map(([key, value]) => [key, Number(value.toFixed(6))]),
                ),
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snapshot(
        "Read the undirected graph and compute the degree of every vertex.",
        0,
        { vertices: labels.length, edges: edgesIn.length, degrees: Object.fromEntries(degree) },
        null,
    );

    for (const vertex of labels) {
        const neighbors = simpleAdjacency[vertex] ?? [];
        const k = degree.get(vertex) ?? 0;
        yield snapshot(
            `Score vertex ${vertex} with degree ${k}.`,
            1,
            { vertex, degree: k },
            vertex,
            neighbors,
        );
        let total = 0;
        yield snapshot(
            `Start the running sum for ${vertex} at zero.`,
            2,
            { vertex, partial: 0 },
            vertex,
            neighbors,
        );
        for (let index = 0; index < neighbors.length; index += 1) {
            const neighbor = neighbors[index] as string;
            const ku = degree.get(neighbor) ?? 0;
            const term = k + ku === 0 ? 0 : (k - ku) / (k + ku);
            total += term;
            yield snapshot(
                `Neighbor ${neighbor} has degree ${ku}, so it contributes ${term.toFixed(4)}.`,
                3,
                {
                    vertex,
                    neighbor,
                    term: Number(term.toFixed(6)),
                    partial: Number(total.toFixed(6)),
                },
                vertex,
                neighbors,
            );
        }
        const score = neighbors.length === 0 ? 0 : total / neighbors.length;
        scores.set(vertex, score);
        scored.add(vertex);
        yield snapshot(
            neighbors.length === 0
                ? `${vertex} is isolated, so its leverage is 0.`
                : `${vertex} averages ${neighbors.length} terms to a leverage of ${score.toFixed(4)}.`,
            4,
            { vertex, score: Number(score.toFixed(6)) },
            null,
            neighbors,
        );
    }

    const ranking = [...scores.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([label, score]) => `${label}:${score.toFixed(4)}`);
    for (const label of labels) {
        scored.add(label);
    }
    yield snapshot(
        `Done. Ranking by leverage: ${ranking.join(", ") || "none"}.`,
        5,
        { ranking, top: ranking[0] ?? "" },
        null,
    );
}

const module: AlgorithmModule = {
    id: "leverage-centrality",
    name: "Leverage Centrality",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the undirected graph and compute every vertex degree",
        "for each vertex v in a fixed order",
        "list v's neighbors and start its running sum at zero",
        "for each neighbor u add (deg(v) - deg(u)) / (deg(v) + deg(u))",
        "divide the sum by deg(v) to get the leverage score",
        "rank the vertices by descending leverage and report",
    ],
    education: {
        intuition:
            "A vertex is influential when the vertices around it have few alternatives. Leverage centrality compares a vertex's degree with each neighbor's degree: the more a neighbor depends on this vertex, the larger the contribution. Averaging over the neighborhood keeps the score comparable across vertices of different degree.",
        invariants: [
            "Every term lies strictly between -1 and 1, so the score also lies in that range.",
            "A vertex and its neighbors are processed in sorted order, so the result does not depend on input order.",
            "Isolated vertices receive the neutral score 0.",
        ],
        correctness:
            "The score is defined as the arithmetic mean of the per-neighbor terms. The loop visits exactly the neighbor set once, accumulates each term, and divides by the neighbor count, which reproduces the definition. Because each term is antisymmetric under swapping the two degrees, reversing a graph does not change the magnitude of the dependence, only its sign.",
        complexityRationale:
            "Building the adjacency touches every edge twice, and scoring visits each vertex and each of its incident edges once, for O(V + E) work. The adjacency sets and the score map each store O(V + E) entries.",
        uses: [
            "Ranking nodes in biological and social interaction networks",
            "Spotting brokers whose neighbors have no other routes",
            "Comparing local influence with degree or betweenness in network studies",
        ],
        references: [
            "Joyce, Laurienti, Burdette, and Hayasaka, A New Measure of Centrality for Brain Networks, PLoS ONE 2010",
            "Newman, Networks: An Introduction, Oxford University Press 2010",
        ],
        workedExample:
            "In a star with center c and three leaves, the center has degree 3 and each leaf degree 1. The center scores ((3-1)/(3+1)) = 0.5, while a leaf scores (1-3)/(1+3) = -0.5. The center is the vertex its neighbors depend on, and the leaves are dispensable from the center's point of view.",
    },
};

export default module;
