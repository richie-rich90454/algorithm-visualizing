/**
 * isorank-network-alignment.ts – IsoRank Network Alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * IsoRank aligns two graphs by treating alignment as a diffusion process. A
 * similarity matrix R holds one score per pair of vertices. In each round a
 * pair inherits the scores of all pairs of its neighbors, the score is divided
 * by the two degrees, and the result is blended with a seed matrix that
 * rewards structural similarity such as equal degree. After a fixed number of
 * rounds the highest scores are turned into a one-to-one matching greedily.
 *
 * The fixed-point equation behind the iteration is R = α · A R Bᵀ + (1 − α) · S,
 * with the degree normalization applied between the two terms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · (n_A · n_B · (d_A + d_B))) for sparse graphs
 *   Space: O(n_A · n_B) for the similarity matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of graph A are prefixed A: and vertices of graph B are B:.
 *   - The currently best-scoring pair is YELLOW (comparing).
 *   - Matched vertices are GREEN (sorted); the rest are IDLE (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - R stays nonnegative and is renormalized to sum to one after each round.
 *   - When A and B are identical, R remains symmetric.
 *   - The extracted matching uses every row and column at most once.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_A: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D"],
    D: ["B", "C", "E"],
    E: ["D"],
};

const DEFAULT_B: Record<string, string[]> = {
    P: ["Q", "R"],
    Q: ["P", "S"],
    R: ["P", "S"],
    S: ["Q", "R", "T"],
    T: ["S"],
};

type Matrix = number[][];

function normalize(matrix: Matrix): Matrix {
    let total = 0;
    for (const row of matrix) for (const value of row) total += value;
    if (total <= 0) return matrix;
    return matrix.map((row) => row.map((value) => value / total));
}

function degrees(adjacency: Record<string, string[]>, vertices: string[]): number[] {
    return vertices.map((vertex) => {
        const neighborsOf = new Set<string>(adjacency[vertex] ?? []);
        for (const [source, targets] of Object.entries(adjacency)) {
            if (targets.map(String).includes(vertex)) neighborsOf.add(source);
        }
        return neighborsOf.size;
    });
}

function neighbors(
    adjacency: Record<string, string[]>,
    vertices: string[],
    vertex: string,
): number[] {
    const index = new Map(vertices.map((label, i) => [label, i] as const));
    const around = new Set<string>(adjacency[vertex] ?? []);
    for (const [source, targets] of Object.entries(adjacency)) {
        if (targets.map(String).includes(vertex)) around.add(source);
    }
    return [...around]
        .map((target) => index.get(target))
        .filter((value): value is number => value !== undefined);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graphA?: Record<string, string[]>;
            graphB?: Record<string, string[]>;
            alpha?: number;
            iterations?: number;
        } | null) ?? {};
    const graphA = task.graphA ?? DEFAULT_A;
    const graphB = task.graphB ?? DEFAULT_B;
    const alpha = Math.min(1, Math.max(0, task.alpha ?? 0.5));
    const iterations = Math.min(100, Math.max(1, Math.floor(task.iterations ?? 5)));

    const verticesA = [
        ...new Set([...Object.keys(graphA), ...Object.values(graphA).flat()]),
    ].sort();
    const verticesB = [
        ...new Set([...Object.keys(graphB), ...Object.values(graphB).flat()]),
    ].sort();
    const labelsA = verticesA.map((vertex) => `A:${vertex}`);
    const labelsB = verticesB.map((vertex) => `B:${vertex}`);

    const combined: Record<string, string[]> = {};
    for (const label of [...labelsA, ...labelsB]) combined[label] = [];
    const addCombined = (u: string, v: string): void => {
        const from = combined[u];
        const to = combined[v];
        if (u === v || !from || !to) return;
        if (!from.includes(v)) from.push(v);
        if (!to.includes(u)) to.push(u);
    };
    for (const [source, targets] of Object.entries(graphA)) {
        for (const target of targets) addCombined(`A:${source}`, `A:${target}`);
    }
    for (const [source, targets] of Object.entries(graphB)) {
        for (const target of targets) addCombined(`B:${source}`, `B:${target}`);
    }
    const nodes = makeGraphNodes([...labelsA, ...labelsB]);
    const edges = makeGraphEdges(combined);
    for (const edge of edges) edge.directed = false;

    const degreeA = degrees(graphA, verticesA);
    const degreeB = degrees(graphB, verticesB);
    const neighborA = verticesA.map((vertex) => neighbors(graphA, verticesA, vertex));
    const neighborB = verticesB.map((vertex) => neighbors(graphB, verticesB, vertex));

    let step = 0;
    const matchedA = new Set<number>();
    const matchedB = new Set<number>();
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        best: [number, number] | null = null,
    ): VisualFrame => {
        for (const node of nodes) {
            const isA = node.label.startsWith("A:");
            const raw = node.label.slice(2);
            const list = isA ? verticesA : verticesB;
            const index = list.indexOf(raw);
            if (isA && matchedA.has(index)) node.state = "sorted";
            else if (!isA && matchedB.has(index)) node.state = "sorted";
            else if (best && ((isA && index === best[0]) || (!isA && index === best[1])))
                node.state = "comparing";
            else node.state = "unvisited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const rows = verticesA.length;
    const cols = verticesB.length;
    yield snap("Build the adjacency structure of both graphs.", 0, {
        rows,
        cols,
        verticesA: [...verticesA],
        verticesB: [...verticesB],
    });
    step += 1;

    let seed: Matrix = Array.from({ length: rows }, (_row, i) =>
        Array.from({ length: cols }, (_col, j) => (degreeA[i] === degreeB[j] ? 1 : 0)),
    );
    if (seed.every((row) => row.every((value) => value === 0))) {
        seed = Array.from({ length: rows }, () => new Array<number>(cols).fill(1));
    }
    seed = normalize(seed);
    let R: Matrix = seed.map((row) => [...row]);
    yield snap("Seed the similarity matrix with degree agreement.", 1, {
        matrix: R.flat(),
        rows,
        cols,
    });
    step += 1;

    for (let round = 1; round <= iterations; round += 1) {
        yield snap(`Round ${round} of ${iterations}.`, 2, {
            iteration: round - 1,
            matrix: R.flat(),
            rows,
            cols,
        });
        step += 1;

        const spread: Matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                let total = 0;
                for (const left of neighborA[i]) {
                    for (const right of neighborB[j]) total += R[left][right];
                }
                spread[i][j] = total;
            }
        }
        yield snap("Spread scores across neighboring pairs: R' = A R Bᵀ.", 3, {
            matrix: spread.flat(),
            rows,
            cols,
        });
        step += 1;

        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                const scale = degreeA[i] * degreeB[j];
                if (scale > 0) spread[i][j] /= scale;
            }
        }
        const normalized = normalize(spread);
        yield snap("Divide by the endpoint degrees and renormalize.", 4, {
            matrix: normalized.flat(),
            rows,
            cols,
        });
        step += 1;

        R = normalized.map((row, i) =>
            row.map((value, j) => alpha * value + (1 - alpha) * seed[i][j]),
        );
        R = normalize(R);
        yield snap("Blend with the seed to keep structural anchors.", 5, {
            matrix: R.flat(),
            rows,
            cols,
            iteration: round,
        });
        step += 1;
    }

    const candidates: Array<[number, number, number]> = [];
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) candidates.push([R[i][j], i, j]);
    }
    candidates.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
    const matching: Array<[number, number]> = [];
    let score = 0;
    for (const [value, i, j] of candidates) {
        if (matchedA.has(i) || matchedB.has(j)) continue;
        matchedA.add(i);
        matchedB.add(j);
        matching.push([i, j]);
        score += value;
    }
    yield snap("Turn the highest scores into a one-to-one matching.", 6, {
        matching: matching.map(([i, j]) => [labelsA[i], labelsB[j]]),
        score,
    });
    step += 1;

    yield snap(
        `Done: ${matching.length} aligned pair(s) with total score ${score.toFixed(4)}.`,
        7,
        {
            matching: matching.map(([i, j]) => [labelsA[i], labelsB[j]]),
            score,
            matrix: R.flat(),
            rows,
            cols,
        },
        matching[0] ?? null,
    );
}

const module: AlgorithmModule = {
    id: "isorank-network-alignment",
    name: "IsoRank Network Alignment",
    category: "graph",
    complexity: { time: "O(k · n_A · n_B · d)", space: "O(n_A · n_B)" },
    defaultInput: {
        graphA: DEFAULT_A,
        graphB: DEFAULT_B,
        alpha: 0.5,
        iterations: 5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the adjacency matrices A and B",
        "seed R with degree similarity",
        "repeat for a fixed number of rounds:",
        "spread each score to neighboring pairs: R' = A R Bᵀ",
        "normalize by the degrees of the two endpoints",
        "blend with the seed: R ← α R' + (1 − α) seed",
        "extract a matching greedily from the highest scores",
        "done: aligned pairs and similarity scores",
    ],
    education: {
        intuition:
            "Two graphs are similar if their vertices play similar roles. IsoRank lets that idea diffuse: a pair of vertices scores highly when their neighbors can be paired highly. This is PageRank on the product graph of the two networks, and the seed keeps vertices with compatible local structure from drifting apart.",
        invariants: [
            "R is nonnegative and sums to one after every normalization.",
            "If A equals B, the update preserves symmetry, so R[i][j] = R[j][i] throughout.",
            "The extracted matching never reuses a vertex of either graph.",
        ],
        correctness:
            "The iteration computes successive approximations to the principal eigenvector of a nonnegative matrix built from the two adjacency matrices and the seed. Because the matrix is normalized and the seed is fixed, the iteration converges to the IsoRank fixed point for α < 1. Any matching extracted from the final scores is valid by construction: candidates are considered in decreasing score order and a vertex is accepted only once. The exact scores depend on the fixed number of rounds, which makes the output deterministic.",
        complexityRationale:
            "Each round touches every pair of vertices once and, for a pair (i, j), sums over d_A(i) · d_B(j) neighbor pairs, giving O(n_A n_B (d_A + d_B)) for sparse graphs. There are k rounds. Storing the score matrix and the two adjacency structures costs O(n_A n_B + E_A + E_B) space.",
        uses: [
            "Aligning protein–protein interaction networks across species",
            "Matching social or communication networks under different labels",
            "Finding correspondences between knowledge graphs with compatible structure",
        ],
        references: [
            "Singh, Xu, and Berger, 'Global Alignment of Multiple Protein Interaction Networks with Application to Functional Orthology Detection', PNAS (2008)",
            "Zaslavskiy, Bach, and Vert, 'A Path Following Algorithm for the Graph Matching Problem', IEEE TPAMI (2009)",
            "Conte, Foggia, Sansone, and Vento, 'Thirty Years of Graph Matching in Pattern Recognition', IJPRAI (2004)",
        ],
        workedExample:
            "Align a path A–B–C with a path P–Q–R. Equal degrees seed the diagonal-like pairs. After one round, A pairs best with P and C with R because their single neighbors match, while B pairs with Q because it is the only degree-2 vertex. The greedy matching then recovers A–P, B–Q, C–R.",
    },
};

export default module;
