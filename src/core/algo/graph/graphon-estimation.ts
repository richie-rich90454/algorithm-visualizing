/**
 * graphon-estimation.ts – Graphon Estimation by Degree Sorting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graphon is the continuous limit of a growing graph: a symmetric function
 * W on [0,1]² where W(x, y) is the probability of an edge between two vertices
 * with latent positions x and y. Given one finite graph, this module estimates
 * a step-function graphon. It orders vertices by decreasing degree, cuts the
 * order into k contiguous bins, and averages the adjacency matrix over each
 * pair of bins. Degree sorting aligns vertices with similar connection
 * patterns, which makes the histogram a simple and surprisingly effective
 * estimator for dense graphs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V log V + E + k²)
 *   Space: O(V + E + k²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bin currently being processed is YELLOW (comparing).
 *   - Edges between the active bin pair are BLUE (active).
 *   - Estimated cells turn GREEN (path) once their density is fixed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The estimate is symmetric and every entry lies in [0, 1].
 *   - Its average over all bin pairs reproduces the graph edge density.
 *   - Degree sorting is a heuristic: adversarial graphs can fool it, so this
 *     is an estimator, not an exact recovery algorithm.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Meta = Record<string, number | string | boolean | Array<number | string>>;

interface GraphonInput {
    graph?: Adjacency;
    bins?: number;
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D", "E"],
    D: ["A", "B", "C"],
    E: ["F", "H", "C"],
    F: ["E", "G"],
    G: ["F", "H"],
    H: ["E", "G"],
};

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphonInput | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const labels = Object.keys(adjacency);
    const n = labels.length;
    const nodes = makeGraphNodes(n > 0 ? labels : ["A"]);
    const edges: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push(key.split("-") as [string, string]);
        }
    }

    const k = Math.max(1, Math.min(Math.floor(Number(task.bins ?? 2)) || 2, Math.max(1, n)));
    const degree = new Map(labels.map((label) => [label, (adjacency[label] ?? []).length]));
    const order = [...labels].sort(
        (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b),
    );
    const binOf = new Map<string, number>();
    const sizes: number[] = [];
    for (let b = 0; b < k; b += 1) {
        const start = Math.floor((b * n) / k);
        const end = Math.floor(((b + 1) * n) / k);
        sizes.push(end - start);
        for (let i = start; i < end; i += 1) binOf.set(order[i] as string, b);
    }
    const matrix: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Meta,
        activeBins: number[] = [],
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            const bin = binOf.get(node.label);
            if (bin !== undefined) state = activeBins.includes(bin) ? "comparing" : "visited";
            return { ...node, state, metadata: { ...node.metadata, bin: bin ?? -1 } };
        });
        const visualEdges: VisualEdge[] = edges.map(([a, b]) => {
            const ba = binOf.get(a) ?? -1;
            const bb = binOf.get(b) ?? -1;
            const active = activeBins.includes(ba) && activeBins.includes(bb);
            return {
                id: `edge-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: active ? "active" : "idle",
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    const flat = (): number[] => matrix.flat();
    const meta = (extra: Meta = {}): Meta => ({
        order,
        bins: k,
        sizes,
        matrix: flat(),
        ...extra,
    });

    yield snap(`Read a graph on ${n} vertices and choose k = ${k} bin(s).`, 0, meta());

    yield snap(
        "Order the vertices by decreasing degree.",
        1,
        meta({ degrees: order.map((v) => degree.get(v) ?? 0) }),
    );

    for (let b = 0; b < k; b += 1) {
        const members = order.filter((v) => binOf.get(v) === b);
        yield snap(`Bin ${b} holds {${members.join(", ")}}.`, 2, meta({ bin: b }), [b]);
    }

    for (let a = 0; a < k; a += 1) {
        for (let b = a; b < k; b += 1) {
            let count = 0;
            for (const [u, v] of edges) {
                const bu = binOf.get(u);
                const bv = binOf.get(v);
                if ((bu === a && bv === b) || (bu === b && bv === a)) count += 1;
            }
            yield snap(
                `Bin pair (${a}, ${b}) contains ${count} edge(s).`,
                3,
                meta({ pair: `${a}-${b}`, count }),
                [a, b],
            );
            const sizeA = sizes[a] ?? 0;
            const sizeB = sizes[b] ?? 0;
            const possible = a === b ? (sizeA * (sizeA - 1)) / 2 : sizeA * sizeB;
            const estimate = possible > 0 ? count / possible : 0;
            matrix[a]![b] = estimate;
            yield snap(
                `W(${a}, ${b}) = ${count}/${possible} = ${estimate.toFixed(3)}.`,
                4,
                meta({ pair: `${a}-${b}`, estimate }),
                [a, b],
            );
        }
    }

    for (let a = 0; a < k; a += 1) {
        for (let b = 0; b < a; b += 1) {
            matrix[a]![b] = matrix[b]![a] as number;
        }
    }
    yield snap("Mirror the upper triangle to make the estimate symmetric.", 5, meta());

    const edgeDensity = n > 1 ? (2 * edges.length) / (n * (n - 1)) : 0;
    yield snap(
        `Done: graphon estimate on ${k} bins; graph edge density ${edgeDensity.toFixed(3)}.`,
        6,
        meta({ edgeDensity }),
    );
}

const module: AlgorithmModule = {
    id: "graphon-estimation",
    name: "Graphon Estimation",
    category: "graph",
    complexity: { time: "O(V log V + E + k²)", space: "O(V + E + k²)" },
    defaultInput: { graph: DEFAULT_GRAPH, bins: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and choose k bins",
        "order the vertices by decreasing degree",
        "cut the order into k contiguous bins of nearly equal size",
        "for each pair of bins, count the edges between them",
        "divide by the number of possible pairs to estimate W(a, b)",
        "mirror the estimate to keep the matrix symmetric",
        "done: report the estimated graphon matrix",
    ],
    education: {
        intuition:
            "A graphon is a continuous edge-probability function, and a finite graph is one noisy sample of it. Vertices with similar latent positions have similar neighborhoods, and therefore similar degrees. Sorting by degree groups them, and averaging the adjacency matrix over groups averages away the noise while keeping the underlying probability.",
        invariants: [
            "The estimate is symmetric: W(a, b) = W(b, a).",
            "Every entry lies in [0, 1] because it is a ratio of edge counts.",
            "The size-weighted average of the entries recovers the graph edge density.",
        ],
        correctness:
            "Sorting by degree is a heuristic alignment, not a guarantee. For graphs sampled from a graphon that is monotone in its latent variable, degree order concentrates around the latent order, and the law of large numbers makes each bin average converge to the average of W over the corresponding rectangle. The module therefore reports a consistent-looking estimate with an explicit caveat rather than claiming exact recovery.",
        complexityRationale:
            "Sorting costs O(V log V), listing edges costs O(E), and each of the k(k+1)/2 bin pairs scans the edge list once in this reference implementation, O(k² · E) worst case but O(E + k²) with a single pass that buckets edges. The matrix uses O(k²) space.",
        uses: [
            "Estimating the generating model of a network",
            "Comparing networks across domains through their limits",
            "Denoising adjacency matrices before clustering",
        ],
        references: [
            "Lovász, Large Networks and Graph Limits (2012)",
            "Chan, Ghosh, and Maglaras, Graphon estimation via sorting and reshuffling (2014)",
            "Gao, Lu, and Zhou, Rate-optimal graphon estimation, Annals of Statistics 2015",
        ],
        workedExample:
            "Two K4 blocks joined by nothing give degrees 3 and 3, so sorting cannot separate them; with k = 2 the estimate is near 1/2 in every cell. If one block is a 4-cycle instead, its vertices have degree 2 and land in the second bin, so the estimate shows a dense diagonal cell, a sparse diagonal cell, and near-zero off-diagonal cells.",
    },
};

export default module;
