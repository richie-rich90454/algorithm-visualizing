/**
 * loop-subdivision.ts - Loop Subdivision
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Loop subdivision refines a triangle mesh. Each edge gains a point
 *
 *   e = 3/8·(a + b) + 1/8·(c + d)
 *
 * where c and d are the opposite corners of the two adjacent triangles. Each
 * original vertex v of degree n moves to
 *
 *   v' = (1 - n·β)·v + β·Σ neighbors,   β = (1/n)·(5/8 - (3/8 + 1/4·cos(2π/n))²)
 *
 * and every triangle is split into four by its three edge points.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + F)
 *   Space: O(V + E + F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Original vertices are nodes and mesh edges are shown between them.
 *   - The edge being split is YELLOW (comparing) and its opposite corners PINK.
 *   - New edge points and moved vertices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The mesh stays closed and keeps its Euler characteristic.
 *   - Every new point is an affine combination of old points with weights that
 *     sum to one, so it stays inside the convex hull.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Point {
    x: number;
    y: number;
}

interface MeshFrame {
    vertices: Point[];
    faces: Array<[number, number, number]>;
}

const key = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

/**
 * Collect the unique edges of a triangle mesh and their opposite corners.
 *
 * @param mesh Vertices and triangular faces.
 * @returns Edge map from "a-b" to the endpoints and opposite vertices.
 */
function collectEdges(mesh: MeshFrame): Map<string, { a: number; b: number; opposite: number[] }> {
    const edges = new Map<string, { a: number; b: number; opposite: number[] }>();
    for (const [i, j, k] of mesh.faces) {
        const add = (u: number, v: number, w: number): void => {
            const k2 = key(u, v);
            const entry = edges.get(k2) ?? { a: Math.min(u, v), b: Math.max(u, v), opposite: [] };
            entry.opposite.push(w);
            edges.set(k2, entry);
        };
        add(i, j, k);
        add(j, k, i);
        add(k, i, j);
    }
    return edges;
}

/**
 * Build vertex nodes at the supplied positions.
 *
 * @param positions Vertex positions.
 * @param states Effective state per vertex.
 * @returns Node entities.
 */
