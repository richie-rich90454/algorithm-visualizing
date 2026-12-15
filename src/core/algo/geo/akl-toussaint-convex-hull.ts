/**
 * akl-toussaint-convex-hull.ts - Convex Hull by Extreme Quadrilateral Filtering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Akl and Toussaint observed that the four extreme points in x and y form a
 * quadrilateral that lies inside the convex hull. Any point strictly inside
 * that quadrilateral can be thrown away before running a hull algorithm, and
 * discarding is cheap. The survivors are then sorted around a pivot and scanned
 * with a stack that keeps only left turns.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) dominated by the sort of the survivors
 *   Space: O(n) for the points, the quadrilateral, and the stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes; the quadrilateral and the hull are edges.
 *   - The point being classified is YELLOW, discarded points turn RED.
 *   - The stack of the scan is BLUE and the finished hull is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [5, 0],
    [5, 4],
    [0, 4],
    [2, 2],
    [3, 1],
    [1, 3],
    [4, 3],
];

function cross(origin: Point, a: Point, b: Point): number {
    return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
}

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function uniquePoints(raw: Point[]): Point[] {
    const seen = new Set<string>();
    const out: Point[] = [];
    for (const point of raw) {
        const key = `${point[0]},${point[1]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(point);
    }
    return out;
}

/** Order a convex polygon counterclockwise around its centroid. */
function orderPolygon(points: Point[]): Point[] {
    const cx = points.reduce((total, point) => total + point[0], 0) / points.length;
    const cy = points.reduce((total, point) => total + point[1], 0) / points.length;
    return [...points].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
}

/** -1 outside, 0 on the boundary, 1 strictly inside a counterclockwise polygon. */
function classify(point: Point, polygon: Point[]): number {
    if (polygon.length < 3) return -1;
    let hasBoundary = false;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] as Point;
        const b = polygon[(i + 1) % polygon.length] as Point;
        const value = cross(a, b, point);
        if (value < -1e-9) return -1;
        if (Math.abs(value) <= 1e-9) hasBoundary = true;
    }
    return hasBoundary ? 0 : 1;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[] } | null) ?? {};
    const points = uniquePoints(
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point)
            : DEFAULT_POINTS,
    );
    const n = points.length;
    let step = 0;
    const discarded = new Set<number>();
    const hull: number[] = [];
    const stack: number[] = [];

    const node = (index: number, state: EntityState): VisualEntity => {
        const point = points[index] as Point;
        return {
            id: `p-${index}`,
            type: "node" as const,
            label: String(index),
            value: point,
            state,
            x: point[0] * 40,
            y: -point[1] * 40,
            width: 0,
            height: 0,
            metadata: { index, x: point[0], y: point[1] },
        };
    };

    const edge = (a: number, b: number, state: EntityState): VisualEdge => ({
        id: `edge-${Math.min(a, b)}-${Math.max(a, b)}`,
        sourceId: `p-${a}`,
        targetId: `p-${b}`,
        label: "",
        state,
        directed: false,
    });

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        edges: VisualEdge[] = [],
        meta: Record<string, number | string | string[] | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: points.map((_, index) => {
            const state =
                states.get(index) ??
                (discarded.has(index) ? "error" : hull.includes(index) ? "sorted" : stack.includes(index) ? "visited" : "unvisited");
            return node(index, state);
        }),
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { points: points.map((point) => `${point[0]},${point[1]}`), ...meta },
    });

    yield frame(0, `Convex hull of ${n} point(s) with the Akl-Toussaint filter.`);

    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    for (let index = 1; index < n; index += 1) {
        const point = points[index] as Point;
        if (point[0] < (points[minX] as Point)[0]) minX = index;
        if (point[0] > (points[maxX] as Point)[0]) maxX = index;
        if (point[1] < (points[minY] as Point)[1]) minY = index;
        if (point[1] > (points[maxY] as Point)[1]) maxY = index;
    }
    const extremeSet = [...new Set([minX, maxX, minY, maxY])];
    yield frame(
        1,
        `Extremes: left ${minX}, right ${maxX}, bottom ${minY}, top ${maxY}.`,
        new Map(extremeSet.map((index) => [index, "highlight" as EntityState])),
        [],
        { extremes: extremeSet },
    );

    const quadOrder = orderPolygon(extremeSet.map((index) => points[index] as Point)).map(
        (point) => extremeSet.find((index) => points[index]?.[0] === point[0] && points[index]?.[1] === point[1]) ?? 0,
    );
    const polygon = quadOrder.map((index) => points[index] as Point);
    const quadEdges: VisualEdge[] = [];
    if (polygon.length >= 3) {
        for (let i = 0; i < quadOrder.length; i += 1) {
            const a = quadOrder[i] as number;
            const b = quadOrder[(i + 1) % quadOrder.length] as number;
            quadEdges.push(edge(a, b, "highlight"));
        }
    }
    yield frame(
        2,
        `The extremes form a ${polygon.length}-gon inside the hull.`,
        new Map(extremeSet.map((index) => [index, "highlight" as EntityState])),
        quadEdges,
    );

    for (let index = 0; index < n; index += 1) {
        if (extremeSet.includes(index)) continue;
        const where = classify(points[index] as Point, polygon);
        yield frame(
            3,
            `Point ${index} is ${where > 0 ? "strictly inside" : where === 0 ? "on" : "outside"} the quadrilateral.`,
            new Map([[index, where > 0 ? "comparing" : "active"]]),
            quadEdges,
            { index, where },
        );
        if (where > 0) discarded.add(index);
    }
    yield frame(
        4,
        `Discard ${discarded.size} interior point(s); ${n - discarded.size} survive.`,
        new Map([...discarded].map((index) => [index, "error" as EntityState])),
        quadEdges,
        { discarded: [...discarded] },
    );

    const survivors = points.map((_, index) => index).filter((index) => !discarded.has(index));
    let pivot = survivors[0] ?? 0;
    for (const index of survivors) {
        const point = points[index] as Point;
        const best = points[pivot] as Point;
        if (point[1] < best[1] || (point[1] === best[1] && point[0] < best[0])) pivot = index;
    }
    const sorted = survivors
        .filter((index) => index !== pivot)
        .sort((a, b) => {
            const turn = cross(points[pivot] as Point, points[a] as Point, points[b] as Point);
            if (Math.abs(turn) > 1e-9) return turn > 0 ? -1 : 1;
            return distance(points[pivot] as Point, points[a] as Point) - distance(points[pivot] as Point, points[b] as Point);
        });
    const order = [pivot, ...sorted];
    yield frame(
        5,
        `Sort survivors by polar angle around pivot ${pivot}: ${order.join(", ")}.`,
        new Map(order.map((index, rank) => [index, rank === 0 ? "pivot" : "visited"] as [number, EntityState])),
        [],
        { order },
    );

    for (const index of order) {
        while (stack.length >= 2) {
            const a = stack[stack.length - 2] as number;
            const b = stack[stack.length - 1] as number;
            const turn = cross(points[a] as Point, points[b] as Point, points[index] as Point);
            if (turn > 1e-9) break;
            const popped = stack.pop() as number;
            yield frame(
                6,
                `Pop ${popped}: the turn through ${index} is not a left turn.`,
                new Map([
                    [popped, "comparing"],
                    [index, "active"],
                ]),
                stack.slice(1).map((value, position) => edge(stack[position] as number, value, "path")),
                { popped, at: index },
            );
        }
        stack.push(index);
        yield frame(
            6,
            `Push ${index}; the stack is [${stack.join(", ")}].`,
            new Map([
                [index, "active"],
                ...stack.slice(0, -1).map((value) => [value, "visited"] as [number, EntityState]),
            ]),
            stack.slice(1).map((value, position) => edge(stack[position] as number, value, "path")),
            { pushed: index, stackSize: stack.length },
        );
    }

    hull.push(...stack);
    const finalEdges =
        hull.length >= 3
            ? hull.map((value, position) => edge(value, hull[(position + 1) % hull.length] as number, "sorted"))
            : hull.length === 2
              ? [edge(hull[0] as number, hull[1] as number, "sorted")]
              : [];
    yield frame(
        7,
        `Done: hull of ${hull.length} vertices is [${hull.join(", ")}].`,
        new Map(hull.map((index) => [index, "sorted" as EntityState])),
        finalEdges,
        { hull: hull.map((index) => `${(points[index] as Point)[0]},${(points[index] as Point)[1]}`) },
    );
}

