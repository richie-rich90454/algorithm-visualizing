/**
 * graph-entropy.ts – Von Neumann Entropy of a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Treat the normalized Laplacian of a graph as a density matrix, up to a
 * scaling: ρ = L_norm / n, where
 *
 *   L_norm = I − D^(−1/2) A D^(−1/2).
 *
 * The eigenvalues of L_norm lie in [0, 2] and sum to n, so the eigenvalues of
 * ρ sum to one and form a probability distribution. The von Neumann entropy
 *
 *   H(ρ) = −Σ λ_i log2 λ_i
 *
 * measures how spread out that spectrum is. It is zero for a graph whose
 * normalized Laplacian has a single nonzero eigenvalue and grows as the
 * spectrum becomes more uniform. This is a spectral complexity measure used in
 * quantum information and network analysis.
 *
 * The eigenvalues are computed with the cyclic Jacobi method, which repeatedly
 * annihilates the largest off-diagonal entry by a plane rotation until the
 * matrix is numerically diagonal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) per Jacobi sweep, O(n^3) overall in practice
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix cells are shown as a grid; nonzero entries are ORANGE (visited).
 *   - The diagonal is BLUE (highlight).
 *   - The eigenvalue being accumulated is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - L_norm is symmetric positive semidefinite with eigenvalues in [0, 2].
 *   - ρ has unit trace, so the entropy is nonnegative.
 *   - For the complete graph K_n the entropy is log2(n − 1).
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

function eigenSym(input: number[][]): number[] {
    const n = input.length;
    const a = input.map((row) => [...row]);
    for (let sweep = 0; sweep < 200; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                off += (a[p]?.[q] ?? 0) ** 2;
            }
        }
        if (off < 1e-20) {
            break;
        }
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-15) {
                    continue;
                }
                const theta = ((a[q]?.[q] ?? 0) - (a[p]?.[p] ?? 0)) / (2 * apq);
                const t =
                    Math.sign(theta || 1) /
                    (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    const akp = a[k]?.[p] ?? 0;
                    const akq = a[k]?.[q] ?? 0;
                    (a[k] as number[])[p] = c * akp - s * akq;
                    (a[k] as number[])[q] = s * akp + c * akq;
                }
                for (let k = 0; k < n; k += 1) {
                    const apk = a[p]?.[k] ?? 0;
                    const aqk = a[q]?.[k] ?? 0;
                    (a[p] as number[])[k] = c * apk - s * aqk;
                    (a[q] as number[])[k] = s * apk + c * aqk;
                }
            }
        }
    }
    return a.map((row, index) => row[index] ?? 0);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { n?: number; edges?: Array<[number, number]> } | null) ?? {};
    const n = Math.max(2, Math.min(10, Math.floor(task.n ?? 6)));
    const rawEdges = task.edges ?? [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 0],
        [0, 3],
    ];

    const adjacency = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [u, v] of rawEdges) {
        if (
            !Number.isInteger(u) ||
            !Number.isInteger(v) ||
            u < 0 ||
            v < 0 ||
            u >= n ||
            v >= n ||
            u === v
        ) {
            continue;
        }
        (adjacency[u] as number[])[v] = 1;
        (adjacency[v] as number[])[u] = 1;
    }
    const degree = adjacency.map((row) => row.reduce((sum, value) => sum + value, 0));

    const normalized = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            if (i === j) {
                return 1;
            }
            const di = degree[i] ?? 0;
            const dj = degree[j] ?? 0;
            if (di === 0 || dj === 0) {
                return 0;
            }
            return -(adjacency[i]?.[j] ?? 0) / Math.sqrt(di * dj);
        }),
    );

    const format = (value: number): string => {
        const rounded = Number(value.toFixed(3));
        return Object.is(rounded, -0) ? "0" : String(rounded);
    };
    const cells = (
        matrix: number[][],
        highlightDiagonal = true,
    ): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let row = 0; row < matrix.length; row += 1) {
            for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
                const value = matrix[row]?.[col] ?? 0;
                out.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: format(value),
                    value,
                    state:
                        row === col && highlightDiagonal
                            ? "highlight"
                            : Math.abs(value) > 1e-9
                              ? "visited"
                              : "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return out;
    };

    let step = 0;
    const snapshot = (
        description: string,
        line: number,
        entities: VisualEntity[],
        meta: Record<string, number | number[] | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "matrix",
        meta: { n, ...meta },
    });

    yield snapshot(
        `Read a graph on ${n} vertices with ${adjacency.flat().reduce((a, b) => a + b, 0) / 2} edges.`,
        0,
        cells(adjacency),
    );
    step += 1;

    const degreeMatrix = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? (degree[i] ?? 0) : 0)),
    );
    yield snapshot(
        `Degrees: ${degree.join(", ")}.`,
        1,
        cells(degreeMatrix),
        { degrees: degree },
    );
    step += 1;

    yield snapshot("The adjacency matrix A records every edge.", 2, cells(adjacency));
    step += 1;

    yield snapshot(
        "Form L = I − D^(−1/2) A D^(−1/2).",
        3,
        cells(normalized),
    );
    step += 1;

    const rawEigenvalues = eigenSym(normalized).sort((a, b) => a - b);
    for (let index = 0; index < rawEigenvalues.length; index += 1) {
        yield snapshot(
            `Jacobi diagonalization produced eigenvalue ${format(rawEigenvalues[index] as number)}.`,
            4,
            cells(normalized),
            { eigenvalue: rawEigenvalues[index] as number, eigenvalues: rawEigenvalues },
        );
        step += 1;
    }

    const eigenvalues = rawEigenvalues.map((value) =>
        value < 1e-12 ? 0 : Math.min(2, value),
    );
    yield snapshot(
        `Clamp numerical noise: eigenvalues in [0, 2] are ${eigenvalues.map(format).join(", ")}.`,
        5,
        cells(normalized),
        { eigenvalues },
    );
    step += 1;

    let entropy = 0;
    for (const eigenvalue of eigenvalues) {
        const probability = eigenvalue / n;
        if (probability <= 1e-12) {
            continue;
        }
        entropy -= probability * Math.log2(probability);
        yield snapshot(
            `Add −${format(probability)}·log2(${format(probability)}); running entropy = ${format(entropy)}.`,
            6,
            cells(normalized),
            { probability, entropy },
        );
        step += 1;
    }

    yield snapshot(
        `Von Neumann entropy H = ${format(entropy)} bits.`,
        7,
        cells(normalized),
        { entropy, eigenvalues },
    );
}

const module: AlgorithmModule = {
    id: "graph-entropy",
    name: "Graph Von Neumann Entropy",
    category: "graph",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        n: 6,
        edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 5],
            [5, 0],
            [0, 3],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the graph with n vertices and its edges",
        "compute the degree of every vertex",
        "build the adjacency matrix A",
        "form the normalized Laplacian L = I − D^(−1/2) A D^(−1/2)",
        "compute the eigenvalues of L with Jacobi rotations",
        "clamp numerical noise so each eigenvalue lies in [0, 2]",
        "accumulate H = −Σ (λ/n) log2 (λ/n) over nonzero eigenvalues",
        "return the von Neumann entropy H",
    ],
    education: {
        intuition:
            "A graph's spectrum summarizes how its vertices are connected. Dividing the normalized Laplacian by n turns its eigenvalues into a probability distribution, and entropy measures how evenly that distribution is spread. A graph with one dominant eigenvalue has low entropy; a graph whose spectrum is flat has high entropy.",
        invariants: [
            "The normalized Laplacian is symmetric with eigenvalues in [0, 2].",
            "The eigenvalues of ρ = L/n sum to one, up to numerical error.",
            "Jacobi rotations preserve the spectrum, so the diagonal converges to the eigenvalues.",
        ],
        correctness:
            "Jacobi rotations are orthogonal similarity transformations, so they leave the eigenvalues unchanged while zeroing off-diagonal mass; the diagonal entries therefore converge to the eigenvalues of L. Clamping removes only floating-point noise outside the known spectral interval. Since ρ has nonnegative eigenvalues summing to one, the Shannon formula −Σ ρ log2 ρ is exactly the von Neumann entropy of ρ.",
        complexityRationale:
            "Each Jacobi sweep examines O(n^2) entries and performs O(n) work per rotation, for O(n^3) per sweep and O(n^3) overall in practice. Storing the matrix and its working copy takes O(n^2) space.",
        uses: [
            "Quantifying structural complexity of networks",
            "Comparing graph spectra in quantum-information contexts",
            "Detecting near-regular versus heterogeneous degree structure",
        ],
        references: [
            "Braunstein, Ghosh, and Severini, The Laplacian of a Graph as a Density Matrix, Annals of Combinatorics 10 (2006)",
            "Chung, Spectral Graph Theory (1997)",
        ],
        workedExample:
            "For K4 the normalized Laplacian has eigenvalues 0, 4/3, 4/3, 4/3. Dividing by n = 4 gives 0 and three copies of 1/3, so H = −3·(1/3)·log2(1/3) = log2 3 ≈ 1.585 bits. For an empty graph on four vertices the eigenvalues are all 1, giving four copies of 1/4 and H = 2 bits.",
    },
};

export default module;
