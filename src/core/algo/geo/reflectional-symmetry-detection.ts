/**
 * reflectional-symmetry-detection.ts – Reflection Axis of a Point Set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A mirror symmetry of a point set is an axis such that reflecting every point
 * across it lands on another point of the set. The axis must pass through the
 * centroid, so only its direction is unknown. Candidate directions come from
 * two exact sources:
 *
 *   - the perpendicular bisector of every pair of points,
 *   - the line from the centroid to every point.
 *
 * For each candidate the points are reflected and matched to their nearest
 * originals; the sum of squared match distances scores the axis, and the
 * smallest score wins. A perfectly symmetric set scores zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³) over n points and O(n²) candidate axes
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The point set is BLUE (active).
 *   - The candidate axis is PINK (highlight) and its mirror images are shown.
 *   - The best axis so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A symmetric set has an exact candidate axis, so its best score is zero.
 *   - Reflecting twice returns the original point.
 *   - The score is invariant under rotation and translation of the input.
 */

import type {
    AlgorithmModule,
    EntityState,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [4, 0],
    [4, 2],
    [0, 2],
];

const EPSILON = 1e-9;

/** Reflect a point across the line through center with unit direction d. */
function reflect(point: Point, center: Point, direction: Point): Point {
    const vx = point[0] - center[0];
    const vy = point[1] - center[1];
    const projection = vx * direction[0] + vy * direction[1];
    return [
        2 * (center[0] + projection * direction[0]) - point[0],
        2 * (center[1] + projection * direction[1]) - point[1],
    ];
}

/** Squared symmetric matching score for an axis. */
function axisScore(points: Point[], center: Point, direction: Point): number {
    let total = 0;
    for (const point of points) {
        const image = reflect(point, center, direction);
        let nearest = Infinity;
        for (const original of points) {
            const distance = (image[0] - original[0]) ** 2 + (image[1] - original[1]) ** 2;
            nearest = Math.min(nearest, distance);
        }
        total += nearest;
    }
    return total;
}

/** Normalize an undirected axis direction into the half-plane [0, pi). */
function normalizeDirection(dx: number, dy: number): Point | null {
    const length = Math.hypot(dx, dy);
    if (length < EPSILON) {
        return null;
    }
    let x = dx / length;
    let y = dy / length;
    if (y < -EPSILON || (Math.abs(y) <= EPSILON && x < 0)) {
        x = -x;
        y = -y;
    }
    return [x, y];
}

/** Stable key for deduplicating directions. */
function directionKey(direction: Point): string {
    return `${direction[0].toFixed(6)},${direction[1].toFixed(6)}`;
}

/** Build the entities and edges for one frame. */
function makeScene(
    points: Point[],
    center: Point,
    axis: Point | null,
    reflected: Point[],
    pointStates: EntityState,
    axisState: EntityState,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: pointStates,
        x: x * 50,
        y: -y * 50,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    const edges: VisualEdge[] = [];
    if (axis) {
        const reach = 1.5;
        const a: Point = [center[0] - axis[0] * reach, center[1] - axis[1] * reach];
        const b: Point = [center[0] + axis[0] * reach, center[1] + axis[1] * reach];
        entities.push(
            {
                id: "axis-a",
                type: "node" as const,
                label: "a",
                value: a,
                state: axisState,
                x: a[0] * 50,
                y: -a[1] * 50,
                width: 0,
                height: 0,
                metadata: { axis: true },
            },
            {
                id: "axis-b",
                type: "node" as const,
                label: "b",
                value: b,
                state: axisState,
                x: b[0] * 50,
                y: -b[1] * 50,
                width: 0,
                height: 0,
                metadata: { axis: true },
            },
        );
        edges.push({
            id: "axis",
            sourceId: "axis-a",
            targetId: "axis-b",
            label: "axis",
            state: axisState,
            directed: false,
        });
    }
    reflected.forEach(([x, y], index) => {
        entities.push({
            id: `r-${index}`,
            type: "node" as const,
            label: `r${index}`,
            value: [x, y],
            state: "highlight",
            x: x * 50,
            y: -y * 50,
            width: 0,
            height: 0,
            metadata: { reflected: index },
        });
    });
    return { entities, edges };
}

