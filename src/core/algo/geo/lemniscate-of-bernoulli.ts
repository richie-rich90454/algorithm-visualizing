/**
 * lemniscate-of-bernoulli.ts - The figure-eight lemniscate.
 *
 * In polar form r² = a² cos(2θ), which traces a symmetric figure eight. The
 * rational parametrization avoids the square root and the restricted domain:
 *
 *   x(t) = a cos t / (1 + sin² t)
 *   y(t) = a sin t cos t / (1 + sin² t)
 *
 * Every t in [0, 2π) gives one point on the curve, and the implicit equation
 * (x² + y²)² = a²(x² - y²) holds for all of them.
 *
 * Time O(steps), space O(steps).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Input = { scale?: number; steps?: number };

const SCALE = 70;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const a = Math.max(0.1, Math.min(5, task.scale ?? 1));
    const steps = Math.max(8, Math.min(200, Math.floor(task.steps ?? 64)));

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

    yield snapshot(`Bernoulli lemniscate with scale a = ${a}.`, 0, { a });
    step += 1;
    yield snapshot(`Sweep t from 0 to 2π in ${steps} samples.`, 1, { a, steps });
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        const t = (2 * Math.PI * i) / steps;
        const sinT = Math.sin(t);
        const cosT = Math.cos(t);
        const denom = 1 + sinT * sinT;
        const x = (a * cosT) / denom;
        const y = (a * sinT * cosT) / denom;
        const implicit = (x * x + y * y) * (x * x + y * y) - a * a * (x * x - y * y);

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
            metadata: { index: i, t, x, y, implicit },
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
            `t = ${t.toFixed(3)}: point (${x.toFixed(3)}, ${y.toFixed(3)}), implicit residual ${implicit.toExponential(2)}.`,
            4,
            { t, x, y, implicit, points: placed.slice() },
        );
        step += 1;

        if (i === 1) {
            yield snapshot(`denom = 1 + sin² t = ${denom.toFixed(3)}.`, 2, { t, denom, points: placed.slice() });
            step += 1;
        }
        if (i === 2) {
            yield snapshot(`x = a cos t / denom = ${x.toFixed(3)} and y = a sin t cos t / denom = ${y.toFixed(3)}.`, 3, {
                t,
                x,
                y,
                points: placed.slice(),
            });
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

    yield snapshot(`Closed lemniscate: every point satisfies (x²+y²)² = a²(x²-y²).`, 5, { a, points: placed.slice() });
}

const module: AlgorithmModule = {
    id: "lemniscate-of-bernoulli",
    name: "Lemniscate of Bernoulli",
    category: "geometry",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { scale: 1, steps: 64 },
    visualType: "point",
    run,
    pseudocode: [
        "choose scale a and the number of samples",
        "for each angle t from 0 to 2π",
        "  denom ← 1 + sin² t",
        "  x ← a cos t / denom; y ← a sin t cos t / denom",
        "  append (x, y) and connect it to the previous point",
        "done: the points satisfy (x²+y²)² = a²(x²-y²)",
    ],
    education: {
        intuition:
            "The lemniscate is the locus of points whose distances to two fixed foci multiply to a constant, which bends the circle into a figure eight. The polar equation r² = a² cos 2θ makes this visible: the radius shrinks to zero at 45° and grows to a at the horizontal axis. The rational form traces the same curve without needing to restrict θ.",
        invariants: [
            "The curve passes through the origin when cos t = 0.",
            "It is symmetric about both axes and reaches x = ±a at t = 0 and t = π.",
            "Every point satisfies (x² + y²)² = a²(x² - y²).",
        ],
        correctness:
            "With x = a cos t / d and y = a sin t cos t / d where d = 1 + sin² t, a direct expansion gives x² + y² = a² cos² t / d and x² - y² = a² cos² t (cos² t - sin² t) / d². Squaring the first and substituting the second yields (x² + y²)² = a²(x² - y²), so every sampled point lies on the lemniscate. As t runs over [0, 2π), cos t changes sign and the parametrization covers both lobes.",
        complexityRationale:
            "Each sample evaluates a few trigonometric functions and appends one node and one edge, so time and space are both O(steps).",
        uses: [
            "Designing figure-eight tracks and race circuits",
            "Modeling dipolar fields and certain mechanical linkages",
            "A classical example in algebraic geometry and elliptic integrals",
        ],
        references: [
            "Bernoulli, Acta Eruditorum, 1694",
            "Weisstein, Lemniscate of Bernoulli, MathWorld",
        ],
        workedExample:
            "At t = 0: d = 1, so (x, y) = (a, 0), the right tip. At t = π/4: d = 1.5, so (x, y) = (0.471a, 0.333a); then x² + y² = a²/3 and x² - y² = a²/9, so both sides of (x²+y²)² = a²(x²-y²) equal a⁴/9. At t = π/2 the curve returns to the origin.",
    },
};

export default module;
