/**
 * walk-regular-graph.ts - Walk-Regular Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is walk-regular when the number of closed walks of length k that
 * start and end at a vertex is the same for every vertex, for every k. These
 * counts are the diagonal entries of A^k, where A is the adjacency matrix.
 * For k = 1 the count is the degree and for k = 2 it is again the degree, so
 * the first interesting test is k = 3, which counts twice the number of
 * triangles through each vertex. Vertex-transitive and distance-regular
 * graphs are walk-regular, but many regular graphs are not.
 *
 * Because each diagonal sequence satisfies the characteristic recurrence of
 * order n, two vertices whose sequences agree for k = 0, 1, ..., n-1 agree
 * forever. Checking powers up to n-1 is therefore exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) for n-1 matrix products of n x n matrices
 *   Space: O(n^2) for the two matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices matching the first vertex's count are PINK (highlight).
 *   - Vertices with a different count turn RED (error).
 *   - When all counts agree every vertex is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every walk-regular graph is regular, because k = 1 is the degree.
 *   - The property is invariant under vertex relabeling.
 *   - A regular graph that is not walk-regular must separate some pair of
 *     vertices at some length k <= n-1.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };

/** Symmetric, loop-free edge list with each edge once. */
function undirectedPairs(adjacency: Adjacency, vertices: string[]): Array<[string, string]> {
    const order = new Map(vertices.map((v, i) => [v, i]));
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !order.has(from) || !order.has(to)) continue;
            const a = order.get(from) as number;
            const b = order.get(to) as number;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(a < b ? [from, to] : [to, from]);
        }
    }
    return pairs;
}

function multiply(a: number[][], b: number[][]): number[][] {
    const n = a.length;
    const out: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let k = 0; k < n; k += 1) {
            const aik = a[i]?.[k] ?? 0;
            if (aik === 0) continue;
            for (let j = 0; j < n; j += 1) {
                out[i]![j] = (out[i]?.[j] ?? 0) + aik * (b[k]?.[j] ?? 0);
            }
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
    const labels = vertices.length > 0 ? vertices : ["A"];
    const nodes: VisualEntity[] = makeGraphNodes(labels);
    const pairs = undirectedPairs(adjacency, labels);
    const edges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adjacencyMatrixValue = adjacencyMatrix(pairs, index, n);
    let power: number[][] = adjacencyMatrixValue;

    const states: EntityState[] = labels.map(() => "idle");
    let step = 0;
    let mismatchedPowers = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node, i) => ({ ...node, state: states[i] ?? "idle" })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { vertices: n, mismatchedPowers, ...meta },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Adjacency matrix built for ${n} vertices. Count closed walks of each length and compare vertices.`,
        0,
        { power: 0, diagonal: labels.map(() => 1) },
    );

    for (let k = 1; k <= n - 1; k += 1) {
        yield snap(`Consider closed walks of length k = ${k}.`, 1, { power: k });

        if (k > 1) power = multiply(power, adjacencyMatrixValue);

        const diagonal = labels.map((_, i) => power[i]?.[i] ?? 0);
        const first = diagonal[0] ?? 0;
        for (let i = 0; i < n; i += 1) {
            states[i] = diagonal[i] === first ? "highlight" : "error";
        }
        yield snap(
            `Diagonal of A^${k}: [${diagonal.join(", ")}].`,
            2,
            { power: k, diagonal },
        );

        const equal = diagonal.every((value) => value === first);
        if (equal) {
            for (let i = 0; i < n; i += 1) states[i] = "sorted";
            yield snap(`Every vertex has ${first} closed walk(s) of length ${k}.`, 4, {
                power: k,
                diagonal,
                equal: true,
            });
        } else {
            mismatchedPowers += 1;
            yield snap(
                `Counts differ at length ${k}; the graph is not walk-regular.`,
                3,
                { power: k, diagonal, equal: false },
            );
        }
    }

    for (let i = 0; i < n; i += 1) states[i] = mismatchedPowers === 0 ? "sorted" : "error";
    yield snap(
        mismatchedPowers === 0
            ? `All closed-walk counts agree for k = 1..${Math.max(0, n - 1)}; the graph is walk-regular.`
            : `${mismatchedPowers} length(s) separated the vertices; the graph is not walk-regular.`,
        5,
        { walkRegular: mismatchedPowers === 0 },
    );
}

function adjacencyMatrix(
    pairs: Array<[string, string]>,
    index: Map<string, number>,
    n: number,
): number[][] {
    const matrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [a, b] of pairs) {
        const i = index.get(a) as number;
        const j = index.get(b) as number;
        matrix[i]![j] = 1;
        matrix[j]![i] = 1;
    }
    return matrix;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Stand on a vertex and count how many closed walks of length k return to you. A highly symmetric graph gives every vertex the same count, but a regular graph can still have vertices sitting in different local structures, which shows up as different counts at some length. Checking the diagonal of A^k for k = 1, ..., n-1 tests all lengths that matter.",
        invariants: [
            "The diagonal entry (A^k)_{vv} is exactly the number of closed walks of length k at v.",
            "Every vertex has the same count at k = 1, namely its degree, in a walk-regular graph.",
            "Agreement for n consecutive lengths forces agreement for every length by the characteristic recurrence.",
        ],
        correctness:
            "If the graph is walk-regular, the diagonal of every power is constant, so the test never records a mismatch. Conversely, suppose the diagonals agree for k = 0 through n-1. Each vertex's diagonal sequence obeys the same linear recurrence given by the characteristic polynomial of A, which has order n. Two sequences that agree on n consecutive terms therefore agree forever, so every pair of vertices has identical closed-walk counts at every length. The test is exact.",
        complexityRationale:
            "For each of the n-1 lengths the code multiplies n x n matrices, which costs O(n^3), giving O(n^4) time in total. Only the current matrix and a few vectors are stored, so the space is O(n^2) plus the O(n + m) graph itself.",
        uses: [
            "Detecting hidden asymmetry in chemical and interconnection graphs",
            "A cheap necessary test before expensive automorphism or distance-regularity checks",
            "Studying isospectral but non-isomorphic graph families",
        ],
        references: [
            "Godsil and Royle, Algebraic Graph Theory, 2001",
            "Biggs, Algebraic Graph Theory, 1974",
            "Harary and Palmer, Graphical Enumeration, 1973",
        ],
        workedExample:
            "A path on four vertices has degrees 1, 2, 2, 1, so length 1 already separates the endpoints from the middle vertices. A 5-cycle is vertex-transitive, so every diagonal is identical at every length and it is walk-regular. A regular graph whose vertices lie in different numbers of triangles fails at length 3.",
    },
    id: "walk-regular-graph",
    name: "Walk-Regular Graph Recognition",
    category: "graph",
    complexity: { time: "O(n^4)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "build the adjacency matrix A of the undirected graph",
        "for k <- 1 to n-1",
        "  compute the diagonal entries dv <- (Ak)vv for every vertex v",
        "  if the entries differ, record that k is not walk-regular",
        "  otherwise record that k passes",
        "report walk-regular if and only if every k passed",
    ],
};

export default module;
