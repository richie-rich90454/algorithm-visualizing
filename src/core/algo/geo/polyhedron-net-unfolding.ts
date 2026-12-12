/**
 * polyhedron-net-unfolding.ts - Edge unfolding of a convex polyhedron into a net
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A net is a single connected piece of paper that folds into a polyhedron. The
 * algorithm builds one by choosing a spanning tree of the dual graph, where two
 * faces are adjacent when they share an edge, then cutting every dual edge not
 * in the tree. Starting from a root face laid flat, each child face is attached
 * across its shared edge and reflected into the plane so that its interior lies
 * on the opposite side from the parent's centroid.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(faces * verticesPerFace)
 *   Space: O(faces * verticesPerFace)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The face being attached is YELLOW (active).
 *   - Its shared edge is highlighted (comparing).
 *   - Already placed faces are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every face appears exactly once in the net.
 *   - Every net edge keeps its original 3D length.
 *   - The net area equals the polyhedron's surface area.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point3 = [number, number, number];
type Point2 = [number, number];

interface Polyhedron {
    vertices: Point3[];
    faces: number[][];
}

const SHAPES: Record<string, Polyhedron> = {
    cube: {
        vertices: [
            [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
            [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
        ],
        faces: [
            [0, 1, 2, 3],
            [4, 5, 6, 7],
            [0, 1, 5, 4],
            [1, 2, 6, 5],
            [2, 3, 7, 6],
            [3, 0, 4, 7],
        ],
    },
    tetrahedron: {
        vertices: [
            [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1],
        ],
        faces: [
            [0, 1, 2],
            [0, 3, 1],
            [0, 2, 3],
            [1, 3, 2],
        ],
    },
    octahedron: {
        vertices: [
            [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        ],
        faces: [
            [0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4],
            [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5],
        ],
    },
};

interface NetInput {
    shape?: string;
    root?: number;
}

const SCALE = 40;

function dist3(a: Point3, b: Point3): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** 2D coordinates of a face given a directed edge u -> v placed at the origin. */
function localCoordinates(
    shape: Polyhedron,
    face: number[],
    u: number,
    v: number,
): Map<number, Point2> {
    const length = dist3(shape.vertices[u]!, shape.vertices[v]!);
    const result = new Map<number, Point2>();
    for (const w of face) {
        if (w === u) {
            result.set(w, [0, 0]);
            continue;
        }
        if (w === v) {
            result.set(w, [length, 0]);
            continue;
        }
        const du = dist3(shape.vertices[u]!, shape.vertices[w]!);
        const dv = dist3(shape.vertices[v]!, shape.vertices[w]!);
        const x = (du * du + length * length - dv * dv) / (2 * length);
        const y = Math.sqrt(Math.max(0, du * du - x * x));
        result.set(w, [x, y]);
    }
    return result;
}

function polygonArea(points: Point2[]): number {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i]!;
        const b = points[(i + 1) % points.length]!;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

interface NetState {
    placed: Map<number, Map<number, Point2>>;
}

function netEntities(
    state: NetState,
    faces: number[][],
    highlightFace = -1,
    highlightEdge: [number, number] | null = null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (const [face, positions] of state.placed) {
        const vertices = faces[face] ?? [];
        vertices.forEach((vertex, index) => {
            const position = positions.get(vertex) ?? [0, 0];
            entities.push({
                id: `v-${face}-${index}`,
                type: "node",
                label: String(vertex),
                value: [position[0], position[1]],
                state: face === highlightFace ? "active" : "sorted",
                x: position[0] * SCALE,
                y: -position[1] * SCALE,
                width: 0,
                height: 0,
                metadata: { face, vertex, index },
            });
        });
    }
    return entities;
}

