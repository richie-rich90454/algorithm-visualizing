/**
 * random-walk-kernel.ts – Random Walk Graph Kernel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The geometric random walk kernel measures how similar two graphs are by
 * counting matching walks. A walk in the product graph is a pair of walks, one
 * in each input, that moves in lockstep. Summing over all walk lengths with a
 * decay λ gives K = q^T (I - λ W_x)^(-1) q, where W_x is the Kronecker product
 * of the two adjacency matrices. Long walks matter less, and λ must stay below
 * 1 / (rho(G) rho(H)) so the series converges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V_A * V_B)^3) for the dense linear solve
 *   Space: O((V_A * V_B)^2) for the product matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Product vertices are drawn as pairs A·X, B·Y, ...
 *   - A product edge appears only when both original edges exist.
 *   - The solution vector, matrix, and kernel value live in meta.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The kernel is symmetric: K(G, H) = K(H, G).
 *   - Every product edge corresponds to a simultaneous move in both graphs.
 *   - Convergence is guaranteed when λ * maxRowSum(G) * maxRowSum(H) < 1.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface KernelInput {
    graphA?: Record<string, string[]>;
    graphB?: Record<string, string[]>;
    lambda?: number;
}

function normalize(adjacency: Record<string, string[]>): { labels: string[]; matrix: number[][] } {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const matrix = labels.map(() => new Array<number>(labels.length).fill(0));
    for (const [source, targets] of Object.entries(adjacency)) {
        const i = index.get(source);
        if (i === undefined) continue;
        for (const target of targets) {
            const j = index.get(target);
            if (j !== undefined) {
                matrix[i]![j] = 1;
                matrix[j]![i] = 1;
            }
        }
    }
    return { labels, matrix };
}

function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const lead = a[col]![col]!;
        if (Math.abs(lead) < 1e-12) continue;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]![col]! / lead;
            if (factor === 0) continue;
            for (let k = col; k <= n; k += 1) a[row]![k] = a[row]![k]! - factor * a[col]![k]!;
        }
    }
    return a.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KernelInput | null) ?? {};
    const graphA = task.graphA ?? { A: ["B", "C"], B: ["A"], C: ["A"] };
    const graphB = task.graphB ?? { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] };
    const lambdaRaw = Number(task.lambda ?? 0.1);
    const lambda = Math.max(0.01, Math.min(0.5, Number.isFinite(lambdaRaw) ? lambdaRaw : 0.1));

    const GA = normalize(graphA);
    const GB = normalize(graphB);
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < GA.labels.length; i += 1) {
        for (let p = 0; p < GB.labels.length; p += 1) pairs.push([i, p]);
    }
    const pairLabel = ([i, p]: [number, number]): string => `${GA.labels[i]}·${GB.labels[p]}`;

    const nodes = makeGraphNodes(pairs.map(pairLabel));

    interface ProductEdge {
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }
    const edges: ProductEdge[] = [];
    const size = pairs.length;
    const W = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (let u = 0; u < size; u += 1) {
        const [i, p] = pairs[u]!;
        for (let v = u + 1; v < size; v += 1) {
            const [j, q] = pairs[v]!;
            if (GA.matrix[i]![j]! * GB.matrix[p]![q]! > 0) {
                W[u]![v] = 1;
                W[v]![u] = 1;
                edges.push({
                    id: `edge-${pairLabel(pairs[u]!)}-${pairLabel(pairs[v]!)}`,
                    sourceId: `node-${pairLabel(pairs[u]!)}`,
                    targetId: `node-${pairLabel(pairs[v]!)}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    let step = 0;
    const solution = new Array<number>(size).fill(0);
    const snap = (
        message: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            lambda,
            productSize: size,
            kernel: solution.reduce((sum, value) => sum + value, 0),
            ...extra,
        },
    });

    yield snap(
        `Compare G with ${GA.labels.length} vertices and H with ${GB.labels.length} vertices; decay λ = ${lambda}.`,
        0,
    );
    step += 1;

    for (let index = 0; index < size; index += 1) {
        const node = nodes[index]!;
        node.state = "active";
        for (let earlier = 0; earlier < index; earlier += 1) {
            const done = nodes[earlier]!;
            done.state = "visited";
        }
        yield snap(`Product vertex ${index}: ${node.label}.`, 1);
        step += 1;
    }

    for (const edge of edges) {
        edge.state = "active";
        yield snap(`Product edge ${edge.id.slice(5)} exists because both original edges exist.`, 2);
        edge.state = "path";
        step += 1;
    }

    const M = W.map((row, i) => row.map((value, j) => (i === j ? 1 : 0) - lambda * value));
    yield snap("Build the linear system (I - λ W); W is the product adjacency matrix.", 3, {
        matrix: M,
        productEdges: edges.length,
    });
    step += 1;

    const solved = solve(M, new Array<number>(size).fill(1));
    for (let i = 0; i < size; i += 1) solution[i] = solved[i]!;
    yield snap("Solve (I - λ W) x = 1 by Gaussian elimination.", 4, { solution: [...solution] });
    step += 1;

    const kernel = solution.reduce((sum, value) => sum + value, 0);
    yield snap(`Sum the solution: K = ${kernel.toFixed(6)}.`, 5, { kernel });
    step += 1;

    const rowSumA = Math.max(...GA.matrix.map((row) => row.reduce((sum, value) => sum + value, 0)));
    const rowSumB = Math.max(...GB.matrix.map((row) => row.reduce((sum, value) => sum + value, 0)));
    const bound = lambda * rowSumA * rowSumB;
    yield snap(
        `Convergence check: λ * maxRowSum(G) * maxRowSum(H) = ${bound.toFixed(4)} ${bound < 1 ? "< 1, so the series converges." : "≥ 1, the series may diverge."}`,
        6,
        { convergent: bound < 1 },
    );
    step += 1;

    for (const node of nodes) node.state = "sorted";
    yield snap(`Kernel complete: K(G, H) = ${kernel.toFixed(6)}.`, 7, { kernel });
}

const module: AlgorithmModule = {
    id: "random-walk-kernel",
    name: "Random Walk Graph Kernel",
    category: "graph",
    complexity: { time: "O((V_A * V_B)^3)", space: "O((V_A * V_B)^2)" },
    defaultInput: {
        graphA: { A: ["B", "C"], B: ["A"], C: ["A"] },
        graphB: { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] },
        lambda: 0.1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given graphs G, H and a decay λ",
        "form the product vertex set V(G) × V(H)",
        "add a product edge when both original edges exist",
        "build the product adjacency matrix W",
        "solve (I - λ W) x = 1",
        "the kernel is the sum of x",
        "require λ < 1 / (rho(G) rho(H)) for convergence",
        "done: a similarity score between the two graphs",
    ],
    education: {
        intuition:
            "Two graphs are similar if a random walker in each can make the same sequence of moves. The product graph encodes exactly those synchronized walks: a product vertex is a pair of positions, and a product edge exists when both originals have the corresponding edge. Weighting walks of length k by λ^k and summing the series turns that idea into one linear system.",
        invariants: [
            "Every product edge projects to an edge in both input graphs.",
            "The product adjacency is the Kronecker product of the two inputs.",
            "The kernel is symmetric in its two arguments.",
            "The sum converges whenever λ times the spectral radius product is below one.",
        ],
        correctness:
            "Expanding (I - λ W)^(-1) = Σ λ^k W^k shows that the solution sums, over all walk lengths, the number of matching walks weighted by λ^k. The product construction guarantees a walk in W is exactly a pair of simultaneous walks in G and H. Gaussian elimination solves the system exactly up to floating-point error, and the final sum reads off the quadratic form with all-ones vectors. The row-sum bound dominates the spectral radius, so the reported convergence test is sufficient.",
        complexityRationale:
            "The product graph has V_A * V_B vertices and up to that many squared edges, so the matrix occupies O((V_A V_B)^2) space. Dense Gaussian elimination on that matrix is cubic in its dimension, O((V_A V_B)^3) time.",
        uses: [
            "Graph classification and clustering with kernel machines",
            "Protein and molecule similarity",
            "Subgraph and pattern matching scores",
            "Teaching product graphs and walk-generating functions",
        ],
        references: [
            "Gärtner, Flach, and Wrobel, On Graph Kernels: Hardness Results and Efficient Alternatives, 2003",
            "Vishwanathan, Schraudolph, Kondor, and Borgwardt, Graph Kernels, 2010",
            "Kriege, Johansson, and Morris, A Survey on Graph Kernels, 2020",
        ],
        workedExample:
            "Take G as a two-edge star A-B, A-C and H as a path X-Y-Z. The product has nine vertices, and A·Y connects to B·X, C·X, B·Z, and C·Z because A is adjacent to B and C while Y is adjacent to X and Z. With λ = 0.1 the matrix I - λ W is well conditioned, the solution is positive, and its sum is the kernel value.",
    },
};

export default module;