function vertexNodes(positions: Point[], states: EntityState[]): VisualEntity[] {
    return positions.map((p, i) => ({
        id: `v-${i}`,
        type: "node" as const,
        label: String(i),
        value: [p.x, p.y],
        state: states[i] ?? "idle",
        x: p.x,
        y: p.y,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
}

/**
 * The Loop subdivision generator.
 *
 * @param input `{ mesh }` with vertices and triangular faces.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            mesh?: { vertices?: Point[]; faces?: Array<[number, number, number]> };
        } | null) ?? {};
    const mesh: MeshFrame = {
        vertices: task.mesh?.vertices ?? [
            { x: 70, y: 30 },
            { x: 20, y: 140 },
            { x: 170, y: 130 },
            { x: 95, y: 85 },
        ],
        faces: task.mesh?.faces ?? [
            [0, 1, 2],
            [0, 1, 3],
            [0, 2, 3],
            [1, 2, 3],
        ],
    };
    const positions = mesh.vertices.map((p) => ({ ...p }));
    const edgeMap = collectEdges(mesh);
    const edgePoints = new Map<string, Point>();
    const states = new Array<EntityState>(positions.length).fill("idle");
    let step = 0;

    const originalEdges = (): VisualEdge[] =>
        [...edgeMap.entries()].map(([k, e]) => ({
            id: `oe-${k}`,
            sourceId: `v-${e.a}`,
            targetId: `v-${e.b}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));

    const entities = (extraPoints: VisualEntity[] = []): VisualEntity[] => [
        ...vertexNodes(positions, states),
        ...extraPoints,
    ];

    const edgePointNodes = (active: string | null): VisualEntity[] =>
        [...edgePoints.entries()].map(([k, p]) => ({
            id: `e-${k}`,
            type: "node" as const,
            label: "e",
            value: [p.x, p.y],
            state: (k === active ? "comparing" : "sorted") as EntityState,
            x: p.x,
            y: p.y,
            width: 0,
            height: 0,
            metadata: { edge: k },
        }));

    yield {
        stepNumber: step++,
        entities: entities(),
        edges: originalEdges(),
        description: `Set up a triangle mesh with ${positions.length} vertices and ${mesh.faces.length} faces.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { vertices: positions.length, faces: mesh.faces.length },
    };

    for (const [k, edge] of edgeMap) {
        const pa = positions[edge.a] ?? { x: 0, y: 0 };
        const pb = positions[edge.b] ?? { x: 0, y: 0 };
        const c = positions[edge.opposite[0] ?? -1] ?? pa;
        const d = positions[edge.opposite[1] ?? -1] ?? pb;
        const point =
            edge.opposite.length >= 2
                ? {
                      x: 0.375 * (pa.x + pb.x) + 0.125 * (c.x + d.x),
                      y: 0.375 * (pa.y + pb.y) + 0.125 * (c.y + d.y),
                  }
                : { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
        edgePoints.set(k, point);

        const edgeEntities = originalEdges().map((e) =>
            e.id === `oe-${k}` ? { ...e, state: "comparing" as EntityState } : e,
        );
        const highlight = new Map<number, EntityState>([
            [edge.a, "comparing"],
            [edge.b, "comparing"],
        ]);
        if (edge.opposite[0] !== undefined) highlight.set(edge.opposite[0], "highlight");
        if (edge.opposite[1] !== undefined) highlight.set(edge.opposite[1], "highlight");
        const saved = [...states];
        for (const [i, s] of highlight) states[i] = s;

        yield {
            stepNumber: step++,
            entities: entities(edgePointNodes(k)),
            edges: edgeEntities,
            description: `Edge ${edge.a}-${edge.b}: new point = 3/8·(a+b) + 1/8·(c+d).`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { edge: k, x: point.x, y: point.y },
        };

        for (let i = 0; i < states.length; i += 1) states[i] = saved[i] ?? "idle";
    }

    // Loop's vertex mask is applied simultaneously, so read the old positions.
    const oldPositions = positions.map((p) => ({ ...p }));
    for (let v = 0; v < positions.length; v += 1) {
        const neighbors: number[] = [];
        for (const edge of edgeMap.values()) {
            if (edge.a === v) neighbors.push(edge.b);
            else if (edge.b === v) neighbors.push(edge.a);
        }
        const n = neighbors.length;
        if (n === 0) continue;
        const beta = (1 / n) * (5 / 8 - (3 / 8 + 0.25 * Math.cos((2 * Math.PI) / n)) ** 2);
        states[v] = "comparing";
        yield {
            stepNumber: step++,
            entities: entities(edgePointNodes(null)),
            edges: originalEdges(),
            description: `Vertex ${v} has degree ${n}: β = (1/${n})·(5/8 - (3/8 + 1/4·cos(2π/${n}))²) = ${beta.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { vertex: v, degree: n, beta },
        };

        const p = oldPositions[v] ?? { x: 0, y: 0 };
        let sx = 0;
        let sy = 0;
        for (const j of neighbors) {
            sx += oldPositions[j]?.x ?? 0;
            sy += oldPositions[j]?.y ?? 0;
        }
        positions[v] = {
            x: (1 - n * beta) * p.x + beta * sx,
            y: (1 - n * beta) * p.y + beta * sy,
        };
        states[v] = "sorted";
        yield {
            stepNumber: step++,
            entities: entities(edgePointNodes(null)),
            edges: originalEdges(),
            description: `Move vertex ${v} toward its neighbors: v' = (1 - ${n}·β)·v + β·Σ neighbors.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { vertex: v, x: positions[v]?.x ?? 0, y: positions[v]?.y ?? 0 },
        };
    }

    const newPositions: Point[] = [
        ...positions,
        ...[...edgePoints.entries()].map(([, p]) => ({ ...p })),
    ];
    const indexOfEdgePoint = new Map<string, number>();
    let nextIndex = positions.length;
    for (const k of edgePoints.keys()) {
        indexOfEdgePoint.set(k, nextIndex);
        nextIndex += 1;
    }

    const newFaces: Array<[number, number, number]> = [];
    for (const [a, b, c] of mesh.faces) {
        const ab = indexOfEdgePoint.get(key(a, b)) ?? a;
        const bc = indexOfEdgePoint.get(key(b, c)) ?? b;
        const ca = indexOfEdgePoint.get(key(c, a)) ?? c;
        newFaces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }

    const newEdgeKeys = new Set<string>();
    for (const [a, b, c] of newFaces) {
        newEdgeKeys.add(key(a, b));
        newEdgeKeys.add(key(b, c));
        newEdgeKeys.add(key(c, a));
    }
    const newEdges: VisualEdge[] = [...newEdgeKeys].map((k) => {
        const [a, b] = k.split("-").map(Number);
        return {
            id: `ne-${k}`,
            sourceId: `v-${a}`,
            targetId: `v-${b}`,
            label: "",
            state: "sorted" as EntityState,
            directed: false,
        };
    });

    const finalNodes: VisualEntity[] = newPositions.map((p, i) => ({
        id: `v-${i}`,
        type: "node" as const,
        label: i < positions.length ? String(i) : "e",
        value: [p.x, p.y],
        state: i < positions.length ? "sorted" : "visited",
        x: p.x,
        y: p.y,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));

    yield {
        stepNumber: step++,
        entities: finalNodes,
        edges: newEdges,
        description: `Split every triangle into four: ${newFaces.length} faces and ${newEdges.length} edges.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { faces: newFaces.length, edges: newEdges.length },
    };

    yield {
        stepNumber: step++,
        entities: finalNodes,
        edges: newEdges,
        description: `Done: ${newPositions.length} vertices, ${newEdges.length} edges, ${newFaces.length} faces.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            vertices: newPositions.length,
            edges: newEdges.length,
            faces: newFaces.length,
            euler: newPositions.length - newEdges.length + newFaces.length,
        } satisfies Record<string, MetaValue>,
    };
}

/** The Loop subdivision module, registered with the engine. */
const module: AlgorithmModule = {
    id: "loop-subdivision",
    name: "Loop Subdivision",
    category: "geometry",
    complexity: { time: "O(V + E + F)", space: "O(V + E + F)" },
    defaultInput: {
        mesh: {
            vertices: [
                { x: 70, y: 30 },
                { x: 20, y: 140 },
                { x: 170, y: 130 },
                { x: 95, y: 85 },
            ],
            faces: [
                [0, 1, 2],
                [0, 1, 3],
                [0, 2, 3],
                [1, 2, 3],
            ],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up the triangle mesh with vertices, edges, and faces",
        "for each edge: place a new vertex at 3/8·(a+b) + 1/8·(c+d) using the opposite corners",
        "for each original vertex v of degree n: move v to (1 - n·β)·v + β·sum of its neighbors",
        "β <- (1/n)·(5/8 - (3/8 + 1/4·cos(2π/n))²)",
        "split every triangle into four by joining its corners to the edge points",
        "done: the subdivided triangle mesh",
    ],
    education: {
        intuition:
            "Loop subdivision smooths a triangle mesh by inserting a point on every edge and nudging every original vertex toward the average of its neighbors. Repeating the step converges to a smooth limit surface, and the mesh stays closed because each edge is shared by the same triangles before and after.",
        invariants: [
            "Every new edge point is an affine combination of old vertices with weights summing to one.",
            "Every moved vertex keeps weights summing to one.",
            "Each old triangle becomes exactly four new triangles.",
        ],
        correctness:
            "The edge rule places the new point according to the two adjacent triangles, matching the cubic B-spline mask along the edge. The vertex rule is the Loop mask whose β makes the scheme C2 away from extraordinary vertices. Because the four-way split preserves adjacency and each edge is split once, the result is a valid closed triangle mesh approximating the same surface.",
        complexityRationale:
            "One pass over vertices, edges, and faces does constant work per element, so time is linear. The new mesh stores a constant multiple of the old elements.",
        uses: [
            "Smooth surface generation in modeling and rendering",
            "Mesh refinement before simulation",
            "Teaching subdivision schemes and mesh data structures",
        ],
        references: [
            "Loop, Smooth Subdivision Surfaces Based on Triangles, 1987",
            "Warren and Weimer, Subdivision Methods for Geometric Design",
        ],
        workedExample:
            "A tetrahedron has 4 vertices, 6 edges, and 4 faces. One Loop step yields 10 vertices, 24 edges, and 16 faces, and the Euler characteristic stays 4-6+4 = 10-24+16 = 2.",
    },
};

export default module;
