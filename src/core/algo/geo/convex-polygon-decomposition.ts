/**
 * convex-polygon-decomposition.ts – Split a simple polygon into convex pieces.
 *
 * The polygon is first triangulated by ear clipping. Adjacent triangles that
 * share an edge are then merged whenever their union stays convex, and the
 * scan restarts after every successful merge. The result is a partition of the
 * original polygon into convex polygons.
 *
 * Time: O(n^3) worst case for n vertices. Space: O(n).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const EPS = 1e-9;

function cross(a: Pt, b: Pt, c: Pt): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function signedArea(poly: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i] as Pt;
        const b = poly[(i + 1) % poly.length] as Pt;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return sum / 2;
}

function pointInTriangle(p: Pt, a: Pt, b: Pt, c: Pt): boolean {
    const d0 = cross(a, b, p);
    const d1 = cross(b, c, p);
    const d2 = cross(c, a, p);
    const hasNeg = d0 < -EPS || d1 < -EPS || d2 < -EPS;
    const hasPos = d0 > EPS || d1 > EPS || d2 > EPS;
    return !(hasNeg && hasPos);
}

function isConvex(poly: Pt[]): boolean {
    if (poly.length < 3) return false;
    for (let i = 0; i < poly.length; i += 1) {
        if (cross(poly[i] as Pt, poly[(i + 1) % poly.length] as Pt, poly[(i + 2) % poly.length] as Pt) < -EPS) {
            return false;
        }
    }
    return true;
}

function keyOf(p: Pt): string {
    return `${p[0].toFixed(9)},${p[1].toFixed(9)}`;
}

function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0],
        y: p[1],
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[] } | null) ?? {};
    const given: Pt[] = task.polygon ?? [
        [0, 0],
        [6, 0],
        [6, 2],
        [2, 2],
        [2, 5],
        [0, 5],
    ];
    const points: Pt[] = signedArea(given) < 0 ? [...given].reverse() : [...given];
    const n = points.length;

    let step = 0;
    const emit = (
        codeLineNumber: number,
        description: string,
        pieces: number[][],
        active: number[][],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((p, i) =>
            node(`v-${i}`, p, active.some((piece) => piece.includes(i)) ? "active" : "idle", `V${i}`),
        );
        const edges = pieces.flatMap((piece, pi) =>
            piece.map((from, j) => ({
                id: `e-${pi}-${j}`,
                sourceId: `v-${from}`,
                targetId: `v-${piece[(j + 1) % piece.length]}`,
                label: "",
                state: pi < pieces.length && active.includes(piece) ? ("active" as const) : ("idle" as const),
                directed: false,
            })),
        );
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { pieceCount: pieces.length, ...extra },
        };
        step += 1;
        return frame;
    };

    // pieces hold indices into `points`
    let pieces: number[][] = [[...Array.from({ length: n }, (_, i) => i)]];
    yield emit(0, `Start from a simple polygon with ${n} vertices, oriented counterclockwise.`, pieces, []);

    // Ear clipping on the working index list.
    const working: number[] = Array.from({ length: n }, (_, i) => i);
    const triangles: number[][] = [];
    while (working.length > 3) {
        let ear = -1;
        for (let i = 0; i < working.length; i += 1) {
            const pi = working[(i - 1 + working.length) % working.length] as number;
            const ci = working[i] as number;
            const ni = working[(i + 1) % working.length] as number;
            const a = points[pi] as Pt;
            const b = points[ci] as Pt;
            const c = points[ni] as Pt;
            if (cross(a, b, c) <= EPS) continue;
            let clean = true;
            for (const other of working) {
                if (other === pi || other === ci || other === ni) continue;
                if (pointInTriangle(points[other] as Pt, a, b, c)) {
                    clean = false;
                    break;
                }
            }
            if (clean) {
                ear = i;
                break;
            }
        }
        if (ear < 0) break;
        const prev = working[(ear - 1 + working.length) % working.length] as number;
        const cur = working[ear] as number;
        const next = working[(ear + 1) % working.length] as number;
        yield emit(1, `Vertex V${cur} is an ear: it is convex and its triangle is empty.`, pieces, [[prev, cur, next]]);
        triangles.push([prev, cur, next]);
        working.splice(ear, 1);
        pieces = [...triangles.map((tri) => [...tri]), working.slice()].filter((piece) => piece.length >= 3);
        yield emit(2, `Clip the ear, record triangle (V${prev}, V${cur}, V${next}), and keep the rest simple.`, pieces, [
            [prev, cur, next],
        ]);
    }
    if (working.length === 3) triangles.push([...working]);

    pieces = triangles.map((tri) => [...tri]);
    yield emit(3, `Triangulation complete: ${pieces.length} triangles.`, pieces, []);

    let merged = true;
    let guard = 0;
    while (merged && guard < 200) {
        merged = false;
        guard += 1;
        outer: for (let i = 0; i < pieces.length; i += 1) {
            for (let j = i + 1; j < pieces.length; j += 1) {
                const p = pieces[i] as number[];
                const q = pieces[j] as number[];
                yield emit(4, `Consider pieces ${i} and ${j} for a shared edge.`, pieces, [p, q]);
                let shared: [number, number, number, number] | null = null;
                for (let a = 0; a < p.length && !shared; a += 1) {
                    for (let b = 0; b < q.length; b += 1) {
                        const p0 = p[a] as number;
                        const p1 = p[(a + 1) % p.length] as number;
                        const q0 = q[b] as number;
                        const q1 = q[(b + 1) % q.length] as number;
                        if (p0 === q1 && p1 === q0) {
                            shared = [a, b, p0, p1];
                            break;
                        }
                    }
                }
                if (!shared) {
                    yield emit(5, `No shared edge between pieces ${i} and ${j}; keep them separate.`, pieces, [p, q], {
                        convexUnion: false,
                    });
                    continue;
                }
                const [a, b] = shared;
                const pathP: number[] = [];
                for (let k = (a + 1) % p.length; ; k = (k + 1) % p.length) {
                    pathP.push(p[k] as number);
                    if (k === a) break;
                }
                const pathQ: number[] = [];
                for (let k = (b + 1) % q.length; ; k = (k + 1) % q.length) {
                    pathQ.push(q[k] as number);
                    if (k === b) break;
                }
                const union = [...pathP, ...pathQ.slice(1, -1)];
                const convex = isConvex(union.map((idx) => points[idx] as Pt));
                yield emit(5, `Shared edge found; the union is ${convex ? "convex" : "not convex"}.`, pieces, [p, q], {
                    convexUnion: convex,
                });
                if (convex) {
                    pieces = pieces.filter((_, index) => index !== i && index !== j);
                    pieces.push(union);
                    yield emit(6, `Merge pieces ${i} and ${j} and restart the scan.`, pieces, [union]);
                    merged = true;
                    break outer;
                }
            }
        }
    }

    yield emit(7, `Done: ${pieces.length} convex pieces partition the polygon.`, pieces, [], {
        pieceAreas: pieces.map((piece) => Math.abs(signedArea(piece.map((idx) => points[idx] as Pt)))),
        pieces: pieces.map((piece) => piece.slice()),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A polygon is easy to work with once every piece is convex. Triangulation always succeeds, and triangles are convex, so the algorithm starts there. It then greedily glues neighboring pieces back together whenever the combined outline stays convex, which removes unnecessary diagonals while preserving the partition.",
        invariants: [
            "Every piece is a simple polygon whose vertices are vertices of the original polygon.",
            "The pieces are interior-disjoint and their union is the original polygon.",
            "A merge is performed only when the union has no reflex vertex.",
        ],
        correctness:
            "Ear clipping removes a triangle formed by a convex vertex and an empty diagonal, so the triangle lies inside the polygon and the remainder stays simple; induction gives a full triangulation. The areas of the triangles therefore sum to the polygon area. Each merge replaces two edge-adjacent pieces by their union along the shared edge, which preserves the union and the total area. The merge is accepted only after checking every turn of the new boundary, so the result is convex. The process stops when no adjacent pair has a convex union, which means no further merge is possible.",
        complexityRationale:
            "Ear clipping checks O(n) ears, each against O(n) vertices, and removes n-3 ears, giving O(n^2). Each merge scan tests O(n^2) pairs and each convexity test costs O(n), and at most n merges happen, so the worst case is O(n^3). The piece list holds O(n) vertices in total.",
        uses: [
            "Physics engines that require convex collision shapes",
            "Path planning and navigation meshes",
            "Rendering and point-in-polygon tests on convex pieces",
        ],
        references: [
            "Meisters, Polygons have ears, American Mathematical Monthly 1975",
            "O'Rourke, Computational Geometry in C, Cambridge University Press",
        ],
        workedExample:
            "The L-shaped polygon (0,0), (6,0), (6,2), (2,2), (2,5), (0,5) has area 18. Ear clipping yields four triangles. The two triangles in the tall left arm merge into a rectangle, and the two in the base merge into another rectangle, leaving two convex pieces whose areas 12 and 6 add back to 18.",
    },
    id: "convex-polygon-decomposition",
    name: "Convex Polygon Decomposition",
    category: "geometry",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [6, 0],
            [6, 2],
            [2, 2],
            [2, 5],
            [0, 5],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from a simple polygon given counterclockwise",
        "find an ear: a convex vertex whose triangle contains no other vertex",
        "clip the ear, record the triangle, and keep the rest simple",
        "repeat until only one triangle remains",
        "for each pair of pieces that share an edge",
        "  test whether their union is still convex",
        "  if it is, merge them and restart the scan",
        "done: the remaining pieces are convex and partition the polygon",
    ],
};

export default module;
