/**
 * chebyshev-spectral-differentiation.ts - Chebyshev Spectral Differentiation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Spectral differentiation estimates the derivative of a smooth function by
 * interpolating it at Chebyshev-Lobatto points x_j = cos(j pi / N) and
 * differentiating the interpolating polynomial exactly. The derivative values
 * at the nodes are one matrix-vector product D f, where D is the Chebyshev
 * differentiation matrix. For smooth functions the error falls geometrically
 * with N rather than polynomially, which is why spectral methods are popular
 * for solving differential equations.
 *
 * The demo supports a few analytic functions and compares D f against their
 * exact derivatives. Limits: N is capped at 16 and the matrix is dense.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) to build D and to apply it
 *   Space: O(N^2) for the differentiation matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with columns index, x, f(x), D f, and exact.
 *   - The row whose derivative sum is being accumulated is yellow.
 *   - The final frame is green and reports the maximum absolute error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FunctionName = "poly" | "exp" | "sin" | "runge";

const NAMES: FunctionName[] = ["poly", "exp", "sin", "runge"];

function evaluate(name: FunctionName, x: number): number {
    switch (name) {
        case "poly":
            return x ** 4 - 3 * x * x + 2;
        case "exp":
            return Math.exp(x);
        case "sin":
            return Math.sin(x);
        case "runge":
            return 1 / (1 + 25 * x * x);
    }
}

function exactDerivative(name: FunctionName, x: number): number {
    switch (name) {
        case "poly":
            return 4 * x ** 3 - 6 * x;
        case "exp":
            return Math.exp(x);
        case "sin":
            return Math.cos(x);
        case "runge":
            return (-50 * x) / (1 + 25 * x * x) ** 2;
    }
}

/** Chebyshev-Lobatto points x_j = cos(j pi / N), ordered from 1 down to -1. */
export function chebyshevNodes(N: number): number[] {
    return Array.from({ length: N + 1 }, (_, j) => Math.cos((Math.PI * j) / N));
}

/**
 * The Chebyshev differentiation matrix on the Lobatto nodes.
 *
 * Off-diagonal entries use the endpoint factor c_i / c_j, the sign
 * (-1)^(i+j), and the node separation. Endpoint diagonals are set to
 * plus or minus (2 N^2 + 1) / 6 and interior diagonals are set so each
 * row sums to zero, which makes the derivative of a constant exactly zero.
 */
export function chebyshevDifferentialMatrix(N: number): number[][] {
    const x = chebyshevNodes(N);
    const c = (j: number): number => (j === 0 || j === N ? 2 : 1);
    const D: number[][] = Array.from({ length: N + 1 }, () => new Array<number>(N + 1).fill(0));
    for (let i = 0; i <= N; i += 1) {
        for (let j = 0; j <= N; j += 1) {
            if (i === j) continue;
            const sign = (i + j) % 2 === 0 ? 1 : -1;
            (D[i] as number[])[j] =
                (c(i) / c(j)) * (sign / ((x[i] as number) - (x[j] as number)));
        }
    }
    for (let i = 0; i <= N; i += 1) {
        if (i === 0) {
            (D[0] as number[])[0] = (2 * N * N + 1) / 6;
        } else if (i === N) {
            (D[N] as number[])[N] = -(2 * N * N + 1) / 6;
        } else {
            let rowSum = 0;
            for (let j = 0; j <= N; j += 1) {
                if (j !== i) rowSum += (D[i] as number[])[j] as number;
            }
            (D[i] as number[])[i] = -rowSum;
        }
    }
    return D;
}

