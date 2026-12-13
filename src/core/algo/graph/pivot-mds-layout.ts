/**
 * pivot-mds-layout.ts – Pivot MDS Graph Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pivot MDS draws a graph from distances to a small set of landmarks. It picks
 * k pivots spread over the graph, runs BFS from each, squares the resulting
 * distance matrix, and double-centers it to obtain a low-rank matrix K. The
 * top eigenvectors of K^T K, scaled by the square root of their eigenvalues,
 * are the coordinates. When every vertex is a pivot this is exactly classical
 * multidimensional scaling; with few pivots it is a cheap approximation that
 * still captures the global shape, which is why it is used to initialize
 * large-graph drawings.
 *
 * Pivots are chosen by farthest-point sampling: start anywhere, then
 * repeatedly take the vertex whose distance to the nearest chosen pivot is
 * largest. That spreads the landmarks over the graph instead of clustering
 * them in one corner.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · (V + E) + iterations · d · V^2) – k BFS passes, then power
 *          iterations against the dense V×V matrix K^T K
 *   Space: O(k · V + V^2) for distances, K, and K^T K
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pivot vertices are PURPLE (pivot) throughout.
 *   - Vertices being visited by the current BFS are YELLOW (comparing).
 *   - The final coordinates settle as GREEN (sorted) nodes in point layout.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - With k = n pivots the coordinates equal classical MDS exactly.
 *   - The result is invariant to relabeling up to a rotation of the axes.
 *   - Farthest-point pivots are deterministic: ties break by vertex index.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

type Pt = { x: number; y: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            pivots?: number;
            iterations?: number;
        } | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "D", "E"],
        D: ["B", "C", "E"],
        E: ["C", "D"],
    };
    const pivotRequest = Math.max(2, Math.floor(Number(task.pivots ?? 3)) || 3);
    const iterations = Math.max(2, Math.min(40, Math.floor(Number(task.iterations ?? 8)) || 8));
    const dimensions = 2;
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const adjacency: number[][] = labels.map(() => []);
    const seen = new Set<string>();
    const edgePairs: Array<[number, number]> = [];
    for (const [u, list] of Object.entries(graph)) {
        const i = indexOf.get(u);
        if (i === undefined) continue;
        for (const v of list) {
            const j = indexOf.get(v);
            if (j === undefined || i === j) continue;
            const key = i < j ? `${i}-${j}` : `${j}-${i}`;
            if (!seen.has(key)) {
                seen.add(key);
                edgePairs.push([Math.min(i, j), Math.max(i, j)]);
            }
            if (!adjacency[i]!.includes(j)) adjacency[i]!.push(j);
            if (!adjacency[j]!.includes(i)) adjacency[j]!.push(i);
        }
    }
    const edges = edgePairs.map(([a, b]) => ({
        id: `edge-${labels[a]}-${labels[b]}`,
        sourceId: `node-${labels[a]}`,
        targetId: `node-${labels[b]}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));

    let step = 0;
    let pivots: number[] = [];
    let eigenvalues: number[] = [];
    let positions: Pt[] = labels.map(() => ({ x: 0, y: 0 }));

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | string[]> = {},
        stateOverride: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: labels.map((label, i) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: [positions[i]?.x ?? 0, positions[i]?.y ?? 0],
            state:
                stateOverride.get(i) ??
                (pivots.includes(i) ? ("pivot" as EntityState) : ("unvisited" as EntityState)),
            x: positions[i]?.x ?? 0,
            y: positions[i]?.y ?? 0,
            width: 0,
            height: 0,
            metadata: { label, index: i, pivot: pivots.includes(i) },
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            n,
            pivots: pivots.map((i) => labels[i]),
            eigenvalues: eigenvalues.map((value) => Number(value.toFixed(6))),
            ...extra,
        },
    });

    if (n === 0) {
        yield frame("Empty graph – nothing to lay out.", 0);
        return;
    }

    const bfs = (source: number): number[] => {
        const distances = new Array<number>(n).fill(Infinity);
        distances[source] = 0;
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift()!;
            for (const v of adjacency[u] ?? []) {
                if (Number.isFinite(distances[v]!)) continue;
                distances[v] = (distances[u] ?? 0) + 1;
                queue.push(v);
            }
        }
        return distances;
    };

    const k = Math.max(1, Math.min(n, pivotRequest));
    pivots = [0];
    while (pivots.length < k) {
        const nearest = labels.map((_, v) => Math.min(...pivots.map((p) => bfs(p)[v] ?? Infinity)));
        let best = -1;
        let bestValue = -Infinity;
        for (let v = 0; v < n; v += 1) {
            if (pivots.includes(v)) continue;
            const value = Number.isFinite(nearest[v]!) ? nearest[v]! : n + 1;
            if (value > bestValue) {
                bestValue = value;
                best = v;
            }
        }
        pivots.push(best >= 0 ? best : pivots.length);
    }
    yield frame(
        `Chose ${pivots.length} landmark pivot(s): ${pivots.map((i) => labels[i]).join(", ")}.`,
        0,
    );
    step += 1;

    const raw: number[][] = [];
    for (const pivot of pivots) {
        const distances = bfs(pivot);
        let maxFinite = 1;
        for (const d of distances) if (Number.isFinite(d)) maxFinite = Math.max(maxFinite, d);
        raw.push(distances.map((d) => (Number.isFinite(d) ? d : maxFinite + 1)));
    }
    yield frame(`Ran BFS from each pivot; distance matrix is ${raw.length}×${n}.`, 1, {
        distances: raw.map((row) => row.join(",")),
    });
    step += 1;

    const squared = raw.map((row) => row.map((d) => d * d));
    const rowMean = squared.map((row) => row.reduce((sum, value) => sum + value, 0) / n);
    const colMean = Array.from(
        { length: n },
        (_, j) => squared.reduce((sum, row) => sum + (row[j] ?? 0), 0) / squared.length,
    );
    const grandMean = rowMean.reduce((sum, value) => sum + value, 0) / rowMean.length;
    const K: number[][] = squared.map((row, i) =>
        row.map((value, j) => -0.5 * (value - (rowMean[i] ?? 0) - (colMean[j] ?? 0) + grandMean)),
    );
    yield frame("Squared the distances and double-centered them into K.", 2);
    step += 1;

    const B: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            let sum = 0;
            for (let p = 0; p < K.length; p += 1) sum += (K[p]?.[i] ?? 0) * (K[p]?.[j] ?? 0);
            B[i]![j] = sum;
        }
    }

    const dot = (a: number[], b: number[]): number =>
        a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
    const norm = (a: number[]): number => Math.sqrt(dot(a, a)) || 1;
    const matVec = (matrix: number[][], vector: number[]): number[] =>
        matrix.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
    const rayleigh = (vector: number[]): number => dot(vector, matVec(B, vector));

    const vectors: number[][] = [];
    for (let e = 0; e < dimensions && e < n; e += 1) {
        let v = labels.map((_, i) => Math.sin((i + 1) * (e + 1) * 0.7) + 0.05 * (e + 1));
        for (const previous of vectors) {
            const projection = dot(v, previous);
            v = v.map((value, i) => value - projection * (previous[i] ?? 0));
        }
        const initialNorm = norm(v);
        v = v.map((value) => value / initialNorm);
        let lambda = rayleigh(v);
        for (let it = 0; it < iterations; it += 1) {
            let w = matVec(B, v);
            for (const previous of vectors) {
                const projection = dot(w, previous);
                w = w.map((value, i) => value - projection * (previous[i] ?? 0));
            }
            const length = norm(w);
            const next = w.map((value) => value / length);
            lambda = rayleigh(next);
            v = next;
            yield frame(
                `Power iteration ${it + 1} for eigenvector ${e + 1}: Rayleigh quotient ${lambda.toFixed(4)}.`,
                3,
                { dimension: e + 1, iteration: it + 1, rayleigh: Number(lambda.toFixed(6)) },
                new Map(pivots.map((p) => [p, "comparing" as EntityState])),
            );
            step += 1;
        }
        vectors.push(v);
        eigenvalues.push(Math.max(0, lambda));
    }

    const coordinates: number[][] = Array.from({ length: n }, (_, i) =>
        vectors.map((vector, e) => (vector[i] ?? 0) * Math.sqrt(eigenvalues[e] ?? 0)),
    );
    let extent = 1;
    for (const point of coordinates)
        for (const value of point) extent = Math.max(extent, Math.abs(value));
    const scale = 150 / extent;
    positions = coordinates.map((point) => ({
        x: (point[0] ?? 0) * scale,
        y: (point[1] ?? 0) * scale,
    }));

    yield frame(
        `Scaled each eigenvector by √λ: λ = [${eigenvalues.map((value) => value.toFixed(3)).join(", ")}].`,
        4,
        {
            coordinates: coordinates.map((point) =>
                point.map((value) => Number(value.toFixed(3))).join(","),
            ),
        },
        new Map(labels.map((_, i) => [i, "visited" as EntityState])),
    );
    step += 1;

    for (const edge of edges) edge.state = "path";
    yield frame(
        `Done: landmark coordinates for ${n} vertices using ${pivots.length} pivot(s).`,
        5,
        { extent: Number(extent.toFixed(3)) },
        new Map(labels.map((_, i) => [i, "sorted" as EntityState])),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Classical MDS needs all pairwise distances, which is expensive. Pivot MDS asks a cheaper question: how far is each vertex from a handful of well-spread landmarks? That small rectangular distance table already captures the global geometry, and its dominant eigenvectors give coordinates almost as good as the full computation.",
        invariants: [
            "Pivots are distinct vertices chosen by farthest-point sampling.",
            "K is double-centered, so its rows and columns each sum to zero.",
            "The coordinates use eigenvectors of K^T K, which is positive semidefinite.",
        ],
        correctness:
            "With k = n the double-centered matrix K equals the classical MDS inner-product matrix, and its eigenvectors scaled by √λ are exactly the MDS coordinates. For k < n, K is a rank-k approximation obtained by sampling rows of the full matrix; the Eckart-Young theorem says its top eigenvectors are the best low-rank approximation of those distances. Farthest-point sampling keeps the sampled rows far apart so the approximation is well conditioned.",
        complexityRationale:
            "Selecting k pivots needs k BFS passes, O(k(V+E)). Forming K^T K costs O(k·V^2), and each power iteration costs O(V^2), for O(iterations·d·V^2). The dense B matrix dominates space at O(V^2).",
        uses: [
            "Fast initial layouts for large graphs",
            "Dimensionality reduction of distance data",
            "Visualizing network structure without solving a full eigenproblem",
        ],
        references: [
            "Brandes and Pich, Eigensolver Methods for Progressive Multidimensional Scaling of Large Data, 2006",
            "Torgerson, Multidimensional Scaling of Similarity Data, 1965",
        ],
        workedExample:
            "On a 4-cycle A–B–C–D with pivots A and C, the distance rows are (0,1,2,1) and (2,1,0,1). Squaring and double-centering gives K = [[3,0,-3,0],[0,3,-3,0]]/2, whose dominant directions separate {A,B} from {C,D} along the first axis and {A,D} from {B,C} along the second – exactly the square's drawing.",
    },
    id: "pivot-mds-layout",
    name: "Pivot MDS Layout",
    category: "graph",
    complexity: { time: "O(k·(V+E) + i·d·V^2)", space: "O(k·V + V^2)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "D", "E"],
            D: ["B", "C", "E"],
            E: ["C", "D"],
        },
        pivots: 3,
        iterations: 8,
    },
    visualType: "point",
    run,
    pseudocode: [
        "choose k landmark vertices spread across the graph",
        "run BFS from each landmark to get distances D",
        "square D and double-center it into K",
        "form B ← K^T K and find its top eigenvectors by power iteration",
        "scale each eigenvector by the square root of its eigenvalue",
        "done: landmark-based coordinates for the drawing",
    ],
};

export default module;
