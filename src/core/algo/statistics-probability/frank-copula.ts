/**
 * frank-copula.ts - Frank Copula CDF, Density, and Kendall's Tau
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A copula is a joint distribution on the unit square whose margins are
 * uniform; it separates the dependence structure from the marginal laws. The
 * Frank family is Archimedean with generator -log((exp(-theta t) - 1) /
 * (exp(-theta) - 1)). A single parameter theta controls the dependence: zero
 * gives independence, positive values give positive dependence, and negative
 * values give negative dependence. This module evaluates the closed-form CDF
 * and density on a grid and reports Kendall's tau, which is a function of
 * theta through the first-order Debye integral.
 *
 * The computation is a deterministic evaluation of the analytic formulas.
 * There is no sampling and no symbolic algebra; the Debye integral is done
 * with composite Simpson quadrature.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^2 + K) for an m by m grid and K quadrature nodes
 *   Space: O(m^2) for the CDF and density tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with columns u, v, C(u, v), and c(u, v).
 *   - The row being evaluated is yellow; the completed table is green.
 *   - meta carries theta, tau, and the full CDF and density matrices.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Frank copula CDF on the unit square. */
export function frankCdf(u: number, v: number, theta: number): number {
    if (Math.abs(theta) < 1e-9) {
        return u * v;
    }
    const a = Math.expm1(-theta * u);
    const b = Math.expm1(-theta * v);
    const d = Math.expm1(-theta);
    return -Math.log1p((a * b) / d) / theta;
}

/** Frank copula density on the unit square. */
export function frankPdf(u: number, v: number, theta: number): number {
    if (Math.abs(theta) < 1e-9) {
        return 1;
    }
    const d = Math.expm1(-theta);
    const a = Math.expm1(-theta * u);
    const b = Math.expm1(-theta * v);
    const denom = d + a * b;
    return (-theta * d * Math.exp(-theta * (u + v))) / (denom * denom);
}

/** First-order Debye integral D1(theta) = (1/theta) * integral_0^theta t/(exp(t)-1) dt. */
export function debye1(theta: number): number {
    if (Math.abs(theta) < 1e-9) {
        return 1;
    }
    const nodes = 400;
    const h = theta / nodes;
    const integrand = (t: number): number => (Math.abs(t) < 1e-12 ? 1 : t / Math.expm1(t));
    let sum = integrand(0) + integrand(theta);
    for (let i = 1; i < nodes; i += 1) {
        sum += (i % 2 === 1 ? 4 : 2) * integrand(i * h);
    }
    return ((h / 3) * sum) / theta;
}

/** Kendall's tau for the Frank copula. */
export function kendallTau(theta: number): number {
    if (Math.abs(theta) < 1e-9) {
        return 0;
    }
    return 1 + (4 * (debye1(theta) - 1)) / theta;
}

/** Build the table cells for a partially or fully evaluated grid. */
function makeCells(
    us: number[],
    vs: number[],
    cdf: number[][],
    pdf: number[][],
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < us.length; i += 1) {
        for (let j = 0; j < vs.length; j += 1) {
            const values = [us[i] ?? 0, vs[j] ?? 0, cdf[i]?.[j] ?? 0, pdf[i]?.[j] ?? 0];
            const labels = [
                (us[i] ?? 0).toFixed(3),
                (vs[j] ?? 0).toFixed(3),
                (cdf[i]?.[j] ?? 0).toFixed(5),
                (pdf[i]?.[j] ?? 0).toFixed(5),
            ];
            for (let col = 0; col < 4; col += 1) {
                entities.push({
                    id: `cell-${i}-${j}-${col}`,
                    type: "cell",
                    label: labels[col] ?? "",
                    value: values[col] ?? 0,
                    state: done ? "sorted" : i === activeRow ? "comparing" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j, field: col, u: us[i] ?? 0, v: vs[j] ?? 0 },
                });
            }
        }
    }
    return entities;
}

