/**
 * laplacian-eigenmaps-layout.ts – Laplacian Eigenmaps Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Laplacian eigenmaps (Belkin and Niyogi) embed a graph by keeping connected
 * vertices close in the plane. It builds the normalized Laplacian
 * L = I - D^(-1/2) A D^(-1/2), whose eigenvectors are the smoothest functions
 * on the graph: the smallest nonzero ones vary slowly across edges. Taking the
 * second and third eigenvectors and scaling row i by 1/sqrt(deg(i)) gives the
 * two-dimensional embedding. This module computes the eigenpairs with Jacobi
 * rotations, which is exact and easy to watch on a small graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rotations · V^2) for the Jacobi sweeps, O(V^3) in the worst case
 *   Space: O(V^2) for the matrix and the accumulated eigenvectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are placed at the embedding coordinates.
 *   - The rotated pair (p, q) is YELLOW (comparing) during a Jacobi step.
 *   - The final embedding is GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Point {
    x: number;
    y: number;
}

interface Rotation {
    p: number;
    q: number;
    off: number;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D", "E", "F"],
    B: ["A", "C", "F"],
    C: ["A", "B", "D"],
    D: ["A", "C", "E"],
    E: ["A", "D", "F"],
    F: ["A", "B", "E"],
};

function jacobi(input: number[][]): {
    values: number[];
    vectors: number[][];
    rotations: Rotation[];
} {
    const n = input.length;
    const m = input.map((row) => row.slice());
    const v = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    const rotations: Rotation[] = [];
    for (let iter = 0; iter < 200; iter += 1) {
        let p = 0;
        let q = n > 1 ? 1 : 0;
        let max = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const value = Math.abs(m[i]?.[j] ?? 0);
                if (value > max) {
                    max = value;
                    p = i;
                    q = j;
                }
            }
        }
        if (max < 1e-13) break;
        const app = m[p]?.[p] ?? 0;
        const aqq = m[q]?.[q] ?? 0;
        const apq = m[p]?.[q] ?? 0;
        const theta = 0.5 * Math.atan2(2 * apq, aqq - app);
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        for (let k = 0; k < n; k += 1) {
            if (k === p || k === q) continue;
            const mkp = m[k]?.[p] ?? 0;
            const mkq = m[k]?.[q] ?? 0;
            (m[k] as number[])[p] = c * mkp - s * mkq;
            (m[p] as number[])[k] = c * mkp - s * mkq;
            (m[k] as number[])[q] = s * mkp + c * mkq;
            (m[q] as number[])[k] = s * mkp + c * mkq;
        }
        (m[p] as number[])[p] = c * c * app - 2 * s * c * apq + s * s * aqq;
        (m[q] as number[])[q] = s * s * app + 2 * s * c * apq + c * c * aqq;
        (m[p] as number[])[q] = 0;
        (m[q] as number[])[p] = 0;
        for (let i = 0; i < n; i += 1) {
            const vip = v[i]?.[p] ?? 0;
            const viq = v[i]?.[q] ?? 0;
            (v[i] as number[])[p] = c * vip - s * viq;
            (v[i] as number[])[q] = s * vip + c * viq;
        }
        rotations.push({ p, q, off: max });
    }
    return { values: m.map((row, i) => row[i] ?? 0), vectors: v, rotations };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;

    const neighborSets = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v || !neighborSets.has(u) || !neighborSets.has(v)) continue;
            neighborSets.get(u)?.add(v);
            neighborSets.get(v)?.add(u);
        }
    }
    const degree = labels.map((label) => (neighborSets.get(label) ?? new Set()).size);
    const matrix: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            if (i !== j) return 0;
            return degree[i] === 0 ? 0 : 1;
        }),
    );
    for (const [u, neighbors] of neighborSets) {
        const i = index.get(u);
        if (i === undefined) continue;
        for (const v of neighbors) {
            const j = index.get(v);
            if (j === undefined || i === j) continue;
            matrix[i]![j] = -1 / Math.sqrt((degree[i] ?? 1) * (degree[j] ?? 1));
        }
    }

    const pos = new Map<string, Point>();
    labels.forEach((label, i) => {
        const angle = (2 * Math.PI * i) / Math.max(1, n);
        pos.set(label, { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) });
    });

    const edges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (const [u, neighbors] of neighborSets) {
        for (const v of neighbors) {
            const key = [u, v].sort().join("|");
            if (seen.has(key) || u === v) continue;
            seen.add(key);
            edges.push({
                id: `edge-${edges.length}-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: labels.map((label) => {
            const p = pos.get(label) ?? { x: 0, y: 0 };
            return {
                id: `node-${label}`,
                type: "node",
                label,
                value: label,
                state: states.get(label) ?? "visited",
                x: p.x,
                y: p.y,
                width: 0,
                height: 0,
                metadata: { label },
            } satisfies VisualEntity;
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield snapshot(
        `Sketch ${n} vertices on a circle before the spectral embedding.`,
        0,
        new Map(),
        {
            nodes: n,
            edges: edges.length,
        },
    );
    step += 1;

    yield snapshot(`Normalized Laplacian built from degrees ${degree.join(",")}.`, 1, new Map(), {
        nodes: n,
        degrees: degree.join(","),
    });
    step += 1;

    yield snapshot(
        "Run Jacobi rotations until the largest off-diagonal entry is tiny.",
        2,
        new Map(),
        {
            maxOffDiagonal: Math.max(
                ...matrix.flatMap((row, i) => row.map((value, j) => (i < j ? Math.abs(value) : 0))),
            ),
        },
    );
    step += 1;

    const { values, vectors, rotations } = jacobi(matrix);
    const shown = rotations.slice(0, 40);
    for (const rotation of shown) {
        const states = new Map<string, EntityState>([
            [labels[rotation.p] ?? "", "comparing"],
            [labels[rotation.q] ?? "", "comparing"],
        ]);
        yield snapshot(
            `Zero L[${rotation.p}][${rotation.q}] (off-diagonal ${rotation.off.toFixed(4)}) with a plane rotation.`,
            3,
            states,
            { p: rotation.p, q: rotation.q, offDiagonal: rotation.off },
        );
        step += 1;
    }

    const order = values
        .map((value, i) => ({ value, i }))
        .sort((a, b) => a.value - b.value || a.i - b.i);
    const sortedValues = order.map((entry) => entry.value);
    const sortedVectors = Array.from({ length: n }, (_, i) =>
        order.map((entry) => vectors[i]?.[entry.i] ?? 0),
    );
    const nonzero = sortedValues
        .map((value, i) => ({ value, i }))
        .filter((entry) => entry.value > 1e-9);
    const first = nonzero[0]?.i ?? Math.min(1, n - 1);
    const second = nonzero[1]?.i ?? Math.min(2, n - 1);

    const coordinates = labels.map((_, i) => ({
        x: sortedVectors[i]?.[first] ?? 0,
        y: sortedVectors[i]?.[second] ?? 0,
    }));
    // Deterministic sign: make the largest absolute component positive.
    for (const component of [first, second]) {
        const column = labels.map((_, i) => sortedVectors[i]?.[component] ?? 0);
        let best = 0;
        for (let i = 1; i < column.length; i += 1) {
            if (Math.abs(column[i] ?? 0) > Math.abs(column[best] ?? 0)) best = i;
        }
        if ((column[best] ?? 0) < 0) {
            for (let i = 0; i < n; i += 1) column[i] = -(column[i] ?? 0);
        }
        column.forEach((value, i) => {
            const scale = Math.sqrt(Math.max(1, degree[i] ?? 1));
            const point = coordinates[i] as Point;
            if (component === first) point.x = value / scale;
            else point.y = value / scale;
        });
    }
    labels.forEach((label, i) => {
        const point = coordinates[i] as Point;
        pos.set(label, { x: 300 + point.x * 200, y: 300 + point.y * 200 });
    });

    yield snapshot(
        `Eigenvalues sorted: ${sortedValues.map((value) => value.toFixed(3)).join(", ")}.`,
        4,
        new Map(),
        { eigenvalues: sortedValues, nodes: n },
    );
    step += 1;

    const embedStates = new Map<string, EntityState>(labels.map((label) => [label, "highlight"]));
    yield snapshot(
        `Embed with eigenvectors ${first + 1} and ${second + 1}, each row scaled by 1/sqrt(deg).`,
        5,
        embedStates,
        {
            eigenvalues: sortedValues,
            eigenvectors: sortedVectors as MetaValue[][],
            nodes: n,
        },
    );
    step += 1;

    const finalStates = new Map<string, EntityState>(labels.map((label) => [label, "sorted"]));
    yield snapshot(`Final spectral drawing of ${n} vertices.`, 6, finalStates, {
        eigenvalues: sortedValues,
        eigenvectors: sortedVectors as MetaValue[][],
        coordinates: coordinates.map((point) => `${point.x.toFixed(4)},${point.y.toFixed(4)}`),
        nodes: n,
    });
}

const module: AlgorithmModule = {
    id: "laplacian-eigenmaps-layout",
    name: "Laplacian Eigenmaps Layout",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "point",
    run,
    pseudocode: [
        "place the vertices on a circle for an initial sketch",
        "form the normalized Laplacian L = I - D^(-1/2) A D^(-1/2)",
        "repeat Jacobi rotations until the largest off-diagonal entry is tiny",
        "  rotate the pair (p, q) that zeroes L[p][q] and update the vectors",
        "sort the eigenvalues and keep the two smallest nonzero eigenvectors",
        "scale row i by 1/sqrt(deg(i)) to get the embedding coordinates",
        "done: draw the vertices at those coordinates",
    ],
    education: {
        intuition:
            "The Laplacian measures how fast a value changes across edges. Its eigenvectors are the slowest-changing patterns: the constant vector is slowest, the next one splits the graph into two well-connected halves, and the one after that refines the split. Plotting vertices at those two coordinates puts vertices that are close in the graph close on screen, which is why the picture looks like a stretched version of the network.",
        invariants: [
            "The normalized Laplacian is symmetric, so all eigenvalues are real and eigenvectors orthogonal.",
            "The smallest eigenvalue of a connected graph is zero with eigenvector proportional to sqrt(degree).",
            "Jacobi rotations preserve the eigenvalues because each one is a similarity transform.",
        ],
        correctness:
            "Jacobi repeatedly applies plane rotations J with new matrix J^T L J. Each rotation zeroes one off-diagonal pair while preserving the spectrum, and the process stops when the matrix is numerically diagonal. The columns of the accumulated product J1 J2 ... are then the eigenvectors, and the diagonal holds the eigenvalues. Choosing the two eigenvectors after the zero one minimizes the embedding's edge-weighted squared distance subject to orthogonality, which is exactly the eigenmaps objective.",
        complexityRationale:
            "A Jacobi sweep examines O(V^2) off-diagonal entries, and O(V^2) rotations are enough in the worst case, each costing O(V) for the row and column updates plus O(V) for the vector update. That gives O(V^3) time. The dense matrix and the eigenvector matrix each need O(V^2) space.",
        uses: [
            "Nonlinear dimensionality reduction and manifold learning",
            "Graph clustering and community detection by spectral embedding",
            "Visualizing similarity graphs and sensor networks",
        ],
        references: [
            "Belkin and Niyogi, Laplacian Eigenmaps for Dimensionality Reduction and Data Representation, 2003",
            "Golub and Van Loan, Matrix Computations, 4th edition, Chapter 8",
            "von Luxburg, A Tutorial on Spectral Clustering, 2007",
        ],
        workedExample:
            "For a triangle, the normalized Laplacian has eigenvalues 0, 1.5, 1.5. The second eigenvector has entries summing to zero, so the triangle is drawn as three points on a line with the middle one balanced between the other two; the third eigenvector separates it into the plane. For a square the second eigenvalue is 1 and the embedding is exactly a square.",
    },
};

export default module;
