/**
 * laplacian-energy.ts - Laplacian Energy of a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Laplacian matrix is L = D - A, where D holds the degrees and A is the
 * adjacency matrix. Its eigenvalues mu_i are nonnegative and sum to twice the
 * edge count. The Laplacian energy is
 *
 *     LE(G) = sum_i |mu_i - 2m/n|
 *
 * which measures how far the spectrum spreads around its mean. It refines
 * several connectivity and regularity properties: a regular graph has the same
 * mean as its common degree, so LE reduces to the ordinary sum of absolute
 * deviations from that degree.
 *
 * This module diagonalizes L with cyclic Jacobi rotations and accumulates the
 * deviations.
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
 *   - meta reports the Laplacian spectrum, the partial sum, and the energy.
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
                off += ((a[p] as number[])[q] as number) ** 2;
            }
        }
        if (Math.sqrt(off) < 1e-12) break;
        sweeps += 1;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = (a[p] as number[])[q] as number;
                if (Math.abs(apq) < 1e-15) continue;
                const theta =
                    (((a[q] as number[])[q] as number) - ((a[p] as number[])[p] as number)) /
                    (2 * apq);
                const sign = theta >= 0 ? 1 : -1;
                const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    if (k === p || k === q) continue;
                    const akp = (a[k] as number[])[p] as number;
                    const akq = (a[k] as number[])[q] as number;
                    (a[k] as number[])[p] = c * akp - s * akq;
                    (a[p] as number[])[k] = (a[k] as number[])[p] as number;
                    (a[k] as number[])[q] = s * akp + c * akq;
                    (a[q] as number[])[k] = (a[k] as number[])[q] as number;
                }
                const app = (a[p] as number[])[p] as number;
                const aqq = (a[q] as number[])[q] as number;
                (a[p] as number[])[p] = c * c * app - 2 * s * c * apq + s * s * aqq;
                (a[q] as number[])[q] = s * s * app + 2 * s * c * apq + c * c * aqq;
                (a[p] as number[])[q] = 0;
                (a[q] as number[])[p] = 0;
                for (let k = 0; k < n; k += 1) {
                    const vkp = (v[k] as number[])[p] as number;
                    const vkq = (v[k] as number[])[q] as number;
                    (v[k] as number[])[p] = c * vkp - s * vkq;
                    (v[k] as number[])[q] = s * vkp + c * vkq;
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
            if (a === undefined || b === undefined || a === b) continue;
            const key = [from, String(target)].sort().join("|");
            if (edgeKeys.has(key)) continue;
            edgeKeys.add(key);
            (matrix[a] as number[])[b] = -1;
            (matrix[b] as number[])[a] = -1;
            (matrix[a] as number[])[a] = ((matrix[a] as number[])[a] as number) + 1;
            (matrix[b] as number[])[b] = ((matrix[b] as number[])[b] as number) + 1;
        }
    }
    const nodes = makeGraphNodes(labels);
    const edgeCount = edgeKeys.size;
    const mean = n > 0 ? (2 * edgeCount) / n : 0;

    let step = 0;
    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        extra: Record<string, number | string | number[] | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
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
        meta: { vertexCount: n, edgeCount, mean, ...extra },
    });

    yield frame(
        `Build the Laplacian L = D - A of a ${n}-vertex graph with ${edgeCount} edges.`,
        0,
        new Map(),
        { energy: 0, partialEnergy: 0 },
    );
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

    const { values, vectors, sweeps } = jacobiEigen(matrix);
    yield frame(
        `Run ${sweeps} Jacobi sweep(s) until the off-diagonal norm is below 1e-12.`,
        2,
        new Map(),
        {
            energy: 0,
            partialEnergy: 0,
            sweeps,
        },
    );

    const spectrum = values
        .map((value, i) => ({ value, vector: vectors.map((row) => row[i] as number) }))
        .sort((a, b) => a.value - b.value);
    yield frame(
        `Converged Laplacian spectrum [${spectrum.map((entry) => entry.value.toFixed(4)).join(", ")}].`,
        3,
        new Map(),
        { energy: 0, partialEnergy: 0, sweeps, eigenvalues: spectrum.map((entry) => entry.value) },
    );

    let partial = 0;
    for (let i = 0; i < spectrum.length; i += 1) {
        const entry = spectrum[i] as { value: number; vector: number[] };
        const contribution = Math.abs(entry.value - mean);
        partial += contribution;
        const states = new Map<number, EntityState>();
        entry.vector.forEach((component, vertex) => {
            states.set(
                vertex,
                component > 1e-9 ? "active" : component < -1e-9 ? "visited" : "idle",
            );
        });
        yield frame(
            `mu ${i + 1} = ${entry.value.toFixed(4)}; |mu - ${mean.toFixed(4)}| adds ${contribution.toFixed(4)} for a partial energy of ${partial.toFixed(4)}.`,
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
    }

    const finalStates = new Map<number, EntityState>(labels.map((_, i) => [i, "sorted"]));
    yield frame(
        `Done: Laplacian energy LE(G) = sum |mu_i - 2m/n| = ${partial.toFixed(6)}.`,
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
    id: "laplacian-energy",
    name: "Laplacian Energy",
    category: "graph",
    complexity: { time: "O(n^3 * sweeps)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "build the Laplacian matrix L = D - A",
        "initialize the working matrix and the identity basis",
        "repeat Jacobi rotations until off-diagonal entries vanish",
        "read the Laplacian eigenvalues from the diagonal",
        "for each eigenvalue, add |mu_i - 2m/n| to the energy",
        "done: report the Laplacian energy",
    ],
    education: {
        intuition:
            "The Laplacian spectrum encodes connectivity: the number of zero eigenvalues is the number of connected components, and the smallest nonzero one measures how hard the graph is to split. Laplacian energy subtracts the average eigenvalue 2m/n and adds the absolute deviations, so it is small for regular, well-connected graphs and large for irregular ones with bottlenecks.",
        invariants: [
            "The Laplacian is symmetric positive semidefinite, so all eigenvalues are real and at least zero.",
            "The eigenvalues sum to the trace, which equals 2m.",
            "Jacobi rotations are orthogonal similarities, so the spectrum never changes.",
        ],
        correctness:
            "Each Jacobi rotation zeroes one off-diagonal pair while preserving the spectrum, and the off-diagonal norm converges to zero, so the diagonal limit is the exact Laplacian spectrum. The energy is then computed by its definition as the sum of absolute deviations from the mean, so the reported value is exactly LE(G).",
        complexityRationale:
            "A sweep performs O(n^2) rotations, each touching O(n) entries, for O(n^3) per sweep; a handful of sweeps usually suffices. The working matrix and accumulated basis need O(n^2) space.",
        uses: [
            "Measuring graph irregularity and connectivity",
            "Comparing networks in chemistry and spectral clustering",
            "Teaching orthogonal diagonalization of symmetric matrices",
        ],
        references: [
            "Gutman and Zhou, Laplacian energy of a graph, Linear Algebra and its Applications 2006",
            "Jacobi, On a new and easily executed method for solving normal equations, 1846",
            "Mohar, The Laplacian spectrum of graphs, Graph Theory, Combinatorics, and Applications 1991",
        ],
        workedExample:
            "A 5-cycle has Laplacian eigenvalues 0, 1.382, 1.382, 3.618, 3.618 and mean 2m/n = 2. The deviations are 2, 0.618, 0.618, 1.618, 1.618, summing to 2 + 2*sqrt(5) = 6.472. A 5-vertex path has spectrum 0, 0.382, 1.382, 2.618, 3.618 with mean 1.6, giving 1.6 + 1.218 + 0.218 + 1.018 + 2.018 = 6.072, so the energy distinguishes shapes even when vertex counts agree.",
    },
};

export default module;
