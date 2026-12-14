/**
 * smorms3.ts - SMORMS3 Adaptive Gradient Optimizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SMORMS3 (Squared Mean Over Root Mean Squared cubed) keeps an exponential
 * memory of the gradient and of its square. A third accumulator tracks how
 * well the memory predicts the gradient, and from it the method derives both
 * an interpolation factor and a per-coordinate learning rate. When the memory
 * agrees with the recent gradient the rate is large; when the gradient is
 * noisy the rate shrinks automatically.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * d) for d parameters
 *   Space: O(d) for the memory, second moment, and memory factor
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The parameter vector is drawn as a point in the plane.
 *   - Visited positions form a path; the current position is highlighted.
 *   - meta carries the gradient, memory, second moment, and effective rate.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Input {
    start?: number[];
    target?: number[];
    curvature?: number;
    lr?: number;
    eps?: number;
    iterations?: number;
}

/** Analytic gradient of f(w) = 0.5*((w0-a)^2 + k*(w1-b)^2). */
function gradient(w: number[], a: number, b: number, k: number): number[] {
    return [(w[0] ?? 0) - a, k * ((w[1] ?? 0) - b)];
}

/** Objective value at w. */
function loss(w: number[], a: number, b: number, k: number): number {
    const d0 = (w[0] ?? 0) - a;
    const d1 = (w[1] ?? 0) - b;
    return 0.5 * (d0 * d0 + k * d1 * d1);
}

