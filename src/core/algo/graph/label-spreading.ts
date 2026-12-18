/**
 * label-spreading.ts – Graph Label Spreading
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Label spreading is semi-supervised learning on a graph (Zhou et al., 2004).
 * A few vertices are clamped to known classes and the rest start empty. Each
 * iteration mixes every vertex's class scores with those of its neighbors
 * through the normalized adjacency S = D^(-1/2) W D^(-1/2), then pulls the
 * seeded vertices back toward their known labels:
 *
 *   F <- alpha * S * F + (1 - alpha) * Y
 *
 * The iteration converges to F* = (1 - alpha)(I - alpha S)^(-1) Y, and the
 * final label of a vertex is the class with the largest score.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * E * C)
 *   Space: O(V * C + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Seeded vertices are GREEN (sorted) and keep their class.
 *   - The vertex with the largest change is YELLOW (comparing).
 *   - Unseeded vertices are ORANGE (visited) once they have a score.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Scores stay bounded because alpha < 1 and S has spectral radius 1.
 *   - The fixed point solves (I - alpha S) F = (1 - alpha) Y.
 *   - Increasing alpha spreads labels farther but slows convergence.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type LabelInput = {
    graph?: Record<string, string[]>;
    seeds?: Record<string, number>;
    classes?: number;
    alpha?: number;
    iterations?: number;
};

/**
 * The label spreading generator.
 *
 * @param input `{ graph, seeds, classes, alpha, iterations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LabelInput | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "E"],
        D: ["B", "F"],
        E: ["C", "F"],
        F: ["D", "E", "G"],
        G: ["F", "H"],
        H: ["G"],
    };
    const ids = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph)
                .flat()
                .map((entry) => String(entry)),
        ]),
    ].sort();
    const seeds = task.seeds ?? { A: 0, B: 0, G: 1, H: 1 };
    const classCount =
        task.classes ?? Math.max(2, ...Object.values(seeds).map((value) => value + 1));
    const alpha = Math.min(0.999, Math.max(0, task.alpha ?? 0.8));
    const iterations = Math.max(1, Math.min(500, Math.floor(Number(task.iterations ?? 20)) || 20));

    // Undirected, deduplicated adjacency.
    const neighbors = new Map<string, string[]>();
    for (const id of ids) neighbors.set(id, []);
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of ids) {
        for (const raw of [...(graph[u] ?? [])].sort()) {
            const v = String(raw);
            if (!neighbors.has(v) || u === v) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(key.split("|") as [string, string]);
            neighbors.get(u)?.push(v);
            neighbors.get(v)?.push(u);
        }
    }

    const index = new Map(ids.map((id, position) => [id, position]));
    const n = ids.length;
    const weights: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    for (const [u, v] of pairs) {
        const a = index.get(u) as number;
        const b = index.get(v) as number;
        weights[a][b] = 1;
        weights[b][a] = 1;
    }
    const degree = weights.map((row) => row.reduce((sum, value) => sum + value, 0));
    const normalized: number[][] = weights.map((row, a) =>
        row.map((value, b) =>
            value === 0 || degree[a] === 0 || degree[b] === 0
                ? 0
                : value / Math.sqrt((degree[a] as number) * (degree[b] as number)),
        ),
    );

    const y: number[][] = ids.map((id) => {
        const row = Array.from({ length: classCount }, () => 0);
        const seed = seeds[id];
        if (seed !== undefined && seed >= 0 && seed < classCount) row[seed] = 1;
        return row;
    });
    let f: number[][] = y.map((row) => row.slice());

    const nodes: VisualEntity[] = ids.map((id) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: seeds[id] === undefined ? "?" : `c${seeds[id]}`,
        value: id,
        state: seeds[id] === undefined ? "unvisited" : "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { seed: seeds[id] ?? -1 },
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const argmax = (row: number[]): number => {
        let best = 0;
        for (let c = 1; c < row.length; c += 1) {
            if ((row[c] as number) > (row[best] as number)) best = c;
        }
        return best;
    };
    const scoreSnapshot = (): Record<string, number[]> => {
        const out: Record<string, number[]> = {};
        ids.forEach((id, position) => {
            out[id] = (f[position] ?? []).map((value) => Number(value.toFixed(4)));
        });
        return out;
    };
    const labelSnapshot = (): Record<string, number> => {
        const out: Record<string, number> = {};
        ids.forEach((id, position) => {
            out[id] = argmax(f[position] ?? []);
        });
        return out;
    };

    let step = 0;
    const emit = (
        message: string,
        line: number,
        meta: VisualFrame["meta"],
        focus: string | null = null,
    ): VisualFrame => {
        for (const node of nodes) {
            if (node.id === `node-${focus}`) {
                node.state = "comparing";
            } else if (seeds[node.id.slice(5)] !== undefined) {
                node.state = "sorted";
            } else {
                const position = ids.indexOf(node.id.slice(5));
                const row = f[position] ?? [];
                node.state = row.some((value) => value > 1e-12) ? "visited" : "unvisited";
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield emit("Build the normalized adjacency S = D^(-1/2) W D^(-1/2).", 0, {
        vertices: n,
        edges: pairs.length,
        alpha,
    });

    for (const id of ids) {
        const node = nodeById.get(`node-${id}`);
        if (node && seeds[id] !== undefined) node.label = `c${seeds[id]}`;
    }
    yield emit("Clamp the seeded vertices in Y and start from F = Y.", 1, {
        seeds,
        classes: classCount,
        scores: scoreSnapshot(),
    });

    let maxDelta = 0;
    let used = 0;
    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        used = iteration;
        const next: number[][] = [];
        let delta = 0;
        let focus: string | null = null;
        for (let a = 0; a < n; a += 1) {
            const row: number[] = [];
            for (let c = 0; c < classCount; c += 1) {
                let mix = 0;
                for (let b = 0; b < n; b += 1) {
                    mix += (normalized[a]?.[b] ?? 0) * ((f[b]?.[c] ?? 0) as number);
                }
                const value = alpha * mix + (1 - alpha) * ((y[a]?.[c] ?? 0) as number);
                row.push(value);
                delta = Math.max(delta, Math.abs(value - ((f[a]?.[c] ?? 0) as number)));
            }
            next.push(row);
        }
        for (let a = 0; a < n; a += 1) {
            let rowDelta = 0;
            for (let c = 0; c < classCount; c += 1) {
                rowDelta = Math.max(
                    rowDelta,
                    Math.abs(((next[a]?.[c] ?? 0) as number) - ((f[a]?.[c] ?? 0) as number)),
                );
            }
            if (rowDelta === delta) focus = ids[a] ?? null;
        }
        f = next;
        maxDelta = delta;

        for (const node of nodes) {
            if (seeds[node.id.slice(5)] === undefined) {
                node.label = `c${argmax(f[ids.indexOf(node.id.slice(5))] ?? [])}`;
            }
        }
        yield emit(
            `Iteration ${iteration}: propagate scores through S.`,
            2,
            {
                iteration,
                scores: scoreSnapshot(),
                labels: labelSnapshot(),
            },
            focus,
        );
        yield emit(
            `Iteration ${iteration}: largest change ${delta.toExponential(3)}.`,
            3,
            {
                iteration,
                maxDelta: delta,
            },
            focus,
        );

        if (delta < 1e-9) break;
    }

    yield emit(`Stop after ${used} iteration(s); the change is small or the budget ended.`, 4, {
        iterations: used,
        maxDelta,
    });
    yield emit("Assign each vertex the class with the highest score.", 5, {
        labels: labelSnapshot(),
        scores: scoreSnapshot(),
        maxDelta,
    });
}

/** The label spreading module, registered with the engine. */
const module: AlgorithmModule = {
    id: "label-spreading",
    name: "Label Spreading",
    category: "graph",
    complexity: { time: "O(iterations * E * C)", space: "O(V * C + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "E"],
            D: ["B", "F"],
            E: ["C", "F"],
            F: ["D", "E", "G"],
            G: ["F", "H"],
            H: ["G"],
        },
        seeds: { A: 0, B: 0, G: 1, H: 1 },
        classes: 2,
        alpha: 0.8,
        iterations: 20,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the normalized adjacency S from the graph",
        "place seed labels in Y and initialize F = Y",
        "propagate: F = alpha * S * F + (1 - alpha) * Y",
        "measure the largest change in F",
        "repeat until the change is tiny or the iteration budget ends",
        "done: give each vertex the class with the highest score",
    ],
    education: {
        intuition:
            "Imagine heat diffusing through the graph while the seeded vertices are held at a fixed temperature. Unlabeled vertices warm up according to their neighbors, and the clamp keeps the known labels from washing away. After enough mixing every vertex carries a score for each class, and the strongest score wins.",
        invariants: [
            "The propagation matrix S is symmetric with row sums bounded by one.",
            "Scores remain bounded because alpha is strictly less than one.",
            "Seeded rows keep receiving their one-hot mass from Y every iteration.",
        ],
        correctness:
            "The iteration is a contraction in the Euclidean norm with factor alpha times the spectral radius of S, which is at most alpha < 1. Banach's fixed point theorem gives a unique limit F* satisfying F* = alpha S F* + (1 - alpha) Y, equivalently (I - alpha S) F* = (1 - alpha) Y. Since I - alpha S is positive definite for alpha < 1, the limit exists and the iteration converges to it from any start; the final labels are the row-wise argmax of that limit.",
        complexityRationale:
            "One iteration multiplies S, which has O(E) nonzeros, by an n-by-C score matrix, costing O(E * C), and the delta scan costs O(V * C). The score matrix and the sparse graph use O(V * C + E) space.",
        uses: [
            "Semi-supervised node classification in citation and social networks",
            "Propagating tags or categories from a few labeled examples",
            "Denoising labels on similarity graphs",
        ],
        references: [
            "Zhou, D., Bousquet, O., Lal, T. N., Weston, J., and Scholkopf, B. (2004). Learning with local and global consistency. Advances in Neural Information Processing Systems 16.",
            "Zhu, X. and Goldberg, A. B. (2009). Introduction to semi-supervised learning. Synthesis Lectures on Artificial Intelligence and Machine Learning 3, 1-130.",
        ],
        workedExample:
            "On a path A-B-C with A seeded class 0 and C seeded class 1, alpha = 0.8: after one iteration B receives 0.4 from A and 0.4 from C plus no seed term, so its scores are (0.4, 0.4). Further iterations sharpen the split until B leans toward the nearer seed through the graph structure.",
    },
};

export default module;
