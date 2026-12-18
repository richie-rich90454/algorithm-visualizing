/**
 * gauss-jacobi-quadrature.ts – Gauss-Jacobi quadrature.
 *
 * Gaussian quadrature picks n nodes and weights so that
 *   sum_i w_i f(x_i) = integral_{-1}^{1} f(x) (1-x)^alpha (1+x)^beta dx
 * exactly for every polynomial f of degree at most 2n-1. The nodes are the
 * roots of the Jacobi polynomial P_n^(alpha,beta), found here by Newton's
 * method on the standard three-term recurrence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface JacobiValue {
    p: number;
    dp: number;
}

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

/** P_n^(alpha,beta)(x) and its derivative, by the three-term recurrence. */
function jacobi(n: number, alpha: number, beta: number, x: number): JacobiValue {
    let p0 = 1;
    let d0 = 0;
    if (n === 0) return { p: p0, dp: d0 };
    let p1 = 0.5 * (alpha - beta) + 0.5 * (alpha + beta + 2) * x;
    let d1 = 0.5 * (alpha + beta + 2);
    for (let k = 1; k < n; k += 1) {
        const k1 = k + 1;
        const a = 2 * k + alpha + beta;
        const denom = 2 * k1 * (k + alpha + beta + 1) * a;
        const linear = (a + 1) * (a * (a + 2) * x + alpha * alpha - beta * beta);
        const slope = (a + 1) * a * (a + 2);
        const constant = 2 * (k + alpha) * (k + beta) * (a + 2);
        const p2 = (linear * p1 - constant * p0) / denom;
        const d2 = (linear * d1 + slope * p1 - constant * d0) / denom;
        p0 = p1;
        p1 = p2;
        d0 = d1;
        d1 = d2;
    }
    return { p: p1, dp: d1 };
}

function lgamma(x: number): number {
    const coefficients = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
        1.5056327351493116e-7,
    ];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    const z = x - 1;
    let sum = coefficients[0] as number;
    for (let i = 1; i < coefficients.length; i += 1) sum += (coefficients[i] as number) / (z + i);
    const t = z + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betaValue(a: number, b: number): number {
    return Math.exp(lgamma(a) + lgamma(b) - lgamma(a + b));
}

function factorial(n: number): number {
    let result = 1;
    for (let i = 2; i <= n; i += 1) result *= i;
    return result;
}

function bar(index: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `node-${index}`,
        type: "bar",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; alpha?: number; beta?: number } | null) ?? {};
    const n = clamp(
        typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 5,
        1,
        8,
    );
    const alpha = clamp(
        typeof task.alpha === "number" && Number.isFinite(task.alpha) ? task.alpha : 1,
        -0.4,
        3,
    );
    const beta = clamp(
        typeof task.beta === "number" && Number.isFinite(task.beta) ? task.beta : 0.5,
        -0.4,
        3,
    );

    let step = 0;
    const nodes: number[] = [];
    const frame = (
        values: Array<{ label: string; value: number; state: EntityState }>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: values.map((entry, index) => bar(index, entry.label, entry.value, entry.state)),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { n, alpha, beta, ...meta },
    });
    const nodeBars = (active = -1): Array<{ label: string; value: number; state: EntityState }> =>
        Array.from({ length: n }, (_, index) => ({
            label: nodes[index] === undefined ? "?" : (nodes[index] as number).toFixed(3),
            value: nodes[index] ?? 0,
            state: index === active ? "comparing" : nodes[index] === undefined ? "idle" : "sorted",
        }));

    yield frame(
        nodeBars(),
        `Plan ${n} nodes for weight (1-x)^${alpha.toFixed(2)} (1+x)^${beta.toFixed(2)}.`,
        0,
    );
    step += 1;

    // Show the recurrence and the derivative once, on the first initial guess.
    const firstGuess = Math.cos((Math.PI * 0.75) / (n + 0.5));
    const firstEval = jacobi(n, alpha, beta, firstGuess);
    yield frame(
        nodeBars(0).map((entry, index) =>
            index === 0 ? { ...entry, label: firstGuess.toFixed(3), state: "comparing" } : entry,
        ),
        `Evaluate P_${n}(${firstGuess.toFixed(3)}) = ${firstEval.p.toFixed(6)} by the three-term recurrence.`,
        1,
        { x: firstGuess, p: firstEval.p },
    );
    step += 1;
    yield frame(
        nodeBars(0),
        `Derivative P'_${n}(${firstGuess.toFixed(3)}) = ${firstEval.dp.toFixed(6)}.`,
        2,
        {
            x: firstGuess,
            dp: firstEval.dp,
        },
    );
    step += 1;

    const delta = firstEval.dp === 0 ? 0 : firstEval.p / firstEval.dp;
    yield frame(
        nodeBars(0),
        `Newton step: x <- x - P/P' = ${(firstGuess - delta).toFixed(6)}.`,
        3,
        {
            guess: firstGuess,
            delta,
        },
    );
    step += 1;

    for (let i = 0; i < n; i += 1) {
        let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
        for (let iteration = 0; iteration < 60; iteration += 1) {
            const { p, dp } = jacobi(n, alpha, beta, x);
            if (!Number.isFinite(p) || !Number.isFinite(dp) || dp === 0) break;
            const correction = p / dp;
            x -= correction;
            if (Math.abs(correction) < 1e-14) break;
        }
        nodes.push(clamp(x, -1 + 1e-12, 1 - 1e-12));
        yield frame(nodeBars(i), `Node ${i} converged to ${(nodes[i] as number).toFixed(6)}.`, 4, {
            node: nodes[i],
            index: i,
        });
        step += 1;
    }

    nodes.sort((a, b) => a - b);
    yield frame(
        nodeBars(),
        `Sort the ${n} nodes: ${nodes.map((value) => value.toFixed(3)).join(", ")}.`,
        5,
        {
            nodes: [...nodes],
        },
    );
    step += 1;

    const mu0 = Math.pow(2, alpha + beta + 1) * betaValue(alpha + 1, beta + 1);
    const normH =
        (Math.pow(2, alpha + beta + 1) *
            Math.exp(lgamma(n + alpha) + lgamma(n + beta) - lgamma(n + alpha + beta))) /
        (factorial(n - 1) * (2 * n + alpha + beta - 1));
    const degreeRatio =
        ((2 * n + alpha + beta) * (2 * n + alpha + beta - 1)) / (2 * n * (n + alpha + beta));
    const weights = nodes.map((x) => {
        const { dp } = jacobi(n, alpha, beta, x);
        const previous = jacobi(n - 1, alpha, beta, x).p;
        const denominator = dp * previous;
        return denominator === 0 ? 0 : (normH * degreeRatio) / denominator;
    });
    yield frame(
        nodes.map((x, index) => ({
            label: x.toFixed(3),
            value: weights[index] as number,
            state: "active",
        })),
        `Weights from the normalization ${mu0.toFixed(6)} and each derivative.`,
        6,
        { nodes: [...nodes], weights: [...weights], mu0 },
    );
    step += 1;

    yield frame(
        nodes.map((x, index) => ({
            label: x.toFixed(3),
            value: weights[index] as number,
            state: "sorted",
        })),
        `Done: ${n} nodes integrate polynomials up to degree ${2 * n - 1} exactly.`,
        7,
        { nodes: [...nodes], weights: [...weights], mu0 },
    );
}