function netEdges(
    state: NetState,
    faces: number[][],
    highlightEdge: [number, number] | null = null,
): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const face of state.placed.keys()) {
        const faceVertices = faces[face] ?? [];
        const onEdge = (a: number, b: number): boolean => {
            if (!highlightEdge) return false;
            const [u, v] = highlightEdge;
            return (a === u && b === v) || (a === v && b === u);
        };
        faceVertices.forEach((vertex, index) => {
            const next = faceVertices[(index + 1) % faceVertices.length]!;
            edges.push({
                id: `e-${face}-${index}`,
                sourceId: `v-${face}-${index}`,
                targetId: `v-${face}-${(index + 1) % faceVertices.length}`,
                label: "",
                state: onEdge(vertex, next) ? "comparing" : "path",
                directed: false,
            });
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NetInput | null) ?? {};
    const shapeName = typeof task.shape === "string" && SHAPES[task.shape] ? task.shape : "cube";
    const shape = SHAPES[shapeName]!;
    const faces = shape.faces;
    const root = Math.min(faces.length - 1, Math.max(0, typeof task.root === "number" ? Math.floor(task.root) : 0));

    const edgeFaces = new Map<string, number[]>();
    faces.forEach((face, index) => {
        for (let i = 0; i < face.length; i += 1) {
            const u = face[i]!;
            const v = face[(i + 1) % face.length]!;
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            const list = edgeFaces.get(key) ?? [];
            if (!list.includes(index)) list.push(index);
            edgeFaces.set(key, list);
        }
    });
    const neighbors: number[][] = faces.map(() => []);
    for (const list of edgeFaces.values()) {
        for (const a of list) {
            for (const b of list) {
                if (a !== b && !neighbors[a]!.includes(b)) neighbors[a]!.push(b);
            }
        }
    }
    neighbors.forEach((list) => list.sort((a, b) => a - b));

    const order: number[] = [root];
    const parent = new Map<number, number>([[root, -1]]);
    for (let qi = 0; qi < order.length; qi += 1) {
        const face = order[qi]!;
        for (const next of neighbors[face] ?? []) {
            if (!parent.has(next)) {
                parent.set(next, face);
                order.push(next);
            }
        }
    }
    const treeEdges = new Set<string>();
    for (const [child, par] of parent) {
        if (par >= 0) treeEdges.add(`${Math.min(child, par)}-${Math.max(child, par)}`);
    }

    let step = 0;
    const dualEntities = faces.map((_, index) => {
        const angle = (2 * Math.PI * index) / faces.length;
        return {
            id: `face-${index}`,
            type: "node" as const,
            label: `F${index}`,
            value: index,
            state: "idle" as EntityState,
            x: Math.cos(angle) * 120,
            y: Math.sin(angle) * 120,
            width: 0,
            height: 0,
            metadata: { face: index },
        };
    });
    const dualEdges: VisualEdge[] = [];
    for (const [a, list] of neighbors.entries()) {
        for (const b of list) {
            if (b <= a) continue;
            dualEdges.push({
                id: `dual-${a}-${b}`,
                sourceId: `face-${a}`,
                targetId: `face-${b}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
    }

    yield {
        stepNumber: step,
        entities: dualEntities.map((e) => ({ ...e })),
        edges: dualEdges.map((e) => ({ ...e })),
        description: `Dual graph of the ${shapeName}: ${faces.length} faces and ${dualEdges.length} shared edges.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { shape: shapeName, faces: faces.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: dualEntities.map((e) => {
            const index = Number(e.metadata.face);
            return { ...e, state: (parent.has(index) ? "sorted" : "idle") as EntityState };
        }),
        edges: dualEdges.map((e) => {
            const a = Number(e.sourceId.slice(5));
            const b = Number(e.targetId.slice(5));
            return { ...e, state: (treeEdges.has(`${Math.min(a, b)}-${Math.max(a, b)}`) ? "active" : "idle") as EntityState };
        }),
        description: `Choose root F${root} and a spanning tree with ${treeEdges.size} attachment edges.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { root, tree: [...treeEdges].sort() },
    };
    step += 1;

    const state: NetState = { placed: new Map() };
    const rootFace = faces[root] ?? [];
    const rootU = rootFace[0] ?? 0;
    const rootV = rootFace[1] ?? 0;
    state.placed.set(root, localCoordinates(shape, rootFace, rootU, rootV));
    yield {
        stepNumber: step,
        entities: netEntities(state, faces, root),
        edges: netEdges(state, faces, [rootU, rootV]),
        description: `Lay F${root} flat along its edge ${rootU}-${rootV}.`,
        codeLineNumber: 2,
        layout: "graph",
        meta: { face: root },
    };
    step += 1;

    for (const child of order) {
        if (child === root) continue;
        const par = parent.get(child) ?? root;
        const parentFace = faces[par] ?? [];
        const childFace = faces[child] ?? [];
        let shared: [number, number] = [0, 0];
        for (let i = 0; i < childFace.length; i += 1) {
            const u = childFace[i]!;
            const v = childFace[(i + 1) % childFace.length]!;
            if (parentFace.includes(u) && parentFace.includes(v)) {
                shared = [u, v];
                break;
            }
        }
        const [u, v] = shared;

        yield {
            stepNumber: step,
            entities: netEntities(state, faces, par, shared),
            edges: netEdges(state, faces, shared),
            description: `Attach F${child} to F${par} across the shared edge ${u}-${v}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { child, parent: par, u, v },
        };
        step += 1;

        const local = localCoordinates(shape, childFace, u, v);
        yield {
            stepNumber: step,
            entities: netEntities(state, faces, par, shared),
            edges: netEdges(state, faces, shared),
            description: `Compute F${child}'s local coordinates from its edge lengths, keeping other vertices on one side.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { child, vertices: local.size },
        };
        step += 1;

        const parentPositions = state.placed.get(par) ?? new Map<number, Point2>();
        const U = parentPositions.get(u) ?? [0, 0];
        const V = parentPositions.get(v) ?? [0, 0];
        const ex = V[0] - U[0];
        const ey = V[1] - U[1];
        const length = Math.hypot(ex, ey) || 1;
        const e: Point2 = [ex / length, ey / length];
        const n: Point2 = [-e[1], e[0]];
        const centroid: Point2 = parentFace.reduce<Point2>(
            (acc, vertex) => {
                const p = parentPositions.get(vertex) ?? [0, 0];
                return [acc[0] + p[0] / parentFace.length, acc[1] + p[1] / parentFace.length];
            },
            [0, 0],
        );
        const side = (V[0] - U[0]) * (centroid[1] - U[1]) - (V[1] - U[1]) * (centroid[0] - U[0]);
        const sign = side > 0 ? -1 : 1;
        yield {
            stepNumber: step,
            entities: netEntities(state, faces, par, shared),
            edges: netEdges(state, faces, shared),
            description: `The parent interior is on the ${side > 0 ? "left" : "right"}, so reflect F${child} to the ${side > 0 ? "right" : "left"} of the edge.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: { child, side: side > 0 ? "left" : "right" },
        };
        step += 1;

        const placed = new Map<number, Point2>();
        for (const w of childFace) {
            const localPoint = local.get(w) ?? [0, 0];
            placed.set(w, [
                U[0] + e[0] * localPoint[0] + sign * n[0] * localPoint[1],
                U[1] + e[1] * localPoint[0] + sign * n[1] * localPoint[1],
            ]);
        }
        state.placed.set(child, placed);
        yield {
            stepNumber: step,
            entities: netEntities(state, faces, child, shared),
            edges: netEdges(state, faces, shared),
            description: `F${child} is placed; the net now has ${state.placed.size} faces.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: { child, placed: state.placed.size },
        };
        step += 1;
    }

    let area = 0;
    for (const [face, positions] of state.placed) {
        const polygon = (faces[face] ?? []).map((vertex) => (positions.get(vertex) ?? [0, 0]) as Point2);
        area += polygonArea(polygon);
    }
    yield {
        stepNumber: step,
        entities: netEntities(state, faces),
        edges: netEdges(state, faces),
        description: `Net complete: ${state.placed.size} faces, total area ${area.toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            shape: shapeName,
            placed: [...state.placed.keys()].sort((a, b) => a - b),
            tree: [...treeEdges].sort(),
            area: Number(area.toFixed(9)),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cutting a cardboard box along enough edges lets it lie flat. The cuts must touch every face and must not disconnect the surface, so the kept glued edges form a spanning tree of the face-adjacency graph. Laying the root face flat and repeatedly reflecting a neighbor across the shared edge produces the flat net.",
        invariants: [
            "Placed faces form a connected region glued along tree edges.",
            "Every placed face keeps all of its edge lengths.",
            "Each new face is attached across exactly one already placed edge.",
        ],
        correctness:
            "The dual spanning tree touches every face exactly once, so every face is placed and no cycle of glue remains, which is what allows the surface to flatten. Reflection across the shared edge is an isometry, so edge lengths and face shape are preserved. Since the tree spans all faces, the result is a single connected net with the same total area as the polyhedron.",
        complexityRationale:
            "There are F faces with at most k vertices each. Building the dual graph scans every face edge once, the spanning tree is linear, and each placement computes k local coordinates, so the total is O(F * k). Storing positions for every face vertex is also O(F * k).",
        uses: [
            "Packaging and sheet-metal layout",
            "Papercraft and 3D printing of folded models",
            "Computational origami and mesh parameterization",
        ],
        references: [
            "Alexandrov, A. D., Convex Polyhedra, Springer, 2005",
            "Demaine, E. D. and O'Rourke, J., Geometric Folding Algorithms, Cambridge University Press, Chapter 22",
            "Dürer, A., Underweysung der Messung, 1525 (early polyhedron nets)",
        ],
        workedExample:
            "A cube has six square faces of side 2 and surface area 24. A spanning tree of the octahedral dual graph picks five glued edges and cuts the other seven. Unfolding around the tree gives the familiar cross-shaped net, still with area 24 and every square edge of length 2.",
    },
    id: "polyhedron-net-unfolding",
    name: "Polyhedron Net Unfolding",
    category: "geometry",
    complexity: { time: "O(F · k)", space: "O(F · k)" },
    defaultInput: { shape: "cube", root: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "build the dual graph: two faces are adjacent when they share an edge",
        "choose a root face and a spanning tree of the dual graph",
        "place the root face in the plane along its first edge",
        "for each unplaced face next to a placed face: find the shared edge",
        "compute the face's local coordinates from its edge lengths",
        "reflect the face across the shared edge, away from the parent's interior",
        "mark the face placed and add its boundary edges to the net",
        "return the net after every face has been placed",
    ],
};

export default module;
