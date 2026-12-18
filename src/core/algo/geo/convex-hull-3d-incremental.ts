/**
 * convex-hull-3d-incremental.ts – Incremental 3D convex hull.
 *
 * Start from a tetrahedron whose faces are oriented outward. For each
 * remaining point, delete every face it can see, collect the horizon ring of
 * edges between visible and hidden faces, and cone the point to that ring.
 * Points inside the current hull see no face and are skipped.
 *
 * Time O(n^2) for n points, Space O(n) faces and edges.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type P3 = [number, number, number];

interface Face {
    a: number;
    b: number;
    c: number;
}

const DEFAULT_POINTS: P3[] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 4, 0],
    [0, 4, 0],
    [0, 0, 4],
    [4, 0, 4],
    [4, 4, 4],
    [0, 4, 4],
    [2, 2, 2],
];

const SCALE = 28;
const ANGLE_Z = (25 * Math.PI) / 180;
const ANGLE_X = (-20 * Math.PI) / 180;

function project(p: P3): [number, number] {
    const x = Math.cos(ANGLE_Z) * p[0] - Math.sin(ANGLE_Z) * p[1];
    const y0 = Math.sin(ANGLE_Z) * p[0] + Math.cos(ANGLE_Z) * p[1];
    const y = Math.cos(ANGLE_X) * y0 - Math.sin(ANGLE_X) * p[2];
    return [x * SCALE, y * SCALE];
}

function sub(a: P3, b: P3): P3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: P3, b: P3): P3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: P3, b: P3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function orient3(a: P3, b: P3, c: P3, d: P3): number {
    return dot(cross(sub(b, a), sub(c, a)), sub(d, a));
}

function faceKey(f: Face): string {
    return [f.a, f.b, f.c].sort((x, y) => x - y).join("-");
}

function hullEdges(faces: Face[]): Array<[number, number]> {
    const seen = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (const f of faces) {
        const pairs: Array<[number, number]> = [
            [f.a, f.b],
            [f.b, f.c],
            [f.c, f.a],
        ];
        for (const [u, v] of pairs) {
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([Math.min(u, v), Math.max(u, v)]);
        }
    }
    return edges;
}

function nodes(points: P3[], hullVertices: Set<number>, current: number): VisualEntity[] {
    return points.map((p, i) => {
        const [x, y] = project(p);
        const state: EntityState =
            i === current
                ? "active"
                : hullVertices.has(i)
                  ? "sorted"
                  : i < current
                    ? "visited"
                    : "unvisited";
        return {
            id: `p-${i}`,
            type: "node",
            label: String(i),
            value: [p[0], p[1], p[2]],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { x: p[0], y: p[1], z: p[2], projectedX: x, projectedY: y },
        };
    });
}

function edgeEntities(points: P3[], faces: Face[], visible: Set<string>): VisualEdge[] {
    return hullEdges(faces).map(([u, v]) => {
        const key = `${u}-${v}`;
        const isVisible = visible.has(key);
        return {
            id: `e-${u}-${v}`,
            sourceId: `p-${u}`,
            targetId: `p-${v}`,
            label: "",
            state: isVisible ? ("active" as EntityState) : ("sorted" as EntityState),
            directed: false,
        };
    });
}

function initialTetra(points: P3[]): Face[] {
    let tetra: [number, number, number, number] | null = null;
    outer: for (let a = 0; a < points.length; a += 1) {
        for (let b = a + 1; b < points.length; b += 1) {
            for (let c = b + 1; c < points.length; c += 1) {
                for (let d = c + 1; d < points.length; d += 1) {
                    if (
                        Math.abs(
                            orient3(
                                points[a] as P3,
                                points[b] as P3,
                                points[c] as P3,
                                points[d] as P3,
                            ),
                        ) > 1e-9
                    ) {
                        tetra = [a, b, c, d];
                        break outer;
                    }
                }
            }
        }
    }
    if (!tetra) return [];
    const a = tetra[0];
    const b = tetra[1];
    const c = tetra[2];
    const d = tetra[3];
    const faces: Face[] = [
        { a, b, c },
        { a, b, c: d },
        { a, b: c, c: d },
        { a: b, b: c, c: d },
    ];
    const centroid: P3 = [
        (points[a][0] + points[b][0] + points[c][0] + points[d][0]) / 4,
        (points[a][1] + points[b][1] + points[c][1] + points[d][1]) / 4,
        (points[a][2] + points[b][2] + points[c][2] + points[d][2]) / 4,
    ];
    return faces.map((f) => {
        if (orient3(points[f.a] as P3, points[f.b] as P3, points[f.c] as P3, centroid) > 0) {
            return { a: f.a, b: f.c, c: f.b };
        }
        return f;
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: P3[] } | null) ?? {};
    const points: P3[] = (task.points ?? DEFAULT_POINTS).map((p) => [p[0], p[1], p[2]] as P3);
    let step = 0;
    let faces = initialTetra(points);
    const hullVertices = new Set<number>();
    for (const f of faces) {
        hullVertices.add(f.a);
        hullVertices.add(f.b);
        hullVertices.add(f.c);
    }
    const frame = (
        current: number,
        visible: Set<string>,
        description: string,
        line: number,
        extra: Record<string, number | number[][]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(points, hullVertices, current),
        edges: edgeEntities(points, faces, visible),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            vertices: hullVertices.size,
            faces: faces.length,
            edges: hullEdges(faces).length,
            ...extra,
        },
    });

    if (faces.length === 0) {
        yield frame(-1, new Set(), "All points are coplanar; no tetrahedron exists.", 0);
        return;
    }
    yield frame(-1, new Set(), "Start with a tetrahedron of four points.", 0, { point: -1 });
    yield frame(-1, new Set(), "Orient every face so its normal points outward.", 1, { point: -1 });

    for (let p = 0; p < points.length; p += 1) {
        const point = points[p] as P3;
        yield frame(p, new Set(), `Take point ${p} = (${point.join(", ")}).`, 2, { point: p });

        const visibleFaces = faces.filter(
            (f) => orient3(points[f.a] as P3, points[f.b] as P3, points[f.c] as P3, point) > 1e-9,
        );
        if (visibleFaces.length === 0) {
            yield frame(p, new Set(), `Point ${p} sees no face, so it lies inside the hull.`, 3, {
                point: p,
            });
            continue;
        }
        const visibleKeys = new Set(visibleFaces.map(faceKey));
        const visibleEdges = new Set<string>();
        for (const f of visibleFaces) {
            for (const [u, v] of [
                [f.a, f.b],
                [f.b, f.c],
                [f.c, f.a],
            ] as Array<[number, number]>) {
                visibleEdges.add(u < v ? `${u}-${v}` : `${v}-${u}`);
            }
        }
        yield frame(p, visibleEdges, `Point ${p} sees ${visibleFaces.length} face(s).`, 3, {
            point: p,
            visible: visibleFaces.length,
        });

        const directed = new Set<string>();
        for (const f of visibleFaces) {
            for (const [u, v] of [
                [f.a, f.b],
                [f.b, f.c],
                [f.c, f.a],
            ] as Array<[number, number]>) {
                directed.add(`${u}-${v}`);
            }
        }
        const horizon: Array<[number, number]> = [];
        for (const key of directed) {
            const [u, v] = key.split("-").map(Number) as [number, number];
            if (!directed.has(`${v}-${u}`)) horizon.push([u, v]);
        }
        faces = faces.filter((f) => !visibleKeys.has(faceKey(f)));
        yield frame(p, visibleEdges, `Delete the visible faces and keep the horizon ring.`, 4, {
            point: p,
            horizon: horizon.length,
        });

        for (const [u, v] of horizon) {
            faces.push({ a: u, b: v, c: p });
            hullVertices.add(u);
            hullVertices.add(v);
            hullVertices.add(p);
        }
        yield frame(p, new Set(), `Cone point ${p} to all ${horizon.length} horizon edges.`, 5, {
            point: p,
            horizon: horizon.length,
        });
    }

    yield frame(-1, new Set(), "Done: the remaining faces form the convex hull.", 6, {
        hullFaces: faces.map((f) => [f.a, f.b, f.c]),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The incremental hull starts from a small tetrahedron and adds one point at a time. A point outside the current hull can see a connected patch of faces. Removing that patch leaves a ring-shaped horizon, and connecting the point to every horizon edge repairs the hull. A point inside sees nothing and is ignored.",
        invariants: [
            "Every face is oriented so its normal points away from the hull interior.",
            "The faces always form a closed, manifold boundary.",
            "Every processed point lies inside or on the current hull.",
            "The horizon is a single closed ring of directed edges.",
        ],
        correctness:
            "Before an insertion the faces bound a convex polyhedron containing all processed points. A face is visible from p exactly when p lies on its outer side. The visible faces form a connected cap because the hull is convex, so their boundary is one cycle. Deleting the cap and coning p to each boundary edge produces a new closed surface. Every new face has p on its outer side and reuses the inward orientation of the horizon, so the invariant is restored. Points that see no face are already inside and can be skipped. After all points the surface is convex and contains every point, hence it is the hull.",
        complexityRationale:
            "Each insertion scans all current faces and edges, and the hull has O(n) faces in the worst case, so one insertion costs O(n). Over n points the total is O(n^2) time. Storing points, faces, and edges uses O(n) space.",
        uses: [
            "Collision detection and bounding volumes",
            "3D modeling and mesh processing",
            "Robotics workspace approximation",
        ],
        references: [
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 11",
            "Clarkson and Shor, Applications of random sampling in computational geometry, Discrete & Computational Geometry 4 (1989)",
        ],
        workedExample:
            "For the cube corners plus its center, the first four non-coplanar points form a tetrahedron. The center sees every face, so inserting it should leave the hull unchanged in shape: the visible cap is all four faces, the horizon is empty, and the hull stays a tetrahedron. A cube corner outside that tetrahedron sees one or two faces, and its horizon ring is repaired with the same number of new faces.",
    },
    id: "convex-hull-3d-incremental",
    name: "3D Convex Hull (Incremental)",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a tetrahedron of four points",
        "orient every face outward",
        "take the next point p",
        "find the faces visible from p (none means p is inside: skip)",
        "delete them and collect the horizon",
        "cone p to every horizon edge",
        "done: the remaining faces form the hull",
    ],
};

export default module;