const module: AlgorithmModule = {
    id: "gauss-jacobi-quadrature",
    name: "Gauss-Jacobi Quadrature",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { n: 5, alpha: 1, beta: 0.5 },
    visualType: "array",
    run,
    pseudocode: [
        "choose n nodes for the weight (1-x)^alpha (1+x)^beta on [-1, 1]",
        "evaluate the Jacobi polynomial P_n by the three-term recurrence",
        "evaluate its derivative from the recurrence identity",
        "start each root at a Chebyshev guess and apply a Newton step",
        "repeat Newton until the correction falls below the tolerance",
        "sort the converged nodes into increasing order",
        "compute each weight from the normalization and both polynomials",
        "done: return nodes and weights exact through degree 2n-1",
    ],
    education: {
        intuition:
            "Gaussian quadrature spends its sample points where they do the most good. Instead of spacing them evenly, it places n points at the roots of an orthogonal polynomial, and the resulting rule integrates every polynomial up to degree 2n-1 exactly. For the Jacobi weight (1-x)^alpha (1+x)^beta the relevant family is P_n^(alpha,beta), and Newton's method on its three-term recurrence finds the roots quickly.",
        invariants: [
            "The n nodes are distinct and lie strictly inside (-1, 1).",
            "Each weight is positive, and the weights sum to the total mass of the weight function.",
            "The rule is exact for every monomial x^k with k at most 2n-1.",
        ],
        correctness:
            "A quadrature rule with n nodes has 2n free parameters, so it can match 2n moments. Choosing the nodes as roots of the degree-n orthogonal polynomial makes the rule exact on all polynomials of degree below n by orthogonality, and the remaining degrees reduce to the same condition by polynomial division. Newton's method converges locally quadratically to a simple root, and the Chebyshev starting points place one guess in the basin of each root because the roots interlace with the zeros of the cosine.",
        complexityRationale:
            "Evaluating P_n costs O(n) per point. Each of the n roots takes a bounded number of Newton iterations, and computing the n weights evaluates the recurrence once more per node, for O(n^2) total time. Only the node and weight arrays are stored, so space is O(n).",
        uses: [
            "High-accuracy numerical integration with endpoint singularities",
            "Finite element mass and stiffness matrices",
            "Spectral methods and uncertainty quantification",
        ],
        references: [
            "Golub and Welsch, Calculation of Gauss Quadrature Rules, Mathematics of Computation, 1969",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Chapter 22",
            "Gautschi, Orthogonal Polynomials: Computation and Approximation, Oxford University Press, 2004",
        ],
        workedExample:
            "With n = 3 and alpha = beta = 0 the Jacobi polynomials become Legendre polynomials, whose roots are 0 and plus or minus sqrt(3/5). The weights are 8/9 at 0 and 5/9 at the two outer nodes, and the rule integrates x^5 exactly because 2n-1 = 5.",
    },
};

export default module;
