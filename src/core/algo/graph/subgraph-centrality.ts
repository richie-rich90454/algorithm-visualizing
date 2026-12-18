/**
 * subgraph-centrality.ts – Subgraph Centrality by Matrix Exponential
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Subgraph centrality weights every closed walk that starts and ends at a
 * vertex, giving shorter walks more influence: a walk of length k counts
 * 1/k!. Summing over all lengths gives the k-th diagonal entry of the matrix
 * exponential exp(A). Vertices that sit in many small dense subgraphs score
 * highest, which is why the measure is also called the subgraph centrality.
 *
 * The exponential is evaluated with its Taylor series. Each term is one more
 * matrix product divided by k, and the loop stops once the largest entry of
 * the term is negligible. The trace of the accumulated sum is the Estrada
 * index, a single-number summary of the graph's cyclic structure.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K · V^3) for K terms and dense matrix products
 *   Space: O(V^2) for the adjacency, term, and sum matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are tinted by their running centrality rank.
 *   - The highest-ranked vertex is GREEN (sorted), the next ones cycle
 *     through the remaining palette.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every term is symmetric when A is symmetric, so the sum is symmetric.
 *   - All diagonal entries are nonnegative: they count weighted closed walks.
 *   - The Estrada index equals the sum of the vertex centralities.
 *   - For an edgeless graph, A = 0 and every centrality is exactly 1.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Matrix = number[][];

const EPSILON = 1e-12;
const MAX_TERMS = 40;

function identity(n: number): Matrix {
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const result: Matrix = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let k = 0; k < n; k += 1) {
            const aik = a[i]![k] as number;
            if (aik === 0) {
                continue;
            }
            for (let j = 0; j < n; j += 1) {
                result[i]![j] = (result[i]![j] as number) + aik * (b[k]![j] as number);
            }
        }
    }
    return result;
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]![j] as number)));
}

function trace(a: Matrix): number {
    return a.reduce((total, row, i) => total + (row[i] as number), 0);
}

function maxAbs(a: Matrix): number {
    let result = 0;
    for (const row of a) {
        for (const value of row) {
            result = Math.max(result, Math.abs(value));
        }
    }
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E"],
        E: ["D"],
    };

    const neighbors = new Map<string, Set<string>>();
    for (const [from, targets] of Object.entries(raw)) {
        if (!neighbors.has(from)) {
            neighbors.set(from, new Set());
        }
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            neighbors.get(from)?.add(to);
            if (!neighbors.has(to)) {
                neighbors.set(to, new Set());
            }
            neighbors.get(to)?.add(from);
        }
    }
    const labels = [...neighbors.keys()].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const undirected: Adjacency = {};
    for (const label of labels) {
        undirected[label] = [...(neighbors.get(label) ?? [])].sort();
    }

    const adjacency: Matrix = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (const [from, targets] of Object.entries(undirected)) {
        for (const to of targets) {
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            adjacency[i]![j] = 1;
        }
    }

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(undirected);
    const palette: EntityState[] = [
        "sorted",
        "path",
        "highlight",
        "visited",
        "comparing",
        "active",
    ];

    let step = 0;
    const snap = (
        description: string,
        line: number,
        sum: Matrix,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const ranked = labels
            .map((label, i) => ({ label, value: sum[i]![i] as number }))
            .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
        const rank = new Map(ranked.map((entry, position) => [entry.label, position]));
        for (const node of nodes) {
            const position = rank.get(String(node.value)) ?? 0;
            node.state = palette[position % palette.length] as EntityState;
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge, state: "idle" as EntityState })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                estradaIndex: trace(sum),
                centrality: Object.fromEntries(
                    labels.map((label, i) => [label, sum[i]![i] as number]),
                ),
                ...meta,
            },
        };
    };

    yield snap(`Adjacency matrix of ${n} vertices and ${edges.length} edges.`, 0, identity(n));
    step += 1;

    let term = identity(n);
    let sum = identity(n);
    yield snap("Initialize T = I and S = I: the k = 0 term is already counted.", 1, sum, {
        term: 0,
        maxTerm: 1,
    });
    step += 1;

    let used = 0;
    let converged = false;
    for (let k = 1; k <= MAX_TERMS; k += 1) {
        used = k;
        yield snap(`Begin term k = ${k}.`, 2, sum, { term: k, maxTerm: maxAbs(term) });
        step += 1;

        term = multiply(term, adjacency).map((row) => row.map((value) => value / k));
        yield snap(`T ← T · A / ${k}: the length-${k} walk weights.`, 3, sum, {
            term: k,
            maxTerm: maxAbs(term),
        });
        step += 1;

        sum = add(sum, term);
        yield snap(`S ← S + T: accumulated series through k = ${k}.`, 4, sum, {
            term: k,
            maxTerm: maxAbs(term),
        });
        step += 1;

        const largest = maxAbs(term);
        if (largest < EPSILON) {
            converged = true;
            yield snap(
                `Largest term entry ${largest.toExponential(2)} < ε: the series has converged.`,
                5,
                sum,
                { term: k, maxTerm: largest, converged: true },
            );
            step += 1;
            break;
        }
        yield snap(
            `Largest term entry ${largest.toExponential(2)} ≥ ε: continue to k = ${k + 1}.`,
            5,
            sum,
            { term: k, maxTerm: largest, converged: false },
        );
        step += 1;
    }

    yield snap(
        `Centrality of each vertex is its diagonal entry of S after ${used} terms.`,
        6,
        sum,
        { term: used },
    );
    step += 1;

    yield snap(
        `Done: Estrada index ${trace(sum).toFixed(6)} is the sum of the vertex centralities.`,
        7,
        sum,
        { term: used, converged },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Count closed walks from a vertex, but discount long ones heavily: length k contributes 1/k!. A vertex embedded in many small cycles collects many short closed walks and scores high. Summing the whole series is exactly the diagonal of exp(A), so one matrix exponential answers the question for every vertex at once.",
        invariants: [
            "The partial sums are symmetric whenever the adjacency matrix is symmetric.",
            "Every diagonal entry of every term is nonnegative, so centrality never decreases as terms are added.",
            "The Estrada index equals the sum of the vertex centralities.",
        ],
        correctness:
            "The (i, i) entry of A^k counts closed walks of length k from i, so dividing by k! and summing gives the defining series for (exp(A))_{ii}. The loop stops only when the remaining tail is bounded by a negligible term size, so the reported value is the exponential up to floating-point error. Summing the diagonal reproduces the Estrada index by linearity of the trace.",
        complexityRationale:
            "Each term costs one dense V-by-V matrix product, O(V^3), and at most K terms are used. The three matrices of size V^2 dominate the space. For sparse graphs a sparse product would be faster, but the dense version keeps the visualization simple.",
        uses: [
            "Ranking vertices by participation in dense subgraphs",
            "Measuring folding stability of protein residue networks",
            "Summarizing graph structure with the Estrada index",
            "Comparing networks in chemistry and biology",
        ],
        references: [
            "Estrada and Rodríguez-Velázquez, Subgraph centrality in complex networks (2005)",
            "Estrada, The structure of complex networks: theory and applications (2011)",
            "Moler and Van Loan, Nineteen dubious ways to compute the exponential of a matrix (2003)",
        ],
        workedExample:
            "On a path A–B–C–D–E, vertex C has closed walks of length 2 through A, B, D, and E beyond the trivial ones, while the leaves have only their own back-and-forth. C therefore ranks first, B and D next, and A and E last. On an edgeless graph every walk is trivial and every centrality is exactly 1.",
    },
    id: "subgraph-centrality",
    name: "Subgraph Centrality",
    category: "graph",
    complexity: { time: "O(K · V^3)", space: "O(V^2)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["C", "E"],
            E: ["D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the adjacency matrix A of the graph",
        "initialize term T ← I and sum S ← I",
        "for k = 1, 2, ... do",
        "T ← T · A / k",
        "S ← S + T",
        "stop when every entry of T is below ε",
        "centrality of i is S[i][i]; Estrada index is trace(S)",
        "done: report the centrality of every vertex",
    ],
};

export default module;
