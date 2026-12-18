/**
 * akima-spline.ts - Akima Spline Interpolation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Interpolates knots (x_i, y_i) with a piecewise cubic that is continuously
 * differentiable. Unlike the natural cubic spline, Akima's method is local:
 * the slope at knot i depends only on the four secant slopes around it,
 *
 *   m_i = (|t_{i+1} - t_i| t_{i-1} + |t_{i-1} - t_{i-2}| t_i)
 *         / (|t_{i+1} - t_i| + |t_{i-1} - t_{i-2}|)
 *
 * where t_i = (y_{i+1} - y_i) / (x_{i+1} - x_i). Two extra slopes at each end
 * are extrapolated by reflection so the formula applies at the boundary.
 * Each interval then uses the cubic Hermite polynomial fixed by its endpoint
 * values and slopes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for slopes and derivatives, O(n * samples) to draw
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Knots are GREEN (sorted); the knot being processed is YELLOW (comparing).
 *   - Sampled curve points are BLUE (path) and joined by edges.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The curve passes through every knot.
 *   - Data lying on a straight line reproduces that line exactly.
 *   - A bump far away does not change the local shape, unlike a global spline.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 60;
const SAMPLES = 6;

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [1, 2],
    [2, 1],
    [3, 3],
    [4, 2],
    [5, 4],
];

/** Node entity for a point, scaled to logical pixels. */
function makeNode(
    id: string,
    label: string,
    point: Pt,
    state: EntityState,
    extra: Record<string, number | string> = {},
): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * SCALE,
        y: -point[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1], ...extra },
    };
}

interface AkimaData {
    secants: number[];
    extended: number[];
    derivatives: number[];
}

/** Secant slopes, their reflected extensions, and the knot derivatives. */
function akimaData(points: Pt[]): AkimaData {
    const n = points.length;
    const secants: number[] = [];
    for (let i = 0; i < n - 1; i += 1) {
        const [x0, y0] = points[i] as Pt;
        const [x1, y1] = points[i + 1] as Pt;
        const dx = x1 - x0;
        secants.push(dx === 0 ? 0 : (y1 - y0) / dx);
    }
    if (n === 2) {
        // With one secant the reflections are circular; the line slope is the only sane choice.
        const t = secants[0] ?? 0;
        return { secants, extended: [t, t, t, t, t], derivatives: [t, t] };
    }
    // extended[j] holds t_{j-2}, so indices 0 and 1 are the reflected slopes
    // before the first knot and the last two entries are beyond the last knot.
    const extended = new Array<number>(n + 3).fill(0);
    for (let i = 0; i < n - 1; i += 1) extended[i + 2] = secants[i] ?? 0;
    extended[1] = 2 * (extended[2] ?? 0) - (extended[3] ?? 0);
    extended[0] = 2 * (extended[1] ?? 0) - (extended[2] ?? 0);
    extended[n + 1] = 2 * (extended[n] ?? 0) - (extended[n - 1] ?? 0);
    extended[n + 2] = 2 * (extended[n + 1] ?? 0) - (extended[n] ?? 0);

    const derivatives: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const left = extended[i + 1] ?? 0; // t_{i-1}
        const right = extended[i + 2] ?? 0; // t_i
        const weightRight = Math.abs((extended[i + 3] ?? 0) - right);
        const weightLeft = Math.abs(left - (extended[i] ?? 0));
        const total = weightRight + weightLeft;
        derivatives.push(
            total === 0 ? (left + right) / 2 : (weightRight * left + weightLeft * right) / total,
        );
    }
    return { secants, extended, derivatives };
}

/** Cubic Hermite value on one interval, parameterized by u in [0, 1]. */
function hermite(y0: number, y1: number, m0: number, m1: number, h: number, u: number): number {
    const u2 = u * u;
    const u3 = u2 * u;
    return (
        (2 * u3 - 3 * u2 + 1) * y0 +
        (u3 - 2 * u2 + u) * h * m0 +
        (-2 * u3 + 3 * u2) * y1 +
        (u3 - u2) * h * m1
    );
}