/** Build the trajectory nodes plus connecting edges. */
function makeEntities(
    path: number[][],
    states: Map<number, EntityState>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = path.map((p, i) => ({
        id: `pos-${i}`,
        type: "node" as const,
        label: `w${i}`,
        value: [p[0] ?? 0, p[1] ?? 0],
        state: states.get(i) ?? "visited",
        x: p[0] ?? 0,
        y: p[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { step: i, w0: p[0] ?? 0, w1: p[1] ?? 0 },
    }));
    const edges: VisualEdge[] = [];
    for (let i = 1; i < path.length; i += 1) {
        edges.push({
            id: `step-${i}`,
            sourceId: `pos-${i - 1}`,
            targetId: `pos-${i}`,
            label: "",
            state: "path",
            directed: true,
        });
    }
    return { entities, edges };
}

/** The SMORMS3 generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const w: number[] = (task.start ?? [0, 0]).slice();
    const a = task.target?.[0] ?? 3;
    const b = task.target?.[1] ?? -2;
    const k = typeof task.curvature === "number" ? task.curvature : 4;
    const lr = typeof task.lr === "number" ? task.lr : 0.5;
    const eps = typeof task.eps === "number" ? task.eps : 1e-8;
    const iterations = typeof task.iterations === "number" ? Math.max(1, task.iterations) : 10;

    const m = w.map(() => 0);
    const v = w.map(() => 0);
    const s = w.map(() => 1);
    const path: number[][] = [w.slice()];
    let step = 0;

    const first = makeEntities(path, new Map([[0, "active" as EntityState]]));
    yield {
        stepNumber: step,
        entities: first.entities,
        edges: first.edges,
        description: `SMORMS3 on f(w) = 0.5*((w0-${a})^2 + ${k}*(w1-${b})^2), starting at (${w[0] ?? 0}, ${w[1] ?? 0}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, loss: loss(w, a, b, k) },
    };
    step += 1;

    for (let t = 0; t < iterations; t += 1) {
        const g = gradient(w, a, b, k);
        const states = new Map<number, EntityState>([[path.length - 1, "active"]]);
        const r: number[] = [];
        const rate: number[] = [];

        const emit = (line: number, text: string): VisualFrame => {
            const view = makeEntities(path, states);
            return {
                stepNumber: step++,
                entities: view.entities,
                edges: view.edges,
                description: text,
                codeLineNumber: line,
                layout: "point",
                meta: {
                    iteration: t + 1,
                    w0: w[0] ?? 0,
                    w1: w[1] ?? 0,
                    loss: loss(w, a, b, k),
                    g0: g[0] ?? 0,
                    g1: g[1] ?? 0,
                    m0: m[0] ?? 0,
                    m1: m[1] ?? 0,
                    v0: v[0] ?? 0,
                    v1: v[1] ?? 0,
                    s0: s[0] ?? 1,
                    s1: s[1] ?? 1,
                    r0: r[0] ?? 0,
                    r1: r[1] ?? 0,
                    rate0: rate[0] ?? 0,
                    rate1: rate[1] ?? 0,
                },
            };
        };

        yield emit(1, `Iteration ${t + 1} of ${iterations}.`);
        yield emit(2, `Gradient at w: (${(g[0] ?? 0).toFixed(4)}, ${(g[1] ?? 0).toFixed(4)}).`);

        for (let d = 0; d < w.length; d += 1) {
            r[d] = 1 / ((s[d] ?? 1) + 1);
        }
        yield emit(3, `Interpolation factors r = (${r.map((x) => x.toFixed(4)).join(", ")}).`);

        for (let d = 0; d < w.length; d += 1) {
            m[d] = (1 - (r[d] ?? 0)) * (m[d] ?? 0) + (r[d] ?? 0) * (g[d] ?? 0);
        }
        yield emit(4, `Gradient memory m = (${m.map((x) => x.toFixed(4)).join(", ")}).`);

        for (let d = 0; d < w.length; d += 1) {
            const gd = g[d] ?? 0;
            v[d] = (1 - (r[d] ?? 0)) * (v[d] ?? 0) + (r[d] ?? 0) * gd * gd;
        }
        yield emit(5, `Second moment v = (${v.map((x) => x.toFixed(4)).join(", ")}).`);

        for (let d = 0; d < w.length; d += 1) {
            const md = m[d] ?? 0;
            s[d] = 1 + (s[d] ?? 1) * (1 - (md * md) / ((v[d] ?? 0) + eps));
        }
        yield emit(6, `Memory factor s = (${s.map((x) => x.toFixed(4)).join(", ")}).`);

        for (let d = 0; d < w.length; d += 1) {
            const md = m[d] ?? 0;
            rate[d] = Math.min(lr, (md * md) / ((v[d] ?? 0) + eps));
        }
        yield emit(7, `Effective rates = (${rate.map((x) => x.toFixed(4)).join(", ")}).`);

        for (let d = 0; d < w.length; d += 1) {
            const gd = g[d] ?? 0;
            w[d] = (w[d] ?? 0) - ((rate[d] ?? 0) * gd) / (Math.sqrt(v[d] ?? 0) + eps);
        }
        path.push(w.slice());
        states.delete(path.length - 2);
        states.set(path.length - 1, "active");
        yield emit(
            8,
            `Update w to (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}); loss ${loss(w, a, b, k).toFixed(6)}.`,
        );
    }

    const final = makeEntities(path, new Map([[path.length - 1, "sorted" as EntityState]]));
    yield {
        stepNumber: step,
        entities: final.entities,
        edges: final.edges,
        description: `Done after ${iterations} iterations: w = (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}), loss ${loss(w, a, b, k).toFixed(6)}.`,
        codeLineNumber: 9,
        layout: "point",
        meta: {
            w0: w[0] ?? 0,
            w1: w[1] ?? 0,
            loss: loss(w, a, b, k),
            m0: m[0] ?? 0,
            m1: m[1] ?? 0,
            v0: v[0] ?? 0,
            v1: v[1] ?? 0,
            s0: s[0] ?? 1,
            s1: s[1] ?? 1,
            iterations,
        },
    };
}

/** The SMORMS3 module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "SMORMS3 behaves like RMSProp with a memory of the gradient direction. It tracks the average gradient m and the average squared gradient v, then asks how much of v is explained by m squared. If m squared is close to v the recent gradients were consistent, so the method takes a confident step close to the full learning rate. If the gradients disagree the ratio collapses and the step shrinks, which stabilizes training without a hand-tuned schedule.",
        invariants: [
            "The second moment v is a convex combination of past squared gradients and stays nonnegative.",
            "The interpolation factor r lies strictly between 0 and 1 because s is at least 1.",
            "Each coordinate moves opposite to the sign of its current gradient.",
        ],
        correctness:
            "For each coordinate the update is w <- w - rate * g / (sqrt(v) + eps) with rate = min(lr, m^2 / v) >= 0. Since g / (sqrt(v) + eps) has the sign of g and the scalar is nonnegative, the step is a descent direction for any smooth objective. The accumulators depend only on past gradients, so given the same history the sequence of steps is fully determined and reproducible.",
        complexityRationale:
            "Every iteration touches each of the d coordinates a constant number of times for m, v, s, the rate, and the parameter update, so the cost is O(iterations * d). The three d-dimensional accumulators plus the parameters are the only state that must persist, giving O(d) space.",
        uses: [
            "Training deep networks where per-coordinate step sizes help",
            "Low-memory adaptive optimization close to RMSProp",
            "A teaching example of combining momentum with a second moment",
        ],
        references: [
            "Funk, RMSprop loses to SMORMS3 - Beware the epsilon, 2015",
            "Kingma and Ba, Adam: A Method for Stochastic Optimization, ICLR, 2015",
        ],
        workedExample:
            "On the quadratic with target (3, -2) and curvature 4, starting at (0, 0), the first gradient is (-3, -8). With s = (1, 1) the factors are r = (0.5, 0.5), so the memory is (-1.5, -4) and the second moment is (4.5, 32). The rate for each coordinate is min(lr, m^2 / v) = min(0.5, 0.5) = 0.5, and w moves to about (1.06, 0.71).",
    },
    id: "smorms3",
    name: "SMORMS3 Optimizer",
    category: "ml-ai",
    complexity: { time: "O(iterations * d)", space: "O(d)" },
    defaultInput: {
        start: [0, 0],
        target: [3, -2],
        curvature: 4,
        lr: 0.5,
        eps: 1e-8,
        iterations: 10,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize w, memory m, second moment v, and memory factor s",
        "for each iteration",
        "compute the gradient g at w",
        "set the interpolation factor r = 1 / (s + 1)",
        "update the memory m = (1 - r) m + r g",
        "update the second moment v = (1 - r) v + r g squared",
        "update the memory factor s = 1 + s (1 - m squared / v)",
        "set the effective rate to min(lr, m squared / v)",
        "update w = w - rate * g / (sqrt(v) + eps)",
        "done: report the final parameters and loss",
    ],
};

export default module;
