/**
 * catenary-curve.ts – The equilibrium shape of a hanging chain.
 *
 * A flexible chain carries only tension, and tension acts along the chain.
 * The horizontal component is constant because nothing pushes sideways, while
 * the vertical component grows with the weight of the chain below. Those two
 * facts give dy/dx = sinh(x/a), whose solution is a hyperbolic cosine. The
 * parameter a is set by the span and the endpoint heights.
 *
 * Time O(n), Space O(n) for n samples.
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const SPAN = 12;
const PARAM = 3;
const SAMPLES = 21;

function catenary(x: number, a: number, span: number): number {
    return a * Math.cosh(x / a) - a * Math.cosh(span / (2 * a));
}

function slope(x: number, a: number): number {
    return Math.sinh(x / a);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { span?: number; a?: number; samples?: number } | null) ?? {};
    const span = Math.max(2, task.span ?? SPAN);
    const a = Math.max(0.5, task.a ?? PARAM);
    const samples = Math.max(9, task.samples ?? SAMPLES);
    const xs: number[] = [];
    for (let i = 0; i < samples; i += 1) xs.push(-span / 2 + (span * i) / (samples - 1));
    const arcLength = 2 * a * Math.sinh(span / (2 * a));
    let step = 0;

    const frame = (
        description: string,
        line: number,
        mode: "straight" | "exact",
        extras: "none" | "tension" | "load" | "curvature" | "arc",
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const yAt = (x: number) => (mode === "straight" ? 0 : catenary(x, a, span));
        const left: [number, number] = [-span / 2, yAt(-span / 2)];
        const right: [number, number] = [span / 2, yAt(span / 2)];
        for (const [id, p] of [["support-left", left], ["support-right", right]] as Array<[string, [number, number]]>) {
            entities.push({
                id,
                type: "node",
                label: id === "support-left" ? "L" : "R",
                value: p,
                state: "pivot",
                x: p[0],
                y: p[1],
                width: 0,
                height: 0,
                metadata: { x: p[0], y: p[1] },
            });
        }
        xs.forEach((x, i) => {
            const y = yAt(x);
            entities.push({
                id: `chain-${i}`,
                type: "node",
                label: "",
                value: [x, y],
                state: i === Math.floor(samples / 2) ? "active" : "idle",
                x,
                y,
                width: 0,
                height: 0,
                metadata: {
                    x,
                    y,
                    slope: slope(x, a),
                    curvature: 1 / (a * Math.cosh(x / a) ** 2),
                    tension: Math.cosh(x / a),
                },
            });
            if (i > 0) {
                edges.push({
                    id: `chain-e-${i}`,
                    sourceId: `chain-${i - 1}`,
                    targetId: `chain-${i}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
        });
        if (extras === "tension") {
            const mid = Math.floor(samples / 2);
            const x = xs[mid] as number;
            const y = yAt(x);
            const s = slope(x, a);
            const len = Math.hypot(1, s);
            const tip: [number, number] = [x + (2 * 1) / len, y + (2 * s) / len];
            entities.push({
                id: "tension-tip",
                type: "node",
                label: "T",
                value: tip,
                state: "highlight",
                x: tip[0],
                y: tip[1],
                width: 0,
                height: 0,
                metadata: { x: tip[0], y: tip[1] },
            });
            edges.push({
                id: "tension",
                sourceId: `chain-${mid}`,
                targetId: "tension-tip",
                label: "T",
                state: "highlight",
                directed: true,
            });
        }
        if (extras === "load") {
            for (let i = 2; i < samples; i += 4) {
                const x = xs[i] as number;
                const y = yAt(x);
                entities.push({
                    id: `load-${i}`,
                    type: "node",
                    label: "w",
                    value: [x, y - 2],
                    state: "comparing",
                    x,
                    y: y - 2,
                    width: 0,
                    height: 0,
                    metadata: { x, y: y - 2 },
                });
                edges.push({
                    id: `load-e-${i}`,
                    sourceId: `chain-${i}`,
                    targetId: `load-${i}`,
                    label: "w",
                    state: "comparing",
                    directed: true,
                });
            }
        }
        if (extras === "curvature") {
            const index = Math.floor(samples * 0.7);
            const x = xs[index] as number;
            const y = yAt(x);
            const s = slope(x, a);
            const c = Math.cosh(x / a);
            const tangent: [number, number] = [x + 2 / c, y + (2 * s) / c];
            const normal: [number, number] = [x - (2 * s) / c, y + 2 / c];
            for (const [id, p, label] of [
                ["tangent-tip", tangent, "t"],
                ["normal-tip", normal, "n"],
            ] as Array<[string, [number, number], string]>) {
                entities.push({
                    id,
                    type: "node",
                    label,
                    value: p,
                    state: "highlight",
                    x: p[0],
                    y: p[1],
                    width: 0,
                    height: 0,
                    metadata: { x: p[0], y: p[1] },
                });
                edges.push({
                    id: `${id}-e`,
                    sourceId: `chain-${index}`,
                    targetId: id,
                    label,
                    state: "highlight",
                    directed: true,
                });
            }
        }
        if (extras === "arc") {
            let measured = 0;
            for (let i = 1; i < samples; i += 1) {
                const x0 = xs[i - 1] as number;
                const x1 = xs[i] as number;
                measured += Math.hypot(x1 - x0, yAt(x1) - yAt(x0));
            }
            const half = a * Math.sinh(span / (2 * a));
            entities.push({
                id: "arc-label",
                type: "node",
                label: `s = ${half.toFixed(2)}`,
                value: half,
                state: "sorted",
                x: 0,
                y: catenary(0, a, span) - 2,
                width: 0,
                height: 0,
                metadata: { half, measured },
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                a,
                span,
                arcLength,
                halfArc: a * Math.sinh(span / (2 * a)),
                sag: -catenary(0, a, span),
            },
        };
    };

    yield frame("Start with a chain fixed at two supports.", 0, "straight", "none");
    yield frame("Each link carries tension along its own direction.", 1, "exact", "tension");
    yield frame("The vertical load per unit length is constant.", 2, "exact", "load");
    yield frame("Equilibrium gives y'' = sqrt(1 + y'^2) / a.", 3, "exact", "curvature");
    yield frame("Integrate twice: y = a cosh((x - x0)/a) + c.", 4, "exact", "none");
    yield frame("Fit a and c so the curve passes through both supports.", 5, "exact", "none");
    yield frame("The arc length from the bottom to x is a sinh(x/a).", 6, "exact", "arc");
    yield frame("Done: the chain hangs in a catenary.", 7, "exact", "none");
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A hanging chain has no stiffness, so each piece pulls only along itself. Nothing pushes sideways, so the sideways pull is the same everywhere. But the further you go from the lowest point, the more chain weight hangs below, so the upward pull must grow. The curve whose slope grows exactly like the accumulated weight is the hyperbolic cosine.",
        invariants: [
            "The horizontal component of tension is constant along the chain.",
            "The vertical component equals the weight of the chain between the point and the bottom.",
            "The tangent makes an angle whose tangent is sinh(x/a).",
            "The curve has constant parameter a set by the supports.",
        ],
        correctness:
            "Consider the chain from its lowest point to a point at arc length s. Force balance gives T sinθ = λgs vertically and T cosθ = H horizontally, where θ is the tangent angle, λ the weight per length, and H the constant horizontal pull. Dividing gives tanθ = (λg/H)s. For the catenary s = a sinh(x/a) with a = H/(λg), so dy/dx = sinh(x/a). Integrating gives y = a cosh(x/a) + c. Fitting the constant to the supports gives the displayed curve, so the curve satisfies the same force balance as the chain.",
        complexityRationale:
            "Sampling n points and drawing the connecting edges takes constant work per point, so the total is O(n). The frames store the sampled points, which is O(n) space.",
        uses: [
            "Suspension bridge and power-line sag calculations",
            "Designing hanging roofs and arches",
            "Modeling ropes, chains, and cables in animation",
            "Teaching variational principles and force balance",
        ],
        references: [
            "Huygens, Leibniz, and Johann Bernoulli, solutions to the catenary problem, Acta Eruditorum (1691)",
            "Feynman, Leighton, and Sands, The Feynman Lectures on Physics, Volume I, Chapter 18",
        ],
        workedExample:
            "Hang a chain between supports 12 units apart with a = 3. The sag is 3 cosh(2) − 3 ≈ 8.11, and the total length is 2 · 3 sinh(2) ≈ 21.7. Doubling a makes the chain flatter: the sag and the length both shrink relative to the span.",
    },
    id: "catenary-curve",
    name: "Catenary Curve",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { span: SPAN, a: PARAM, samples: SAMPLES },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a chain fixed at two supports",
        "each link carries tension along its own direction",
        "the vertical load per unit length is constant",
        "equilibrium gives y'' = sqrt(1 + y'^2) / a",
        "integrate twice: y = a cosh((x - x0)/a) + c",
        "fit a and c so the curve passes through both supports",
        "the arc length from the bottom to x is a sinh(x/a)",
        "done: the chain hangs in a catenary",
    ],
};

export default module;
