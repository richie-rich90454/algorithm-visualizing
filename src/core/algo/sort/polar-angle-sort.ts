/**
 * polar-angle-sort.ts - Polar Angle Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Order points counterclockwise around the origin. A plain angle comparator
 * built from atan2 is convenient but slow and fragile near the wrap-around at
 * 2*pi. The standard geometric comparator is exact: first split the plane into
 * two half-planes, then compare points inside a half-plane by the sign of the
 * cross product, and finally break ties by distance.
 *
 * This routine is the ordering step inside Graham's convex hull scan.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for this bubble-sort animation; O(n log n) with a
 *          comparison sort
 *   Space: O(n) for the working copy of the points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two points being compared are YELLOW (comparing).
 *   - Points in the upper half-plane are PINK (highlight); the lower
 *     half-plane is BLUE (active) at classification time.
 *   - A swapped pair flashes RED (swapped).
 *   - The finished counterclockwise order is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for integer coordinates; no trigonometry is used.
 *   - Collinear points are ordered from nearest to farthest.
 *   - The origin itself sorts first and is handled without division.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

const DEFAULT_INPUT: number[][] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
];

/** Coerce one entry into a point, or null when it has no usable pair. */
function toPoint(entry: unknown): Point | null {
    if (Array.isArray(entry) && entry.length >= 2) {
        const x = entry[0];
        const y = entry[1];
        if (
            typeof x === "number" &&
            typeof y === "number" &&
            Number.isFinite(x) &&
            Number.isFinite(y)
        ) {
            return { x, y };
        }
        return null;
    }
    if (entry && typeof entry === "object") {
        const record = entry as { x?: unknown; y?: unknown };
        if (
            typeof record.x === "number" &&
            typeof record.y === "number" &&
            Number.isFinite(record.x) &&
            Number.isFinite(record.y)
        ) {
            return { x: record.x, y: record.y };
        }
    }
    return null;
}

/** 0 for the closed upper half-plane (including the positive x axis), 1 otherwise. */
function halfPlane(point: Point): number {
    return point.y > 0 || (point.y === 0 && point.x >= 0) ? 0 : 1;
}

/** Exact counterclockwise comparison around the origin. */
function compareAngles(a: Point, b: Point): number {
    const halfA = halfPlane(a);
    const halfB = halfPlane(b);
    if (halfA !== halfB) {
        return halfA - halfB;
    }
    const cross = a.x * b.y - a.y * b.x;
    if (cross !== 0) {
        return cross > 0 ? -1 : 1;
    }
    return a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y);
}

function makeBars(points: Point[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return points.map((point, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `(${point.x}, ${point.y})`,
        value: { x: point.x, y: point.y },
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, x: point.x, y: point.y, half: halfPlane(point) },
    }));
}

/**
 * The Polar Angle Sort generator.
 *
 * @param input An array of [x, y] pairs or { x, y } objects.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const points: Point[] = source
        .map((entry) => toPoint(entry))
        .filter((entry): entry is Point => entry !== null);

    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    const frame = (
        values: Point[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { comparisons, swaps },
    });

    yield frame(points, new Map(), "Polar angle sort starts with the points around the origin.", 0);
    step += 1;

    const classification = new Map<number, EntityState>();
    for (let index = 0; index < points.length; index += 1) {
        classification.set(index, halfPlane(points[index] as Point) === 0 ? "highlight" : "active");
    }
    yield frame(
        points,
        classification,
        "Classifying points: pink is the upper half-plane, blue is the lower half-plane.",
        1,
    );
    step += 1;

    const n = points.length;
    for (let pass = 0; pass < n; pass += 1) {
        let swapped = false;
        for (let i = 0; i + 1 < n - pass; i += 1) {
            const left = points[i] as Point;
            const right = points[i + 1] as Point;
            comparisons += 1;
            const sameHalf = halfPlane(left) === halfPlane(right);
            yield frame(
                points,
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [i + 1, "comparing"],
                ]),
                sameHalf
                    ? `Same half-plane: cross product of (${left.x}, ${left.y}) and (${right.x}, ${right.y}) decides.`
                    : `Different half-planes: (${left.x}, ${left.y}) and (${right.x}, ${right.y}).`,
                sameHalf ? 3 : 2,
            );
            step += 1;
            if (compareAngles(left, right) > 0) {
                points[i] = right;
                points[i + 1] = left;
                swaps += 1;
                swapped = true;
                yield frame(
                    points,
                    new Map<number, EntityState>([
                        [i, "swapped"],
                        [i + 1, "swapped"],
                    ]),
                    `Swapped (${left.x}, ${left.y}) and (${right.x}, ${right.y}).`,
                    4,
                );
                step += 1;
            }
        }
        if (!swapped) {
            break;
        }
    }

    yield frame(
        points,
        new Map<number, EntityState>(
            points.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Counterclockwise order reached after ${comparisons} comparison(s).`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "polar-angle-sort",
    name: "Polar Angle Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the points around the origin",
        "classify each point into the upper or lower half-plane",
        "compare two points by half-plane first",
        "if they share a half-plane, compare by the cross product",
        "swap the points when the comparator says they are out of order",
        "done: the points are in counterclockwise order",
    ],
    education: {
        intuition:
            "Angles wrap around at 2*pi, so comparing raw angles is awkward. Splitting the plane into two half-planes removes the wrap: within one half-plane the angle span is less than pi, and there the sign of the cross product tells which point is counterclockwise of the other. Distance breaks ties for collinear points.",
        invariants: [
            "Upper half-plane points always precede lower half-plane points.",
            "Within a half-plane, the cross product sign agrees with the angular order.",
            "Collinear points keep increasing distance.",
        ],
        correctness:
            "For two vectors in the same open half-plane, the cross product is positive exactly when the second is counterclockwise from the first by less than pi. Half-plane ordering handles the wrap at 2*pi, and the distance tie-break makes the comparator total. A comparison sort therefore emits points in nondecreasing polar angle.",
        complexityRationale:
            "Each comparison costs O(1) arithmetic operations, so bubble sort is O(n^2) and a library sort is O(n log n). The working copy holds O(n) points, and no trigonometric table is needed.",
        uses: [
            "The angular sort inside Graham's convex hull scan",
            "Ordering points around a center for radial layouts",
            "Sweep-line geometry and visibility problems",
        ],
        references: [
            "Graham, An Efficient Algorithm for Determining the Convex Hull of a Finite Planar Set (1972)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Section 33.3 (computational geometry)",
            "Sedgewick and Wayne, Algorithms, Chapter 9 (geometric sorting)",
        ],
        workedExample:
            "Around the origin, (1, 0) has angle 0, (0, 1) has pi/2, (-1, 0) has pi, and (0, -1) has 3*pi/2. The half-plane rule puts (1, 0) and (0, 1) first, then (-1, 0) and (0, -1); the cross product orders each pair.",
    },
};

export default module;