/**
 * The Akima spline generator.
 *
 * @param input `{ points }` - knots as [x, y] pairs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const raw = Array.isArray(task.points) ? task.points : DEFAULT_POINTS;
    const points = raw
        .filter(
            (p): p is Pt =>
                Array.isArray(p) &&
                p.length === 2 &&
                Number.isFinite(p[0]) &&
                Number.isFinite(p[1]),
        )
        .map(([x, y]) => [x, y] as Pt)
        .sort((a, b) => a[0] - b[0]);

    let step = 0;
    const knotEntities: VisualEntity[] = points.map((p, i) =>
        makeNode(`k-${i}`, String(i), p, "sorted", { index: i }),
    );
    const sampleEntities: VisualEntity[] = [];
    const edges: VisualFrame["edges"] = [];

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            ...knotEntities.map((entity) => ({
                ...entity,
                state: states.get(entity.id) ?? entity.state,
            })),
            ...sampleEntities.map((entity) => ({ ...entity })),
        ],
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    if (points.length < 2) {
        yield frame(0, "Need at least two knots to interpolate; showing the single point.", {
            count: points.length,
        });
        return;
    }

    const n = points.length;
    const data = akimaData(points);

    yield frame(0, `Place ${n} knots sorted by x; they are the interpolation conditions.`, {
        count: n,
        xs: points.map((p) => p[0]),
        ys: points.map((p) => p[1]),
    });

    yield frame(
        1,
        `Secant slopes t_i between neighboring knots: ${data.secants.map((t) => t.toFixed(3)).join(", ")}.`,
        {
            secants: [...data.secants],
        },
    );

    yield frame(2, "Reflect the end slopes so every knot sees two secants on each side.", {
        extended: [...data.extended],
    });

    for (let i = 0; i < n; i += 1) {
        const active = new Map<string, EntityState>([[`k-${i}`, "comparing"]]);
        yield frame(
            3,
            `Knot ${i}: weight the nearby secants by how much the farther ones disagree, giving m_${i} = ${(data.derivatives[i] ?? 0).toFixed(4)}.`,
            { knot: i, derivative: data.derivatives[i] ?? 0 },
            active,
        );
    }

    for (let i = 0; i < n - 1; i += 1) {
        const [x0, y0] = points[i] as Pt;
        const [x1, y1] = points[i + 1] as Pt;
        const h = x1 - x0;
        const m0 = data.derivatives[i] ?? 0;
        const m1 = data.derivatives[i + 1] ?? 0;
        let previous = `k-${i}`;
        for (let j = 1; j < SAMPLES; j += 1) {
            const u = j / SAMPLES;
            const x = x0 + h * u;
            const y = hermite(y0, y1, m0, m1, h, u);
            const id = `p-${i}-${j}`;
            sampleEntities.push(makeNode(id, "", [x, y], "path", { segment: i, u }));
            edges.push({
                id: `e-${i}-${j}`,
                sourceId: previous,
                targetId: id,
                label: "",
                state: "path",
                directed: false,
            });
            previous = id;
        }
        edges.push({
            id: `e-${i}-end`,
            sourceId: previous,
            targetId: `k-${i + 1}`,
            label: "",
            state: "path",
            directed: false,
        });
        yield frame(
            4,
            `Interval ${i}: draw the Hermite cubic fixed by y_${i}, y_${i + 1}, m_${i}, m_${i + 1}.`,
            { segment: i, h, m0, m1 },
        );
    }

    yield frame(5, "Done: the curve passes through every knot with a continuous slope.", {
        knots: n,
        samples: sampleEntities.length,
        derivatives: [...data.derivatives],
    });
}

const module: AlgorithmModule = {
    id: "akima-spline",
    name: "Akima Spline",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "given knots (x_i, y_i) sorted by increasing x",
        "secant slope t_i <- (y_{i+1} - y_i) / (x_{i+1} - x_i)",
        "extend t by reflection: t_{-1} <- 2 t_0 - t_1 and t_n <- 2 t_{n-1} - t_{n-2}",
        "knot slope m_i <- weighted average of t_{i-1} and t_i using the four nearby secants",
        "on each interval draw the Hermite cubic from y_i, y_{i+1}, m_i, m_{i+1}",
        "done: the curve interpolates every knot with continuous slope",
    ],
    education: {
        intuition:
            "Akima's spline chooses each knot slope from the local trend of the data. If the secants on one side are nearly equal, they get most of the weight; if they disagree sharply, the farther pair dominates. That local rule keeps a spike from bending the curve far away, while the Hermite pieces still join smoothly.",
        invariants: [
            "The curve equals y_i at every knot x_i.",
            "The left and right derivatives agree at each interior knot, so the curve is C1.",
            "A knot slope is a convex combination of the two adjacent secants whenever the weights do not both vanish.",
            "Translating or scaling the data translates or scales the curve.",
        ],
        correctness:
            "On interval i the Hermite cubic matches both endpoint values and both endpoint slopes by construction, so consecutive pieces agree in value and first derivative at every shared knot. The knot slope formula is the Akima weighting: when the two secants on one side coincide, the weight of the other side vanishes and the slope follows the consistent side, which prevents overshoot. For collinear data every secant is equal, the weights are symmetric, and each m_i equals the common slope, so each cubic reduces to the straight line.",
        complexityRationale:
            "Computing n-1 secants, four reflected slopes, and n derivatives each takes constant work, so the setup is O(n). Sampling a fixed number of points per interval adds O(n) frames of drawing. Only the knot coordinates and slopes are stored, giving O(n) space.",
        uses: [
            "Plotting measured data without the overshoot of a global cubic spline",
            "Resampling irregular sensor traces onto a uniform grid",
            "Interpolating terrain profiles and spectral curves",
            "Teaching local versus global interpolation methods",
        ],
        references: [
            "Akima, H., 'A new method of interpolation and smooth curve fitting based on local procedures', Journal of the ACM 17(4), 1970",
            "de Boor, C., A Practical Guide to Splines, Springer, 1978",
        ],
        workedExample:
            "Take knots (0,0), (1,2), (2,1), (3,3). The secants are 2, -1, 2. Reflection gives t_{-1} = 5 and t_{-2} = 8 at the left, and t_3 = 5, t_4 = 8 at the right. At knot 1 the weights are |2 - (-1)| = 3 for t_0 = 2 and |(-1) - 5| = 6 for t_1 = -1, so m_1 = (3*2 + 6*(-1)) / 9 = 0. The cubic on [1, 2] therefore starts with slope 0 and ends with the knot-2 slope, staying smooth across the join.",
    },
};

export default module;
