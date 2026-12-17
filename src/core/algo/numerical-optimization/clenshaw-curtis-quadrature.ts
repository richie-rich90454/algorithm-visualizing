/**
 * clenshaw-curtis-quadrature.ts - Clenshaw-Curtis Quadrature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Clenshaw-Curtis integrates a function on an interval using the Chebyshev
 * extrema as nodes. It interpolates the samples with a polynomial and
 * integrates that polynomial exactly. This module derives the weights directly
 * from the moment conditions: the weights must reproduce the integral of every
 * monomial up to degree n, which is a Vandermonde linear system solved by
 * Gaussian elimination. Once the weights are known, the estimate is their dot
 * product with the sampled function values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) to build and solve the system, O(n) to apply it
 *   Space: O(n^2) for the moment matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with columns index, x, f(x), weight, contribution.
 *   - The row being evaluated or accumulated is yellow; the final row set is
 *     green.
 *   - Metadata carries the nodes, weights, running sum, and error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FunctionName = "x2" | "x3" | "sin" | "cos" | "exp";

const NAMES: FunctionName[] = ["x2", "x3", "sin", "cos", "exp"];

function evaluate(name: FunctionName, x: number): number {
    switch (name) {
        case "x2":
            return x * x;
        case "x3":
            return x * x * x;
        case "sin":
            return Math.sin(x);
        case "cos":
            return Math.cos(x);
        case "exp":
            return Math.exp(x);
    }
}

/** Closed-form integral for every supported function. */
function exactIntegral(name: FunctionName, a: number, b: number): number {
    switch (name) {
        case "x2":
            return (b * b * b - a * a * a) / 3;
        case "x3":
            return (b ** 4 - a ** 4) / 4;
        case "sin":
            return Math.cos(a) - Math.cos(b);
        case "cos":
            return Math.sin(b) - Math.sin(a);
        case "exp":
            return Math.exp(b) - Math.exp(a);
    }
}

/** Gaussian elimination with partial pivoting on an augmented system. */
function solveSystem(matrix: number[][], rhs: number[]): number[] {
    const size = rhs.length;
    const augmented = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < size; row += 1) {
            if (Math.abs(augmented[row]?.[col] ?? 0) > Math.abs(augmented[pivot]?.[col] ?? 0))
                pivot = row;
        }
        const swap = augmented[col]!;
        augmented[col] = augmented[pivot]!;
        augmented[pivot] = swap;
        const pivotValue = augmented[col]?.[col] ?? 0;
        if (Math.abs(pivotValue) < 1e-15) continue;
        for (let c = col; c <= size; c += 1) {
            augmented[col]![c] = (augmented[col]?.[c] ?? 0) / pivotValue;
        }
        for (let row = 0; row < size; row += 1) {
            if (row === col) continue;
            const factor = augmented[row]?.[col] ?? 0;
            for (let c = col; c <= size; c += 1) {
                augmented[row]![c] =
                    (augmented[row]?.[c] ?? 0) - factor * (augmented[col]?.[c] ?? 0);
            }
        }
    }
    return augmented.map((row) => row[size] ?? 0);
}

function makeCells(
    xs: number[],
    fs: number[],
    weights: number[],
    shownF: number,
    weightsShown: boolean,
    shownContributions: number,
    active: number,
    final: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        const f = i < shownF ? (fs[i] ?? 0) : null;
        const w = weightsShown ? (weights[i] ?? 0) : null;
        const contribution = i < shownContributions ? (weights[i] ?? 0) * (fs[i] ?? 0) : null;
        const values: Array<number | null> = [i, xs[i] ?? 0, f, w, contribution];
        const labels = [
            String(i),
            (xs[i] ?? 0).toFixed(4),
            f === null ? "?" : f.toFixed(5),
            w === null ? "?" : w.toFixed(5),
            contribution === null ? "?" : contribution.toFixed(5),
        ];
        for (let col = 0; col < 5; col += 1) {
            const value = values[col];
            let state: EntityState = "idle";
            if (final) state = "sorted";
            else if (i === active) state = "comparing";
            else if (value === null) state = "unvisited";
            entities.push({
                id: `cell-${i}-${col}`,
                type: "cell",
                label: labels[col] ?? "",
                value: value ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col, index: i, role: col, known: value === null ? 0 : 1 },
            });
        }
    }
    return entities;
}

