/**
 * estrada-index.ts - Estrada Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Estrada index of a graph is EE(G) = sum over eigenvalues lambda_i of
 * exp(lambda_i), which also equals the trace of the matrix exponential e^A.
 * It measures how many closed walks of every length the graph contains, with
 * longer walks discounted by 1 / k!. The computation here uses the classical
 * Jacobi eigenvalue method: repeatedly rotate away the largest off-diagonal
 * entry of the symmetric adjacency matrix until it is diagonal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) per Jacobi rotation sweep, O(n^4) worst case over all rotations
 *   Space: O(n^2) for the working matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix is reported in each frame's meta as nested arrays.
 *   - The rotation pivot entries (p, q) are highlighted in the caption.
 *   - Diagonal entries become GREEN (sorted) once the matrix has converged.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Jacobi preserves symmetry and the spectrum of the matrix.
 *   - Each rotation strictly reduces the sum of squared off-diagonal entries.
 *   - The diagonal of the converged matrix holds the eigenvalues.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 0],
];
const EPSILON = 1e-10;
const MAX_ROTATIONS = 120;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set([
            ...(task.vertices ?? DEFAULT_VERTICES).map((value) => String(value)),
            ...(task.edges ?? DEFAULT_EDGES).flat().map((value) => String(value)),
        ]),
    ];
    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const n = vertices.length;
    const matrix: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const i = index.get(String(a));
        const j = index.get(String(b));
        if (i === undefined || j === undefined || i === j) {
            continue;
        }
        matrix[i]![j] = 1;
        matrix[j]![i] = 1;
    }

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node" as const,
            label: vertex,
            value: vertex,
            state: "visited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex },
        }));
        const edges: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                if (matrix[i]![j] !== 0) {
                    edges.push({
                        id: `edge-${vertices[i]}-${vertices[j]}`,
                        sourceId: `node-${vertices[i]}`,
                        targetId: `node-${vertices[j]}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const a = matrix.map((row) => [...row]);
    let rotations = 0;
    let converged = false;

    yield snapshot("Build the symmetric adjacency matrix A of the graph.", 0, {
        size: n,
        matrix: a.map((row) => row.map((value) => Number(value.toFixed(4)))),
    });

    while (rotations < MAX_ROTATIONS) {
        let p = 0;
        let q = 0;
        let largest = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const value = Math.abs(a[i]![j] as number);
                if (value > largest) {
                    largest = value;
                    p = i;
                    q = j;
                }
            }
        }
        if (largest < EPSILON) {
            converged = true;
            break;
        }

        if (rotations === 0) {
            yield snapshot("Enter the loop while the largest off-diagonal entry is nonzero.", 1, {
                largest: Number(largest.toFixed(6)),
            });
            yield snapshot(
                `Pick the largest off-diagonal entry a[${p}][${q}] = ${(a[p]![q] as number).toFixed(6)}.`,
                2,
                {
                    p,
                    q,
                    value: Number((a[p]![q] as number).toFixed(6)),
                },
            );
        }

        const app = a[p]![p] as number;
        const aqq = a[q]![q] as number;
        const apq = a[p]![q] as number;
        const theta = (aqq - app) / (2 * apq);
        const sign = theta >= 0 ? 1 : -1;
        const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;

        if (rotations === 0) {
            yield snapshot(
                `Compute the rotation: theta = ${theta.toFixed(6)}, cos = ${c.toFixed(6)}, sin = ${s.toFixed(6)}.`,
                3,
                {
                    theta: Number(theta.toFixed(6)),
                    cos: Number(c.toFixed(6)),
                    sin: Number(s.toFixed(6)),
                },
            );
        }

        for (let k = 0; k < n; k += 1) {
            const akp = a[k]![p] as number;
            const akq = a[k]![q] as number;
            a[k]![p] = c * akp - s * akq;
            a[k]![q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k += 1) {
            const apk = a[p]![k] as number;
            const aqk = a[q]![k] as number;
            a[p]![k] = c * apk - s * aqk;
            a[q]![k] = s * apk + c * aqk;
        }
        a[p]![q] = 0;
        a[q]![p] = 0;
        rotations += 1;

        yield snapshot(`Apply the rotation to zero a[${p}][${q}]; rotation ${rotations}.`, 4, {
            rotations,
            p,
            q,
            matrix: a.map((row) => row.map((value) => Number(value.toFixed(4)))),
        });
    }

    const eigenvalues = a.map((row, i) => row[i] as number);
    yield snapshot(
        converged
            ? `The matrix is diagonal; the eigenvalues are ${eigenvalues.map((value) => value.toFixed(4)).join(", ")}.`
            : `Rotation budget exhausted; use the current diagonal as approximate eigenvalues.`,
        5,
        { eigenvalues: eigenvalues.map((value) => Number(value.toFixed(6))) },
    );

    const terms = eigenvalues.map((value) => Math.exp(value));
    yield snapshot(
        `Sum exp(lambda_i) = ${terms.map((value) => value.toFixed(4)).join(" + ")}.`,
        6,
        {
            terms: terms.map((value) => Number(value.toFixed(6))),
        },
    );

    const estrada = terms.reduce((sum, value) => sum + value, 0);
    yield snapshot(
        converged
            ? `The Estrada index is ${estrada.toFixed(6)}.`
            : `Approximate Estrada index ${estrada.toFixed(6)} (rotation budget exhausted, not converged).`,
        7,
        {
            estrada: Number(estrada.toFixed(6)),
            rotations,
            converged,
            undecided: !converged,
        },
    );
}

const module: AlgorithmModule = {
    id: "estrada-index",
    name: "Estrada Index",
    category: "graph",
    complexity: { time: "O(n^4)", space: "O(n^2)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "build the symmetric adjacency matrix A",
        "repeat while the largest off-diagonal entry is not zero",
        "pick the largest off-diagonal entry a[p][q]",
        "compute the Jacobi rotation angle for (p, q)",
        "apply the rotation to make a[p][q] zero",
        "read the eigenvalues from the diagonal",
        "sum exp(lambda_i) to get the Estrada index",
        "done: the Estrada index is the sum",
    ],
    education: {
        intuition:
            "The trace of e^A counts closed walks: the k-th power of A records walks of length k, and dividing by k! makes long walks count less. Vertices that sit in dense, well connected regions have more short closed walks, so the Estrada index grows with connectivity and with the number of cycles. Diagonalizing A and summing exp of each eigenvalue is the cleanest way to evaluate it.",
        invariants: [
            "Every Jacobi rotation is orthogonal, so the eigenvalues of A never change.",
            "After each rotation the chosen off-diagonal entry a[p][q] is exactly zero.",
            "The sum of squared off-diagonal entries strictly decreases with every rotation.",
        ],
        correctness:
            "Jacobi's method applies a sequence of plane rotations that preserve similarity, so the final diagonal matrix has the same spectrum as A. Once all off-diagonal entries are below the tolerance the diagonal entries are the eigenvalues up to rounding. Summing exp of those eigenvalues gives the Estrada index, and the same value can be obtained from the trace of the matrix exponential, which the test checks with an independent series expansion.",
        complexityRationale:
            "Each rotation updates two rows and two columns, which costs O(n) per entry and O(n^2) per rotation, plus O(n^2) to find the pivot. With O(n^2) rotations in the worst case the total is O(n^4); in practice far fewer rotations suffice. The working matrix is n by n, so space is O(n^2).",
        uses: [
            "Characterizing molecular graphs and their branching",
            "Measuring graph centrality and complexity in network science",
            "A compact example of an eigenvalue-based matrix function",
        ],
        references: [
            "E. Estrada, Characterization of 3D molecular structure, Chemical Physics Letters 319 (2000)",
            "E. Estrada, The Structure of Complex Networks: Theory and Applications, Oxford University Press, 2011",
            "W. H. Press, S. A. Teukolsky, W. T. Vetterling, and B. P. Flannery, Numerical Recipes, 3rd edition, Cambridge University Press, 2007 (Jacobi rotations)",
        ],
        workedExample:
            "For a single edge the adjacency matrix has eigenvalues 1 and -1, so the Estrada index is e + 1/e, about 3.0862. For a triangle the eigenvalues are 2, -1, -1, giving e^2 + 2/e, about 8.1247. The algorithm reaches these values by rotating the matrix until it is diagonal.",
    },
};

export default module;