/** The symmetry-detection generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[] } | null) ?? {};
    const points: Point[] = (task.points ?? DEFAULT_POINTS).map(([x, y]) => [x, y]);
    const n = points.length;
    const center: Point = [
        points.reduce((sum, [x]) => sum + x, 0) / Math.max(1, n),
        points.reduce((sum, [, y]) => sum + y, 0) / Math.max(1, n),
    ];
    let step = 0;

    const emit = (
        line: number,
        description: string,
        axis: Point | null,
        reflected: Point[] = [],
        pointStates: EntityState = "unvisited",
        axisState: EntityState = "highlight",
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const scene = makeScene(points, center, axis, reflected, pointStates, axisState);
        return {
            stepNumber: step++,
            entities: scene.entities,
            edges: scene.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { points: n, ...extra },
        };
    };

    yield emit(0, `Centroid is (${center[0].toFixed(3)}, ${center[1].toFixed(3)}); every symmetry axis passes through it.`, null, [], "active");

    const candidates = new Map<string, Point>();
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const a = points[i] ?? [0, 0];
            const b = points[j] ?? [0, 0];
            const direction = normalizeDirection(-(b[1] - a[1]), b[0] - a[0]);
            if (!direction) {
                continue;
            }
            const key = directionKey(direction);
            if (!candidates.has(key)) {
                candidates.set(key, direction);
                yield emit(
                    1,
                    `Pair ${i}-${j}: its perpendicular bisector through the centroid is a candidate axis.`,
                    direction,
                    [],
                    "active",
                    "highlight",
                    { candidates: candidates.size },
                );
            }
        }
    }
    for (let i = 0; i < n; i += 1) {
        const point = points[i] ?? [0, 0];
        const direction = normalizeDirection(point[0] - center[0], point[1] - center[1]);
        if (!direction) {
            continue;
        }
        const key = directionKey(direction);
        if (!candidates.has(key)) {
            candidates.set(key, direction);
            yield emit(
                2,
                `Centroid to point ${i}: another candidate axis direction.`,
                direction,
                [],
                "active",
                "highlight",
                { candidates: candidates.size },
            );
        }
    }

    let best: { direction: Point; score: number } | null = null;
    for (const direction of candidates.values()) {
        const reflected = points.map((point) => reflect(point, center, direction));
        yield emit(
            3,
            `Reflect all ${n} points across candidate (${direction[0].toFixed(3)}, ${direction[1].toFixed(3)}).`,
            direction,
            reflected,
            "active",
            "highlight",
        );
        const score = axisScore(points, center, direction);
        yield emit(
            4,
            `Match each reflection to its nearest original: score ${score.toFixed(4)}.`,
            direction,
            reflected,
            "active",
            "highlight",
            { score },
        );
        if (!best || score < best.score) {
            best = { direction, score };
            yield emit(
                5,
                `New best axis with score ${score.toFixed(4)}.`,
                direction,
                reflected,
                "sorted",
                "sorted",
                { bestScore: score },
            );
        }
    }

    const answer = best ?? { direction: [1, 0] as Point, score: 0 };
    yield emit(
        6,
        `Best reflection axis has direction (${answer.direction[0].toFixed(3)}, ${answer.direction[1].toFixed(3)}) and score ${answer.score.toFixed(4)}.`,
        answer.direction,
        points.map((point) => reflect(point, center, answer.direction)),
        "sorted",
        "sorted",
        { axis: Math.atan2(answer.direction[1], answer.direction[0]), score: answer.score, answer: answer.score },
    );
}

const module: AlgorithmModule = {
    id: "reflectional-symmetry-detection",
    name: "Reflectional Symmetry Detection",
    category: "geometry",
    complexity: { time: "O(n⁴)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "center the point set at its centroid",
        "for every pair of points, form the perpendicular-bisector direction through the centroid",
        "also try the direction from the centroid to each point",
        "for each candidate axis, reflect every point across it",
        "match each reflection to the nearest original point and sum the squared distances",
        "keep the axis with the smallest score",
        "report the best axis and the reflected point set",
    ],
    education: {
        intuition:
            "If a shape has a mirror symmetry, the mirror line must pass through its centroid. Two points that swap under the mirror determine the line: it is their perpendicular bisector. A point that lies on the line also determines it, together with the centroid. Trying these exact directions covers every perfect symmetry, and scoring them by how well reflections match the original points ranks near-symmetries as well.",
        invariants: [
            "Every candidate axis passes through the centroid.",
            "The score is zero exactly when the set is invariant under that reflection.",
            "Reflecting a point twice across the same axis returns the original point.",
        ],
        correctness:
            "For a set that is symmetric about some axis L, take a point p not on L and its image q. L is the perpendicular bisector of pq, which is one of the enumerated candidates; if every point lies on L, the centroid-to-point direction is L. Hence a perfect symmetry is always tested. For each candidate the nearest-neighbor sum is a non-negative measure of mismatch that is zero only for an exact symmetry, so the minimum over all candidates is the best reflection axis.",
        complexityRationale:
            "There are O(n²) candidate directions, and each is scored by reflecting n points and comparing each with n originals, for O(n⁴) time. Storing the points and one candidate axis at a time uses O(n) space.",
        uses: [
            "Shape analysis and symmetry-aware matching",
            "Detecting mirror axes in point clouds and glyph outlines",
            "Preprocessing for canonical orientation of objects"
        ],
        references: [
            "Zabrodsky, Peleg, and Avnir, Symmetry as a Continuous Feature, IEEE PAMI, 1995",
            "Mitra, Guibas, and Pauly, Partial and Approximate Symmetry Detection for 3D Geometry, SIGGRAPH 2006"
        ],
        workedExample:
            "For the rectangle (0,0), (4,0), (4,2), (0,2) the centroid is (2,1). The pair (0,0)-(4,0) gives the vertical bisector direction (0,1), and the pair (0,0)-(0,2) gives the horizontal direction (1,0). Reflecting across either axis reproduces the set exactly, so both score zero and one of them is reported. A scalene triangle has no axis with score zero, and the best score is positive.",
    },
};

export default module;
