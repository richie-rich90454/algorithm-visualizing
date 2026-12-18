/**
 * balaban-j-index.ts - Balaban J Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Balaban J index (average distance sum connectivity) combines distance
 * and degree information. For each vertex it sums the shortest-path distances
 * to every other vertex, giving the distance degree s_i. Each edge then
 * contributes 1 / sqrt(s_i * s_j), and the sum is scaled by q / (mu + 1),
 * where q is the edge count and mu = q - n + c is the cyclomatic number.
 * Vertices that are far from everything get small weights, so compact graphs
 * score higher than stretched ones.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V (V + E)) - one BFS per vertex plus a pass over the edges
 *   Space: O(V + E) for the adjacency list and distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The BFS source is YELLOW (active).
 *   - Reached vertices are BLUE (visited).
 *   - The edge being scored is YELLOW; scored edges turn GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - s_i is the row sum of the distance matrix.
 *   - mu equals the number of independent cycles in the graph.
 *   - Unreachable vertices are skipped when summing s_i.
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
    [2, 3],
    [3, 0],
    [0, 2],
    [3, 4],
    [4, 5],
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
    for (const [u, v] of edges) {
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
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

    const bfs = (source: string): Map<string, number> => {
        const distance = new Map<string, number>(
            vertices.map((vertex) => [vertex, Number.POSITIVE_INFINITY]),
        );
        distance.set(source, 0);
        const queue = [source];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            for (const v of adjacency.get(u) ?? []) {
                if ((distance.get(v) as number) === Number.POSITIVE_INFINITY) {
                    distance.set(v, (distance.get(u) as number) + 1);
                    queue.push(v);
                }
            }
        }
        return distance;
    };

    const reset = (): void => {
        for (const vertex of vertices) {
            nodeState.set(vertex, "unvisited");
        }
        for (const [u, v] of edges) {
            edgeState.set(`edge-${u}-${v}`, "idle");
        }
    };

    yield snapshot(`Read the graph: ${vertices.length} vertices, ${edges.length} edges.`, 0, {
        vertices: vertices.length,
        edges: edges.length,
    });

    const distanceTable = new Map<string, Map<string, number>>();
    for (const source of vertices) {
        reset();
        const distance = bfs(source);
        distanceTable.set(source, distance);
        nodeState.set(source, "active");
        for (const vertex of vertices) {
            if (vertex !== source && Number.isFinite(distance.get(vertex) as number)) {
                nodeState.set(vertex, "visited");
            }
        }
        const reached = vertices.filter((vertex) =>
            Number.isFinite(distance.get(vertex) as number),
        ).length;
        yield snapshot(`BFS from ${source} reaches ${reached} vertices.`, 1, { source, reached });
    }

    const distanceDegree = new Map<string, number>();
    const rowSums: Record<string, number> = {};
    for (const vertex of vertices) {
        let sum = 0;
        for (const other of vertices) {
            const d = distanceTable.get(vertex)?.get(other) ?? Number.POSITIVE_INFINITY;
            if (Number.isFinite(d)) {
                sum += d;
            }
        }
        distanceDegree.set(vertex, sum);
        rowSums[vertex] = sum;
    }
    reset();
    for (const vertex of vertices) {
        nodeState.set(vertex, "visited");
    }
    yield snapshot(
        `Sum each distance row: ${vertices.map((v) => `${v}:${distanceDegree.get(v)}`).join(", ")}.`,
        2,
        { distanceDegrees: rowSums },
    );

    const component = new Map<string, number>(vertices.map((vertex) => [vertex, -1]));
    let components = 0;
    for (const start of vertices) {
        if ((component.get(start) as number) !== -1) {
            continue;
        }
        component.set(start, components);
        const queue = [start];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            for (const v of adjacency.get(u) ?? []) {
                if ((component.get(v) as number) === -1) {
                    component.set(v, components);
                    queue.push(v);
                }
            }
        }
        components += 1;
    }
    const q = edges.length;
    const n = vertices.length;
    const mu = Math.max(0, q - n + components);
    yield snapshot(
        `With ${components} component(s) the cyclomatic number is mu = ${q} - ${n} + ${components} = ${mu}.`,
        3,
        { edges: q, vertices: n, components, mu },
    );

    let sum = 0;
    for (const [u, v] of edges) {
        const id = `edge-${u}-${v}`;
        edgeState.set(id, "comparing");
        const su = distanceDegree.get(u) ?? 0;
        const sv = distanceDegree.get(v) ?? 0;
        const term = su > 0 && sv > 0 ? 1 / Math.sqrt(su * sv) : 0;
        sum += term;
        edgeState.set(id, "path");
        yield snapshot(
            `Edge {${u}, ${v}}: 1 / sqrt(${su} × ${sv}) = ${term.toFixed(6)}; sum ${sum.toFixed(6)}.`,
            4,
            {
                edge: `${u}-${v}`,
                sU: su,
                sV: sv,
                term: Number(term.toFixed(6)),
                sum: Number(sum.toFixed(6)),
            },
        );
    }

    const scale = q / (mu + 1);
    const j = scale * sum;
    yield snapshot(`Scale the sum by q / (mu + 1) = ${q} / ${mu + 1} = ${scale.toFixed(6)}.`, 5, {
        scale: Number(scale.toFixed(6)),
        sum: Number(sum.toFixed(6)),
    });

    yield snapshot(`The Balaban J index is ${j.toFixed(6)}.`, 6, {
        balabanJ: Number(j.toFixed(6)),
    });
}

const module: AlgorithmModule = {
    id: "balaban-j-index",
    name: "Balaban J Index",
    category: "graph",
    complexity: { time: "O(V (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and count vertices, edges, and components",
        "run a BFS from each vertex to build the distance matrix",
        "sum each row to get the distance degree s_i",
        "compute the cyclomatic number mu = q - n + c",
        "for each edge {i, j} add 1 / sqrt(s_i * s_j)",
        "multiply the sum by q / (mu + 1)",
        "done: the Balaban J index",
    ],
    education: {
        intuition:
            "A vertex that is far from most others has a large distance degree, and edges touching it get small weights. The factor q / (mu + 1) corrects for graph size and cycle richness. The result rewards compact, highly connected graphs and penalizes long, sparse ones, which is why it correlates with properties of molecules such as branching and shape.",
        invariants: [
            "s_i is the sum of finite shortest-path distances from vertex i.",
            "mu = q - n + c is non-negative and equals the number of independent cycles.",
            "Every edge contributes a non-negative term, so the sum never decreases.",
        ],
        correctness:
            "Each BFS yields exact unit-edge distances, so each row sum is the true distance degree. The cyclomatic number follows from Euler's formula for a graph with c components. Multiplying the edge sum by q / (mu + 1) is the definition of the Balaban J index, so the reported value matches the formula for every graph.",
        complexityRationale:
            "There are V BFS runs costing O(V + E) each, so O(V (V + E)) in total. Row sums scan the V by V distance table, and the edge pass is O(E). Working memory is the adjacency plus the distance table and the frames repeat O(V + E) entities.",
        uses: [
            "Molecular similarity and descriptor sets in cheminformatics",
            "Distinguishing graphs with identical degree sequences",
            "A worked example of combining distance and degree information",
        ],
        references: [
            "A. T. Balaban, Highly discriminating distance-based topological index, Chemical Physics Letters 89 (1982)",
            "A. T. Balaban, Topological indices based on topological distances in molecular graphs, Pure and Applied Chemistry 55 (1983)",
            "J. Devillers and A. T. Balaban (eds.), Topological Indices and Related Descriptors in QSAR and QSPR, Gordon and Breach, 1999",
        ],
        workedExample:
            "On a triangle 0-1-2 every vertex has distances 0, 1, 1, so s_i = 2 for all three. Each of the three edges contributes 1 / sqrt(2 × 2) = 0.5, for a sum of 1.5. Here q = 3 and mu = 3 - 3 + 1 = 1, so the scale is 3 / 2 and J = 2.25.",
    },
};

export default module;
