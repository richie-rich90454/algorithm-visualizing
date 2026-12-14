/**
 * radical-center.ts - Radical Center of Three Circles
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The power of a point p with respect to a circle centered at c with radius r
 * is |p - c|^2 - r^2. The radical center is the point with equal power for
 * three circles. Equating the powers pairwise leaves two linear equations:
 *
 *   2 (c2 - c1) . p = |c2|^2 - |c1|^2 - (r2^2 - r1^2)
 *   2 (c3 - c1) . p = |c3|^2 - |c1|^2 - (r3^2 - r1^2)
 *
 * Solving that 2x2 system gives the center; the three pairwise radical axes
 * all pass through it. If the centers are collinear the determinant vanishes
 * and the radical center is the point at infinity.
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
 *   - The three circle centers are drawn as circles at their true radius.
 *   - The circle being used in the current equation is YELLOW (comparing).
 *   - The radical center is PINK (highlight).
 *   - Lines from each center to the radical center are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The radical center is unique unless the centers are collinear.
 *   - Its power can be positive, zero, or negative.
 *   - All three pairwise radical axes concur there.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Circle = [number, number, number];

function sanitize(raw: unknown): Circle[] {
    const fallback: Circle[] = [
        [0, 0, 3],
        [4, 0, 2],
        [1, 3, 1.5],
    ];
    if (!Array.isArray(raw)) return fallback;
    const out: Circle[] = [];
    for (const entry of raw.slice(0, 3)) {
        if (!Array.isArray(entry) || entry.length < 3) continue;
        const x = Number(entry[0]);
        const y = Number(entry[1]);
        const r = Number(entry[2]);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r) || r <= 0) continue;
        out.push([x, y, r]);
    }
    return out.length === 3 ? out : fallback;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { circles?: unknown } | null) ?? {};
    const circles = sanitize(task.circles);
    const scale = 35;
    const [c1, c2, c3] = circles as [Circle, Circle, Circle];

    const nodes = new Map<string, VisualEntity>();
    const edges: VisualEdge[] = [];
    let step = 0;
    let active = -1;
    let center: [number, number] | null = null;

    const circleNode = (index: number, circle: Circle, state: EntityState): VisualEntity => ({
        id: `circle-${index}`,
        type: "node" as const,
        label: `c${index + 1}`,
        value: [circle[0], circle[1], circle[2]],
        state,
        x: circle[0] * scale,
        y: -circle[1] * scale,
        width: 2 * circle[2] * scale,
        height: 2 * circle[2] * scale,
        metadata: { cx: circle[0], cy: circle[1], radius: circle[2], index },
    });

    const refreshCircles = (): void => {
        circles.forEach((circle, index) => {
            const state: EntityState =
                center !== null ? "sorted" : active === index ? "comparing" : "idle";
            nodes.set(`circle-${index}`, circleNode(index, circle, state));
        });
    };
    refreshCircles();

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...nodes.values()].map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { circles: circles.flat(), ...extra },
    });

    yield frame(0, `Place three circles with centers c1, c2, c3 and their radii.`);

    yield frame(1, "The power of p is |p - c|^2 - r^2; the radical center equalizes all three.");

    active = 1;
    refreshCircles();
    const a0 = 2 * (c2[0] - c1[0]);
    const a1 = 2 * (c2[1] - c1[1]);
    const b1 =
        c2[0] * c2[0] + c2[1] * c2[1] - (c1[0] * c1[0] + c1[1] * c1[1]) -
        (c2[2] * c2[2] - c1[2] * c1[2]);
    yield frame(2, `Subtract the first power from the second: ${a0} x + ${a1} y = ${b1}.`, {
        a0,
        a1,
        b1,
    });

    active = 2;
    refreshCircles();
    const b0 = 2 * (c3[0] - c1[0]);
    const b2 = 2 * (c3[1] - c1[1]);
    const b3 =
        c3[0] * c3[0] + c3[1] * c3[1] - (c1[0] * c1[0] + c1[1] * c1[1]) -
        (c3[2] * c3[2] - c1[2] * c1[2]);
    yield frame(3, `Subtract the first power from the third: ${b0} x + ${b2} y = ${b3}.`, {
        b0,
        b2,
        b3,
    });

    active = -1;
    refreshCircles();
    const det = a0 * b2 - a1 * b0;
    if (Math.abs(det) < 1e-9) {
        yield frame(4, "The determinant is zero: the centers are collinear and the radical center is at infinity.", {
            determinant: det,
            degenerate: true,
        });
        return;
    }
    yield frame(4, `The determinant is ${det}, so the two lines meet in one point.`, {
        determinant: det,
    });

    const px = (b1 * b2 - b3 * a1) / det;
    const py = (a0 * b3 - b0 * b1) / det;
    center = [px, py];
    refreshCircles();
    nodes.set("radical-center", {
        id: "radical-center",
        type: "node" as const,
        label: "R",
        value: [px, py],
        state: "highlight",
        x: px * scale,
        y: -py * scale,
        width: 0,
        height: 0,
        metadata: { px, py },
    });
    circles.forEach((circle, index) => {
        edges.push({
            id: `edge-${index}`,
            sourceId: `circle-${index}`,
            targetId: "radical-center",
            label: "",
            state: "path",
            directed: false,
        });
    });
    yield frame(5, `Solve the 2x2 system: the radical center is (${px.toFixed(4)}, ${py.toFixed(4)}).`, {
        px,
        py,
    });

    const powers = circles.map(
        (circle) => (px - circle[0]) ** 2 + (py - circle[1]) ** 2 - circle[2] ** 2,
    );
    yield frame(6, `The common power is ${powers[0]?.toFixed(4)} for all three circles.`, {
        power: powers[0] ?? 0,
        powers,
    });

    yield frame(7, "The three pairwise radical axes meet at the radical center.", {
        concurrent: true,
        px,
        py,
        power: powers[0] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "radical-center",
    name: "Radical Center of Three Circles",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        circles: [
            [0, 0, 3],
            [4, 0, 2],
            [1, 3, 1.5],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "place three circles with centers c1,c2,c3 and radii r1,r2,r3",
        "write the power of a point p as |p - ci|^2 - ri^2",
        "subtract the first equation from the second to get a line in p",
        "subtract the first equation from the third to get a second line",
        "compute the determinant of the 2x2 coefficient matrix",
        "if the determinant is nonzero, solve for p with Cramer's rule",
        "evaluate the common power |p - ci|^2 - ri^2 for each circle",
        "report p as the radical center where the radical axes meet",
    ],
    education: {
        intuition:
            "Power measures how far a point is outside a circle: positive outside, zero on it, negative inside. Asking for a point with the same power for two circles pins it to a line, the radical axis. Two such lines then meet at a single point that has equal power for all three circles.",
        invariants: [
            "The power difference between two circles is linear in p.",
            "The radical center lies on every pairwise radical axis.",
            "The determinant is zero exactly when the centers are collinear.",
        ],
        correctness:
            "Subtracting two power equations cancels the quadratic |p|^2 terms, leaving a linear equation that every equal-power point must satisfy. Conversely any point satisfying both linear equations has equal power for the second and third circles relative to the first, so all three powers agree. A nonzero determinant means the two lines meet in exactly one point; a zero determinant means they are parallel or coincident, which happens exactly for collinear centers.",
        complexityRationale:
            "The center is found by evaluating a handful of sums, products, and one 2x2 determinant, so both time and space are constant.",
        uses: [
            "Computing the center of a circle orthogonal to three given circles",
            "Solving Apollonius tangency problems",
            "Voronoi and power-diagram cell construction",
            "Classical triangle geometry, where radical axes of excircles meet at a known center",
        ],
        references: [
            "Coxeter, H. S. M. and Greitzer, S. L., Geometry Revisited, Mathematical Association of America, 1967",
            "Weisstein, Eric W., MathWorld entries on Radical Center and Radical Axis",
            "Pedoe, D., Geometry: A Comprehensive Course, Dover, 1988",
        ],
        workedExample:
            "For circles centered at (0,0), (4,0), and (1,3) with radii 3, 2, and 1.5, the two linear equations are 8x = 21 and 2x + 6y = 16.75, so x = 2.625 and y = 1.9167. Evaluating |p - c|^2 - r^2 at that point gives about 1.5642 for every circle.",
    },
};

export default module;
