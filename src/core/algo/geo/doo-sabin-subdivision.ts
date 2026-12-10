/**
 * doo-sabin-subdivision.ts – Doo-Sabin subdivision
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Doo-Sabin is a dual subdivision scheme for polygon meshes. Each original
 * face gets a face point, each edge a midpoint, and each vertex a blended
 * vertex point
 *
 *   V' = (F + 2R + (n − 3)V) / n
 *
 * where F averages the incident face points, R averages the incident edge
 * midpoints, and n is the vertex valence. Every corner of every original face
 * then spawns a new quad connecting its vertex point, the next edge midpoint,
 * the face point, and the previous edge midpoint. One step turns any mesh into
 * a smoother quad mesh.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + F) – one pass over the mesh
 *   Space: O(V + E + F) for the new points and faces
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Face points are PINK (active).
 *   - Edge midpoints are CYAN (comparing).
 *   - Vertex points are BLUE (pivot).
 *   - The refined mesh is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every new face is a quad.
 *   - The Euler characteristic is unchanged.
 *   - New points lie in the convex hull of the old vertices.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Mesh {
    vertices: Vec3[];
    faces: number[][];
}

const DEFAULT_MESH: Mesh = {
    vertices: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
    ],
    faces: [
        [0, 3, 2, 1],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [1, 2, 6, 5],
        [2, 3, 7, 6],
        [3, 0, 4, 7],
    ],
};

function average(points: Vec3[]): Vec3 {
    if (points.length === 0) {
        return [0, 0, 0];
    }
    const sum = points.reduce<Vec3>(
        (acc, point) => [acc[0] + point[0], acc[1] + point[1], acc[2] + point[2]],
        [0, 0, 0],
    );
    return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
}

function midpoint(a: Vec3, b: Vec3): Vec3 {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

function edgeKey(a: number, b: number): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function project(point: Vec3): [number, number] {
    return [(point[0] + 0.5 * point[2]) * 40, -(point[1] + 0.5 * point[2]) * 40];
}

/**
 * The Doo-Sabin generator.
 *
 * @param input `{ vertices, faces }` – a polygon mesh with 3D vertices.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<Mesh> | null) ?? {};
    const vertices: Vec3[] = (task.vertices ?? DEFAULT_MESH.vertices).map(
        (point) => [Number(point[0]), Number(point[1]), Number(point[2])] as Vec3,
    );
    const faces: number[][] = (task.faces ?? DEFAULT_MESH.faces).map((face) =>
        face.map(Number).filter((index) => index >= 0 && index < vertices.length),
    );

    const facePoints: Vec3[] = faces.map((face) =>
        average(face.map((index) => vertices[index] ?? [0, 0, 0])),
    );

    const edges = new Map<string, { a: number; b: number; faces: number[] }>();
    faces.forEach((face, faceIndex) => {
        for (let i = 0; i < face.length; i += 1) {
            const a = face[i] ?? 0;
            const b = face[(i + 1) % face.length] ?? 0;
            const key = edgeKey(a, b);
            const entry = edges.get(key) ?? { a: Math.min(a, b), b: Math.max(a, b), faces: [] };
            entry.faces.push(faceIndex);
            edges.set(key, entry);
        }
    });
    const edgeKeys = [...edges.keys()].sort();
    const edgePoints = new Map<string, Vec3>();
    for (const key of edgeKeys) {
        const entry = edges.get(key);
        if (entry) {
            edgePoints.set(key, midpoint(vertices[entry.a] ?? [0, 0, 0], vertices[entry.b] ?? [0, 0, 0]));
        }
    }

    const vertexPoints: Vec3[] = vertices.map((point, vertexIndex) => {
        const incidentFaces: number[] = [];
        const incidentEdges: string[] = [];
        for (const key of edgeKeys) {
            const entry = edges.get(key);
            if (entry && (entry.a === vertexIndex || entry.b === vertexIndex)) {
                incidentEdges.push(key);
            }
        }
        faces.forEach((face, faceIndex) => {
            if (face.includes(vertexIndex)) {
                incidentFaces.push(faceIndex);
            }
        });
        const n = Math.max(1, incidentEdges.length);
        const F = average(incidentFaces.map((index) => facePoints[index] ?? [0, 0, 0]));
        const R = average(incidentEdges.map((key) => edgePoints.get(key) ?? [0, 0, 0]));
        return [
            (F[0] + 2 * R[0] + (n - 3) * point[0]) / n,
            (F[1] + 2 * R[1] + (n - 3) * point[1]) / n,
            (F[2] + 2 * R[2] + (n - 3) * point[2]) / n,
        ];
    });

    const newPoints: Vec3[] = [];
    const pointIndex = new Map<string, number>();
    const addPoint = (key: string, position: Vec3): number => {
        const existing = pointIndex.get(key);
        if (existing !== undefined) {
            return existing;
        }
        const index = newPoints.length;
        pointIndex.set(key, index);
        newPoints.push(position);
        return index;
    };

    vertices.forEach((point, index) => addPoint(`v-${index}`, vertexPoints[index] ?? point));
    for (const key of edgeKeys) {
        addPoint(`e-${key}`, edgePoints.get(key) ?? [0, 0, 0]);
    }
    facePoints.forEach((point, index) => addPoint(`f-${index}`, point));

    const newFaces: number[][] = [];
    faces.forEach((face, faceIndex) => {
        const count = face.length;
        for (let i = 0; i < count; i += 1) {
            const current = face[i] ?? 0;
            const next = face[(i + 1) % count] ?? 0;
            const previous = face[(i - 1 + count) % count] ?? 0;
            const quad = [
                addPoint(`v-${current}`, vertexPoints[current] ?? [0, 0, 0]),
                addPoint(`e-${edgeKey(current, next)}`, edgePoints.get(edgeKey(current, next)) ?? [0, 0, 0]),
                addPoint(`f-${faceIndex}`, facePoints[faceIndex] ?? [0, 0, 0]),
                addPoint(`e-${edgeKey(previous, current)}`, edgePoints.get(edgeKey(previous, current)) ?? [0, 0, 0]),
            ];
            newFaces.push(quad);
        }
    });

    const newEdges = new Map<string, [number, number]>();
    for (const face of newFaces) {
        for (let i = 0; i < face.length; i += 1) {
            const a = face[i] ?? 0;
            const b = face[(i + 1) % face.length] ?? 0;
            newEdges.set(edgeKey(a, b), [Math.min(a, b), Math.max(a, b)]);
        }
    }
    const euler = newPoints.length - newEdges.size + newFaces.length;

    let step = 0;
    const node = (id: string, point: Vec3, state: VisualEntity["state"], label: string): VisualEntity => {
        const [x, y] = project(point);
        return {
            id,
            type: "node" as const,
            label,
            value: [point[0], point[1], point[2]],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { x: point[0], y: point[1], z: point[2] },
        };
    };

    const originalNodes = vertices.map((point, index) => node(`ov-${index}`, point, "unvisited", `v${index}`));
    const faceNodes = facePoints.map((point, index) => node(`fp-${index}`, point, "active", `f${index}`));
    const edgeNodes = edgeKeys.map((key, index) => {
        const point = edgePoints.get(key) ?? [0, 0, 0];
        return node(`ep-${index}`, point, "comparing", `e${index}`);
    });
    const vertexNodes = vertexPoints.map((point, index) => node(`vp-${index}`, point, "pivot", `v'${index}`));
    const newNodes = newPoints.map((point, index) => node(`n-${index}`, point, "sorted", `${index}`));

    const originalEdges: VisualEdge[] = [];
    for (const key of edgeKeys) {
        const entry = edges.get(key);
        if (entry) {
            originalEdges.push({
                id: `oe-${key}`,
                sourceId: `ov-${entry.a}`,
                targetId: `ov-${entry.b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    const newEdgeEntities: VisualEdge[] = [...newEdges.values()].map(([a, b]) => ({
        id: `ne-${a}-${b}`,
        sourceId: `n-${a}`,
        targetId: `n-${b}`,
        label: "",
        state: "path",
        directed: false,
    }));

    const frame = (
        line: number,
        description: string,
        entities: VisualEntity[],
        edges: VisualEdge[],
        meta: Record<string, number | string | boolean | number[][]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges,
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(0, `Start from a mesh with ${vertices.length} vertices and ${faces.length} faces.`, [...originalNodes], originalEdges, {
        vertices: vertices.length,
        faces: faces.length,
        edges: edgeKeys.length,
    });
    step += 1;

    yield frame(1, "Compute a point inside every face.", [...originalNodes, ...faceNodes], originalEdges, {
        facePoints: facePoints.length,
    });
    step += 1;

    yield frame(2, "Compute the midpoint of every edge.", [...originalNodes, ...faceNodes, ...edgeNodes], originalEdges, {
        edgePoints: edgePoints.size,
    });
    step += 1;

    yield frame(3, "Blend each vertex from its incident faces and edges.", [...originalNodes, ...faceNodes, ...edgeNodes, ...vertexNodes], originalEdges, {
        vertexPoints: vertexPoints.length,
    });
    step += 1;

    yield frame(4, "For every corner connect vertex, edge, face, edge points.", newNodes, newEdgeEntities, {
        newVertices: newPoints.length,
        newFaces: newFaces.length,
    });
    step += 1;

    yield frame(5, "Replace the mesh with the new quad faces.", newNodes, newEdgeEntities, {
        vertexCount: newPoints.length,
        edgeCount: newEdges.size,
        faceCount: newFaces.length,
        euler,
    });
    step += 1;

    yield frame(6, `Done: ${newFaces.length} quads, Euler characteristic ${euler}.`, newNodes, newEdgeEntities, {
        vertexCount: newPoints.length,
        edgeCount: newEdges.size,
        faceCount: newFaces.length,
        euler,
        vertices: newPoints.map((point) => [...point]),
        faces: newFaces.map((face) => [...face]),
    });
}

/** The Doo-Sabin module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Doo-Sabin is the dual of Catmull-Clark. Rather than splitting faces into smaller copies, it shrinks every face toward its center and stitches the gaps with quads around each corner. The result is a smoother quad mesh with the same topology.",
        invariants: [
            "Every corner of the old mesh becomes exactly one new quad.",
            "Each old edge is shared by two new quads, so the new mesh stays closed.",
            "The Euler characteristic V − E + F is preserved.",
        ],
        correctness:
            "The new points are affine combinations of old vertices: face points average a face, edge points average two vertices, and vertex points average incident face and edge points with weights summing to one. The corner quads glue along shared edge points and vertex points, reproducing the original adjacency. Since the construction is a continuous affine map on the mesh, it preserves the topological type and produces a valid quad mesh.",
        complexityRationale:
            "Each face, edge, and vertex is visited a constant number of times, and each new quad is built from four constant-time lookups. The new mesh has one vertex per old vertex, edge, and face, so storage is linear in the input size.",
        uses: [
            "Smoothing polygonal models for rendering",
            "Generating quad meshes from arbitrary polygon soups",
            "Multiresolution editing of subdivision surfaces",
        ],
        references: [
            "Doo and Sabin, Behaviour of Recursive Division Surfaces near Extraordinary Points, Computer-Aided Design 10 (1978)",
            "Catmull and Clark, Recursively Generated B-Spline Surfaces on Arbitrary Topological Meshes, Computer-Aided Design 10 (1978)",
        ],
        workedExample:
            "A cube has 8 vertices, 12 edges, and 6 faces, so the refined mesh has 8 + 12 + 6 = 26 vertices and 6 · 4 = 24 quad faces. Euler's formula gives 26 − 48 + 24 = 2, matching the sphere topology of the cube.",
    },

    id: "doo-sabin-subdivision",
    name: "Doo-Sabin Subdivision",
    category: "geometry",
    complexity: { time: "O(V + E + F)", space: "O(V + E + F)" },
    defaultInput: DEFAULT_MESH,
    visualType: "graph",
    run,
    pseudocode: [
        "start from the polygon mesh",
        "compute a point inside every face",
        "compute the midpoint of every edge",
        "blend each vertex from its faces and edges",
        "for every corner connect vertex, edge, face, edge",
        "replace the mesh with the new quad faces",
        "done: one Doo-Sabin refinement step",
    ],
};

export default module;
