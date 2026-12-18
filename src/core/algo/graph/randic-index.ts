/**
 * randic-index.ts - Randic Connectivity Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Randic index (also called the connectivity or branching index) scores a
 * graph by summing 1 / sqrt(d_u * d_v) over every edge {u, v}, where d_u and
 * d_v are the endpoint degrees. Edges between low-degree vertices contribute
 * more, so the value grows for long chains and shrinks for dense, well
 * connected graphs. It is one of the oldest degree-based descriptors in
 * cheminformatics.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) - one pass to collect degrees, one pass over the edges
 *   Space: O(V + E) for the adjacency and degree tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being scored is YELLOW (comparing).
 *   - Scored edges turn GREEN (path).
 *   - Vertices are BLUE (visited) once their degree is known.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every term is positive, so the index is positive for any graph with edges.
 *   - The contribution of an edge depends only on the two endpoint degrees.
 *   - For a regular graph of degree r on m edges the index is m / r.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
    }

    const degree = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    for (const [u, v] of edges) {
        degree.set(u, (degree.get(u) ?? 0) + 1);
        degree.set(v, (degree.get(v) ?? 0) + 1);
    }

    const nodeState = new Map<string, EntityState>(vertices.map((vertex) => [vertex, "unvisited"]));
    const edgeState = new Map<string, EntityState>(
        edges.map(([u, v]) => [`edge-${u}-${v}`, "idle"]),
    );
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node" as const,
            label: `${vertex}:${degree.get(vertex) ?? 0}`,
            value: vertex,
            state: nodeState.get(vertex) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex, degree: degree.get(vertex) ?? 0 },
        }));
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => {
            const id = `edge-${u}-${v}`;
            return {
                id,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: edgeState.get(id) ?? "idle",
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const degreeTable: Record<string, number> = {};
    for (const vertex of vertices) {
        degreeTable[vertex] = degree.get(vertex) ?? 0;
        nodeState.set(vertex, "visited");
    }
    yield snapshot(
        `Read the graph and compute the degree of every vertex: ${vertices.map((v) => `${v}:${degree.get(v)}`).join(", ")}.`,
        0,
        { vertices: vertices.length, edges: edges.length, degrees: degreeTable },
    );

    let total = 0;
    for (const [u, v] of edges) {
        const id = `edge-${u}-${v}`;
        edgeState.set(id, "comparing");
        yield snapshot(`Take the edge {${u}, ${v}}.`, 1, { edge: `${u}-${v}` });

        const du = degree.get(u) ?? 0;
        const dv = degree.get(v) ?? 0;
        yield snapshot(`Its endpoint degrees are ${du} and ${dv}.`, 2, {
            edge: `${u}-${v}`,
            dU: du,
            dV: dv,
        });

        const term = du > 0 && dv > 0 ? 1 / Math.sqrt(du * dv) : 0;
        total += term;
        edgeState.set(id, "path");
        yield snapshot(
            `Add 1 / sqrt(${du} × ${dv}) = ${term.toFixed(6)}; the running total is ${total.toFixed(6)}.`,
            3,
            { edge: `${u}-${v}`, term: Number(term.toFixed(6)), total: Number(total.toFixed(6)) },
        );
    }

    yield snapshot(`The Randic index is ${total.toFixed(6)}.`, 4, {
        randic: Number(total.toFixed(6)),
    });
}

const module: AlgorithmModule = {
    id: "randic-index",
    name: "Randic Connectivity Index",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and compute the degree of every vertex",
        "for each edge {u, v} in the graph",
        "let d_u and d_v be the degrees of its endpoints",
        "add 1 / sqrt(d_u * d_v) to the total",
        "done: the Randic index is the total",
    ],
    education: {
        intuition:
            "An edge between two high-degree vertices sits in a crowded part of the graph, so it counts less; an edge between two low-degree vertices is a fragile link, so it counts more. The term 1 / sqrt(d_u * d_v) captures that idea with a smooth weight. Summing over edges gives a single number that summarizes how branched a graph is.",
        invariants: [
            "The degree counted for a vertex is the number of distinct edges incident to it.",
            "Each edge contributes exactly one positive term 1 / sqrt(d_u * d_v).",
            "The running total after k edges is the Randic contribution of those k edges only.",
        ],
        correctness:
            "The degree table is filled by scanning each edge once and incrementing both endpoints, so it holds the true degrees. For every edge the term is computed from those exact degrees and added to the accumulator. The final accumulator is therefore the sum of 1 / sqrt(d_u * d_v) over all edges, which is the definition of the Randic index.",
        complexityRationale:
            "Building degrees touches each edge twice, and the scoring loop touches each edge once more, so time is linear in V + E. The adjacency information and the degree map hold O(V + E) entries, and each frame lists all vertices and edges.",
        uses: [
            "Molecular descriptor in quantitative structure-activity relationships",
            "Comparing branching of isomers with the same formula",
            "A cheap feature for graph classification and chemistry machine learning",
        ],
        references: [
            "M. Randic, On characterization of molecular branching, Journal of the American Chemical Society 97 (1975)",
            "X. Li and Y. Shi, A survey on the Randic index, MATCH Communications in Mathematical and in Computer Chemistry 59 (2008)",
            "I. Gutman and B. Furtula, Recent results in the theory of Randic index, University of Kragujevac, 2008",
        ],
        workedExample:
            "On the path 0-1-2 the degrees are 1, 2, 2. The edge {0, 1} contributes 1 / sqrt(1 × 2) = 0.7071 and the edge {1, 2} contributes 1 / sqrt(2 × 2) = 0.5, so the index is about 1.2071. Adding the edge {2, 3} with degree 3 at vertex 2 adds 1 / sqrt(2 × 1) = 0.7071 more.",
    },
};

export default module;
