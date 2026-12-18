/**
 * gauss-lobatto-quadrature.ts - Composite Gauss-Lobatto Quadrature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Gauss-Lobatto quadrature approximates an integral by evaluating the
 * integrand at the two interval endpoints plus interior Lobatto nodes and
 * weighting those samples. The four-point rule on [-1, 1] uses nodes
 * -1, -1/sqrt(5), 1/sqrt(5), 1 with weights 1/6, 5/6, 5/6, 1/6, and it
 * integrates every polynomial of degree five or less exactly. The composite
 * rule splits [a, b] into panels and applies the four-point rule to each,
 * which is attractive when samples at the endpoints are already available.
 *
 * Limits of the demo: a fixed four-point rule per panel and at most 40 panels.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) function evaluations for n panels (four per panel)
 *   Space: O(n) for the sample table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with columns index, panel, x, f(x), weight, and
 *     contribution.
 *   - The sample being added to the running sum is yellow.
 *   - The final frame is green and reports the approximation and its error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FunctionName = "x2" | "x3" | "x4" | "x5" | "sin" | "exp";

const NAMES: FunctionName[] = ["x2", "x3", "x4", "x5", "sin", "exp"];

/** Nodes of the four-point Lobatto rule on [-1, 1]. */
export const LOBATTO_NODES: number[] = [-1, -1 / Math.sqrt(5), 1 / Math.sqrt(5), 1];

/** Weights of the four-point Lobatto rule on [-1, 1]. */
export const LOBATTO_WEIGHTS: number[] = [1 / 6, 5 / 6, 5 / 6, 1 / 6];

function evaluate(name: FunctionName, x: number): number {
    switch (name) {
        case "x2":
            return x * x;
        case "x3":
            return x * x * x;
        case "x4":
            return x ** 4;
        case "x5":
            return x ** 5;
        case "sin":
            return Math.sin(x);
        case "exp":
            return Math.exp(x);
    }
}

/** Closed-form integral for every supported function. */
function exactIntegral(name: FunctionName, a: number, b: number): number {
    switch (name) {
        case "x2":
            return (b ** 3 - a ** 3) / 3;
        case "x3":
            return (b ** 4 - a ** 4) / 4;
        case "x4":
            return (b ** 5 - a ** 5) / 5;
        case "x5":
            return (b ** 6 - a ** 6) / 6;
        case "sin":
            return Math.cos(a) - Math.cos(b);
        case "exp":
            return Math.exp(b) - Math.exp(a);
    }
}

