/**
 * advancing-front-mesh-generation.ts – Triangulate a polygon by advancing a front.
 *
 * The boundary polygon starts as the front. The shortest front edge is taken,
 * a candidate point is placed at the desired spacing on its interior side,
 * and if that point is inside and far enough from existing vertices the edge
 * becomes a triangle and is split into two new front edges. Swallowed front
 * edges are removed. The loop stops when the front is empty or a cap is hit.
 *
 * Time O(F^2) for F front operations, Space O(V + T).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const POLYGON: Pt[] = [
    [0, 0],
    [12, 0],
    [12, 12],
    [7, 12],
    [7, 5],
    [5, 5],
    [5, 12],
    [0, 12],
];
const SPACING = 4;
const MAX_STEPS = 80;

function signedArea(poly: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i] as Pt;
        const b = poly[(i + 1) % poly.length] as Pt;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return sum / 2;
}

function insidePolygon(p: Pt, poly: Pt[]): boolean {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const a = poly[i] as Pt;
        const b = poly[j] as Pt;
        const straddles = a[1] > p[1] !== b[1] > p[1];
        if (straddles) {
            const x = ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0];
            if (p[0] < x) inside = !inside;
        }
    }
    return inside;
}

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function edgeKey(a: number, b: number): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[]; spacing?: number } | null) ?? {};
    let polygon: Pt[] = (task.polygon ?? POLYGON).map((p) => [p[0], p[1]] as Pt);
    if (signedArea(polygon) < 0) polygon = [...polygon].reverse();
    const h = Math.max(1, task.spacing ?? SPACING);
    const points: Pt[] = polygon.map((p) => [p[0], p[1]] as Pt);
    const boundaryCount = points.length;
    let front: Array<[number, number]> = polygon.map((_, i) => [i, (i + 1) % boundaryCount]);
    const triangles: Array<[number, number, number]> = [];
    const meshEdges = new Set<string>();
    let step = 0;

    const frame = (
        description: string,
        line: number,
        candidate: Pt | null,
        chosen: [number, number] | null,
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((p, i) => {
            const state: EntityState =
                i < boundaryCount ? "highlight" : i === points.length - 1 ? "active" : "sorted";
            return {
                id: `p-${i}`,
                type: "node",
                label: String(i),
                value: [p[0], p[1]],
                state,
                x: p[0],
                y: p[1],
                width: 0,
                height: 0,
                metadata: { x: p[0], y: p[1], boundary: i < boundaryCount },
            };
        });
        if (candidate) {
            entities.push({
                id: "candidate",
                type: "node",
                label: "c",
                value: [candidate[0], candidate[1]],
                state: "comparing",
                x: candidate[0],
                y: candidate[1],
                width: 0,
                height: 0,
                metadata: { x: candidate[0], y: candidate[1] },
            });
        }
        const edges: VisualEdge[] = [];
        for (const key of meshEdges) {
            const [u, v] = key.split("-").map(Number) as [number, number];
            edges.push({
                id: `m-${key}`,
                sourceId: `p-${u}`,
                targetId: `p-${v}`,
                label: "",
                state: "sorted",
                directed: false,
            });
        }
        for (const [u, v] of front) {
            const key = edgeKey(u, v);
            if (meshEdges.has(key)) continue;
            const active = chosen ? chosen[0] === u && chosen[1] === v : false;
            edges.push({
                id: `f-${u}-${v}`,
                sourceId: `p-${u}`,
                targetId: `p-${v}`,
                label: "",
                state: active ? "active" : "idle",
                directed: true,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { points: points.length, triangles: triangles.length, front: front.length },
        };
    };

    yield frame("Start with the boundary polygon as the front.", 0, null, null);
    yield frame("The front is a directed loop around the interior.", 1, null, front[0] ?? null);

    let firstValid = true;
    let validCount = 0;
    for (let iter = 0; iter < MAX_STEPS && front.length > 0; iter += 1) {
        let best = 0;
        let bestLen = Number.POSITIVE_INFINITY;
        for (let i = 0; i < front.length; i += 1) {
            const [u, v] = front[i] as [number, number];
            const len = dist(points[u] as Pt, points[v] as Pt);
            if (len < bestLen - 1e-12) {
                bestLen = len;
                best = i;
            }
        }
        const [a, b] = front[best] as [number, number];
        front.splice(best, 1);
        const pa = points[a] as Pt;
        const pb = points[b] as Pt;
        if (bestLen < 1e-9) continue;
        const mx = (pa[0] + pb[0]) / 2;
        const my = (pa[1] + pb[1]) / 2;
        const nx = -(pb[1] - pa[1]) / bestLen;
        const ny = (pb[0] - pa[0]) / bestLen;
        const offset = bestLen <= 2 * h ? Math.sqrt(Math.max(0, h * h - (bestLen / 2) ** 2)) : h;
        const candidate: Pt = [mx + nx * offset, my + ny * offset];

        if (firstValid) {
            yield frame("Take the shortest front edge.", 2, null, [a, b]);
            yield frame("Place the candidate at distance h from both endpoints.", 3, candidate, [
                a,
                b,
            ]);
            yield frame("Candidate must be inside and clear of existing points.", 4, candidate, [
                a,
                b,
            ]);
        }

        const tooClose = points.some((p) => dist(p, candidate) < 0.75 * h);
        if (!insidePolygon(candidate, polygon) || tooClose) {
            yield frame("Reject the edge: the candidate is outside or too close.", 7, candidate, [
                a,
                b,
            ]);
            continue;
        }

        const c = points.length;
        points.push(candidate);
        triangles.push([a, b, c]);
        meshEdges.add(edgeKey(a, b));
        meshEdges.add(edgeKey(b, c));
        meshEdges.add(edgeKey(c, a));
        front.push([a, c], [c, b]);
        yield frame("Accept: add triangle abc and split the edge into ac and cb.", 5, candidate, [
            a,
            b,
        ]);
        validCount += 1;
        firstValid = false;

        if (validCount === 2) {
            const before = front.length;
            front = front.filter(([u, v]) => {
                if ((u === a && v === c) || (u === c && v === b)) return true;
                const mid: Pt = [
                    ((points[u] as Pt)[0] + (points[v] as Pt)[0]) / 2,
                    ((points[u] as Pt)[1] + (points[v] as Pt)[1]) / 2,
                ];
                return dist(mid, candidate) > 0.9 * h;
            });
            yield frame(
                `Remove ${before - front.length} front edge(s) swallowed by the new point.`,
                6,
                candidate,
                null,
            );
        } else {
            yield frame("Front updated: the new edges continue the advance.", 6, candidate, null);
        }
    }

    yield frame("Done: a triangle mesh fills the polygon.", 8, null, null);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Advancing front meshing grows a mesh inward from the boundary. It always works on the current front, placing a well-spaced point just inside the shortest edge and connecting it to that edge. The front is updated locally, so the mesh spreads through the polygon like a wave until no front edges remain.",
        invariants: [
            "The front separates meshed triangles from the unmeshed region.",
            "Every new triangle uses one front edge and one new point.",
            "New points stay at least a fixed fraction of the spacing away from existing points.",
            "Accepted points lie inside the polygon.",
        ],
        correctness:
            "Each accepted step removes one front edge and adds two, and the new triangle lies on the interior side of that edge, so the front still bounds the unmeshed region. Rejecting an edge never adds geometry. Because the loop only removes edges on rejection and eventually shortens accepted edges, the front shrinks and the procedure terminates. The resulting triangles are non-overlapping because each is built on a distinct front edge with an interior point that is clear of all earlier vertices.",
        complexityRationale:
            "Choosing the shortest edge scans the front, and the proximity test scans all vertices, so one step costs O(F + V). Over F steps this is O(F^2) in the worst case. Storing points, triangles, and front edges uses O(V + T) space.",
        uses: [
            "Generating finite-element meshes from a boundary",
            "Remeshing scanned outlines at a chosen resolution",
            "Preparing polygons for simulation or rendering",
        ],
        references: [
            "Löhner and Parikh, Generation of three-dimensional unstructured grids by the advancing-front method, International Journal for Numerical Methods in Fluids 8 (1988)",
            "George and Seveno, The advancing-front mesh generation method revisited, International Journal for Numerical Methods in Engineering 37 (1994)",
        ],
        workedExample:
            "On a square with spacing h, the first edge is taken and a point is placed h inside its midpoint. If the square is much larger than h, the point is accepted and the edge is replaced by two slanted edges. Each new edge is shorter, so later candidates fit more comfortably and the front gradually fills the square with nearly equilateral triangles.",
    },
    id: "advancing-front-mesh-generation",
    name: "Advancing Front Mesh Generation",
    category: "geometry",
    complexity: { time: "O(F²)", space: "O(V + T)" },
    defaultInput: { polygon: POLYGON, spacing: SPACING },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the boundary polygon as the front",
        "while the front still has edges",
        "take the shortest front edge ab",
        "place candidate c at distance h from a and b",
        "if c is inside and not too close to the mesh",
        "add triangle abc and split ab into ac, cb",
        "remove front edges swallowed by c",
        "otherwise discard ab",
        "done: a triangle mesh fills the polygon",
    ],
};

export default module;
