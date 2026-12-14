/**
 * superellipse-lame-curve.ts - Lamé's superellipse.
 *
 * The curve |x/a|^n + |y/b|^n = 1 generalizes the ellipse (n = 2) to
 * squircles (n = 4) and pinched diamonds (n < 1). A clean parametrization is
 *
 *   x(t) = a · sign(cos t) · |cos t|^(2/n)
 *   y(t) = b · sign(sin t) · |sin t|^(2/n)
 *
 * because raising each coordinate to n and dividing by the semi-axis recovers
 * |cos t|² + |sin t|² = 1.
 *
 * Time O(steps), space O(steps).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Input = { a?: number; b?: number; exponent?: number; steps?: number };

const SCALE = 60;

function signedPow(value: number, exponent: number): number {
    return Math.sign(value) * Math.pow(Math.abs(value), exponent);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const a = Math.max(0.1, Math.min(5, task.a ?? 1));
    const b = Math.max(0.1, Math.min(5, task.b ?? 1));
    const n = Math.max(0.5, Math.min(12, task.exponent ?? 4));
    const steps = Math.max(8, Math.min(120, Math.floor(task.steps ?? 32)));
    const power = 2 / n;

    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const placed: number[] = [];
    let step = 0;

    const snapshot = (description: string, line: number, meta: Record<string, number | number[]>): VisualFrame => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(`Superellipse with a = ${a}, b = ${b}, exponent n = ${n}.`, 0, { a, b, n });
    step += 1;
    yield snapshot(`Sweep t from 0 to 2π in ${steps} samples.`, 1, { a, b, n, steps });
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        const t = (2 * Math.PI * i) / steps;
        const x = a * signedPow(Math.cos(t), power);
        const y = b * signedPow(Math.sin(t), power);
        const residual = Math.pow(Math.abs(x) / a, n) + Math.pow(Math.abs(y) / b, n) - 1;

        entities.push({
            id: `p-${i}`,
            type: "node",
            label: String(i),
            value: [x, y],
            state: i === steps - 1 ? "active" : "sorted",
            x: x * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { index: i, t, x, y, residual },
        });
        if (i > 0) {
            edges.push({
                id: `e-${i}`,
                sourceId: `p-${i - 1}`,
                targetId: `p-${i}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
        placed.push(x, y);

        yield snapshot(
            `t = ${t.toFixed(3)}: point (${x.toFixed(3)}, ${y.toFixed(3)}), residual ${residual.toExponential(2)}.`,
            4,
            { t, x, y, residual, points: placed.slice() },
        );
        step += 1;

        if (i === 1) {
            yield snapshot(`x = a · sign(cos t) · |cos t|^(2/n) = ${x.toFixed(3)}.`, 2, { t, x, points: placed.slice() });
            step += 1;
        }
        if (i === 2) {
            yield snapshot(`y = b · sign(sin t) · |sin t|^(2/n) = ${y.toFixed(3)}.`, 3, { t, y, points: placed.slice() });
            step += 1;
        }
    }

    edges.push({
        id: "e-close",
        sourceId: `p-${steps - 1}`,
        targetId: "p-0",
        label: "",
        state: "path",
        directed: false,
    });

    yield snapshot(
        `Closed superellipse: every point satisfies |x/a|^n + |y/b|^n = 1.`,
        5,
        { a, b, n, points: placed.slice() },
    );
}

const module: AlgorithmModule = {
    id: "superellipse-lame-curve",
    name: "Superellipse (Lamé Curve)",
    category: "geometry",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { a: 1, b: 1, exponent: 4, steps: 32 },
    visualType: "point",
    run,
    pseudocode: [
        "choose semi-axes a, b and exponent n",
        "for each angle t from 0 to 2π",
        "  x ← a · sign(cos t) · |cos t|^(2/n)",
        "  y ← b · sign(sin t) · |sin t|^(2/n)",
        "  append (x, y) and connect it to the previous point",
        "done: every point satisfies |x/a|^n + |y/b|^n = 1",
    ],
    education: {
        intuition:
            "Start with a point on the unit circle, (cos t, sin t). Shaping each coordinate by a signed power and scaling by a semi-axis bends the circle into a family that runs from a diamond through an ellipse to a rounded rectangle. The exponent controls how square the corners look.",
        invariants: [
            "Every sampled point lies on |x/a|^n + |y/b|^n = 1 up to rounding.",
            "The curve is closed and symmetric about both axes.",
            "The extremes are (±a, 0) and (0, ±b) for every exponent.",
        ],
        correctness:
            "Substituting the parametrization gives |x/a|^n = |cos t|^2 and |y/b|^n = |sin t|^2, because sign and absolute value cancel under the even power n and the exponents multiply to 1. Their sum is 1 by the Pythagorean identity, so every point satisfies the implicit equation. Conversely, for any point on the implicit curve there is an angle t whose cosine and sine match the normalized coordinates, so the parametrization covers the whole curve.",
        complexityRationale:
            "Each of the steps samples performs a constant amount of trigonometry and arithmetic and appends one node and one edge, so time and space are both O(steps).",
        uses: [
            "Rounded-rectangle and squircle shapes in icon and UI design",
            "Aerodynamic and architectural profiles with controlled corner sharpness",
            "Lp-norm unit balls in machine learning and optimization",
        ],
        references: [
            "Lamé, Examen de plusieurs formes de géométrie, 1818",
            "Weisstein, Superellipse, MathWorld",
        ],
        workedExample:
            "With a = b = 1 and n = 4, the point at t = π/4 is (|cos 45°|^0.5, |sin 45°|^0.5) ≈ (0.841, 0.841). Then x⁴ + y⁴ ≈ 0.5 + 0.5 = 1, confirming the squircle equation.",
    },
};

export default module;
