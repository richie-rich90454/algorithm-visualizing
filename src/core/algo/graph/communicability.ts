/**
 * communicability.ts - Communicability Centrality
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Communicability asks how easily a vertex can reach the rest of the graph
 * through walks of every length, discounting long walks factorially. The matrix
 * exponential of the adjacency matrix, exp(A), sums exactly those discounted
 * walks, because (A^k)_{uv} counts walks of length k from u to v and 1/k!
 * down-weights them. The communicability of a vertex is the sum of its row in
 * exp(A), and it captures both direct edges and indirect routes.
 *
 * A naive Taylor series of A can overflow or lose precision when the row sums
 * are large, so the computation scales A by a power of two first, sums the
 * series of the small matrix, and squares the result back. This is the
 * scaling-and-squaring method.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 * (K + s)) for n vertices, K series terms, and s squarings
 *   Space: O(n^2) for the matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices show their running row sum of the series (label `A:1.234`).
 *   - The leading vertex turns GREEN (sorted) in the final frame.
 *   - meta carries the term index, the scaled norm, and the squaring count.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
    ["A", "C"],
];

type Matrix = number[][];

function readEdges(raw: unknown): Array<[string, string]> {
    const task = (raw as { edges?: unknown } | null) ?? {};
    if (!Array.isArray(task.edges)) return DEFAULT_EDGES;
    const edges: Array<[string, string]> = [];
    for (const item of task.edges) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            edges.push([item[0], item[1]]);
        }
    }
    return edges.length > 0 ? edges : DEFAULT_EDGES;
}

function identity(n: number): Matrix {
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const out: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let k = 0; k < n; k += 1) {
            const aik = a[i]?.[k] ?? 0;
            if (aik === 0) continue;
            for (let j = 0; j < n; j += 1) {
                out[i]![j] = (out[i]?.[j] ?? 0) + aik * (b[k]?.[j] ?? 0);
            }
        }
    }
    return out;
}

function rowSums(m: Matrix): number[] {
    return m.map((row) => row.reduce((sum, value) => sum + value, 0));
}

function maxAbs(m: Matrix): number {
    let best = 0;
    for (const row of m) for (const value of row) best = Math.max(best, Math.abs(value));
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const pairs = readEdges(input);
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));

    const adjacency: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const adjacencyList: Record<string, string[]> = {};
    for (const label of labels) adjacencyList[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        if (i === j) continue;
        adjacency[i]![j] = 1;
        adjacency[j]![i] = 1;
        if (!adjacencyList[a]?.includes(b)) adjacencyList[a]?.push(b);
        if (!adjacencyList[b]?.includes(a)) adjacencyList[b]?.push(a);
    }
    for (const label of labels) adjacencyList[label]?.sort();

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacencyList);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    const snapshot = (
        values: number[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | string[]> = {},
        leader = -1,
    ): VisualFrame => {
        const entities = nodes.map((node, i) => ({
            ...node,
            label: `${labels[i]}:${(values[i] ?? 0).toFixed(3)}`,
            state: (i === leader ? "sorted" : "visited") as EntityState,
        }));
        return {
            stepNumber: step,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                labels: [...labels],
                centrality: values.map((value) => Number(value.toFixed(9))),
                ...extra,
            },
        };
    };

    let rowNorm = 0;
    for (const row of adjacency)
        rowNorm = Math.max(
            rowNorm,
            row.reduce((sum, value) => sum + value, 0),
        );
    let squarings = 0;
    while (rowNorm / 2 ** squarings > 0.5) squarings += 1;
    const scale = 2 ** squarings;
    const scaled: Matrix = adjacency.map((row) => row.map((value) => value / scale));

    const setup = snapshot(
        new Array<number>(n).fill(0),
        "Communicability sums discounted walks from each vertex to all others.",
        0,
    );
    setup.stepNumber = step;
    yield setup;
    step += 1;

    const scaledFrame = snapshot(
        rowSums(scaled),
        `Row norm ${rowNorm.toFixed(3)} is divided by 2^${squarings}, so the scaled norm is ${(rowNorm / scale).toFixed(3)}.`,
        1,
        { scaledNorm: rowNorm / scale, squarings },
    );
    scaledFrame.stepNumber = step;
    yield scaledFrame;
    step += 1;

    let term: Matrix = identity(n);
    let sum: Matrix = identity(n);
    const initFrame = snapshot(rowSums(sum), "Start the series with E = I and T = I.", 2);
    initFrame.stepNumber = step;
    yield initFrame;
    step += 1;

    const loopFrame = snapshot(
        rowSums(sum),
        "Add series terms k = 1, 2, 3, ... until the term becomes negligible.",
        3,
    );
    loopFrame.stepNumber = step;
    yield loopFrame;
    step += 1;

    const terms = 14;
    for (let k = 1; k <= terms; k += 1) {
        term = multiply(term, scaled).map((row) => row.map((value) => value / k));
        const termFrame = snapshot(
            rowSums(term),
            `Term ${k}: walks of length ${k} are weighted by 1/${k}! and added to the series.`,
            4,
            { term: k },
        );
        termFrame.stepNumber = step;
        yield termFrame;
        step += 1;

        sum = sum.map((row, i) => row.map((value, j) => value + (term[i]?.[j] ?? 0)));
        const sumFrame = snapshot(rowSums(sum), `Partial sum after term ${k}.`, 5, { term: k });
        sumFrame.stepNumber = step;
        yield sumFrame;
        step += 1;

        if (maxAbs(term) < 1e-15) break;
    }

    for (let s = 1; s <= squarings; s += 1) {
        sum = multiply(sum, sum);
        const squareFrame = snapshot(
            rowSums(sum),
            `Square E (${s} of ${squarings}) to restore one factor of 2.`,
            6,
            { squarings, squared: s },
        );
        squareFrame.stepNumber = step;
        yield squareFrame;
        step += 1;
    }

    const centrality = rowSums(sum);
    const leader = centrality.indexOf(Math.max(...centrality));
    const finalFrame = snapshot(
        centrality,
        `Most communicable vertex: ${labels[leader] ?? ""} with score ${(centrality[leader] ?? 0).toFixed(3)}.`,
        7,
        { squarings, leader: labels[leader] ?? "" },
        leader,
    );
    finalFrame.stepNumber = step;
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "communicability",
    name: "Communicability Centrality",
    category: "graph",
    complexity: { time: "O(n³·(K + s))", space: "O(n²)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "let A be the adjacency matrix of the graph",
        "scale C = A / 2^s until every row sum is at most one half",
        "set E = I and T = I, where I is the identity matrix",
        "for k = 1 to K",
        "    T = T · C / k",
        "    E = E + T",
        "square E exactly s times to undo the scaling",
        "communicability of v is the sum of row v of E",
    ],
    education: {
        intuition:
            "Two vertices communicate well when there are many short walks between them. Counting walks of length k and dividing by k! makes direct edges matter most while still crediting indirect routes. The matrix exponential packages all lengths at once, and its row sum turns that pairwise notion into a per-vertex score.",
        invariants: [
            "Every partial series matrix is symmetric because A is symmetric and powers of a symmetric matrix stay symmetric.",
            "The row sums of the partial series are nondecreasing, since every term of exp(A) is entrywise nonnegative.",
            "Scaling by 2^s followed by s squarings leaves the mathematical result exp(A) unchanged.",
        ],
        correctness:
            "The power series of exp(A) is the sum over k of A^k/k!. The entry (A^k)_{uv} counts exactly the walks of length k from u to v, so the series converges to exp(A) entrywise. Scaling computes exp(A/2^s), and squaring s times gives (exp(A/2^s))^(2^s) = exp(A) by the law of exponents. Truncating after K terms leaves an error bounded by the tail of the exponential series, which is negligible once the scaled norm is at most one half.",
        complexityRationale:
            "Each matrix product costs O(n³). The series needs K products and the squaring phase needs s more, so the total is O(n³·(K + s)). Four n by n matrices are live at any time, giving O(n²) space.",
        uses: [
            "Ranking vertices in communication and transport networks",
            "Measuring how tightly a protein interaction module is connected",
            "Detecting communities from the exponential kernel of a graph",
        ],
        references: [
            "Estrada and Hatano, Communicability in Complex Networks, 2008",
            "Higham, Functions of Matrices: Theory and Computation, Chapter 10",
        ],
        workedExample:
            "For a single edge A-B, A is [[0,1],[1,0]]. Since A² = I, the series gives exp(A) = cosh(1)·I + sinh(1)·A, so each row sums to cosh(1) + sinh(1) = e ≈ 2.718. Both endpoints therefore have communicability e, which matches the closed form for a two-vertex graph.",
    },
};

export default module;