/** The Frank copula generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { theta?: number; points?: number } | null) ?? {};
    // shortcut: clamp theta to the numerically stable Frank range
    const theta = typeof task.theta === "number" ? Math.max(-30, Math.min(30, task.theta)) : 2;
    const m = Math.min(9, Math.max(3, Math.floor(Number(task.points ?? 5)) || 5));
    const us = Array.from({ length: m }, (_, i) => i / (m - 1));
    const vs = Array.from({ length: m }, (_, i) => i / (m - 1));
    const cdf: number[][] = us.map((u) => vs.map((v) => frankCdf(u, v, theta)));
    const pdf: number[][] = us.map((u) => vs.map((v) => frankPdf(u, v, theta)));
    const tau = kendallTau(theta);

    const meta = (rows: number, done: boolean) => ({
        theta,
        tau,
        m,
        us: [...us],
        vs: [...vs],
        cdf: cdf.map((row) => [...row]),
        pdf: pdf.map((row) => [...row]),
        rows,
        done,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(us, vs, cdf, pdf, -1, false),
        edges: [],
        description: `Frank copula with dependence parameter theta = ${theta}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(us, vs, cdf, pdf, -1, false),
        edges: [],
        description: `Evaluating on a ${m} by ${m} grid over the unit square.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(us, vs, cdf, pdf, i, false),
            edges: [],
            description: `CDF row u = ${(us[i] ?? 0).toFixed(3)}: from ${(cdf[i]?.[0] ?? 0).toFixed(5)} to ${(cdf[i]?.[m - 1] ?? 0).toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(us, vs, cdf, pdf, i, false),
            edges: [],
            description: `Density row u = ${(us[i] ?? 0).toFixed(3)}: peak ${Math.max(...(pdf[i] ?? [0])).toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(us, vs, cdf, pdf, -1, false),
        edges: [],
        description: `Debye integral D1(${theta}) = ${debye1(theta).toFixed(6)} gives Kendall's tau = ${tau.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(us, vs, cdf, pdf, -1, true),
        edges: [],
        description: `Done: theta = ${theta}, Kendall's tau = ${tau.toFixed(6)}, CDF runs from 0 to 1 along each margin.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(m, true),
    };
}

/** The Frank copula module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A copula glues two marginal distributions together using only a dependence pattern. The Frank family does this with a single parameter: the joint CDF is built from exponential terms, and the sign of theta decides whether large values of one variable tend to accompany large or small values of the other. Because the margins are uniform, the unit square is the natural canvas and the density shows where probability concentrates.",
        invariants: [
            "Every margin is uniform: C(u, 0) = 0, C(0, v) = 0, C(u, 1) = u, and C(1, v) = v.",
            "The CDF is nondecreasing in each argument and bounded between max(u + v - 1, 0) and min(u, v).",
            "The density is nonnegative on the open unit square and integrates to one.",
            "Kendall's tau has the sign of theta and approaches zero as theta approaches zero.",
        ],
        correctness:
            "The Frank generator psi(t) = -log((exp(-theta t) - 1)/(exp(-theta) - 1)) is completely monotone, and C(u, v) = psi^{-1}(psi(u) + psi(v)) recovers the displayed closed form. Differentiating once in each argument gives the density expression used here, whose numerator and denominator are both positive after the sign of theta is accounted for. The margin identities follow by substituting zero or one. Kendall's tau for an Archimedean copula equals 1 + 4(D1(theta) - 1)/theta, with D1 the first-order Debye integral, which is exactly what the quadrature evaluates.",
        complexityRationale:
            "Evaluating every grid point costs O(m^2) closed-form evaluations, and the Debye integral costs O(K) for K quadrature nodes. Storing the two m by m matrices uses O(m^2) space.",
        uses: [
            "Modeling dependence between two uniform scores or ranks",
            "Building multivariate distributions with chosen margins",
            "Sensitivity analysis where both positive and negative dependence must be represented",
        ],
        references: [
            "Nelsen, An Introduction to Copulas, 2nd edition, Springer, 2006",
            "Genest and MacKay, The Joy of Copulas: Bivariate Distributions with Uniform Marginals, The American Statistician, 1986",
            "Joe, Multivariate Models and Dependence Concepts, Chapman and Hall, 1997",
        ],
        workedExample:
            "With theta = 2 and u = v = 0.5, the generator terms give C(0.5, 0.5) about 0.31, well above the independence value 0.25, so the two variables cluster in the same corner. Kendall's tau is about 0.21, and the density is largest near the diagonal ends.",
    },
    id: "frank-copula",
    name: "Frank Copula",
    category: "statistics-probability",
    complexity: { time: "O(m^2 + K)", space: "O(m^2)" },
    defaultInput: { theta: 2, points: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the dependence parameter theta and the grid size",
        "build a grid of u and v values on the unit square",
        "for each grid point evaluate the Frank copula C(u, v)",
        "evaluate the copula density c(u, v) from its closed form",
        "compute Kendall's tau from the Debye integral of theta",
        "done: report the copula table and tau",
    ],
};

export default module;
