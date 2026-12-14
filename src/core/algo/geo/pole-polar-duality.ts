/**
 * pole-polar-duality.ts - Pole and Polar with Respect to a Circle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fix a circle centered at O with radius r. For a point P not equal to O, the
 * polar of P is the line
 *
 *   (P - O) . (Q - O) = r^2
 *
 * written as a x + b y = c with a = P_x - O_x, b = P_y - O_y, and
 * c = r^2 + a O_x + b O_y. Conversely, the pole of a line is the point whose
 * polar it is. The two operations are mutual inverses, and La Hire's theorem
 * says Q lies on the polar of P exactly when P lies on the polar of Q.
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
 *   - O is the PINK pivot and P is YELLOW (comparing).
 *   - The foot F of the perpendicular from O is GREEN (sorted).
 *   - The polar of P is the CYAN line through F.
 *   - The polar of F is the second line through P.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - |OP| * |OF| = r^2, so F is the inverse of P.
 *   - P inside the circle means its polar lies outside, and vice versa.
 *   - If P is on the circle, the polar is the tangent at P.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function toPoint(raw: unknown, fallback: Pt): Pt {
    if (!Array.isArray(raw) || raw.length < 2) return fallback;
    const x = Number(raw[0]);
    const y = Number(raw[1]);
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : fallback;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { center?: unknown; radius?: number; point?: unknown } | null) ?? {};
    const origin = toPoint(task.center, [0, 0]);
    const radius =
        Number.isFinite(Number(task.radius)) && Number(task.radius) > 0
            ? Number(task.radius)
            : 3;
    const point = toPoint(task.point, [2, 1]);
    const scale = 40;

    const nodes = new Map<string, VisualEntity>();
    const edges: VisualEdge[] = [];
    let step = 0;

    const node = (
        id: string,
        label: string,
        p: Pt,
        state: EntityState,
        extra: Record<string, number | string> = {},
    ): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * scale,
        y: -p[1] * scale,
        width: 0,
        height: 0,
        metadata: { px: p[0], py: p[1], ...extra },
    });

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...nodes.values()].map((entry) => ({ ...entry })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { radius, ...extra },
    });

    nodes.set("o", node("o", "O", origin, "pivot", { kind: "center" }));
    nodes.set("p", node("p", "P", point, "comparing", { kind: "point" }));
    yield frame(0, `Place the circle centered at O with radius ${radius} and the point P.`);

    edges.push({ id: "e-op", sourceId: "o", targetId: "p", label: "", state: "idle", directed: false });
    yield frame(1, "The polar of P collects every Q with (P-O).(Q-O) = r^2.");

    const a = point[0] - origin[0];
    const b = point[1] - origin[1];
    const d2 = a * a + b * b;
    const d = Math.sqrt(d2);
    yield frame(2, `The line normal is P - O = (${a}, ${b}) with length ${d.toFixed(4)}.`, { a, b, d });

    const c = radius * radius + a * origin[0] + b * origin[1];
    yield frame(3, `The polar is ${a} x + ${b} y = ${c}.`, { a, b, c });

    if (d < 1e-9) {
        nodes.set("p", node("p", "P=O", point, "error", { kind: "point" }));
        yield frame(4, "P coincides with O, so the polar is the line at infinity.", {
            degenerate: true,
        });
        return;
    }

    const onCircle = Math.abs(d - radius) < 1e-9;
    nodes.set(
        "p",
        node("p", "P", point, "comparing", { kind: "point", onCircle: onCircle ? 1 : 0 }),
    );
    yield frame(
        4,
        onCircle
            ? "P lies on the circle, so its polar is the tangent at P."
            : "P is not on the circle, so its polar is a secant of the dual pencil.",
        { onCircle: onCircle ? 1 : 0 },
    );

    const inside = d < radius;
    yield frame(
        5,
        inside
            ? "P is inside the circle, so its polar lies outside."
            : "P is outside the circle, so its polar crosses the interior.",
        { inside: inside ? 1 : 0 },
    );

    const scaleInverse = (radius * radius) / d2;
    const foot: Pt = [origin[0] + scaleInverse * a, origin[1] + scaleInverse * b];
    const direction: Pt = [-b / d, a / d];
    const reach = Math.max(radius, 2);
    const l1: Pt = [foot[0] + reach * direction[0], foot[1] + reach * direction[1]];
    const l2: Pt = [foot[0] - reach * direction[0], foot[1] - reach * direction[1]];
    const p1: Pt = [point[0] + reach * (-b / d), point[1] + reach * (a / d)];
    const p2: Pt = [point[0] - reach * (-b / d), point[1] - reach * (a / d)];

    nodes.set("f", node("f", "F", foot, "sorted", { kind: "foot" }));
    nodes.set("l1", node("l1", "", l1, "path", { kind: "polar" }));
    nodes.set("l2", node("l2", "", l2, "path", { kind: "polar" }));
    nodes.set("p1", node("p1", "", p1, "highlight", { kind: "dual-polar" }));
    nodes.set("p2", node("p2", "", p2, "highlight", { kind: "dual-polar" }));
    edges.push({ id: "e-polar", sourceId: "l1", targetId: "l2", label: "polar(P)", state: "path", directed: false });
    edges.push({ id: "e-dual", sourceId: "p1", targetId: "p2", label: "polar(F)", state: "highlight", directed: false });
    edges.push({ id: "e-of", sourceId: "o", targetId: "f", label: "", state: "sorted", directed: false });

    yield frame(
        6,
        `F = (${foot[0].toFixed(3)}, ${foot[1].toFixed(3)}) lies on polar(P), and P lies on polar(F): the relation is reciprocal.`,
        { fx: foot[0], fy: foot[1], product: d * Math.hypot(foot[0] - origin[0], foot[1] - origin[1]) },
    );

    yield frame(7, `La Hire reciprocity holds: |OP| |OF| = ${(d * Math.hypot(foot[0] - origin[0], foot[1] - origin[1])).toFixed(4)} = r^2.`, {
        reciprocal: true,
        a,
        b,
        c,
        d,
        onCircle: onCircle ? 1 : 0,
        inside: inside ? 1 : 0,
        poleX: origin[0] + ((radius * radius) / (c - a * origin[0] - b * origin[1])) * a,
        poleY: origin[1] + ((radius * radius) / (c - a * origin[0] - b * origin[1])) * b,
    });
}

const module: AlgorithmModule = {
    id: "pole-polar-duality",
    name: "Pole and Polar Duality",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { center: [0, 0], radius: 3, point: [2, 1] },
    visualType: "point",
    run,
    pseudocode: [
        "place the circle with center O and radius r, and the point P",
        "the polar of P is the line of points Q with (P-O).(Q-O) = r^2",
        "write the line as a x + b y = c with a = P_x - O_x and b = P_y - O_y",
        "set c = r^2 + a O_x + b O_y",
        "if P lies on the circle, the polar is the tangent at P",
        "if P lies inside, the polar lies outside, and conversely",
        "pick F on the polar and note that its polar passes through P",
        "report the polar line and confirm La Hire reciprocity",
    ],
    education: {
        intuition:
            "A circle defines a mirror-like correspondence between points and lines. The polar of a point is the line of all points whose dot product with it equals the squared radius. The closest point on that line is the inverse of the point, which makes the correspondence symmetric: each is the other's dual.",
        invariants: [
            "The polar line is perpendicular to OP.",
            "The distance from O to the polar is r^2 / |OP|.",
            "The foot F satisfies |OF| * |OP| = r^2.",
        ],
        correctness:
            "For any Q on the polar, (P-O).(Q-O) = r^2 by definition. The foot F is the projection of O onto the line, so OF is parallel to OP with length r^2/|OP|, which is exactly the inversion relation. Because the dot product is symmetric, Q on polar(P) implies P on polar(Q), which is La Hire's theorem. Solving the same equation for the point normal to a given line recovers P, so pole and polar are inverse operations.",
        complexityRationale:
            "Only a few sums, products, one square root, and one division are needed, so time and space are constant.",
        uses: [
            "Projective geometry and conic duality",
            "Computing tangents from a point to a circle",
            "Circle inversion and Apollonius constructions",
            "Polar-coordinate and barycentric triangle geometry",
        ],
        references: [
            "Coxeter, H. S. M., Projective Geometry, University of Toronto Press, 1974",
            "Coxeter, H. S. M. and Greitzer, S. L., Geometry Revisited, Mathematical Association of America, 1967",
            "Weisstein, Eric W., MathWorld entries on Pole and Polar",
        ],
        workedExample:
            "With O at the origin, r = 2, and P = (1, 1): a = 1, b = 1, and c = 4, so the polar is x + y = 4. The foot is F = (2, 2), and |OP| = sqrt(2) while |OF| = 2 sqrt(2), whose product is 4 = r^2. The polar of F is 2x + 2y = 4, which is x + y = 2 and passes through P = (1, 1).",
    },
};

export default module;
