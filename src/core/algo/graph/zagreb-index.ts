/**
 * zagreb-index.ts - Zagreb Indices
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The two Zagreb indices are the oldest degree-based graph invariants. The
 * first, M1 = sum over vertices of d_i^2, measures how concentrated the degrees
 * are. The second, M2 = sum over edges of d_u * d_v, rewards edges that join
 * high-degree vertices. Together they are cheap fingerprints used to compare
 * molecules and networks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) - one degree pass, one vertex pass, one edge pass
 *   Space: O(V + E) for the adjacency and degree tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex or edge being scored is YELLOW (comparing).
 *   - Scored vertices and edges turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - M1 is always at least 2E, with equality exactly for regular graphs.
 *   - M2 is symmetric in the two endpoints of each edge.
 *   - Both indices are non-negative and integer-valued.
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
    [2, 3],
    [3, 0],
    [0, 2],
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
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: edgeState.get(`edge-${u}-${v}`) ?? "idle",
            directed: false,
        }));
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
    }
    yield snapshot(
        `Read the graph and compute every degree: ${vertices.map((v) => `${v}:${degree.get(v)}`).join(", ")}.`,
        0,
        { degrees: degreeTable },
    );

    let m1 = 0;
    yield snapshot(`Initialize the first Zagreb index M1 = ${m1}.`, 1, { m1 });
    for (const vertex of vertices) {
        const d = degree.get(vertex) ?? 0;
        m1 += d * d;
        nodeState.set(vertex, "sorted");
        yield snapshot(`${vertex} has degree ${d}; M1 becomes ${m1}.`, 2, {
            vertex,
            degree: d,
            m1,
        });
    }

    let m2 = 0;
    yield snapshot(`Initialize the second Zagreb index M2 = ${m2}.`, 3, { m2 });
    for (const [u, v] of edges) {
        const du = degree.get(u) ?? 0;
        const dv = degree.get(v) ?? 0;
        m2 += du * dv;
        edgeState.set(`edge-${u}-${v}`, "sorted");
        yield snapshot(`Edge {${u}, ${v}}: ${du} × ${dv} = ${du * dv}; M2 becomes ${m2}.`, 4, {
            edge: `${u}-${v}`,
            m2,
        });
    }

    yield snapshot(`The Zagreb indices are M1 = ${m1} and M2 = ${m2}.`, 5, { m1, m2 });
}

const module: AlgorithmModule = {
    id: "zagreb-index",
    name: "Zagreb Indices",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and compute the degree of every vertex",
        "initialize the first Zagreb index M1 = 0",
        "for each vertex i, add d_i^2 to M1",
        "initialize the second Zagreb index M2 = 0",
        "for each edge {u, v}, add d_u * d_v to M2",
        "done: report the pair (M1, M2)",
    ],
    education: {
        intuition:
            "Degrees tell you how busy each vertex is. Squaring them and summing (M1) emphasizes the busiest vertices, because a few high degrees dominate. Multiplying the two endpoint degrees per edge and summing (M2) emphasizes edges that connect busy regions. The pair is cheap to compute yet distinguishes many graphs that have the same edge count.",
        invariants: [
            "M1 after processing a prefix of vertices equals the sum of squared degrees in that prefix.",
            "M2 after processing a prefix of edges equals the sum of endpoint products in that prefix.",
            "Both running totals only increase.",
        ],
        correctness:
            "The degree table is built by incrementing both endpoints of every edge, so it is exact. The vertex loop adds every d_i^2 exactly once, giving M1, and the edge loop adds every d_u d_v exactly once, giving M2. The final frame therefore reports the two Zagreb indices by definition.",
        complexityRationale:
            "Building degrees touches each edge twice, and the two scoring loops touch each vertex and each edge once. All tables are linear in V + E, so time and space are O(V + E).",
        uses: [
            "Molecular descriptors in QSAR and QSPR models",
            "Quick fingerprints for graph databases and indexing",
            "Teaching degree-based topological indices",
        ],
        references: [
            "I. Gutman and N. Trinajstic, Graph theory and molecular orbitals, total pi-electron energy of alternant hydrocarbons, Chemical Physics Letters 17 (1972)",
            "I. Gutman, B. Ruscic, N. Trinajstic, and C. F. Wilcox, Graph theory and molecular orbitals XII, Journal of Chemical Physics 62 (1975)",
            "S. Nikolic, G. Kovacevic, A. Milicevic, and N. Trinajstic, The Zagreb indices 30 years after, Croatica Chemica Acta 76 (2003)",
        ],
        workedExample:
            "On a path 0-1-2 the degrees are 1, 2, 2. Then M1 = 1 + 4 + 4 = 9, and M2 = 1×2 + 2×2 = 6. Adding a pendant edge at vertex 2 changes degrees to 1, 2, 3 and 1, giving M1 = 1 + 4 + 9 + 1 = 15 and M2 = 2 + 6 + 3 = 11.",
    },
};

export default module;