/** The Clenshaw-Curtis generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; n?: number; fn?: string } | null) ?? {};
    const rawA = typeof task.a === "number" && Number.isFinite(task.a) ? task.a : 0;
    const rawB = typeof task.b === "number" && Number.isFinite(task.b) ? task.b : Math.PI;
    const a = Math.min(rawA, rawB);
    const b = Math.max(rawA, rawB);
    const n = Math.max(2, Math.min(16, Math.floor(Number(task.n ?? 8)) || 8));
    const fn = NAMES.includes(task.fn as FunctionName) ? (task.fn as FunctionName) : "sin";

    const mid = (a + b) / 2;
    const half = (b - a) / 2;
    const xs = Array.from({ length: n + 1 }, (_, k) => mid + half * Math.cos((k * Math.PI) / n));
    const fs = xs.map((x) => evaluate(fn, x));
    const matrix = Array.from({ length: n + 1 }, (_, p) => xs.map((x) => x ** p));
    const rhs = Array.from({ length: n + 1 }, (_, p) => (b ** (p + 1) - a ** (p + 1)) / (p + 1));
    const weights = solveSystem(matrix, rhs);
    const exact = exactIntegral(fn, a, b);

    let step = 0;
    let running = 0;
    const meta = (extra: Record<string, number | string | boolean | number[]>) => ({
        rows: n + 1,
        cols: 5,
        n,
        a,
        b,
        fn,
        nodes: [...xs],
        weights: [...weights],
        exact,
        running,
        error: Math.abs(running - exact),
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, weights, 0, false, 0, -1, false),
        edges: [],
        description: `Mapped ${n + 1} Chebyshev points onto [${a.toFixed(4)}, ${b.toFixed(4)}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "nodes", p: 0, done: false }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, weights, 0, false, 0, -1, false),
        edges: [],
        description:
            "Built the moment equations: the weights must integrate every monomial up to degree n exactly.",
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ phase: "moments", p: 0, done: false }),
    };
    step += 1;

    for (let p = 0; p <= n; p += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, weights, 0, false, 0, -1, false),
            edges: [],
            description: `Equation ${p}: sum of w_k times x_k^${p} equals ${rhs[p]!.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ phase: "equation", p, done: false }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, weights, 0, true, 0, -1, false),
        edges: [],
        description:
            "Solved the Vandermonde system by Gaussian elimination; the weights are now known.",
        codeLineNumber: 3,
        layout: "grid",
        meta: meta({ phase: "weights", p: n, done: false }),
    };
    step += 1;

    for (let i = 0; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, weights, i + 1, true, 0, i, false),
            edges: [],
            description: `Evaluated f at node ${i}: f(${(xs[i] ?? 0).toFixed(4)}) = ${(fs[i] ?? 0).toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta({ phase: "evaluate", p: n, node: i, done: false }),
        };
        step += 1;
    }

    for (let i = 0; i <= n; i += 1) {
        running += (weights[i] ?? 0) * (fs[i] ?? 0);
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, weights, n + 1, true, i + 1, i, false),
            edges: [],
            description: `Added weight ${(weights[i] ?? 0).toFixed(5)} times value ${(fs[i] ?? 0).toFixed(5)}; running sum ${running.toFixed(8)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ phase: "accumulate", p: n, node: i, done: false }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, weights, n + 1, true, n + 1, -1, true),
        edges: [],
        description: `Clenshaw-Curtis estimate ${running.toFixed(10)} versus exact ${exact.toFixed(10)} (error ${Math.abs(running - exact).toExponential(2)}).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ phase: "done", p: n, done: true }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Chebyshev points cluster near the ends of an interval, exactly where polynomial interpolation is most stable. Fit the unique polynomial through the samples and integrate that polynomial instead of the function. The integral of each basis polynomial gives a weight per node, and those weights can be found once by requiring the rule to be exact on every monomial up to the sample count.",
        invariants: [
            "The nodes are the Chebyshev extrema mapped affinely onto the interval.",
            "The weights satisfy the moment equations for every degree from zero to n.",
            "The estimate is the dot product of the weights with the sampled values.",
            "The weights sum to the interval length because the degree-zero moment is exact.",
        ],
        correctness:
            "Interpolation at n+1 distinct nodes reproduces every polynomial of degree at most n exactly. Integrating that interpolant is a linear combination of the samples, and the coefficients are precisely the weights that satisfy the moment equations. Hence the rule integrates every polynomial of degree at most n exactly, and for a smooth function the error is governed by the next Chebyshev coefficient, which decays geometrically for analytic functions.",
        complexityRationale:
            "The moment matrix has n+1 rows and columns, and Gaussian elimination costs O(n^2) time and O(n^2) storage. Evaluating the function once per node and forming the dot product costs O(n) more. No Fast Fourier Transform is used here, so the weights are not computed in O(n log n).",
        uses: [
            "Integrating smooth functions with clustered endpoint samples",
            "Spectral methods where Chebyshev nodes are already available",
            "A quadrature with nested nodes, unlike Gauss-Legendre",
        ],
        references: [
            "Clenshaw and Curtis, A method for numerical integration on an automatic computer, 1960",
            "Trefethen, Is Gauss quadrature better than Clenshaw-Curtis?, SIAM Review, 2008",
        ],
        workedExample:
            "On [0, pi] with n = 4 the nodes are 0, pi/4, pi/2, 3pi/4, pi. Solving the five moment equations gives weights 0.1047, 0.8378, 1.2566, 0.8378, 0.1047, largest at the midpoint and smallest at the endpoints. The weighted sum of sin at those nodes is 2.00059, within 6e-4 of the exact integral 2.",
    },
    id: "clenshaw-curtis-quadrature",
    name: "Clenshaw-Curtis Quadrature",
    category: "numerical-optimization",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { a: 0, b: Math.PI, n: 8, fn: "sin" },
    visualType: "grid",
    run,
    pseudocode: [
        "map the n+1 Chebyshev points cos(k pi/n) onto the interval",
        "build the moment equations: sum of w_k times x_k^p equals the exact integral of x^p",
        "for p from zero to n",
        "solve the Vandermonde system for the quadrature weights by Gaussian elimination",
        "evaluate the function at every node",
        "accumulate weight times function value",
        "done: report the estimate, weights, and error against the closed form",
    ],
};

export default module;
