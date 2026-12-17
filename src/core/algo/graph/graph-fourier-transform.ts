/**
 * graph-fourier-transform.ts - Graph Fourier Transform and Filtering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The eigenvectors of the graph Laplacian play the role of Fourier modes: a
 * smooth mode has a small eigenvalue, a jagged one a large eigenvalue. The
 * graph Fourier transform projects a signal onto those modes, a spectral
 * filter rescales each coefficient, and the inverse transform returns to the
 * vertex domain. Applying a low-pass filter H(lambda) = 1 / (1 + tau lambda)
 * removes high-frequency variation, so the result is smoother than the input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) for the Jacobi diagonalization plus O(V^2) transforms
 *   Space: O(V^2) for the Laplacian, its eigenvectors, and the coefficients
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are labeled with the current signal value.
 *   - The vertex of largest magnitude is PINK (highlight).
 *   - The final frame shows the filtered signal in green.
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
    signal?: number[];
    tau?: number;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
];

const DEFAULT_SIGNAL = [2, 1, 0, -1, -2];

function jacobiEigen(input: number[][]): { values: number[]; vectors: number[][] } {
    const n = input.length;
    const a = input.map((row) => row.slice());
    const v: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    for (let sweep = 0; sweep < 100; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) off += (a[p]?.[q] ?? 0) ** 2;
        }
        if (off < 1e-22) break;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-15) continue;
                const theta = ((a[q]?.[q] ?? 0) - (a[p]?.[p] ?? 0)) / (2 * apq);
                const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let i = 0; i < n; i += 1) {
                    const aip = a[i]?.[p] ?? 0;
                    const aiq = a[i]?.[q] ?? 0;
                    (a[i] as number[])[p] = c * aip - s * aiq;
                    (a[i] as number[])[q] = s * aip + c * aiq;
                }
                for (let j = 0; j < n; j += 1) {
                    const apj = a[p]?.[j] ?? 0;
                    const aqj = a[q]?.[j] ?? 0;
                    (a[p] as number[])[j] = c * apj - s * aqj;
                    (a[q] as number[])[j] = s * apj + c * aqj;
                }
                for (let i = 0; i < n; i += 1) {
                    const vip = v[i]?.[p] ?? 0;
                    const viq = v[i]?.[q] ?? 0;
                    (v[i] as number[])[p] = c * vip - s * viq;
                    (v[i] as number[])[q] = s * vip + c * viq;
                }
            }
        }
    }
    return { values: a.map((row, i) => row[i] ?? 0), vectors: v };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }
    const signal =
        Array.isArray(task.signal) && task.signal.length === n
            ? task.signal.map((value) => Number(value) || 0)
            : labels.map((_, i) => DEFAULT_SIGNAL[i % DEFAULT_SIGNAL.length] ?? 0);
    const tau = typeof task.tau === "number" && task.tau > 0 ? task.tau : 1;

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        values: number[],
        meta: Record<string, MetaValue>,
        done = false,
    ): VisualFrame => {
        let peak = 0;
        values.forEach((value, i) => {
            if (Math.abs(value) > Math.abs(values[peak] ?? 0)) peak = i;
        });
        for (const node of nodes) {
            const vertex = index.get(node.id.replace("node-", "")) ?? -1;
            const value = values[vertex] ?? 0;
            node.label = value.toFixed(2);
            node.state = done ? "sorted" : vertex === peak ? "highlight" : "visited";
        }
        for (const edge of edges) edge.state = done ? "sorted" : "idle";
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Read the graph and the signal [${signal.map((value) => value.toFixed(1)).join(", ")}] on its vertices.`,
        0,
        signal,
        { vertices: n, signal: [...signal] },
    );

    const laplacian: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) =>
            i === j ? (adjacency[i]?.length ?? 0) : adjacency[i]?.includes(j) ? -1 : 0,
        ),
    );
    yield snap("Build the Laplacian L = D - A from degrees and adjacency.", 1, signal, {
        vertices: n,
        edges: pairs.length,
    });

    const { values, vectors } = jacobiEigen(laplacian);
    const order = values
        .map((value, i) => [value, i] as [number, number])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const eigenvalues = order.map(([value]) => value);
    const lambda = eigenvalues.map((value) => Math.max(0, value));
    const eigenbasis: number[][] = Array.from({ length: n }, (_, v) =>
        order.map(([, col]) => vectors[v]?.[col] ?? 0),
    );
    yield snap(
        `Jacobi rotations cleared the off-diagonal entries; the spectrum is [${lambda.map((value) => value.toFixed(3)).join(", ")}].`,
        2,
        signal,
        { eigenvalues: lambda.map((value) => value) },
    );
    yield snap(
        "Sort eigenvalues ascending and reorder the eigenvector columns to match.",
        3,
        signal,
        { eigenvalues: lambda.map((value) => value) },
    );

    const coefficients = new Array<number>(n).fill(0);
    for (let mode = 0; mode < n; mode += 1) {
        let total = 0;
        for (let v = 0; v < n; v += 1) total += (eigenbasis[v]?.[mode] ?? 0) * (signal[v] ?? 0);
        coefficients[mode] = total;
    }
    yield snap(
        `Project the signal onto the modes: xhat = [${coefficients.map((value) => value.toFixed(3)).join(", ")}].`,
        4,
        signal,
        { coefficients: coefficients.map((value) => value) },
    );

    const filtered = coefficients.map((value, mode) => value / (1 + tau * (lambda[mode] ?? 0)));
    yield snap(
        `Apply the low-pass filter 1 / (1 + tau lambda): filtered = [${filtered.map((value) => value.toFixed(3)).join(", ")}].`,
        5,
        signal,
        { filtered: filtered.map((value) => value), tau },
    );

    const result = new Array<number>(n).fill(0);
    for (let v = 0; v < n; v += 1) {
        let total = 0;
        for (let mode = 0; mode < n; mode += 1)
            total += (eigenbasis[v]?.[mode] ?? 0) * (filtered[mode] ?? 0);
        result[v] = total;
    }
    const quadratic = (vector: number[]): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1)
                total += (vector[i] ?? 0) * (laplacian[i]?.[j] ?? 0) * (vector[j] ?? 0);
        }
        return total;
    };
    const before = quadratic(signal);
    const after = quadratic(result);
    yield snap(
        `Done: inverse transform y = [${result.map((value) => value.toFixed(3)).join(", ")}]; energy yLy drops from ${before.toFixed(3)} to ${after.toFixed(3)}.`,
        6,
        result,
        {
            filteredSignal: result.map((value) => value),
            smoothnessBefore: before,
            smoothnessAfter: after,
            coefficients: coefficients.map((value) => value),
            filtered: filtered.map((value) => value),
            eigenvalues: lambda.map((value) => value),
        },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "On a graph there is no clock, so frequency is replaced by how fast a pattern changes across edges. Laplacian eigenvectors are the pure patterns: the constant vector changes nowhere, while vectors that alternate across edges change a lot. Writing a signal as a mixture of those patterns and then shrinking the fast ones is exactly low-pass filtering.",
        invariants: [
            "The eigenvectors are orthonormal, so the transform preserves the signal energy (Parseval).",
            "Every Laplacian eigenvalue is nonnegative because the quadratic form is a sum of squared edge differences.",
            "The filter never changes the zero mode, which controls the average value of the signal.",
        ],
        correctness:
            "The Laplacian is real symmetric, so the Jacobi rotations produce a complete orthonormal eigenbasis. The transform coefficients are the inner products of the signal with that basis, and applying a diagonal filter to them realizes the spectral matrix H(L) = U diag(H) U^T. Inverting with the same orthonormal matrix returns H(L) applied to the signal, and for the positive filter 1/(1+tau L) the result is the unique solution of (I + tau L) y = x.",
        complexityRationale:
            "Cyclic Jacobi sweeps cost O(V^3) for a dense V-by-V matrix, and projecting, filtering, and inverting each cost O(V^2). The Laplacian, the eigenvector matrix, and the coefficient vectors are all O(V^2) or smaller.",
        uses: [
            "Denoising sensor measurements taken on irregular networks",
            "Smoothing embeddings before clustering or classification",
            "Building graph convolution layers in machine learning",
        ],
        references: [
            "Shuman, Narang, Frossard, Ortega, Vandergheynst, The Emerging Field of Signal Processing on Graphs, 2013",
            "Chung, Spectral Graph Theory, 1997",
            "Jacobi, Über ein leichtes Verfahren der reinen Analysis (1846)",
        ],
        workedExample:
            "On the path A-B-C-D-E with signal 2, 1, 0, -1, -2, the modes range from constant to alternating. The low-pass filter keeps most of the constant and slowly varying coefficients and shrinks the alternating ones, so the filtered signal is flatter and its Laplacian energy is smaller.",
    },
    id: "graph-fourier-transform",
    name: "Graph Fourier Transform",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
        ],
        signal: [2, 1, 0, -1, -2],
        tau: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the signal on its vertices",
        "build the Laplacian L = D - A",
        "diagonalize L with Jacobi rotations to get eigenvalues and eigenvectors",
        "sort the eigenvalues and reorder the eigenvectors",
        "project the signal: xhat = U transposed times x",
        "apply a low-pass filter H(lambda) to each coefficient",
        "invert: y = U times the filtered coefficients and report the smoother signal",
    ],
};

export default module;