const module: AlgorithmModule = {
    id: "akl-toussaint-convex-hull",
    name: "Akl-Toussaint Convex Hull",
    category: "geometry",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "point",
    run,
    pseudocode: [
        "read the point set",
        "find the extreme points in x and y",
        "connect the extremes into a quadrilateral",
        "classify every point against the quadrilateral",
        "discard points strictly inside; boundary points stay",
        "sort the survivors around their lowest point",
        "scan with a stack, popping while the turn is not a left turn",
        "done: the stack is the convex hull",
    ],
    education: {
        intuition:
            "The hull must contain the leftmost, rightmost, lowest, and highest points, so it also contains the quadrilateral they span. Any point inside that quadrilateral can never be a hull vertex, and testing it is a handful of cross products. Filtering first shrinks the input for the more expensive sort-and-scan step while leaving the exact hull unchanged.",
        invariants: [
            "Every discarded point is strictly inside the quadrilateral, hence strictly inside the hull.",
            "The stack always lists a convex chain in counterclockwise order.",
            "Boundary points of the quadrilateral are kept, so collinear extremes are never lost.",
        ],
        correctness:
            "The quadrilateral is contained in the convex hull of all points, so an interior point cannot be extreme and discarding it is safe. On the survivors the Graham scan maintains a convex chain: when the last two stack points and the next point do not make a left turn, the middle point lies inside the segment or on the wrong side and can never be on the hull. At the end no such point remains, so the stack is the hull of the survivors, which equals the hull of all points.",
        complexityRationale:
            "Classification costs O(n) cross products. Sorting the survivors costs O(n log n) in the worst case, and the stack scan is linear because each point is pushed and popped at most once. Storage is linear for the points, the quadrilateral, and the stack.",
        uses: [
            "Preprocessing point clouds for collision and bounding volumes",
            "Speeding up hull computations in graphics and GIS pipelines",
            "Teaching output-insensitive filtering before an exact algorithm",
        ],
        references: [
            "Akl and Toussaint, A fast convex hull algorithm, Information Processing Letters 7 (1978)",
            "Graham, An efficient algorithm for determining the convex hull of a finite planar set, Information Processing Letters 1 (1972)",
            "O'Rourke, Computational Geometry in C, Cambridge University Press, Chapter 3",
        ],
        workedExample:
            "For the eight points around a 5 by 4 rectangle, the extremes are the four corners. The four points with coordinates strictly between the sides are inside the quadrilateral and are dropped. The scan then sorts the corners and keeps all four, returning the rectangle.",
    },
};

export default module;