function makeCells(
    xs: number[],
    fs: number[],
    weights: number[],
    panels: number[],
    active: number,
    finalState: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        const values = [
            i,
            panels[i] ?? 0,
            xs[i] ?? 0,
            fs[i] ?? 0,
            weights[i] ?? 0,
            (weights[i] ?? 0) * (fs[i] ?? 0),
        ];
        const labels = [
            String(i),
            String(panels[i] ?? 0),
            (xs[i] ?? 0).toFixed(4),
            (fs[i] ?? 0).toFixed(5),
            (weights[i] ?? 0).toFixed(5),
            ((weights[i] ?? 0) * (fs[i] ?? 0)).toFixed(5),
        ];
        for (let col = 0; col < 6; col += 1) {
            let state: EntityState = "idle";
            if (finalState) state = "sorted";
            else if (i === active) state = "comparing";
            entities.push({
                id: `cell-${i}-${col}`,
                type: "cell",
                label: labels[col] ?? "",
                value: values[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col, index: i, role: col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; n?: number; fn?: string } | null) ?? {};
    const rawA = typeof task.a === "number" && Number.isFinite(task.a) ? task.a : 0;
    const rawB = typeof task.b === "number" && Number.isFinite(task.b) ? task.b : 2;
    const a = Math.min(rawA, rawB);
    const b = Math.max(rawA, rawB);
    const requested = typeof task.n === "number" ? Math.floor(task.n) : 3;
    const panels = Math.max(1, Math.min(40, requested));
    const fn = NAMES.includes(task.fn as FunctionName) ? (task.fn as FunctionName) : "x4";
    const h = (b - a) / panels;

    const xs: number[] = [];
    const fs: number[] = [];
    const weights: number[] = [];
    const panelOf: number[] = [];
    for (let p = 0; p < panels; p += 1) {
        for (let k = 0; k < 4; k += 1) {
            const x = a + (p + ((LOBATTO_NODES[k] as number) + 1) / 2) * h;
            xs.push(x);
            fs.push(evaluate(fn, x));
            weights.push(((LOBATTO_WEIGHTS[k] as number) * h) / 2);
            panelOf.push(p);
        }
    }
    const exact = exactIntegral(fn, a, b);
    const meta = (added: number, approximation: number, done: boolean) => ({
        rows: panels * 4,
        cols: 6,
        panels,
        a,
        b,
        fn,
        h,
        added,
        approximation,
        weights: [...weights],
        exact,
        error: Math.abs(approximation - exact),
        done,
    });

    yield {
        stepNumber: 0,
        entities: makeCells(xs, fs, weights, panelOf, -1, false),
        edges: [],
        description: `Integrating ${fn} from ${a} to ${b} with ${panels} panel(s) of four-point Gauss-Lobatto quadrature.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, 0, false),
    };

    let running = 0;
    let step = 1;
    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, weights, panelOf, -1, false),
        edges: [],
        description: `Scaled the four Lobatto weights per panel by h/2 = ${(h / 2).toFixed(5)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, 0, false),
    };
    step += 1;
    for (let i = 0; i < xs.length; i += 1) {
        if (i === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(xs, fs, weights, panelOf, i, false),
                edges: [],
                description: `Evaluated the integrand at sample 0: f(${(xs[i] ?? 0).toFixed(4)}) = ${(fs[i] ?? 0).toFixed(5)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta(i, running, false),
            };
            step += 1;
        }
        running += (weights[i] as number) * (fs[i] as number);
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, weights, panelOf, i, false),
            edges: [],
            description: `Add sample ${i} in panel ${panelOf[i]} at x = ${(xs[i] ?? 0).toFixed(4)} with weight ${(weights[i] ?? 0).toFixed(5)} and contribution ${((weights[i] as number) * (fs[i] as number)).toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(i + 1, running, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, weights, panelOf, -1, true),
        edges: [],
        description: `Gauss-Lobatto estimate ${running.toFixed(10)} versus exact ${exact.toFixed(10)} (error ${Math.abs(running - exact).toExponential(2)}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(xs.length, running, true),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of sampling evenly, place a few points where a polynomial approximation is most informative: the two endpoints and two interior points fixed by the Lobatto rule. Choose the weights so the rule integrates low-degree polynomials exactly. Splitting a long interval into panels and reusing the same four-point recipe keeps the approximation local and accurate, and endpoint samples are shared between neighboring panels.",
        invariants: [
            "Every panel contributes four samples at the same relative positions.",
            "The four Lobatto weights on [-1, 1] sum to two, which matches the length of the interval.",
            "Each sample contributes weight times function value to the running sum.",
        ],
        correctness:
            "The four-point Lobatto rule is exact for polynomials up to degree five on [-1, 1]; this follows by matching the rule to the moments of the Legendre polynomial whose derivative has zeros at the interior nodes. Affine mapping of a panel preserves polynomial degree and scales the weights by half the panel width, so each panel integrates quintics exactly. Summing panels integrates any piecewise quintic exactly, and for a smooth function the composite error is bounded by a constant times h to the sixth times the sixth derivative.",
        complexityRationale:
            "Each of the n panels evaluates the function at four nodes, so O(n) evaluations and O(n) storage for the sample table; the arithmetic per sample is constant.",
        uses: [
            "Integrating functions whose endpoint values are already known",
            "High-accuracy numerical integration in spectral element solvers",
            "Reference quadrature in physics and engineering simulations",
        ],
        references: [
            "Burden and Faires, Numerical Analysis, Section 4.6",
            "Atkinson, An Introduction to Numerical Analysis, Chapter 5",
        ],
        workedExample:
            "Integrating x^4 from 0 to 2 with one panel uses mapped nodes 0, 0.5528, 1.4472, 2 and weights scaled from the Lobatto rule. The weighted sum is 6.4, exactly the true value 32/5, because x^4 has degree below the rule's exactness limit.",
    },
    id: "gauss-lobatto-quadrature",
    name: "Gauss-Lobatto Quadrature",
    category: "numerical-optimization",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { a: 0, b: 2, n: 3, fn: "x4" },
    visualType: "grid",
    run,
    pseudocode: [
        "split [a, b] into n panels of width h and map the four Lobatto nodes to each panel",
        "scale the Lobatto weights 1/6, 5/6, 5/6, 1/6 by h/2",
        "evaluate the integrand at every mapped sample",
        "walk the samples adding weight times function value and sum the panel contributions",
        "compare with the closed form; done: report the integral estimate and its error",
    ],
};

export default module;
