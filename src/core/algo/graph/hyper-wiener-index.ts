/**
 * hyper-wiener-index.ts - Hyper-Wiener Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The hyper-Wiener index extends the classic Wiener index by summing both the
 * distances and their squares over all ordered vertex pairs:
 * HW = 1/2 * sum over i, j of (d(i, j) + d(i, j)^2). It weighs long distances
 * much more heavily than the Wiener index, so it separates graphs that share
 * the same average distance but differ in spread.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V (V + E)) - one BFS per vertex
 *   Space: O(V + E) for the adjacency and the distance layer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The BFS source is YELLOW (active).
 *   - Reached vertices are BLUE (visited).
 *   - All edges stay idle while distances are collected.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Ordered pairs are summed, then the whole total is halved.
 *   - On a connected graph every term is finite and non-negative.
 *   - Equality with the Wiener index holds only for special graphs such as
 *     complete graphs, where every distance is 0 or 1.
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
    [3, 4],
    [4, 0],
    [1, 4],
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
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "idle" as const,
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

    yield snapshot(`Read the graph: ${vertices.length} vertices and ${edges.length} edges.`, 0, {
        vertices: vertices.length,
        edges: edges.length,
    });

    let distanceSum = 0;
    let squareSum = 0;
    for (const source of vertices) {
        for (const vertex of vertices) {
            nodeState.set(vertex, "unvisited");
        }
        const distance = bfs(source);
        nodeState.set(source, "active");
        for (const vertex of vertices) {
            if (vertex !== source && Number.isFinite(distance.get(vertex) as number)) {
                nodeState.set(vertex, "visited");
            }
        }
        const layers: Record<string, number | string> = {};
        for (const vertex of vertices) {
            const value = distance.get(vertex) as number;
            layers[vertex] = Number.isFinite(value) ? value : "inf";
        }
        yield snapshot(`BFS from ${source} gives the distances to every other vertex.`, 1, {
            source,
            distances: layers,
        });

        let rowSum = 0;
        let rowSquares = 0;
        for (const vertex of vertices) {
            const value = distance.get(vertex) as number;
            if (Number.isFinite(value)) {
                rowSum += value;
                rowSquares += value * value;
            }
        }
        distanceSum += rowSum;
        squareSum += rowSquares;
        yield snapshot(`Row ${source}: sum of distances ${rowSum}.`, 2, { source, rowSum });
        yield snapshot(`Row ${source}: sum of squared distances ${rowSquares}.`, 3, {
            source,
            rowSquares,
        });
    }

    const hyperWiener = (distanceSum + squareSum) / 2;
    yield snapshot(`Combine: (${distanceSum} + ${squareSum}) / 2 = ${hyperWiener}.`, 4, {
        distanceSum,
        squareSum,
        hyperWiener,
    });

    yield snapshot(`The hyper-Wiener index is ${hyperWiener}.`, 5, { hyperWiener });
}

const module: AlgorithmModule = {
    id: "hyper-wiener-index",
    name: "Hyper-Wiener Index",
    category: "graph",
    complexity: { time: "O(V (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph",
        "run a BFS from each vertex to get d(i, j)",
        "for each source i, add the sum of d(i, j) to W",
        "for each source i, add the sum of d(i, j)^2 to WW",
        "combine: (W + WW) / 2",
        "done: the hyper-Wiener index",
    ],
    education: {
        intuition:
            "The Wiener index adds up distances, so two graphs with the same average distance look alike. Squaring each distance first punishes far pairs much more, and adding the two sums captures both the average and the spread. The final halving accounts for counting each unordered pair twice.",
        invariants: [
            "Every BFS row is summed once into W and once into WW.",
            "The squared sum is never smaller than the plain sum for integer distances.",
            "Halving the combined total turns ordered pairs into unordered contributions.",
        ],
        correctness:
            "Each BFS returns exact shortest-path distances in an unweighted graph, so summing a row gives the exact contribution of that source to W and summing the squares gives its contribution to WW. Adding all rows covers every ordered pair exactly once, and dividing by two matches the definition of the hyper-Wiener index.",
        complexityRationale:
            "The V BFS runs cost O(V + E) each, so O(V (V + E)) overall. The row scans add O(V) per source. The adjacency list holds O(V + E) entries, and each frame repeats the vertex and edge lists.",
        uses: [
            "Comparing molecular graphs that share a Wiener index",
            "Quantifying the spread of distances in a network",
            "Teaching the difference between linear and quadratic distance weighting",
        ],
        references: [
            "M. Randic, Novel molecular descriptor for structure-property studies, Chemical Physics Letters 211 (1993)",
            "D. J. Klein, I. Lukovits, and I. Gutman, On the definition of the hyper-Wiener index for cycle-containing structures, Journal of Chemical Information and Computer Sciences 35 (1995)",
            "H. Wiener, Structural determination of paraffin boiling points, Journal of the American Chemical Society 69 (1947)",
        ],
        workedExample:
            "On a path 0-1-2 the ordered distances are 0, 1, 2 for source 0. The row sums are 3 and the squared sums are 5. Source 1 has distances 1, 0, 1 with sums 2 and 2, and source 2 mirrors source 0. Totals are W = 8 and WW = 12, so the hyper-Wiener index is (8 + 12) / 2 = 10.",
    },
};

export default module;
