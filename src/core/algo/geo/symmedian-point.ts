/**
 * symmedian-point.ts - Symmedian Point (Lemoine Point)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A symmedian is the reflection of a median across the angle bisector at the
 * same vertex. The three symmedians of a triangle concur at the symmedian
 * point K, also called the Lemoine point. In barycentric coordinates
 *
 *   K = (a^2 A + b^2 B + c^2 C) / (a^2 + b^2 + c^2)
 *
 * where a, b, c are the side lengths opposite A, B, C. Equivalently, the
 * A-symmedian meets BC at D with BD : DC = c^2 : b^2, and similarly at the
 * other vertices. K is the point that minimizes the sum of squared distances
 * to the three sides.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A, B, C are the triangle vertices, D, E, F the feet on the far sides.
 *   - The symmedian being constructed is BLUE (active).
 *   - The concurrence point K is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For an equilateral triangle K coincides with the centroid.
 *   - K is triangle center X(6) in the Encyclopedia of Triangle Centers.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point2 = [number, number];

function isPoint2(value: unknown): value is Point2 {
    return (
        Array.isArray(value) &&
        value.length === 2 &&
        value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    );
}

const add = (u: Point2, v: Point2): Point2 => [u[0] + v[0], u[1] + v[1]];
const sub = (u: Point2, v: Point2): Point2 => [u[0] - v[0], u[1] - v[1]];
const scale = (u: Point2, s: number): Point2 => [u[0] * s, u[1] * s];
const dot = (u: Point2, v: Point2): number => u[0] * v[0] + u[1] * v[1];
const norm = (u: Point2): number => Math.sqrt(dot(u, u));

/** Weighted average of two points, wA A + wB B over wA + wB. */
function mix(A: Point2, B: Point2, wA: number, wB: number): Point2 {
    const total = wA + wB;
    if (total === 0) return A;
    return scale(add(scale(A, wA), scale(B, wB)), 1 / total);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: unknown } | null) ?? {};
    const raw = task.triangle;
    const triangle =
        Array.isArray(raw) && raw.length === 3 && raw.every(isPoint2)
            ? (raw as Point2[])
            : ([
                  [120, 340],
                  [560, 340],
                  [320, 90],
              ] as Point2[]);
    const [A, B, C] = triangle as [Point2, Point2, Point2];

    const a = norm(sub(B, C));
    const b = norm(sub(C, A));
    const c = norm(sub(A, B));
    const wa = a * a;
    const wb = b * b;
    const wc = c * c;
    const total = wa + wb + wc;
    const K = scale(add(add(scale(A, wa), scale(B, wb)), scale(C, wc)), total === 0 ? 0 : 1 / total);

    const D = mix(B, C, wb, wc);
    const E = mix(C, A, wc, wa);
    const F = mix(A, B, wa, wb);

    const points = new Map<string, Point2>([
        ["A", A],
        ["B", B],
        ["C", C],
        ["K", K],
        ["D", D],
        ["E", E],
        ["F", F],
    ]);

    const edges: Array<[string, string, string]> = [
        ["A", "B", "side c"],
        ["B", "C", "side a"],
        ["C", "A", "side b"],
        ["A", "D", "A-symmedian"],
        ["B", "E", "B-symmedian"],
        ["C", "F", "C-symmedian"],
    ];

    let step = 0;
    const frame = (
        line: number,
        pointStates: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [...points.entries()].map(([id, point]) => ({
            id,
            type: "node" as const,
            label: id,
            value: point,
            state: pointStates.get(id) ?? "unvisited",
            x: point[0],
            y: point[1],
            width: 0,
            height: 0,
            metadata: { x: point[0], y: point[1] },
        }));
        const visualEdges: VisualEdge[] = edges.map(([source, target, label]) => ({
            id: `e-${source}-${target}`,
            sourceId: source,
            targetId: target,
            label,
            state: edgeStates.get(`${source}-${target}`) ?? "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    const sideStates = (state: EntityState): Map<string, EntityState> =>
        new Map([
            ["A-B", state],
            ["B-C", state],
            ["C-A", state],
        ] as Array<[string, EntityState]>);

    yield frame(
        0,
        new Map([
            ["A", "active"],
            ["B", "active"],
            ["C", "active"],
        ]),
        sideStates("active"),
        "Start from triangle A, B, C.",
        { A, B, C },
    );

    yield frame(
        1,
        new Map(),
        sideStates("active"),
        `Side lengths: a = |BC| = ${a.toFixed(4)}, b = |CA| = ${b.toFixed(4)}, c = |AB| = ${c.toFixed(4)}.`,
        { a, b, c },
    );

    yield frame(
        2,
        new Map([
            ["A", "comparing"],
            ["B", "comparing"],
            ["C", "comparing"],
        ]),
        new Map(),
        `Squared weights: a^2 = ${wa.toFixed(4)}, b^2 = ${wb.toFixed(4)}, c^2 = ${wc.toFixed(4)}.`,
        { wa, wb, wc },
    );

    yield frame(
        3,
        new Map([["K", "sorted"]]),
        new Map(),
        `Barycentric combination K = (a^2 A + b^2 B + c^2 C) / ${total.toFixed(4)} = (${K[0].toFixed(3)}, ${K[1].toFixed(3)}).`,
        { K, total },
    );

    yield frame(
        4,
        new Map([
            ["B", "active"],
            ["C", "active"],
            ["D", "comparing"],
        ]),
        new Map([["A-D", "active"]]),
        `D on BC with BD : DC = c^2 : b^2 = ${wc.toFixed(3)} : ${wb.toFixed(3)} at (${D[0].toFixed(3)}, ${D[1].toFixed(3)}).`,
        { D, ratio: wc / (wb || 1) },
    );

    yield frame(
        5,
        new Map([
            ["C", "active"],
            ["A", "active"],
            ["E", "comparing"],
        ]),
        new Map([["B-E", "active"]]),
        `E on CA with CE : EA = a^2 : c^2 = ${wa.toFixed(3)} : ${wc.toFixed(3)} at (${E[0].toFixed(3)}, ${E[1].toFixed(3)}).`,
        { E, ratio: wa / (wc || 1) },
    );

    yield frame(
        6,
        new Map([
            ["A", "active"],
            ["B", "active"],
            ["F", "comparing"],
        ]),
        new Map([["C-F", "active"]]),
        `F on AB with AF : FB = b^2 : a^2 = ${wb.toFixed(3)} : ${wa.toFixed(3)} at (${F[0].toFixed(3)}, ${F[1].toFixed(3)}).`,
        { F, ratio: wb / (wa || 1) },
    );

    const distanceToLine = (point: Point2, from: Point2, to: Point2): number => {
        const direction = sub(to, from);
        const length = norm(direction);
        if (length === 0) return norm(sub(point, from));
        const perpendicular = Math.abs(direction[0] * (point[1] - from[1]) - direction[1] * (point[0] - from[0]));
        return perpendicular / length;
    };
    const squaredDistanceSum = (point: Point2): number => {
        const d1 = distanceToLine(point, A, B);
        const d2 = distanceToLine(point, B, C);
        const d3 = distanceToLine(point, C, A);
        return d1 * d1 + d2 * d2 + d3 * d3;
    };

    yield frame(
        7,
        new Map([
            ["K", "sorted"],
            ["D", "sorted"],
            ["E", "sorted"],
            ["F", "sorted"],
        ]),
        new Map([
            ["A-D", "sorted"],
            ["B-E", "sorted"],
            ["C-F", "sorted"],
        ]),
        "The three symmedians AD, BE, CF concur at K, the Lemoine point.",
        { K, distanceSum: squaredDistanceSum(K) },
    );

    yield frame(
        8,
        new Map([
            ["K", "sorted"],
            ["A", "sorted"],
            ["B", "sorted"],
            ["C", "sorted"],
        ]),
        sideStates("sorted"),
        `Done: K = (${K[0].toFixed(3)}, ${K[1].toFixed(3)}) minimizes the squared distance sum ${squaredDistanceSum(K).toFixed(4)}.`,
        { answer: K, distanceSum: squaredDistanceSum(K) },
    );
}

const module: AlgorithmModule = {
    id: "symmedian-point",
    name: "Symmedian Point (Lemoine Point)",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [120, 340],
            [560, 340],
            [320, 90],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up triangle vertices A, B, C",
        "a <- |B - C|, b <- |C - A|, c <- |A - B|",
        "weights wa <- a^2, wb <- b^2, wc <- c^2",
        "K <- (wa A + wb B + wc C) / (wa + wb + wc)",
        "foot D on BC with BD : DC = c^2 : b^2",
        "foot E on CA with CE : EA = a^2 : c^2",
        "foot F on AB with AF : FB = b^2 : a^2",
        "the lines AD, BE, CF concur at K, the Lemoine point",
        "done: K minimizes the sum of squared distances to the sides",
    ],
    education: {
        intuition:
            "A median splits the opposite side evenly; reflecting it across the angle bisector gives the symmedian, which splits the opposite side in the ratio of the squares of the adjacent sides. All three symmedians meet at one point because the three ratios multiply to one (Ceva). That point balances the triangle by squared side lengths, which is why it minimizes the sum of squared distances to the sides.",
        invariants: [
            "K lies on each of the three symmedians AD, BE, CF.",
            "BD : DC = c^2 : b^2 and cyclically.",
            "The barycentric weights of K are a^2 : b^2 : c^2.",
        ],
        correctness:
            "Write K with barycentric weights a^2, b^2, c^2. On line AD the point D has barycentric weights 0, b^2, c^2, so K is the convex combination (a^2 A + (b^2+c^2) D) / (a^2+b^2+c^2), which lies on AD. The same argument places K on BE and CF, proving the concurrence. Ceva's theorem gives the ratio condition on BC directly: (BD/DC)(CE/EA)(AF/FB) = (c^2/b^2)(a^2/c^2)(b^2/a^2) = 1.",
        complexityRationale:
            "A constant number of vector operations, side lengths, and point mixes are performed, so time and space are constant.",
        uses: [
            "Finding the point that best balances squared distances to three lines",
            "Triangle-center demonstrations and Ceva applications",
            "Weighted averaging in shape analysis and mesh geometry",
        ],
        references: [
            "Lemoine, 'Quelques proprietes du triangle', 1873",
            "Kimberling, Encyclopedia of Triangle Centers, entry X(6)",
        ],
        workedExample:
            "For the right triangle A = (0,0), B = (4,0), C = (0,3) the sides are a = 5, b = 3, c = 4. The weights are 25, 9, 16 with total 50, so K = (9 * (4,0) + 16 * (0,3)) / 50 = (0.72, 0.96). The A-symmedian meets BC at D = (9 B + 16 C) / 25 = (1.44, 1.92), which is exactly twice K, so K lies halfway from A to D.",
    },
};

export default module;
