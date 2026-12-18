/**
 * laplacian-mesh-smoothing.ts – Laplacian Mesh Smoothing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each vertex is pulled toward the average of its neighbors:
 *
 *   V'[v] = (1 - lambda) * V[v] + lambda * mean(V[neighbors(v)])
 *
 * Iterating this diffusion removes high-frequency noise but also shrinks the
 * mesh, which is the classic behavior of the umbrella operator.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (V + E))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being updated is YELLOW (comparing).
 *   - Its neighbors are BLUE (active).
 *   - Edges are drawn as the mesh connectivity (layout "point").
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_VERTICES: Pt[] = [
    [0, 0],
    [3, 0.5],
    [4, 3],
    [2, 5],
    [-1, 4],
    [-2, 1.5],
];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
];

function vertexNodes(vertices: Pt[], states: Map<number, EntityState>): VisualEntity[] {
    return vertices.map((point, index) => ({
        id: `v-${index}`,
        type: "node",
        label: String(index),
        value: [point[0], point[1]],
        state: states.get(index) ?? "idle",
        x: point[0] * 50,
        y: -point[1] * 50,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function meshEdges(edges: Array<[number, number]>, states: Map<number, EntityState> = new Map()) {
    return edges.map(([a, b], index) => ({
        id: `e-${a}-${b}`,
        sourceId: `v-${a}`,
        targetId: `v-${b}`,
        label: "",
        state: states.get(index) ?? "idle",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: Pt[];
            edges?: Array<[number, number]>;
            lambda?: number;
            iterations?: number;
        } | null) ?? {};
    const vertices = (task.vertices ?? DEFAULT_VERTICES).map((point) => [...point] as Pt);
    const edges = task.edges ?? DEFAULT_EDGES;
    const lambda = typeof task.lambda === "number" ? task.lambda : 0.5;
    const iterations =
        typeof task.iterations === "number"
            ? Math.max(0, Math.min(20, Math.floor(task.iterations)))
            : 4;
    const n = vertices.length;

    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of edges) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }

    let step = 0;
    let current = vertices.map((point) => [...point] as Pt);

    yield {
        stepNumber: step,
        entities: vertexNodes(current, new Map()),
        edges: meshEdges(edges),
        description: `${n} vertices, ${edges.length} edges, lambda = ${lambda}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: current.map((point) => [...point]) },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: vertexNodes(current, new Map()),
            edges: meshEdges(edges),
            description: `Iteration ${iteration} of ${iterations}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { iteration },
        };
        step += 1;

        const next = current.map((point) => [...point] as Pt);

        for (let v = 0; v < n; v += 1) {
            const focused = new Map<number, EntityState>([[v, "comparing"]]);
            for (const neighbor of adjacency[v] ?? []) {
                focused.set(neighbor, "active");
            }
            yield {
                stepNumber: step,
                entities: vertexNodes(current, focused),
                edges: meshEdges(edges),
                description: `Update vertex ${v}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { vertex: v },
            };
            step += 1;

            const neighbors = adjacency[v] ?? [];
            let ax = 0;
            let ay = 0;
            for (const neighbor of neighbors) {
                const point = current[neighbor] ?? [0, 0];
                ax += point[0];
                ay += point[1];
            }
            const count = Math.max(1, neighbors.length);
            ax /= count;
            ay /= count;

            yield {
                stepNumber: step,
                entities: vertexNodes(current, focused),
                edges: meshEdges(edges),
                description: `Average of ${neighbors.length} neighbors = (${ax.toFixed(3)}, ${ay.toFixed(3)}).`,
                codeLineNumber: 3,
                layout: "point",
                meta: { vertex: v, average: [ax, ay] },
            };
            step += 1;

            const here = current[v] ?? [0, 0];
            next[v] = [(1 - lambda) * here[0] + lambda * ax, (1 - lambda) * here[1] + lambda * ay];
            yield {
                stepNumber: step,
                entities: vertexNodes(
                    current.map((point, index) => (index === v ? next[v]! : point)),
                    focused,
                ),
                edges: meshEdges(edges),
                description: `V'[${v}] = (${next[v]?.[0].toFixed(3)}, ${next[v]?.[1].toFixed(3)}).`,
                codeLineNumber: 4,
                layout: "point",
                meta: { vertex: v, value: [...(next[v] ?? [0, 0])] },
            };
            step += 1;
        }

        current = next;
        yield {
            stepNumber: step,
            entities: vertexNodes(
                current,
                new Map<number, EntityState>(
                    current.map((_, index) => [index, "sorted"] as [number, EntityState]),
                ),
            ),
            edges: meshEdges(edges),
            description: `Replace all vertices with the computed positions.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { iteration, vertices: current.map((point) => [...point]) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: vertexNodes(
            current,
            new Map<number, EntityState>(
                current.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
        ),
        edges: meshEdges(edges),
        description: `Smoothed mesh after ${iterations} iterations.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { vertices: current.map((point) => [...point]) },
    };
}

const module: AlgorithmModule = {
    id: "laplacian-mesh-smoothing",
    name: "Laplacian Mesh Smoothing",
    category: "geometry",
    complexity: { time: "O(iterations · (V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        lambda: 0.5,
        iterations: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given vertices V and adjacency E",
        "for iteration from 1 to maxIterations:",
        "  for each vertex v:",
        "    average <- mean of the positions of the neighbors of v",
        "    V'[v] <- (1 - lambda) * V[v] + lambda * average",
        "  replace V with V'",
        "done: smoothed mesh after maxIterations",
    ],
    education: {
        intuition:
            "The Laplacian of a mesh measures how far each vertex is from the average of its neighbors. Moving each vertex a fraction lambda along that difference is a diffusion step: sharp noise averages out, while large-scale shape changes slowly.",
        invariants: [
            "Each new vertex is a convex combination of its old position and its neighbors when 0 <= lambda <= 1.",
            "The centroid of the vertices is preserved by the uniform update.",
            "Edges keep their endpoints; only positions change.",
        ],
        correctness:
            "The update is a single step of Jacobi iteration on the linear system L V = 0, where L is the graph Laplacian. Repeated application converges to the null space of L, namely constant coordinates per connected component, which is the centroid. For 0 <= lambda <= 1 each step is a convex combination, so no vertex can leave the hull of its closed neighborhood.",
        complexityRationale:
            "Each iteration touches every vertex and every edge once, so an iteration is O(V + E) and the total is O(iterations * (V + E)). The mesh representation uses O(V + E) space.",
        uses: [
            "Removing scanner noise from meshes",
            "Relaxing triangulations before remeshing",
            "Building blocks for Taubin smoothing and spectral geometry",
        ],
        references: [
            "Taubin, A Signal Processing Approach to Fair Surface Design, 1995",
            "Botsch et al., Polygon Mesh Processing, Chapter 4",
        ],
        workedExample:
            "On a noisy hexagon, one iteration with lambda = 0.5 moves each corner halfway toward the midpoint of its two neighbors, visibly rounding the ring while keeping its centroid fixed.",
    },
};

export default module;
