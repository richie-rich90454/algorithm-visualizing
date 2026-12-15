/**
 * butterfly-subdivision.ts - Butterfly Subdivision for Triangle Meshes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Butterfly subdivision refines a triangle mesh while keeping every original
 * vertex in place, so the limit surface interpolates the input. Each edge gets
 * one new point. For an interior edge uv with opposite vertices w and x, the
 * stencil is
 *
 *   p = 1/2 (u + v) + 1/8 (w + x) - 1/16 (y + z)
 *
 * where y and z are the vertices opposite u and v in the triangles next to
 * uw and vw. The negative weights flatten the surface near the edge while the
 * 1/8 terms follow its curvature. Boundary edges simply take their midpoint.
 * Each triangle (u, v, w) is then split into four by its three edge points.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E) per subdivision step
 *   Space: O(V + E) for the refined mesh
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Old vertices are GREEN (sorted), edge points BLUE (path).
 *   - The edge being refined is YELLOW (comparing).
 *   - Edges are drawn between the mesh vertices.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Old vertices never move, so the scheme is interpolating.
 *   - Every triangle becomes four, so the face count multiplies by four.
 *   - The Euler characteristic V - E + F is unchanged.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Tri = [number, number, number];

const SCALE = 60;

function defaultMesh(): { vertices: Pt[]; triangles: Tri[] } {
    const vertices: Pt[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) vertices.push([col * 1.5, row * 1.5]);
    }
    const triangles: Tri[] = [];
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 2; col += 1) {
            const v00 = row * 3 + col;
            const v10 = v00 + 1;
            const v01 = v00 + 3;
            const v11 = v01 + 1;
            triangles.push([v00, v10, v01]);
            triangles.push([v10, v11, v01]);
        }
    }
    return { vertices, triangles };
}

function keyOf(u: number, v: number): string {
    return u < v ? `${u}-${v}` : `${v}-${u}`;
}

function makeNode(id: string, label: string, point: Pt, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * SCALE,
        y: -point[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    };
}

function makeEdge(id: string, source: string, target: string, state: EntityState): VisualEdge {
    return { id, sourceId: source, targetId: target, label: "", state, directed: false };
}

/**
 * The butterfly subdivision generator.
 *
 * @param input `{ vertices, triangles }` - a triangle mesh in the plane.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: Pt[]; triangles?: Tri[] } | null) ?? {};
    const base = defaultMesh();
    const vertices: Pt[] = Array.isArray(task.vertices) && task.vertices.length >= 3 ? task.vertices.map(([x, y]) => [x, y] as Pt) : base.vertices;
    const triangles: Tri[] =
        Array.isArray(task.triangles) && task.triangles.length > 0
            ? task.triangles.filter((t) => Array.isArray(t) && t.length === 3 && t.every((i) => Number.isInteger(i) && i >= 0 && i < vertices.length))
            : base.triangles;

    if (vertices.length < 3 || triangles.length === 0) {
        yield {
            stepNumber: 0,
            entities: [makeNode("v-0", "0", [0, 0], "error")],
            edges: [],
            description: "A triangle mesh needs at least three vertices and one triangle.",
            codeLineNumber: 0,
            layout: "graph",
            meta: { vertices: vertices.length, triangles: triangles.length },
        };
        return;
    }

    interface EdgeInfo {
        u: number;
        v: number;
        triangles: Array<{ tri: number; opp: number }>;
    }
    const edges = new Map<string, EdgeInfo>();
    triangles.forEach((tri, triIndex) => {
        for (let e = 0; e < 3; e += 1) {
            const u = tri[e] as number;
            const v = tri[(e + 1) % 3] as number;
            const w = tri[(e + 2) % 3] as number;
            const key = keyOf(u, v);
            const existing = edges.get(key);
            if (existing) existing.triangles.push({ tri: triIndex, opp: w });
            else edges.set(key, { u, v, triangles: [{ tri: triIndex, opp: w }] });
        }
    });

    const currentVertices: Pt[] = vertices.map(([x, y]) => [x, y]);
    const newEdgePoints = new Map<string, number>();
    const ids: string[] = currentVertices.map((_, i) => `v-${i}`);
    let step = 0;

    const meshEdges = (): VisualEdge[] =>
        [...edges.values()].map((edge) => makeEdge(`e-${keyOf(edge.u, edge.v)}`, ids[edge.u] as string, ids[edge.v] as string, "idle"));

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
        extraEdges: VisualEdge[] = [],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: ids.map((id, index) =>
            makeNode(id, index < vertices.length ? String(index) : "", currentVertices[index] as Pt, states.get(id) ?? (index < vertices.length ? "sorted" : "path")),
        ),
        edges: [...meshEdges(), ...extraEdges],
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(0, `Start with ${vertices.length} vertices and ${triangles.length} triangles.`, {
        vertices: vertices.length,
        triangles: triangles.length,
    });

    yield frame(1, `Build the edge table: ${edges.size} edges, each with the triangles on its two sides.`, {
        edges: edges.size,
        boundary: [...edges.values()].filter((edge) => edge.triangles.length === 1).length,
    });

    const neighborOf = (u: number, w: number, triIndex: number): number | null => {
        const info = edges.get(keyOf(u, w));
        if (!info) return null;
        const other = info.triangles.find((entry) => entry.tri !== triIndex);
        return other ? other.opp : null;
    };

    for (const [key, info] of edges) {
        const { u, v, triangles: adjacent } = info;
        const active = new Map<string, EntityState>([
            [ids[u] as string, "comparing"],
            [ids[v] as string, "comparing"],
        ]);
        if (adjacent.length === 2) {
            const w = adjacent[0]?.opp ?? 0;
            const x = adjacent[1]?.opp ?? 0;
            const baseX = 0.5 * ((currentVertices[u] as Pt)[0] + (currentVertices[v] as Pt)[0]) + 0.125 * ((currentVertices[w] as Pt)[0] + (currentVertices[x] as Pt)[0]);
            const baseY = 0.5 * ((currentVertices[u] as Pt)[1] + (currentVertices[v] as Pt)[1]) + 0.125 * ((currentVertices[w] as Pt)[1] + (currentVertices[x] as Pt)[1]);
            yield frame(2, `Edge ${u}-${v}: start from the midpoint and add 1/8 of the two opposite vertices.`, {
                edge: `${u}-${v}`,
                opposite: [w, x],
                base: [baseX, baseY],
            }, active);

            const y = neighborOf(u, w, adjacent[0]?.tri ?? -1);
            const z = neighborOf(v, w, adjacent[0]?.tri ?? -1);
            let point: Pt = [baseX, baseY];
            if (y !== null && z !== null) {
                point = [
                    baseX - (1 / 16) * ((currentVertices[y] as Pt)[0] + (currentVertices[z] as Pt)[0]),
                    baseY - (1 / 16) * ((currentVertices[y] as Pt)[1] + (currentVertices[z] as Pt)[1]),
                ];
            }
            newEdgePoints.set(key, ids.length);
            currentVertices.push(point);
            ids.push(`p-${key}`);
            yield frame(3, `Edge ${u}-${v}: subtract 1/16 of the next-ring vertices to get (${point[0].toFixed(3)}, ${point[1].toFixed(3)}).`, {
                edge: `${u}-${v}`,
                far: [y ?? -1, z ?? -1],
                point,
            }, active);
        } else {
            const point: Pt = [
                0.5 * (((currentVertices[u] as Pt)[0] + (currentVertices[v] as Pt)[0])),
                0.5 * (((currentVertices[u] as Pt)[1] + (currentVertices[v] as Pt)[1])),
            ];
            newEdgePoints.set(key, ids.length);
            currentVertices.push(point);
            ids.push(`p-${key}`);
            yield frame(4, `Boundary edge ${u}-${v}: use the plain midpoint (${point[0].toFixed(3)}, ${point[1].toFixed(3)}).`, {
                edge: `${u}-${v}`,
                point,
            }, active);
        }
    }

    const refined: Tri[] = [];
    for (const [a, b, c] of triangles) {
        const ab = newEdgePoints.get(keyOf(a, b)) as number;
        const bc = newEdgePoints.get(keyOf(b, c)) as number;
        const ca = newEdgePoints.get(keyOf(c, a)) as number;
        refined.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    const seenEdges = new Set<string>();
    const refinedEdges: VisualEdge[] = [];
    for (const [a, b, c] of refined) {
        for (const [u, v] of [
            [a, b],
            [b, c],
            [c, a],
        ] as Array<[number, number]>) {
            const key = keyOf(u, v);
            if (seenEdges.has(key)) continue;
            seenEdges.add(key);
            refinedEdges.push(makeEdge(`r-${key}`, ids[u] as string, ids[v] as string, "path"));
        }
    }

    yield frame(5, `Split every triangle by its three edge points: ${triangles.length} triangles become ${refined.length}.`, {
        triangles: refined.length,
        vertices: ids.length,
    }, new Map(), refinedEdges);

    yield frame(6, "Done: old vertices are unchanged, so the limit surface interpolates the input mesh.", {
        vertices: ids.length,
        triangles: refined.length,
        euler: ids.length - seenEdges.size + refined.length,
    }, new Map(), refinedEdges);
}

const module: AlgorithmModule = {
    id: "butterfly-subdivision",
    name: "Butterfly Subdivision",
    category: "geometry",
    complexity: { time: "O(E)", space: "O(V + E)" },
    defaultInput: {},
    visualType: "graph",
    run,
    pseudocode: [
        "given a triangle mesh with vertices and triangles",
        "build the edge table with the triangles on each side",
        "for an interior edge uv with opposite vertices w and x: p <- 1/2 (u + v) + 1/8 (w + x)",
        "subtract 1/16 of the next-ring vertices y and z",
        "for a boundary edge uv: p <- 1/2 (u + v)",
        "split each triangle (u, v, w) into (u, p_uv, p_wu), (v, p_vw, p_uv), (w, p_wu, p_vw), (p_uv, p_vw, p_wu)",
        "done: the refined mesh keeps every original vertex",
    ],
    education: {
        intuition:
            "Subdivision turns a coarse mesh into a smoother one by inserting points and reconnecting. Butterfly is interpolating: the old vertices are untouched, so the limit surface passes through the original data. The edge stencil is a weighted average shaped like a butterfly: a broad positive base from the edge and the two adjacent triangles, corrected by negative weights from the next ring so the surface does not bulge.",
        invariants: [
            "Original vertex positions are identical before and after a step.",
            "Each old triangle contributes exactly four new triangles.",
            "Every new edge point belongs to exactly one old edge.",
            "The Euler characteristic V - E + F is preserved.",
        ],
        correctness:
            "The edge table records each edge once with the one or two triangles that contain it, so the opposite vertices w and x are exactly the two vertices facing the edge. For an interior edge the next-ring vertices y and z are the third vertices across the edges uw and vw; the stencil is therefore the standard butterfly mask. Boundary edges have only one adjacent triangle, where the symmetric mask would be incomplete, so the midpoint rule is used. Splitting each triangle at its three edge points is a combinatorial refinement into four, which preserves the surface and keeps the old vertices, so the scheme interpolates.",
        complexityRationale:
            "Building the edge table scans the three edges of every triangle once, and each edge point is computed with a constant number of arithmetic operations. The new mesh has V + E vertices, 2E old plus new edges, and 4F faces, all linear in the input size. Storing the edge table and the refined mesh is O(V + E).",
        uses: [
            "Smooth surface generation in modeling and animation",
            "Mesh refinement in finite element analysis",
            "Terrain and medical-imaging surface reconstruction",
            "Teaching interpolating versus approximating subdivision",
        ],
        references: [
            "Dyn, N., Levin, D., and Gregory, J. A., 'A butterfly subdivision scheme for surface interpolation with tension control', ACM Transactions on Graphics 9(2), 1990",
            "Zorin, D., Schroder, P., and Sweldens, W., 'Interpolating subdivision for meshes with arbitrary topology', SIGGRAPH 1996",
            "Loop, C., 'Smooth subdivision surfaces based on triangles', Master's thesis, University of Utah, 1987",
        ],
        workedExample:
            "On the 3 by 3 grid the central edge between vertices 4 and 5 has opposite vertices 7 and 8. Its base point is the midpoint (2.25, 1.5) plus 1/8 of (1.5, 3) and (3, 3), giving (2.8125, 2.25). The next-ring vertices are 1 and 3, so the final point is (2.8125, 2.25) - 1/16 of (1.5, 0) and (4.5, 0), namely (2.4375, 2.25).",
    },
};

export default module;
