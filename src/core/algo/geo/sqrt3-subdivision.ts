/**
 * sqrt3-subdivision.ts – √3 Subdivision of a Triangle Mesh
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * √3 subdivision refines a triangle mesh in two phases. First every triangle
 * gains a centroid and is split into three triangles, which triples the face
 * count. Then every interior original edge is flipped to join the two
 * centroids that now sit across it, restoring a well-shaped triangulation.
 * Original vertices are relaxed toward their neighbors with
 *
 *   alpha(n) = (4 - 2·cos(2π/n)) / 9
 *
 * so that the limit surface is smooth. Boundary vertices and boundary edges
 * are left untouched.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + F)
 *   Space: O(V + F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Original vertices are BLUE (active).
 *   - New centroids are PINK (highlight).
 *   - Flipped edges are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Face count triples: F' = 3F.
 *   - Vertex count grows by one per face: V' = V + F.
 *   - For a disk mesh the Euler characteristic V - E + F stays 1.
 */

import type {
    AlgorithmModule,
    EntityState,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface MeshInput {
    vertices?: Array<[number, number]>;
    faces?: number[][];
}

const DEFAULT_VERTICES: Array<[number, number]> = [
    [1, 1],
    [0, 0],
    [3, 0],
    [3, 2],
    [0, 2],
];

const DEFAULT_FACES: number[][] = [
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 4],
    [0, 4, 1],
];

/** Sorted, duplicate-free face key. */
function faceKey(face: number[]): string {
    return face.slice(0, 3).sort((a, b) => a - b).join("-");
}

/** Unique undirected edges of a face list, as sorted index pairs. */
function meshEdges(faces: number[][]): Array<[number, number]> {
    const seen = new Set<string>();
    const result: Array<[number, number]> = [];
    for (const face of faces) {
        for (let i = 0; i < 3; i += 1) {
            const a = face[i] ?? 0;
            const b = face[(i + 1) % 3] ?? 0;
            const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
            if (!seen.has(key)) {
                seen.add(key);
                result.push([Math.min(a, b), Math.max(a, b)]);
            }
        }
    }
    return result.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
}

/** Count how many faces contain each undirected edge. */
function edgeUseCounts(faces: number[][]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const [a, b] of meshEdges(faces)) {
        const key = `${a}-${b}`;
        let count = 0;
        for (const face of faces) {
            if (face.includes(a) && face.includes(b)) {
                count += 1;
            }
        }
        counts.set(key, count);
    }
    return counts;
}

/** Remove the first face with the given canonical key. */
function removeFace(faces: number[][], key: string): void {
    const index = faces.findIndex((face) => faceKey(face) === key);
    if (index >= 0) {
        faces.splice(index, 1);
    }
}

