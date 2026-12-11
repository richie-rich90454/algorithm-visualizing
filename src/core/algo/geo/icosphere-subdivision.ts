/**
 * icosphere-subdivision.ts – Geodesic sphere by icosahedron subdivision
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start from a regular icosahedron: twelve vertices and twenty equilateral
 * faces. Splitting every triangle at its edge midpoints turns one face into
 * four. The new vertices are pushed out to the unit sphere, and midpoints that
 * are shared by two faces are stored once. Repeating this levels times gives
 * a uniform mesh that approximates a sphere with 20 · 4^levels triangles.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(4^levels) – every face is split once per level
 *   Space: O(4^levels) for the vertices and faces
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Mesh vertices are GRAY nodes (unvisited).
 *   - Mesh edges are BLUE (active); the final mesh is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - V = 10 · 4^levels + 2, E = 30 · 4^levels, F = 20 · 4^levels.
 *   - Every vertex lies exactly on the unit sphere.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type V3 = [number, number, number];
type Pt = [number, number];
type Face = [number, number, number];

interface Mesh {
    vertices: V3[];
    faces: Face[];
}

const DEFAULT_LEVELS = 2;

function normalize(v: V3): V3 {
    const length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}

function icosahedron(): Mesh {
    const t = (1 + Math.sqrt(5)) / 2;
    const raw: V3[] = [
        [-1, t, 0],
        [1, t, 0],
        [-1, -t, 0],
        [1, -t, 0],
        [0, -1, t],
        [0, 1, t],
        [0, -1, -t],
        [0, 1, -t],
        [t, 0, -1],
        [t, 0, 1],
        [-t, 0, -1],
        [-t, 0, 1],
    ];
    const faces: Face[] = [
        [0, 11, 5],
        [0, 5, 1],
        [0, 1, 7],
        [0, 7, 10],
        [0, 10, 11],
        [1, 5, 9],
        [5, 11, 4],
        [11, 10, 2],
        [10, 7, 6],
        [7, 1, 8],
        [3, 9, 4],
        [3, 4, 2],
        [3, 2, 6],
        [3, 6, 8],
        [3, 8, 9],
        [4, 9, 5],
        [2, 4, 11],
        [6, 2, 10],
        [8, 6, 7],
        [9, 8, 1],
    ];
    return { vertices: raw.map(normalize), faces };
}

function subdivide(mesh: Mesh): Mesh {
    const vertices: V3[] = mesh.vertices.map((v) => [...v] as V3);
    const cache = new Map<string, number>();
    const midpoint = (a: number, b: number): number => {
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        const cached = cache.get(key);
        if (cached !== undefined) return cached;
        const va = vertices[a] ?? [0, 0, 0];
        const vb = vertices[b] ?? [0, 0, 0];
        vertices.push(normalize([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
        const index = vertices.length - 1;
        cache.set(key, index);
        return index;
    };
    const faces: Face[] = [];
    for (const [a, b, c] of mesh.faces) {
        const ab = midpoint(a, b);
        const bc = midpoint(b, c);
        const ca = midpoint(c, a);
        faces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    return { vertices, faces };
}

function uniqueEdges(mesh: Mesh): Array<[number, number]> {
    const seen = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (const [a, b, c] of mesh.faces) {
        for (const [u, v] of [
            [a, b],
            [b, c],
            [c, a],
        ] as Array<[number, number]>) {
            const key = u < v ? `${u},${v}` : `${v},${u}`;
            if (!seen.has(key)) {
                seen.add(key);
                edges.push([Math.min(u, v), Math.max(u, v)]);
            }
        }
    }
    return edges;
}

function project(p: V3): Pt {
    const yaw = 0.6;
    const pitch = 0.35;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const x1 = p[0] * cy + p[2] * sy;
    const z1 = -p[0] * sy + p[2] * cy;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const y2 = p[1] * cp - z1 * sp;
    const scale = 160;
    return [x1 * scale, -y2 * scale];
}

function renderMesh(mesh: Mesh, final: boolean): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = mesh.vertices.map((v, index) => {
        const [x, y] = project(v);
        return {
            id: `v-${index}`,
            type: "node" as const,
            label: "",
            value: v,
            state: final ? "sorted" : "unvisited",
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, x: v[0], y: v[1], z: v[2] },
        };
    });
    const edges: VisualEdge[] = uniqueEdges(mesh).map(([a, b]) => ({
        id: `e-${a}-${b}`,
        sourceId: `v-${a}`,
        targetId: `v-${b}`,
        label: "",
        state: final ? "path" : "active",
        directed: false,
    }));
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { levels?: number } | null) ?? {};
    const levels = Math.max(0, Math.min(4, Math.floor(task.levels ?? DEFAULT_LEVELS)));

    let mesh = icosahedron();
    let step = 0;

    const frame = (
        line: number,
        description: string,
        level: number,
        show: Mesh,
        final: boolean,
    ): VisualFrame => {
        const drawn = renderMesh(show, final);
        const edges = uniqueEdges(show);
        const maxNorm = show.vertices.reduce((m, v) => Math.max(m, Math.hypot(v[0], v[1], v[2])), 0);
        return {
            stepNumber: step,
            entities: drawn.entities,
            edges: drawn.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                level,
                vertices: show.vertices.length,
                edges: edges.length,
                faces: show.faces.length,
                maxNorm,
            },
        };
    };

    yield frame(0, "Start with the 12 vertices and 20 faces of an icosahedron.", 0, mesh, false);
    step += 1;

    for (let level = 1; level <= levels; level += 1) {
        yield frame(1, `Level ${level}: split each of the ${mesh.faces.length} faces into four triangles.`, level - 1, mesh, false);
        step += 1;

        const next = subdivide(mesh);
        mesh = next;

        yield frame(2, "Placed a new vertex at the midpoint of every edge.", level, mesh, false);
        step += 1;

        yield frame(3, "Projected every new vertex onto the unit sphere.", level, mesh, false);
        step += 1;

        yield frame(4, "Shared one midpoint vertex between the two faces across each edge.", level, mesh, false);
        step += 1;

        yield frame(5, `Rebuilt the face list: ${mesh.faces.length} triangles.`, level, mesh, false);
        step += 1;

        yield frame(6, `Level ${level} complete: ${mesh.vertices.length} vertices and ${uniqueEdges(mesh).length} edges.`, level, mesh, false);
        step += 1;
    }

    yield frame(7, "Done: the subdivided mesh approximates a sphere.", levels, mesh, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An icosahedron is already a good round-ish solid. Splitting each triangle into four and pushing the new midpoints out to the sphere adds detail exactly where the flat faces were too coarse. Repeating the process gives a nearly uniform mesh, which is why it is popular for planets, lights, and collision spheres.",
        invariants: [
            "Every vertex lies on the unit sphere after normalization.",
            "Each edge is shared by exactly two faces of the closed mesh.",
            "The mesh stays a closed triangulated surface, so V - E + F = 2."
        ],
        correctness:
            "Splitting a triangle at its three edge midpoints produces four triangles that exactly tile it, so the surface is unchanged as a set. Normalizing each new midpoint moves it radially onto the sphere, and the midpoint cache ensures that two adjacent faces agree on the shared vertex instead of creating duplicates. By induction the result is a closed triangulated surface with the stated counts.",
        complexityRationale:
            "Each level multiplies the face count by four, so after L levels there are 20·4^L faces. Every face is processed once per level and every midpoint is created once, giving O(4^L) time and space. The drawing adds one entity per vertex and edge.",
        uses: [
            "Uniform sampling of directions for lighting and ambient occlusion",
            "Planet and sky-sphere meshes in games",
            "Test data for spherical geometry and mesh processing"
        ],
        references: [
            "Kenner, Geodesic Math and How to Use It, 1976",
            "Wright, Direct Coloring of the Subdivided Icosahedron, 2015"
        ],
        workedExample:
            "The icosahedron has 12 vertices, 30 edges, and 20 faces and satisfies 12 - 30 + 20 = 2. After one subdivision it has 42 vertices, 120 edges, and 80 faces: 42 - 120 + 80 = 2. The formula V = 10·4^L + 2 gives 42 for L = 1 and 162 for L = 2."
    },

    id: "icosphere-subdivision",
    name: "Icosphere Subdivision",
    category: "geometry",
    complexity: { time: "O(4^levels)", space: "O(4^levels)" },
    defaultInput: { levels: DEFAULT_LEVELS },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the twelve vertices and twenty faces of an icosahedron",
        "for each face, split it into four smaller triangles",
        "place a new vertex at the midpoint of each edge",
        "project every new vertex onto the unit sphere",
        "share one vertex between the two faces across an edge",
        "rebuild the face list from the split triangles",
        "repeat for the requested number of levels",
        "done: the subdivided mesh approximates a sphere",
    ],
};

export default module;
