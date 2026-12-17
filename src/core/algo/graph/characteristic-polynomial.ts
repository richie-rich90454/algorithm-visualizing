/**
 * characteristic-polynomial.ts – Characteristic Polynomial of a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The characteristic polynomial of a graph is p(x) = det(xI − A), where A is
 * its adjacency matrix. Its coefficients encode the closed-walk counts of the
 * graph, and its roots are the adjacency eigenvalues. This module computes the
 * matrix powers A^k, takes their traces, and feeds the traces into Newton's
 * identities to recover the coefficients.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) for n matrix multiplications of n × n matrices
 *   Space: O(n^2) for two matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are ORANGE (comparing) while a matrix power is being formed.
 *   - Vertices turn BLUE (visited) once that power's trace is known.
 *   - The final graph is GREEN (sorted) when the polynomial is complete.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The leading coefficient is always 1.
 *   - The coefficient of x^(n−1) is the negative of the trace of A.
 *   - For a tree, the coefficient of x^(n−2) is minus the number of edges.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Matrix = number[][];

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function identity(n: number): Matrix {
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const result: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let k = 0; k < n; k += 1) {
            const aik = a[i][k];
            if (aik === 0) continue;
            for (let j = 0; j < n; j += 1) {
                result[i][j] += aik * b[k][j];
            }
        }
    }
    return result;
}

function trace(matrix: Matrix): number {
    let total = 0;
    for (let i = 0; i < matrix.length; i += 1) total += matrix[i][i];
    return total;
}

function toMatrix(labels: string[], adjacency: Record<string, string[]>): Matrix {
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const matrix: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const i = index.get(source);
        if (i === undefined) continue;
        for (const target of neighbors) {
            const j = index.get(target);
            if (j === undefined || i === j) continue;
            matrix[i][j] = 1;
        }
    }
    return matrix;
}

function polynomialToString(coefficients: number[]): string {
    const n = coefficients.length - 1;
    const terms: string[] = [];
    coefficients.forEach((coefficient, k) => {
        if (coefficient === 0) return;
        const degree = n - k;
        const sign = coefficient < 0 ? " − " : terms.length > 0 ? " + " : "";
        const magnitude = Math.abs(coefficient);
        const monomial = degree === 0 ? "" : degree === 1 ? "x" : `x^${degree}`;
        terms.push(`${sign}${magnitude === 1 && degree > 0 ? "" : magnitude}${monomial}`);
    });
    return terms.length > 0 ? terms.join("") : "0";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – the characteristic polynomial is 1.", 0);
        return;
    }

    const n = labels.length;
    const matrix = toMatrix(labels, adjacency);
    yield snap("Build the adjacency matrix A from the edge list.", 0, {
        vertices: n,
        matrix: matrix.flat(),
    });
    step += 1;

    const traces = new Array<number>(n + 1).fill(0);
    let power = identity(n);
    for (let k = 1; k <= n; k += 1) {
        power = multiply(power, matrix);
        const value = trace(power);
        traces[k] = value;
        for (const node of nodes) node.state = "comparing";
        yield snap(`Compute A^${k} by multiplying the previous power by A.`, 1, {
            k,
            power: power.flat(),
        });
        step += 1;
        yield snap(`The trace of A^${k} is ${value}.`, 2, { k, trace: value });
        step += 1;
        for (const node of nodes) node.state = "visited";
    }

    yield snap("Expand det(xI − A) with Newton's identities.", 3);
    step += 1;

    const coefficients: number[] = [1];
    for (let k = 1; k <= n; k += 1) {
        let sum = traces[k];
        for (let i = 1; i < k; i += 1) sum += coefficients[i] * traces[k - i];
        const coefficient = Math.round(-sum / k);
        coefficients.push(coefficient === 0 ? 0 : coefficient);
        yield snap(`Newton step ${k} gives the coefficient of x^${n - k}.`, 4, {
            k,
            coefficients: [...coefficients],
        });
        step += 1;
    }

    yield snap(`All ${n} coefficients are known.`, 5, { coefficients: [...coefficients] });
    step += 1;

    for (const node of nodes) node.state = "sorted";
    const polynomial = polynomialToString(coefficients);
    yield snap(`p(x) = ${polynomial}.`, 6, {
        polynomial,
        coefficients: [...coefficients],
    });
}

const module: AlgorithmModule = {
    id: "characteristic-polynomial",
    name: "Characteristic Polynomial",
    category: "graph",
    complexity: { time: "O(n^4)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "build the adjacency matrix A of the graph",
        "for k ← 1 to n: compute A^k = A^(k−1) · A",
        "p_k ← trace(A^k), the sum of the diagonal entries",
        "expand det(xI − A) with Newton's identities",
        "a_k ← −(p_k + a_1 p_(k−1) + … + a_(k−1) p_1) / k",
        "repeat until all n coefficients are known",
        "done: p(x) = x^n + a_1 x^(n−1) + … + a_n",
    ],
    education: {
        intuition:
            "The adjacency matrix turns walking on a graph into matrix multiplication: the (i, j) entry of A^k counts walks of length k from i to j. The trace therefore counts closed walks, and the elementary symmetric functions of the eigenvalues are exactly the coefficients of det(xI − A). Newton's identities convert the closed-walk counts into those coefficients without ever finding an eigenvalue.",
        invariants: [
            "After iteration k, traces[1..k] hold the exact traces of A^1 through A^k.",
            "After Newton step k, coefficients[0..k] are the first k+1 coefficients of det(xI − A), with coefficients[0] = 1.",
            "Every multiplication uses the same matrix A, so the powers are consistent across iterations.",
        ],
        correctness:
            "Write the eigenvalues of A as λ_1, …, λ_n. Then trace(A^k) = Σ λ_i^k and det(xI − A) = Π (x − λ_i). Newton's identities relate the power sums of the roots to the elementary symmetric polynomials, which are precisely the coefficients of that product. Continuing through k = n determines all n coefficients, so the final list is the characteristic polynomial.",
        complexityRationale:
            "Each matrix square costs O(n^3) with the straightforward triple loop, and there are n of them, for O(n^4). Storing two n × n matrices is O(n^2), and the trace and Newton steps are lower-order by comparison.",
        uses: [
            "Computing graph spectra, including the largest eigenvalue",
            "Counting closed walks and triangles through trace moments",
            "Testing graph isomorphism invariants and spectral graph theory",
        ],
        references: [
            "Biggs, Algebraic Graph Theory (1993)",
            "Cvetković, Doob, and Sachs, Spectra of Graphs (1980)",
            "Brouwer and Haemers, Spectra of Graphs (2012)",
        ],
        workedExample:
            "For the path on three vertices 0–1–2, A has rows (0,1,0), (1,0,1), (0,1,0). The traces are p_1 = 0, p_2 = 2, p_3 = 0, so Newton's identities give a_1 = 0, a_2 = −2, a_3 = 0. Hence p(x) = x^3 − 2x, whose roots 0, ±√2 are the eigenvalues of the path.",
    },
};

export default module;