/** Build the frame's node and edge entities for the current mesh. */
function makeMesh(
    vertices: Array<[number, number]>,
    faces: number[][],
    vertexStates: Map<number, EntityState>,
    edgeStates: Map<string, EntityState>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = vertices.map(([x, y], index) => ({
        id: `v-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: vertexStates.get(index) ?? "unvisited",
        x: x * 40,
        y: -y * 40,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    const edges: VisualEdge[] = meshEdges(faces).map(([a, b]) => ({
        id: `e-${a}-${b}`,
        sourceId: `v-${a}`,
        targetId: `v-${b}`,
        label: "",
        state: edgeStates.get(`${a}-${b}`) ?? "idle",
        directed: false,
    }));
    return { entities, edges };
}

/** The √3 subdivision generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MeshInput | null) ?? {};
    const vertices: Array<[number, number]> = (task.vertices ?? DEFAULT_VERTICES).map(
        ([x, y]) => [x, y],
    );
    let faces: number[][] = (task.faces ?? DEFAULT_FACES).map((face) =>
        face.slice(0, 3),
    );
    let step = 0;

    const emit = (
        line: number,
        description: string,
        vertexStates: Map<number, EntityState> = new Map(),
        edgeStates: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const mesh = makeMesh(vertices, faces, vertexStates, edgeStates);
        return {
            stepNumber: step++,
            entities: mesh.entities,
            edges: mesh.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: vertices.length,
                faces: faces.length,
                edges: mesh.edges.length,
                ...extra,
            },
        };
    };

    yield emit(0, `Start with ${vertices.length} vertices and ${faces.length} triangles.`);

    const originalFaces = faces.map((face) => face.slice());
    const centroidIndex: number[] = [];
    for (let f = 0; f < originalFaces.length; f += 1) {
        const face = originalFaces[f] ?? [0, 0, 0];
        const cx =
            ((vertices[face[0]!]?.[0] ?? 0) +
                (vertices[face[1]!]?.[0] ?? 0) +
                (vertices[face[2]!]?.[0] ?? 0)) /
            3;
        const cy =
            ((vertices[face[0]!]?.[1] ?? 0) +
                (vertices[face[1]!]?.[1] ?? 0) +
                (vertices[face[2]!]?.[1] ?? 0)) /
            3;
        centroidIndex.push(vertices.length);
        vertices.push([cx, cy]);
    }
    yield emit(
        1,
        `Inserted ${centroidIndex.length} face centroids as new vertices.`,
        new Map<number, EntityState>(centroidIndex.map((index) => [index, "highlight"])),
    );

    faces = [];
    for (let f = 0; f < originalFaces.length; f += 1) {
        const [a, b, c] = originalFaces[f] ?? [0, 0, 0];
        const g = centroidIndex[f] ?? 0;
        faces.push([a!, b!, g], [b!, c!, g], [c!, a!, g]);
    }
    yield emit(
        2,
        `Split every triangle through its centroid: ${faces.length} triangles now.`,
        new Map<number, EntityState>(centroidIndex.map((index) => [index, "highlight"])),
    );

    const originalEdgeCounts = edgeUseCounts(originalFaces);
    const boundaryVertices = new Set<number>();
    for (const [a, b] of meshEdges(originalFaces)) {
        if ((originalEdgeCounts.get(`${a}-${b}`) ?? 0) === 1) {
            boundaryVertices.add(a);
            boundaryVertices.add(b);
        }
    }
    yield emit(
        3,
        boundaryVertices.size > 0
            ? `Boundary vertices ${[...boundaryVertices].sort((a, b) => a - b).join(", ")} stay fixed.`
            : "The mesh is closed, so every vertex is interior.",
        new Map<number, EntityState>(
            [...boundaryVertices].map((index) => [index, "visited"]),
        ),
    );

    const neighbors: number[][] = Array.from({ length: vertices.length }, () => []);
    for (const [a, b] of meshEdges(originalFaces)) {
        neighbors[a]?.push(b);
        neighbors[b]?.push(a);
    }
    // Relax only the vertices that existed before the centroids were inserted.
    const originalCount = vertices.length - centroidIndex.length;
    const relaxed: Array<[number, number]> = vertices.map(([x, y]) => [x, y]);
    const alphaByVertex = new Map<number, number>();
    for (let v = 0; v < originalCount; v += 1) {
        const list = neighbors[v] ?? [];
        if (boundaryVertices.has(v) || list.length === 0) {
            continue;
        }
        const n = list.length;
        const alpha = (4 - 2 * Math.cos((2 * Math.PI) / n)) / 9;
        alphaByVertex.set(v, alpha);
        const ax = list.reduce((sum, u) => sum + (vertices[u]?.[0] ?? 0), 0) / n;
        const ay = list.reduce((sum, u) => sum + (vertices[u]?.[1] ?? 0), 0) / n;
        const [x, y] = vertices[v] ?? [0, 0];
        relaxed[v] = [(1 - alpha) * x + alpha * ax, (1 - alpha) * y + alpha * ay];
    }
    for (let v = 0; v < originalCount; v += 1) {
        const alpha = alphaByVertex.get(v);
        if (alpha === undefined) {
            continue;
        }
        vertices[v] = relaxed[v] ?? vertices[v] ?? [0, 0];
        yield emit(
            4,
            `Valence ${(neighbors[v] ?? []).length} vertex ${v} moves with alpha = ${alpha.toFixed(3)} toward its neighbors.`,
            new Map<number, EntityState>([[v, "comparing"]]),
        );
    }

    for (const [a, b] of meshEdges(originalFaces)) {
        if ((originalEdgeCounts.get(`${a}-${b}`) ?? 0) !== 2) {
            continue;
        }
        const adjacent = originalFaces
            .map((face, index) => ({ face, index }))
            .filter(({ face }) => face.includes(a) && face.includes(b));
        const first = adjacent[0]?.index ?? 0;
        const second = adjacent[1]?.index ?? 0;
        const g1 = centroidIndex[first] ?? 0;
        const g2 = centroidIndex[second] ?? 0;
        removeFace(faces, faceKey([a, b, g1]));
        removeFace(faces, faceKey([a, b, g2]));
        faces.push([g1, a, g2], [g1, g2, b]);
        yield emit(
            5,
            `Flip edge ${a}-${b} to ${g1}-${g2} across its two triangles.`,
            new Map<number, EntityState>([[g1, "highlight"], [g2, "highlight"]]),
            new Map<string, EntityState>([[`${a}-${b}`, "comparing"]]),
        );
    }

    yield emit(
        6,
        `√3 refinement complete: ${vertices.length} vertices, ${faces.length} triangles.`,
        new Map<number, EntityState>(vertices.map((_, index) => [index, "sorted"])),
    );
}

const module: AlgorithmModule = {
    id: "sqrt3-subdivision",
    name: "√3 Subdivision",
    category: "geometry",
    complexity: { time: "O(V + F)", space: "O(V + F)" },
    defaultInput: { vertices: DEFAULT_VERTICES, faces: DEFAULT_FACES },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the triangle mesh",
        "insert a centroid in every face and split it into three triangles",
        "mark the vertices on boundary edges",
        "for each interior vertex v with valence n",
        "move v toward the average of its neighbors by alpha(n) = (4 - 2cos(2pi/n))/9",
        "flip every interior original edge to join the two new centroids",
        "the mesh is now a sqrt(3) refinement of the input",
    ],
    education: {
        intuition:
            "Splitting each triangle at its centroid adds detail, but it also makes every edge touch a new vertex, so the old edges are no longer the natural diagonals. Flipping them restores equilateral-looking triangles. Relaxing the old vertices toward their neighbors removes the blockiness that pure splitting would leave behind, while the new centroids provide the extra degrees of freedom.",
        invariants: [
            "Every face remains a triangle with three distinct vertices.",
            "Boundary edges and boundary vertices are never moved or flipped.",
            "The Euler characteristic of a disk mesh stays V - E + F = 1.",
        ],
        correctness:
            "Splitting replaces one triangle by three whose union is the original triangle, so the surface is unchanged. Flipping an interior edge replaces two triangles forming a convex quad by the other diagonal, which covers the same quad. The relaxation is an affine combination of a vertex and its neighbors, so planar input stays planar and a uniform mesh stays uniform. Together these steps define the standard √3 subdivision rule.",
        complexityRationale:
            "Each face produces one centroid and three children, and each edge is visited a constant number of times for counting, relaxing, and flipping, so the work is linear in the input size. The new mesh has O(V + F) vertices and faces.",
        uses: [
            "Interactive mesh editing with slow growth per step",
            "Terrain and surface refinement",
            "Teaching interpolating and approximating subdivision schemes"
        ],
        references: [
            "Kobbelt, √3-Subdivision, SIGGRAPH 2000",
            "Botsch et al., Polygon Mesh Processing, A K Peters, 2010"
        ],
        workedExample:
            "A square fan with a center vertex and four boundary vertices has 4 triangles. After splitting it has 9 vertices and 12 triangles; after the four interior-edge flips it still has 12 triangles, and V - E + F = 9 - 20 + 12 = 1 for the disk.",
    },
};

export default module;
