/**
 * spectral-sparsifier.ts – Spectral Sparsification by Effective Resistance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A spectral sparsifier is a sparse weighted subgraph that preserves the
 * Laplacian quadratic form of the original graph, xᵀLx, within a factor of
 * 1 ± ε for every vector x. Spielman and Srivastava showed that sampling each
 * edge with probability proportional to its leverage score w_e R_e, where R_e
 * is the effective resistance, achieves this with O(n log n / ε²) samples.
 *
 * The effective resistance is the energy of the unit current that flows
 * between the edge's endpoints. It is read from the pseudoinverse of the
 * Laplacian: R_uv = L⁺[u][u] + L⁺[v][v] - 2 L⁺[u][v]. Grounding one vertex makes
 * the reduced Laplacian invertible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³) to invert the Laplacian plus O(samples · E) to draw them
 *   Space: O(V² + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edge labels show the current statistic: weight, resistance, probability,
 *     sample count, or rescaled weight.
 *   - Edges sampled at least once are GREEN (sorted); dropped edges stay idle.
 *   - The edge being processed is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge is kept in expectation with its original weight.
 *   - The sum of leverage scores equals V - 1 for a connected graph.
 *   - A fixed seed makes the sampling reproducible frame for frame.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function invert(matrix: number[][]): number[][] | null {
    const n = matrix.length;
    const augmented: number[][] = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let column = 0; column < n; column += 1) {
        let pivot = column;
        for (let row = column + 1; row < n; row += 1) {
            if (
                Math.abs(augmented[row]?.[column] ?? 0) > Math.abs(augmented[pivot]?.[column] ?? 0)
            ) {
                pivot = row;
            }
        }
        if (Math.abs(augmented[pivot]?.[column] ?? 0) < 1e-12) {
            return null;
        }
        const pivotRow = augmented[pivot];
        const columnRow = augmented[column];
        if (!pivotRow || !columnRow) {
            return null;
        }
        augmented[pivot] = columnRow;
        augmented[column] = pivotRow;
        const value = augmented[column]?.[column] ?? 1;
        const row = augmented[column];
        if (!row) {
            return null;
        }
        for (let j = 0; j < 2 * n; j += 1) {
            row[j] = (row[j] ?? 0) / value;
        }
        for (let other = 0; other < n; other += 1) {
            if (other === column) {
                continue;
            }
            const target = augmented[other];
            if (!target) {
                continue;
            }
            const factor = target[column] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = 0; j < 2 * n; j += 1) {
                target[j] = (target[j] ?? 0) - factor * (row[j] ?? 0);
            }
        }
    }
    return augmented.map((row) => row.slice(n));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            epsilon?: number;
            samples?: number;
            seed?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const rawEdges: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 1],
        ["C", "D", 1],
        ["D", "E", 1],
        ["E", "A", 1],
        ["A", "C", 2],
        ["B", "D", 2],
        ["C", "E", 2],
    ];
    const epsilon = task.epsilon ?? 0.5;
    const samples = Math.max(1, Math.floor(task.samples ?? 160));
    const seed = task.seed ?? 7;
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));

    const nodes = makeGraphNodes(vertices);
    const visuals: VisualEdge[] = rawEdges.map(([u, v], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const laplacian: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [u, v, w] of rawEdges) {
        const a = index.get(u);
        const b = index.get(v);
        if (a === undefined || b === undefined) continue;
        laplacian[a]![a] = (laplacian[a]![a] ?? 0) + w;
        laplacian[b]![b] = (laplacian[b]![b] ?? 0) + w;
        laplacian[a]![b] = (laplacian[a]![b] ?? 0) - w;
        laplacian[b]![a] = (laplacian[b]![a] ?? 0) - w;
    }

    const reduced = laplacian.slice(1).map((row) => row.slice(1));
    const inverse = invert(reduced);

    const resistance = rawEdges.map(([u, v]) => {
        if (!inverse) {
            return 0;
        }
        const a = index.get(u) ?? 0;
        const b = index.get(v) ?? 0;
        if (a === b) {
            return 0;
        }
        const aa = a === 0 ? 0 : (inverse[a - 1]?.[a - 1] ?? 0);
        const bb = b === 0 ? 0 : (inverse[b - 1]?.[b - 1] ?? 0);
        const ab = a === 0 || b === 0 ? 0 : (inverse[a - 1]?.[b - 1] ?? 0);
        return Math.max(0, aa + bb - 2 * ab);
    });

    const leverage = rawEdges.map(([, , w], i) => w * (resistance[i] ?? 0));
    const totalLeverage = leverage.reduce((sum, value) => sum + value, 0);
    const probability = leverage.map((value) => (totalLeverage > 0 ? value / totalLeverage : 0));

    let state = seed >>> 0;
    const random = (): number => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return state / 0x80000000;
    };

    const cumulative: number[] = [];
    let running = 0;
    for (const value of probability) {
        running += value;
        cumulative.push(running);
    }
    const counts = new Array<number>(rawEdges.length).fill(0);
    const draw = (): number => {
        const target = random() * (cumulative[cumulative.length - 1] ?? 1);
        for (let i = 0; i < cumulative.length; i += 1) {
            if (target <= (cumulative[i] ?? 0)) {
                return i;
            }
        }
        return Math.max(0, cumulative.length - 1);
    };

    let step = 0;
    const frame = (
        line: number,
        description: string,
        labels: string[],
        extra: Record<string, MetaValue> = {},
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        visuals.forEach((visual, i) => {
            visual.label = labels[i] ?? "";
            visual.state = (counts[i] ?? 0) > 0 ? "sorted" : "idle";
        });
        for (const [i, entityState] of states) {
            const visual = visuals[i];
            if (visual) {
                visual.state = entityState;
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visuals.map((visual) => ({ ...visual })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: n,
                edges: rawEdges.length,
                samples,
                epsilon,
                kept: counts.filter((count) => count > 0).length,
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Built the Laplacian of ${n} vertices and ${rawEdges.length} weighted edges.`,
        rawEdges.map(([, , w]) => String(w)),
    );

    const leverageText = resistance.map(
        (r, i) => `${(rawEdges[i]?.[2] ?? 0).toFixed(1)} R${r.toFixed(3)}`,
    );
    yield frame(
        1,
        `Effective resistance of every edge from the grounded Laplacian pseudoinverse.`,
        leverageText,
        { totalLeverage: Number(totalLeverage.toFixed(4)) },
        new Map(resistance.map((_, i) => [i, "comparing"] as [number, EntityState])),
    );

    yield frame(
        2,
        `Sampling probabilities are proportional to weight times resistance.`,
        probability.map((p) => `p=${p.toFixed(3)}`),
        { maxProbability: Number(Math.max(...probability).toFixed(4)) },
    );

    const batches = [Math.floor(samples / 3), Math.floor((2 * samples) / 3), samples];
    let drawn = 0;
    for (const target of batches) {
        while (drawn < target) {
            const chosen = draw();
            counts[chosen] = (counts[chosen] ?? 0) + 1;
            drawn += 1;
        }
        yield frame(
            3,
            `Drew ${drawn} of ${samples} samples; ${counts.filter((count) => count > 0).length} distinct edges chosen so far.`,
            counts.map((count, i) => `#${count} p=${(probability[i] ?? 0).toFixed(3)}`),
            { drawn },
        );
    }

    const sparsified = rawEdges.map(([, , w], i) => {
        const r = resistance[i] ?? 0;
        return r > 1e-12 ? ((counts[i] ?? 0) * totalLeverage) / (samples * r) : w;
    });

    yield frame(
        4,
        `Rescaled each sampled edge by its sampling probability to keep expectation.`,
        sparsified.map((w, i) => ((counts[i] ?? 0) > 0 ? `w'=${w.toFixed(2)}` : "dropped")),
        { kept: counts.filter((count) => count > 0).length },
        new Map(
            counts.map(
                (count, i) => [i, count > 0 ? "sorted" : "unvisited"] as [number, EntityState],
            ),
        ),
    );

    // Report the worst cut ratio as a built-in sanity check.
    let cutMin = Infinity;
    let cutMax = 0;
    for (let mask = 1; mask < 1 << (n - 1); mask += 1) {
        let originalCut = 0;
        let sparseCut = 0;
        for (let e = 0; e < rawEdges.length; e += 1) {
            const [u, v, w] = rawEdges[e] ?? ["", "", 0];
            const a = index.get(u) ?? 0;
            const b = index.get(v) ?? 0;
            const inA = a === 0 ? true : ((mask >> (a - 1)) & 1) === 1;
            const inB = b === 0 ? true : ((mask >> (b - 1)) & 1) === 1;
            if (inA !== inB) {
                originalCut += w;
                sparseCut += sparsified[e] ?? 0;
            }
        }
        if (originalCut > 0) {
            const ratio = sparseCut / originalCut;
            cutMin = Math.min(cutMin, ratio);
            cutMax = Math.max(cutMax, ratio);
        }
    }

    yield frame(
        5,
        `Done: all cuts fall between ${(Number.isFinite(cutMin) ? cutMin : 0).toFixed(3)} and ${cutMax.toFixed(3)} of the original weight.`,
        sparsified.map((w, i) => ((counts[i] ?? 0) > 0 ? `w'=${w.toFixed(2)}` : "dropped")),
        {
            cutMin: Number((Number.isFinite(cutMin) ? cutMin : 0).toFixed(4)),
            cutMax: Number(cutMax.toFixed(4)),
            sparsifiedWeights: sparsified.map((w) => w.toFixed(4)).join(","),
        },
        new Map(
            counts.map(
                (count, i) => [i, count > 0 ? "sorted" : "unvisited"] as [number, EntityState],
            ),
        ),
    );
}

const module: AlgorithmModule = {
    id: "spectral-sparsifier",
    name: "Spectral Sparsifier",
    category: "flow",
    complexity: { time: "O(V³ + samples · E)", space: "O(V² + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 1],
            ["C", "D", 1],
            ["D", "E", 1],
            ["E", "A", 1],
            ["A", "C", 2],
            ["B", "D", 2],
            ["C", "E", 2],
        ],
        epsilon: 0.5,
        samples: 160,
        seed: 7,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the weighted Laplacian of the graph",
        "compute each edge's effective resistance from the pseudoinverse",
        "set each sampling probability proportional to weight times resistance",
        "draw samples and count how often each edge is chosen",
        "rescale each sampled edge by its sampling probability",
        "done: the sparse graph preserves every cut within 1 ± epsilon",
    ],
    education: {
        intuition:
            "Effective resistance measures how strongly an edge ties together the two sides of its cut. An edge with high resistance is important for connectivity and should almost always be kept, while a redundant edge with low resistance can be dropped. Sampling proportional to weight times resistance preserves the whole Laplacian quadratic form, not just individual cuts.",
        invariants: [
            "The expected weight of every sampled edge equals its original weight.",
            "The leverage scores w_e R_e sum to V - 1 for a connected graph.",
            "Every cut of the sparsifier estimates the corresponding cut of the original.",
        ],
        correctness:
            "Writing each edge as a rank-one term w_e b_e b_eᵀ in the Laplacian, sampling with probability p_e = w_e R_e / (V - 1) and rescaling by 1/p_e keeps each term unbiased. A matrix Chernoff bound controls the deviation of the sum, so with enough samples every quadratic form lies between (1 - ε) and (1 + ε) times the original. Cut vectors are a special case, so all cuts are preserved.",
        complexityRationale:
            "Inverting the (V - 1) by (V - 1) grounded Laplacian by Gaussian elimination costs O(V³). Each of the q samples scans the cumulative probability array in O(E) with a simple search, and the cut audit scans O(2^V) subsets in this small teaching instance. The matrix and edge arrays use O(V² + E) space.",
        uses: [
            "Speeding up Laplacian solvers and graph partitioning",
            "Preserving cut structure in large network sketches",
            "Sparse preconditioners for numerical linear algebra",
        ],
        references: [
            "Spielman and Srivastava, Graph Sparsification by Effective Resistances, SIAM Journal on Computing 2011",
            "Spielman and Teng, Spectral Sparsification of Graphs, SIAM Journal on Computing 2011",
        ],
        workedExample:
            "On a five-vertex graph with unit and double-weight edges, a redundant edge of low effective resistance might have probability 0.01 and be dropped, while a bridge-like edge has probability near 1 and is always kept. After 160 samples with seed 7, every cut of the rescaled graph stays within a factor of 1.5 of the original.",
    },
};

export default module;
