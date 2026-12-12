/**
 * melkman-convex-hull.ts - Convex hull of a simple polygon (Melkman's algorithm).
 *
 * Melkman's algorithm computes the convex hull of a simple polygon in O(n)
 * time, without sorting. It walks the polygon once and maintains the hull as a
 * double-ended queue whose first and last entries are the same vertex. A new
 * vertex is discarded when it lies inside the current hull; otherwise it pops
 * the hull vertices it can see from the back, pushes the vertex, then repeats
 * the same removal and insertion at the front. The polygon's simplicity is
 * what makes the single pass correct.
 *
 * Time: O(n). Space: O(n) for the hull.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

/** Cross product of the vectors o->a and o->b; positive when o, a, b turn left. */
function orient(o: Point, a: Point, b: Point): number {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Twice the signed area of a polygon; positive for counterclockwise order. */
function signedArea(polygon: Point[]): number {
    let total = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % polygon.length] ?? [0, 0];
        total += a[0] * b[1] - b[0] * a[1];
    }
    return total;
}

function toScreen(p: Point): [number, number] {
    return [320 + p[0] * 40, 300 - p[1] * 40];
}

const module: AlgorithmModule = {
    id: "melkman-convex-hull",
    name: "Melkman Convex Hull",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [4, 1],
            [6, 1],
            [6, 4],
            [2, 4],
            [2, 3],
            [0, 3],
        ],
    },
    visualType: "point",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = (input as { polygon?: Point[] } | null) ?? {};
        let polygon: Point[] = (task.polygon ?? []).filter(
            (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]),
        );
        if (polygon.length < 3) {
            polygon = [
                [0, 0],
                [4, 0],
                [4, 3],
                [0, 3],
            ];
        }
        if (signedArea(polygon) < 0) {
            polygon = [...polygon].reverse();
        }
        const n = polygon.length;
        let step = 0;

        const frame = (
            deque: number[],
            current: number,
            description: string,
            line: number,
            hull: number[] = deque.slice(0, Math.max(0, deque.length - 1)),
        ): VisualFrame => {
            const hullSet = new Set(hull);
            const entities: VisualEntity[] = polygon.map((point, index) => {
                const [x, y] = toScreen(point);
                const state: EntityState =
                    index === current ? "active" : hullSet.has(index) ? "sorted" : "idle";
                return {
                    id: `p-${index}`,
                    type: "node" as const,
                    label: String(index),
                    value: point,
                    state,
                    x,
                    y,
                    width: 0,
                    height: 0,
                    metadata: { index, isHull: hullSet.has(index), x: point[0], y: point[1] },
                };
            });
            const edges: VisualEdge[] = [];
            for (let i = 0; i < n; i += 1) {
                edges.push({
                    id: `poly-${i}`,
                    sourceId: `p-${i}`,
                    targetId: `p-${(i + 1) % n}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
            for (let i = 0; i + 1 < hull.length; i += 1) {
                edges.push({
                    id: `hull-${i}`,
                    sourceId: `p-${hull[i]}`,
                    targetId: `p-${hull[i + 1]}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
            return {
                stepNumber: step++,
                entities,
                edges,
                description,
                codeLineNumber: line,
                layout: "point",
                meta: {
                    vertices: n,
                    hull,
                    hullSize: hull.length,
                    deque: [...deque],
                    current,
                },
            };
        };

        yield frame([], -1, `Read a simple polygon with ${n} vertices in counterclockwise order.`, 0);

        let start = 2;
        while (start < n && Math.abs(orient(polygon[0]!, polygon[1]!, polygon[start]!)) < 1e-12) {
            start += 1;
        }
        if (start >= n) {
            yield frame([0, 1], -1, "All polygon vertices are collinear; the hull is a segment.", 7, [0, n - 1]);
            return;
        }
        const c = start;
        const ccw = orient(polygon[0]!, polygon[1]!, polygon[c]!) > 0;
        let deque: number[] = ccw ? [c, 0, 1, c] : [c, 1, 0, c];
        yield frame(deque, c, `Seed the deque with the first non-collinear triple (${c}, 0, 1).`, 0);

        for (let i = c + 1; i < n; i += 1) {
            const p = polygon[i]!;
            yield frame(deque, i, `Process vertex ${i} of the polygon.`, 1);
            if (orient(polygon[deque[0]!]!, polygon[deque[1]!]!, p) > 0 &&
                orient(polygon[deque[deque.length - 2]!]!, polygon[deque[deque.length - 1]!]!, p) > 0) {
                yield frame(deque, i, `Vertex ${i} lies inside the hull, so skip it.`, 2);
                continue;
            }
            while (deque.length > 1 &&
                orient(polygon[deque[deque.length - 2]!]!, polygon[deque[deque.length - 1]!]!, p) <= 0) {
                deque.pop();
                yield frame(deque, i, `Pop the back vertex that vertex ${i} can see past.`, 3);
            }
            deque.push(i);
            yield frame(deque, i, `Push vertex ${i} onto the back of the deque.`, 4);
            while (deque.length > 1 && orient(polygon[deque[0]!]!, polygon[deque[1]!]!, p) <= 0) {
                deque.shift();
                yield frame(deque, i, `Pop the front vertex that vertex ${i} can see past.`, 5);
            }
            deque.unshift(i);
            yield frame(deque, i, `Push vertex ${i} onto the front of the deque.`, 6);
        }

        const hull = deque.slice(0, Math.max(0, deque.length - 1));
        yield frame(deque, -1, `Done: the deque holds the ${hull.length}-vertex convex hull in order.`, 7, hull);
    },
    pseudocode: [
        "seed a deque with the first non-collinear triple of polygon vertices",
        "for each remaining vertex p in polygon order",
        "if p lies inside the current hull, skip it",
        "while p sees past the back edge, pop the back vertex",
        "push p onto the back of the deque",
        "while p sees past the front edge, pop the front vertex",
        "push p onto the front of the deque",
        "done: the deque holds the convex hull in order",
    ],
    education: {
        intuition:
            "A simple polygon visits its boundary in one closed loop, so its convex hull can be grown while walking that loop. The deque always stores the hull seen so far, with its first and last entries equal. A new vertex either falls inside the hull and is ignored, or lies outside, in which case every hull vertex it can see from the back is removed before it is pushed, and the same cleanup happens at the front. Keeping both ends is what avoids sorting: the polygon order already supplies the structure.",
        invariants: [
            "The deque entries form a convex polygon in counterclockwise order.",
            "The first and last deque entries are the same vertex.",
            "Every polygon vertex processed so far lies inside or on the deque polygon.",
        ],
        correctness:
            "Because the polygon is simple, any vertex outside the current hull is visible only through a contiguous run of hull vertices at each end of the deque. Popping exactly those runs and inserting the vertex at both ends restores convexity while still containing every processed vertex. Induction over the polygon order shows the deque polygon equals the convex hull of all processed vertices, and after the last vertex it equals the hull of the whole polygon.",
        complexityRationale:
            "Each vertex is pushed onto the deque at most once at each end and popped at most once, so the total number of deque operations is linear. The single pass over the polygon therefore takes O(n) time, and the deque plus the stored polygon need O(n) space.",
        uses: [
            "Fast hull computation when polygon vertices arrive in boundary order",
            "Collision shape simplification in games and physics engines",
            "Preprocessing for polygon offsetting and monotone decomposition",
        ],
        references: [
            "Melkman, On-line construction of the convex hull of a simple polyline, Information Processing Letters, 1987",
            "O'Rourke, Computational Geometry in C, Chapter 3",
        ],
        workedExample:
            "For the counterclockwise L-shaped polygon (0,0), (4,0), (4,1), (6,1), (6,4), (2,4), (2,3), (0,3), the deque ends as the six extreme vertices (0,0), (4,0), (6,1), (6,4), (2,4), (0,3). The reflex corners (4,1), (2,3) are skipped because they lie inside.",
    },
};

export default module;
