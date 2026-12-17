/**
 * szeged-index.ts - Szeged Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Szeged index of a connected graph is a distance-based topological
 * index. For every edge e = {u, v} it counts how many vertices lie closer to
 * u than to v, how many lie closer to v than to u, and multiplies the two
 * counts. Summing that product over all edges gives one number that is equal
 * to the Wiener index on trees but differs on graphs with cycles, so it
 * captures how cycles redistribute distances.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V (V + E) + E V) - one BFS per vertex, then one scan per edge
 *   Space: O(V + E) for the adjacency list and the distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The BFS source is YELLOW (active).
 *   - Vertices reached by the BFS are BLUE (visited).
 *   - The edge being scored is YELLOW; scored edges turn GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - On a tree the Szeged index equals the Wiener index.
 *   - Each edge contributes n_u(e) * n_v(e) with n_u + n_v <= V.
 *   - Ties (vertices equidistant from u and v) are counted on neither side.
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

const DEFAULT_VERTICES = [0, 1, 2, 3, 4, 5];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 3],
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

    const adjacency = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    const edgeId = new Map<string, string>();
    for (const [u, v] of edges) {
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
        edgeId.set(`${u}|${v}`, `edge-${u}-${v}`);
        edgeId.set(`${v}|${u}`, `edge-${u}-${v}`);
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
            label: vertex,
            value: vertex,
            state: nodeState.get(vertex) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex },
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

    const reset = (): void => {
        for (const vertex of vertices) {
            nodeState.set(vertex, "unvisited");
        }
        for (const [u, v] of edges) {
            edgeState.set(`edge-${u}-${v}`, "idle");
        }
    };

    const bfs = (source: string): Map<string, number> => {
        const distance = new Map<string, number>(
            vertices.map((vertex) => [vertex, Number.POSITIVE_INFINITY]),
        );
        distance.set(source, 0);
        const queue = [source];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            const du = distance.get(u) as number;
            for (const v of adjacency.get(u) ?? []) {
                if ((distance.get(v) as number) === Number.POSITIVE_INFINITY) {
                    distance.set(v, du + 1);
                    queue.push(v);
                }
            }
        }
        return distance;
    };

    const showDistance = (value: number): number | string =>
        Number.isFinite(value) ? value : "inf";

    yield snapshot(`Read the graph: ${vertices.length} vertices and ${edges.length} edges.`, 0, {
        vertices: vertices.length,
        edges: edges.length,
    });

    const allDistances = new Map<string, Map<string, number>>();
    for (const source of vertices) {
        reset();
        const distance = bfs(source);
        allDistances.set(source, distance);
        nodeState.set(source, "active");
        for (const vertex of vertices) {
            if (vertex !== source && Number.isFinite(distance.get(vertex) as number)) {
                nodeState.set(vertex, "visited");
            }
        }
        const layers: Record<string, number | string> = {};
        for (const vertex of vertices) {
            layers[vertex] = showDistance(distance.get(vertex) as number);
        }
        const reached = vertices.filter((vertex) =>
            Number.isFinite(distance.get(vertex) as number),
        ).length;
        yield snapshot(
            `BFS from ${source} reaches ${reached} vertices; record every distance.`,
            1,
            {
                source,
                distances: layers,
            },
        );
    }

    reset();
    let total = 0;
    for (const [u, v] of edges) {
        const id = `edge-${u}-${v}`;
        edgeState.set(id, "comparing");
        yield snapshot(`Consider the edge {${u}, ${v}}.`, 2, { edge: `${u}-${v}` });

        let nearU = 0;
        let nearV = 0;
        for (const vertex of vertices) {
            const du = allDistances.get(u)?.get(vertex) ?? Number.POSITIVE_INFINITY;
            const dv = allDistances.get(v)?.get(vertex) ?? Number.POSITIVE_INFINITY;
            if (du < dv) {
                nearU += 1;
            } else if (dv < du) {
                nearV += 1;
            }
        }
        yield snapshot(`${nearU} vertices are closer to ${u} than to ${v}.`, 3, {
            edge: `${u}-${v}`,
            nU: nearU,
        });
        yield snapshot(`${nearV} vertices are closer to ${v} than to ${u}.`, 4, {
            edge: `${u}-${v}`,
            nV: nearV,
        });

        total += nearU * nearV;
        edgeState.set(id, "path");
        yield snapshot(
            `Add ${nearU} × ${nearV} = ${nearU * nearV}; the running total is ${total}.`,
            5,
            { edge: `${u}-${v}`, contribution: nearU * nearV, total },
        );
    }

    yield snapshot(`The Szeged index is ${total}.`, 6, { szeged: total });
}

const module: AlgorithmModule = {
    id: "szeged-index",
    name: "Szeged Index",
    category: "graph",
    complexity: { time: "O(V (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph: vertex set V and edge set E",
        "run a BFS from each source s to get d(s, x) for all x",
        "for each edge e = {u, v}",
        "count n_u: vertices x with d(x, u) < d(x, v)",
        "count n_v: vertices x with d(x, v) < d(x, u)",
        "add n_u * n_v to the total",
        "done: the Szeged index is the total",
    ],
    education: {
        intuition:
            "Every edge splits the graph into two sides: vertices that are nearer to one endpoint than to the other. The Szeged index multiplies the two side sizes for each edge and adds the products. On a tree this is exactly the Wiener index, because removing an edge splits the tree and distances decide the split. On a graph with cycles some vertices are equidistant from both endpoints, so they belong to neither side and the value changes.",
        invariants: [
            "For an edge {u, v}, every vertex is counted as nearer to u, nearer to v, or in a tie, and never in two of those groups.",
            "The contribution n_u * n_v of an edge is zero when one side is empty, for instance on a bridge whose removal isolates one vertex.",
            "The running total after processing the first k edges is the Szeged contribution of exactly those k edges.",
        ],
        correctness:
            "The BFS from each endpoint gives the exact shortest-path distance because every edge has unit length. For a fixed edge, the two counts n_u and n_v are read directly from those distances, and a vertex is counted on the u side exactly when d(x, u) < d(x, v). Summing n_u * n_v over all edges is the definition of the Szeged index, so the final total is correct.",
        complexityRationale:
            "Each BFS touches every vertex and edge once, so all V searches cost O(V (V + E)). Scoring an edge scans all V vertices, so the E edges add O(E V). The adjacency list and the table of V distance maps each take O(V + E) and O(V^2) space respectively, and the frames keep the smaller O(V + E) working state.",
        uses: [
            "Cheminformatics descriptors for comparing molecular graphs",
            "Discriminating graphs that share the same Wiener index",
            "Teaching how cycle structure changes distance-based invariants",
        ],
        references: [
            "I. Gutman, A formula for the Wiener number of trees and its extension to graphs containing cycles, Graph Theory Notes of New York 27 (1994)",
            "H. Wiener, Structural determination of paraffin boiling points, Journal of the American Chemical Society 69 (1947)",
            "A. R. Ashrafi, T. Mansour, and M. R. Pournaki, The Szeged index of some classes of graphs, MATCH Communications in Mathematical and in Computer Chemistry",
        ],
        workedExample:
            "Take two triangles joined by the edge {2, 3}. For that bridge every vertex on the left is nearer to 2 and every vertex on the right is nearer to 3, giving 3 × 3 = 9. Inside the left triangle {0, 1, 2} the vertex 3 is nearer to 2, so for {0, 1} the counts are 2 and 2 with vertex 2 tied, contributing 4. The Szeged index adds the contributions of every edge in this way.",
    },
};

export default module;