function makeCells(
    xs: number[],
    fs: number[],
    derivatives: number[],
    exact: number[],
    active: number,
    finalState: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        const values = [
            i,
            xs[i] ?? 0,
            fs[i] ?? 0,
            derivatives[i] ?? 0,
            exact[i] ?? 0,
        ];
        const labels = [
            String(i),
            (xs[i] ?? 0).toFixed(4),
            (fs[i] ?? 0).toFixed(5),
            (derivatives[i] ?? 0).toFixed(5),
            (exact[i] ?? 0).toFixed(5),
        ];
        for (let col = 0; col < 5; col += 1) {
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
    const task = (input as { nodes?: number; fn?: string } | null) ?? {};
    const requested = typeof task.nodes === "number" ? Math.floor(task.nodes) : 6;
    const N = Math.max(1, Math.min(16, requested));
    const fn = NAMES.includes(task.fn as FunctionName) ? (task.fn as FunctionName) : "poly";

    const xs = chebyshevNodes(N);
    const fs = xs.map((x) => evaluate(fn, x));
    const exact = xs.map((x) => exactDerivative(fn, x));
    const D = chebyshevDifferentialMatrix(N);
    const derivatives = new Array<number>(N + 1).fill(0);

    const meta = (row: number, done: boolean, maxError: number) => ({
        rows: N + 1,
        cols: 5,
        N,
        fn,
        row,
        derivatives: [...derivatives],
        exact: [...exact],
        maxError,
        done,
    });

    yield {
        stepNumber: 0,
        entities: makeCells(xs, fs, derivatives, exact, -1, false),
        edges: [],
        description: `Sampled ${fn} at ${N + 1} Chebyshev-Lobatto points and built the ${N + 1} by ${N + 1} differentiation matrix.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(-1, false, Number.POSITIVE_INFINITY),
    };

    let step = 1;
    for (let i = 0; i <= N; i += 1) {
        let sum = 0;
        for (let j = 0; j <= N; j += 1) {
            sum += ((D[i] as number[])[j] as number) * (fs[j] as number);
        }
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, derivatives, exact, i, false),
            edges: [],
            description: `Row ${i}: dotting D with f gives ${sum.toFixed(6)} before it is stored.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(i, false, Number.POSITIVE_INFINITY),
        };
        step += 1;
        derivatives[i] = sum;
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, derivatives, exact, i, false),
            edges: [],
            description: `Row ${i} of D dotted with f gives the derivative at x = ${(xs[i] ?? 0).toFixed(4)}: ${sum.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(i, false, Number.POSITIVE_INFINITY),
        };
        step += 1;
        let rowError = 0;
        for (let k = 0; k <= i; k += 1) {
            rowError = Math.max(rowError, Math.abs((derivatives[k] as number) - (exact[k] as number)));
        }
        yield {
            stepNumber: step,
            entities: makeCells(xs, fs, derivatives, exact, i, false),
            edges: [],
            description: `Largest error over rows 0 to ${i} is ${rowError.toExponential(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(i, false, rowError),
        };
        step += 1;
    }

    const maxError = Math.max(
        ...derivatives.map((value, index) => Math.abs(value - (exact[index] as number))),
    );
    yield {
        stepNumber: step,
        entities: makeCells(xs, fs, derivatives, exact, -1, true),
        edges: [],
        description: `Spectral derivative complete; maximum absolute error ${maxError.toExponential(3)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(N, true, maxError),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fit one high-degree polynomial through the sample points and differentiate that polynomial analytically. Chebyshev points cluster near the ends of the interval, which keeps the interpolant well behaved and avoids the wild oscillations of equally spaced points. The derivative at every node then comes from a single fixed matrix multiply, and for smooth functions the answers get dramatically better as the point count grows.",
        invariants: [
            "Every row of the differentiation matrix sums to zero, so a constant function has derivative zero.",
            "The nodes are the extrema of the degree-N Chebyshev polynomial, ordered from x = 1 to x = -1.",
            "The computed derivative vector equals D times the sampled function vector.",
        ],
        correctness:
            "The interpolating polynomial through the N+1 Lobatto values is unique. Differentiating it and evaluating at the nodes is exactly the matrix product D f, where D is the derivative of the barycentric interpolation formula. The endpoint diagonal entries follow from differentiating the Chebyshev polynomial itself, and the interior entries are fixed by the row-sum-zero property because the derivative of the constant one is zero. Hence D f is the exact derivative of the interpolant, and for functions whose interpolant is exact the result matches the analytic derivative.",
        complexityRationale:
            "There are N+1 nodes, so D has O(N^2) entries; filling it costs O(N^2) and applying it to a sample vector costs O(N^2). Storing D and the sample vectors uses O(N^2) space, while the error usually decays geometrically in N for analytic functions.",
        uses: [
            "Solving ordinary and partial differential equations with spectral collocation",
            "Computing stable derivatives of smooth experimental data",
            "Building differentiation operators for eigenvalue problems",
        ],
        references: [
            "Trefethen, Spectral Methods in MATLAB, Chapter 6",
            "Boyd, Chebyshev and Fourier Spectral Methods, Chapter 2",
        ],
        workedExample:
            "With N = 4 and f(x) = x^2, the nodes are 1, 0.7071, 0, -0.7071, -1. The matrix product gives about 2, 1.4142, 0, -1.4142, -2, which is exactly 2x at each node; the maximum error against the analytic derivative is near machine precision.",
    },
    id: "chebyshev-spectral-differentiation",
    name: "Chebyshev Spectral Differentiation",
    category: "numerical-optimization",
    complexity: { time: "O(N^2)", space: "O(N^2)" },
    defaultInput: { nodes: 6, fn: "poly" },
    visualType: "grid",
    run,
    pseudocode: [
        "sample the function at the N+1 Chebyshev-Lobatto points and build the differentiation matrix",
        "for each node i accumulate the derivative sum over j of D[i][j] f(x_j)",
        "store the derivative estimate next to the exact value",
        "track the largest absolute error over the rows done so far",
        "done: report the derivative vector and its maximum error",
    ],
};

export default module;
