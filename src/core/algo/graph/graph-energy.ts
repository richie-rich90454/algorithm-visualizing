/**
 * graph-energy.ts - Graph Energy from the Adjacency Spectrum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The energy of a graph is the sum of the absolute values of the eigenvalues
 * of its adjacency matrix, E(G) = sum |lambda_i|. It was introduced in
 * chemistry as a measure of pi-electron stability and is now a standard
 * spectral invariant. This module diagonalizes the symmetric adjacency matrix
 * with cyclic Jacobi rotations, which zero one off-diagonal entry at a time
 * while preserving the spectrum, then accumulates the absolute eigenvalues.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 * sweeps) for n by n Jacobi rotations
 *   Space: O(n^2) for the working matrix and the accumulated basis
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are colored by the sign of the current eigenvector component:
 *     BLUE (active) positive, ORANGE (visited) negative, gray near zero.
 *   - The final frame is GREEN (sorted).
 *   - meta reports the sorted spectrum, the partial sum, and the energy.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;
type Matrix = number[][];

const DEFAULT_GRAPH: Adj = {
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

function jacobiEigen(matrix: Matrix): { values: number[]; vectors: Matrix; sweeps: number } {
    const n = matrix.length;
    const a: Matrix = matrix.map((row) => [...row]);
    const v: Matrix = identity(n);
    let sweeps = 0;
    for (let sweep = 0; sweep < 100; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                off += (a[p]![q] as number) ** 2;
            }
        }
        if (Math.sqrt(off) < 1e-12) {
            break;
        }
        sweeps += 1;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]![q] as number;
                if (Math.abs(apq) < 1e-15) {
                    continue;
                }
                const theta = ((a[q]![q] as number) - (a[p]![p] as number)) / (2 * apq);
                const sign = theta >= 0 ? 1 : -1;
                const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    if (k === p || k === q) {
                        continue;
                    }
                    const akp = a[k]![p] as number;
                    const akq = a[k]![q] as number;
                    a[k]![p] = c * akp - s * akq;
                    a[p]![k] = a[k]![p] as number;
                    a[k]![q] = s * akp + c * akq;
                    a[q]![k] = a[k]![q] as number;
                }
                const app = a[p]![p] as number;
                const aqq = a[q]![q] as number;
                a[p]![p] = c * c * app - 2 * s * c * apq + s * s * aqq;
                a[q]![q] = s * s * app + 2 * s * c * apq + c * c * aqq;
                a[p]![q] = 0;
                a[q]![p] = 0;
                for (let k = 0; k < n; k += 1) {
                    const vkp = v[k]![p] as number;
                    const vkq = v[k]![q] as number;
                    v[k]![p] = c * vkp - s * vkq;
                    v[k]![q] = s * vkp + c * vkq;
                }
            }
        }
    }
    return { values: a.map((row, i) => row[i] as number), vectors: v, sweeps };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj } | null) ?? {};
    const adjacency: Adj = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i] as [string, number]));
    const matrix: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const edgeKeys = new Set<string>();
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            const a = index.get(from);
            const b = index.get(String(target));
            if (a === undefined || b === undefined || a === b) {
                continue;
            }
            matrix[a]![b] = 1;
            matrix[b]![a] = 1;
            edgeKeys.add([from, String(target)].sort().join("|"));
        }
    }
    const nodes = makeGraphNodes(labels);

    let step = 0;
    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        extra: Record<string, number | string | number[] | boolean>,
    ): VisualFrame => {
        return {
            stepNumber: step,
            entities: nodes.map((node, i) => ({ ...node, state: states.get(i) ?? "unvisited" })),
            edges: [...edgeKeys].sort().map((key) => {
                const [a, b] = key.split("|") as [string, string];
                return {
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state: "idle" as EntityState,
                    directed: false,
                };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertexCount: n,
                edgeCount: edgeKeys.size,
                ...extra,
            },
        };
    };

    yield frame(`Build the symmetric adjacency matrix of a ${n}-vertex graph.`, 0, new Map(), {
        energy: 0,
        partialEnergy: 0,
    });
    step += 1;

    yield frame(
        "Initialize the working matrix and the identity basis for the rotations.",
        1,
        new Map(),
        {
            energy: 0,
            partialEnergy: 0,
            sweeps: 0,
        },
    );
    step += 1;

    const { values, vectors, sweeps } = jacobiEigen(matrix);
    let off = 0;
    for (let p = 0; p < n; p += 1) {
        for (let q = p + 1; q < n; q += 1) {
            off += (matrix[p]![q] as number) ** 2;
        }
    }
    yield frame(
        `Run ${sweeps} Jacobi sweep(s) until the off-diagonal norm is below 1e-12.`,
        2,
        new Map(),
        { energy: 0, partialEnergy: 0, sweeps, initialOffDiagonal: Math.sqrt(off) },
    );
    step += 1;

    const spectrum = values
        .map((value, i) => ({ value, vector: vectors.map((row) => row[i] as number) }))
        .sort((a, b) => b.value - a.value);
    yield frame(
        `Converged spectrum [${spectrum.map((entry) => entry.value.toFixed(4)).join(", ")}].`,
        3,
        new Map(),
        { energy: 0, partialEnergy: 0, sweeps, eigenvalues: spectrum.map((entry) => entry.value) },
    );
    step += 1;

    let partial = 0;
    for (let i = 0; i < spectrum.length; i += 1) {
        const entry = spectrum[i]!;
        partial += Math.abs(entry.value);
        const states = new Map<number, EntityState>();
        entry.vector.forEach((component, vertex) => {
            states.set(
                vertex,
                component > 1e-9 ? "active" : component < -1e-9 ? "visited" : "idle",
            );
        });
        yield frame(
            `lambda ${i + 1} = ${entry.value.toFixed(4)}; |lambda| adds ${Math.abs(entry.value).toFixed(4)} for a partial energy of ${partial.toFixed(4)}.`,
            4,
            states,
            {
                energy: partial,
                partialEnergy: partial,
                sweeps,
                eigenvalue: entry.value,
                eigenvalues: spectrum.map((item) => item.value),
            },
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>(labels.map((_, i) => [i, "sorted"]));
    yield frame(
        `Done: graph energy E(G) = sum |lambda_i| = ${partial.toFixed(6)}.`,
        5,
        finalStates,
        {
            energy: partial,
            partialEnergy: partial,
            sweeps,
            eigenvalues: spectrum.map((item) => item.value),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The adjacency spectrum compresses how a graph can spread a signal. Energy adds up the magnitude of every mode, so dense, irregular graphs tend to score higher than sparse, regular ones. Jacobi's method is a sequence of plane rotations that carefully annihilates one off-diagonal pair at a time without changing the eigenvalues, leaving a diagonal matrix at the end.",
        invariants: [
            "Jacobi rotations are orthogonal similarities, so the spectrum is preserved.",
            "The sum of the eigenvalues equals the trace, which is zero for a loopless graph.",
            "The sum of squared eigenvalues equals the trace of A squared, which is twice the edge count.",
        ],
        correctness:
            "Each rotation acts on a two-dimensional subspace and is chosen to zero the (p, q) entry; because it is orthogonal, the multiset of eigenvalues never changes. The off-diagonal norm decreases and converges to zero, so the diagonal limit holds the exact spectrum. Summing the absolute diagonal entries therefore equals the graph energy by definition.",
        complexityRationale:
            "A sweep performs O(n^2) rotations in the worst case, each touching O(n) entries, for O(n^3) per sweep. Convergence is typically a handful of sweeps, giving O(n^3 * sweeps) time, and the working matrix plus the accumulated basis use O(n^2) space.",
        uses: [
            "Measuring molecular stability in chemical graph theory",
            "Comparing graphs by spectral invariants",
            "Teaching orthogonal diagonalization of symmetric matrices",
        ],
        references: [
            "Gutman, The energy of a graph, 1978",
            "Jacobi, On a new and easily executed method for solving normal equations, 1846",
            "Cvetkovic, Doob, and Sachs, Spectra of Graphs, 1980",
        ],
        workedExample:
            "A triangle has eigenvalues 2, -1, -1, so its energy is 4. A four-cycle has eigenvalues 2, 0, 0, -2, also energy 4. A star on three leaves has eigenvalues sqrt(3), 0, 0, -sqrt(3), energy about 3.464, less than the triangle even though both have three edges, because the star is more regular in its spectrum.",
    },
    id: "graph-energy",
    name: "Graph Energy",
    category: "graph",
    complexity: { time: "O(n^3 * sweeps)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "build the symmetric adjacency matrix of the graph",
        "initialize the working matrix and the identity basis",
        "repeat Jacobi rotations until off-diagonal entries vanish",
        "read the eigenvalues from the diagonal",
        "for each eigenvalue, add its absolute value to the energy",
        "done: report the graph energy E(G) = sum |lambda_i|",
    ],
};

export default module;
