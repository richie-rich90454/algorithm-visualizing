/**
 * mycielskian-graph.ts – Mycielski's Triangle-Free Chromatic Construction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Mycielskian M(G) of a graph G replaces every vertex v by a pair (v, v'),
 * copies every edge onto the copies, and adds one apex vertex u joined to every
 * copy. The construction keeps the clique number (and therefore triangle
 * freeness) unchanged while raising the chromatic number by exactly one. It is
 * the classic proof that triangle-free graphs can need arbitrarily many colors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) to build the graph
 *   Space: O(V + E) for the entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Original vertices stay in their usual place; copies v' appear beside them.
 *   - The apex u is highlighted once it is introduced.
 *   - Edges are revealed in four layers: original, copied, apex, then summary.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame, VisualEntity } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GraphTask {
    adjacency?: Record<string, string[]>;
}

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

/** Symmetrize an adjacency list and keep each undirected edge once. */
function undirected(adjacencyInput: Record<string, string[]>): {
    vertices: string[];
    edgePairs: Array<[string, string]>;
} {
    const vertices = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const seen = new Set<string>();
    const edgePairs: Array<[string, string]> = [];
    for (const [a, list] of Object.entries(adjacencyInput)) {
        for (const b of list) {
            if (!vertices.includes(a) || !vertices.includes(b) || a === b) {
                continue;
            }
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            edgePairs.push([a, b]);
        }
    }
    return { vertices, edgePairs };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const { vertices, edgePairs } = undirected(task.adjacency ?? DEFAULT_ADJACENCY);
    const copies = vertices.map((v) => `${v}'`);
    const apex = "u";
    const nodes: VisualEntity[] = makeGraphNodes([...vertices, ...copies, apex]);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const makeEdge = (a: string, b: string): VisualEdge => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    });

    const originalEdges = edgePairs.map(([a, b]) => makeEdge(a, b));
    const copyEdges = edgePairs.flatMap(([a, b]) => [makeEdge(`${a}'`, b), makeEdge(a, `${b}'`)]);
    const apexEdges = copies.map((c) => makeEdge(apex, c));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        visibleEdges: VisualEdge[],
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: visibleEdges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    for (const v of vertices) {
        const node = nodeById.get(`node-${v}`);
        if (node) node.state = "visited";
    }
    yield snap(
        `Start from G: ${vertices.length} vertices and ${originalEdges.length} edges.`,
        0,
        originalEdges,
        { originalVertices: vertices.length, originalEdges: originalEdges.length },
    );
    step += 1;

    for (const c of copies) {
        const node = nodeById.get(`node-${c}`);
        if (node) node.state = "active";
    }
    yield snap(`Add a copy ${copies.join(", ")} for every original vertex.`, 1, originalEdges, {
        vertices: vertices.length + copies.length + 1,
    });
    step += 1;

    yield snap(
        "For every edge vw of G, cross it with the copies: add v'w and vw'.",
        2,
        [...originalEdges, ...copyEdges],
        { edges: originalEdges.length * 3 },
    );
    step += 1;

    const apexNode = nodeById.get(`node-${apex}`);
    if (apexNode) apexNode.state = "highlight";
    for (const c of copies) {
        const node = nodeById.get(`node-${c}`);
        if (node) node.state = "comparing";
    }
    yield snap(
        `Introduce the apex u and join it to every copy ${apexEdges.map((e) => e.targetId.replace("node-", "")).join(", ")}.`,
        3,
        [...originalEdges, ...copyEdges, ...apexEdges],
        { vertices: vertices.length * 2 + 1, edges: originalEdges.length * 3 + copies.length },
    );
    step += 1;

    yield snap(
        "The apex touches only copies, and every original edge is kept, so M(G) has the old graph as a subgraph.",
        4,
        [...originalEdges, ...copyEdges, ...apexEdges],
        { apexNeighbors: copies.length },
    );
    step += 1;

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(
        `M(G) is complete: ${vertices.length * 2 + 1} vertices and ${originalEdges.length * 3 + copies.length} edges; the chromatic number grew by one.`,
        5,
        [...originalEdges, ...copyEdges, ...apexEdges],
        { chromaticIncrease: 1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Mycielski's construction takes a graph, doubles its vertices, joins each copy to the neighbors of its original, and adds one apex joined to all the copies. Any coloring of the result needs one more color than the original, yet no new triangle appears.",
        invariants: [
            "The original graph is an induced subgraph of M(G).",
            "The apex is adjacent only to the copied vertices, and the copies are pairwise non-adjacent.",
            "Each copy v' sees exactly the old neighbors of v plus the apex.",
            "The clique number does not increase, so triangle freeness is preserved.",
        ],
        correctness:
            "Any k-coloring of M(G) uses some color c on the apex, so no copy has color c. Replacing every original vertex colored c by the color of its copy yields a proper (k-1)-coloring of G: adjacent originals cannot clash, because a copy is joined to all old neighbors of its original. Hence chi(M(G)) >= chi(G)+1. Conversely, a k-coloring of G extends to M(G) with k+1 colors by giving every copy one fresh color and the apex any old color, so chi(M(G)) <= chi(G)+1. A clique in M(G) uses the apex, at most one copy (copies are independent), and originals that form a clique with that copy's neighbors, so the clique number cannot grow.",
        complexityRationale:
            "The vertex set doubles plus one and the edge set is 3|E| + |V|, all built with a single pass over the input edges, so the construction is linear in the size of G.",
        uses: [
            "Proving that chromatic number is unbounded even for triangle-free graphs",
            "Generating hard benchmark instances for coloring algorithms",
            "Teaching the gap between clique number and chromatic number",
        ],
        references: [
            "Mycielski, Sur le coloriage des graphes, Colloquium Mathematicum, 1955",
            "West, Introduction to Graph Theory, section on chromatic number",
        ],
        workedExample:
            "Starting from K2 (two vertices, one edge, chi = 2) the construction yields C5 (chi = 3). Applying it to C5 yields the 11-vertex Grötzsch graph, which is triangle-free and needs 4 colors.",
    },

    id: "mycielskian-graph",
    name: "Mycielskian Graph",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "start from graph G with vertex set V and edge set E",
        "add a copy v' for every vertex v in V",
        "for every edge vw of G, add edges v'w and vw' between originals and copies",
        "add a new apex vertex u joined to every copy v'",
        "keep all original edges; the apex touches no original vertex",
        "return M(G), whose chromatic number is one more than G's",
    ],
};

export default module;
