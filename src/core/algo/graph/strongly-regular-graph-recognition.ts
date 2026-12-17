/**
 * strongly-regular-graph-recognition.ts - Strongly Regular Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is strongly regular with parameters (n, k, λ, μ) when it has n
 * vertices, every vertex has degree k, every pair of adjacent vertices has
 * exactly λ common neighbors, and every pair of non-adjacent vertices has
 * exactly μ common neighbors. Recognizing the property is a matter of checking
 * those three counts, but the parameters are tightly constrained: the adjacency
 * matrix satisfies A² = kI + λA + μ(J - I - A), so its nontrivial eigenvalues
 * are the roots of x² + (μ - λ)x + (μ - k) = 0 with multiplicities fixed by the
 * trace.
 *
 * The algorithm computes the degrees, verifies each pair's common-neighbor
 * count, derives the eigenvalues and multiplicities, and reports whether a
 * consistent parameter set exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) to count common neighbors for every pair
 *   Space: O(V^2) for the adjacency sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being examined is YELLOW (comparing).
 *   - Common neighbors of the current pair are BLUE (active).
 *   - On acceptance every vertex is GREEN (sorted); on rejection RED (error).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

function readEdges(raw: unknown): Array<[string, string]> {
    const task = (raw as { edges?: unknown } | null) ?? {};
    if (!Array.isArray(task.edges)) return DEFAULT_EDGES;
    const edges: Array<[string, string]> = [];
    for (const item of task.edges) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            edges.push([item[0], item[1]]);
        }
    }
    return edges.length > 0 ? edges : DEFAULT_EDGES;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const pairs = readEdges(input);
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adjacency = labels.map(() => new Set<number>());
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        if (i === j) continue;
        adjacency[i]?.add(j);
        adjacency[j]?.add(i);
    }
    const degree = adjacency.map((neighbors) => neighbors.size);

    const displayAdjacency: Record<string, string[]> = {};
    for (const label of labels) displayAdjacency[label] = [];
    for (let i = 0; i < n; i += 1) {
        for (const j of [...(adjacency[i] ?? [])].sort((a, b) => a - b)) {
            if (i < j) displayAdjacency[labels[i]!]?.push(labels[j]!);
        }
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(displayAdjacency);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | string[]> = {},
        nodeStates: EntityState = "unvisited",
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node, i) => ({
            ...node,
            label: `${labels[i]}:${degree[i] ?? 0}`,
            state: states.get(labels[i] ?? "") ?? nodeStates,
        })),
        edges: edges.map((edge) => ({ ...edge, state: edgeStates.get(edge.id) ?? "idle" })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            labels: [...labels],
            degree: [...degree],
            ...extra,
        },
    });

    const setup = snapshot(
        new Map(),
        new Map(),
        "Strongly regular graphs have uniform degree and uniform common-neighbor counts.",
        0,
    );
    yield setup;
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const states = new Map<string, EntityState>([[labels[i] ?? "", "comparing"]]);
        const frame = snapshot(
            states,
            new Map(),
            `Vertex ${labels[i]} has degree ${degree[i]}.`,
            0,
        );
        yield frame;
        step += 1;
    }

    const k = degree[0] ?? 0;
    const regular = degree.every((d) => d === k);
    const regularity = snapshot(
        new Map(),
        new Map(),
        regular
            ? `All ${n} vertices have degree ${k}, so k = ${k}.`
            : `Degrees differ (${degree.join(", ")}), so the graph cannot be strongly regular.`,
        1,
        { k, regular },
        regular ? "visited" : "error",
    );
    yield regularity;
    step += 1;

    const adjacentPairs: Array<[number, number]> = [];
    const nonAdjacentPairs: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (adjacency[i]?.has(j)) adjacentPairs.push([i, j]);
            else nonAdjacentPairs.push([i, j]);
        }
    }

    const commonNeighbors = (i: number, j: number): number[] =>
        [...(adjacency[i] ?? [])].filter((w) => adjacency[j]?.has(w)).sort((a, b) => a - b);

    let lambda = -1;
    let mu = -1;
    let lambdaConsistent = true;
    let muConsistent = true;

    if (adjacentPairs.length === 0) {
        const frame = snapshot(
            new Map(),
            new Map(),
            "No adjacent pairs, so λ is unconstrained.",
            2,
            { lambda },
        );
        yield frame;
        step += 1;
    }
    for (let position = 0; position < adjacentPairs.length; position += 1) {
        const [i, j] = adjacentPairs[position]!;
        const common = commonNeighbors(i, j);
        if (position === 0) lambda = common.length;
        if (common.length !== lambda) lambdaConsistent = false;
        const states = new Map<string, EntityState>([
            [labels[i] ?? "", "comparing"],
            [labels[j] ?? "", "comparing"],
        ]);
        for (const w of common) states.set(labels[w] ?? "", "active");
        const edgeStates = new Map<string, EntityState>([
            [`edge-${labels[i]}-${labels[j]}`, "path"],
        ]);
        const frame = snapshot(
            states,
            edgeStates,
            `Adjacent ${labels[i]}–${labels[j]} share ${common.length} neighbor(s)${common.length > 0 ? ` (${common.map((w) => labels[w]).join(", ")})` : ""}${common.length === lambda ? "" : `, expected λ = ${lambda}`}.`,
            2,
            { lambda, pair: `${labels[i]}-${labels[j]}` },
        );
        yield frame;
        step += 1;
    }

    if (nonAdjacentPairs.length === 0) {
        const frame = snapshot(
            new Map(),
            new Map(),
            "No non-adjacent pairs, so μ is unconstrained.",
            3,
            { mu },
        );
        yield frame;
        step += 1;
    }
    for (let position = 0; position < nonAdjacentPairs.length; position += 1) {
        const [i, j] = nonAdjacentPairs[position]!;
        const common = commonNeighbors(i, j);
        if (position === 0) mu = common.length;
        if (common.length !== mu) muConsistent = false;
        const states = new Map<string, EntityState>([
            [labels[i] ?? "", "comparing"],
            [labels[j] ?? "", "comparing"],
        ]);
        for (const w of common) states.set(labels[w] ?? "", "active");
        const frame = snapshot(
            states,
            new Map(),
            `Non-adjacent ${labels[i]}–${labels[j]} share ${common.length} neighbor(s)${common.length > 0 ? ` (${common.map((w) => labels[w]).join(", ")})` : ""}${common.length === mu ? "" : `, expected μ = ${mu}`}.`,
            3,
            { mu, pair: `${labels[i]}-${labels[j]}` },
        );
        yield frame;
        step += 1;
    }

    const safeLambda = Math.max(0, lambda);
    const safeMu = Math.max(1, mu);
    const discriminant = (safeLambda - safeMu) ** 2 + 4 * (k - safeMu);
    const root = Math.sqrt(Math.max(0, discriminant));
    const r = (safeLambda - safeMu + root) / 2;
    const s = (safeLambda - safeMu - root) / 2;
    const eigenFrame = snapshot(
        new Map(),
        new Map(),
        `Nontrivial eigenvalues solve x² + (μ − λ)x + (μ − k) = 0: r = ${r.toFixed(3)}, s = ${s.toFixed(3)}.`,
        4,
        { eigenvalueR: r, eigenvalueS: s, discriminant },
    );
    yield eigenFrame;
    step += 1;

    const multiplicityR = r === s ? (n - 1) / 2 : (-k - s * (n - 1)) / (r - s);
    // Floating point can leave an integer just off, e.g. 2.0000000000000004.
    const roundedMultiplicityR = Math.round(multiplicityR);
    const multiplicityValid = Math.abs(multiplicityR - roundedMultiplicityR) < 1e-9;
    const multiplicityS = n - 1 - roundedMultiplicityR;
    const multiplicityFrame = snapshot(
        new Map(),
        new Map(),
        `Multiplicities: r appears ${multiplicityR.toFixed(3)} time(s), s appears ${multiplicityS.toFixed(3)} time(s).`,
        5,
        { multiplicityR, multiplicityS },
    );
    yield multiplicityFrame;
    step += 1;

    const accepted =
        regular &&
        lambdaConsistent &&
        muConsistent &&
        n >= 4 &&
        k > 0 &&
        k < n - 1 &&
        multiplicityValid &&
        roundedMultiplicityR >= 0 &&
        safeMu >= 1;
    const decision = snapshot(
        new Map(),
        new Map(),
        accepted
            ? "All counts agree and the multiplicities are nonnegative integers: the graph is strongly regular."
            : "At least one count or multiplicity is inconsistent: the graph is not strongly regular.",
        6,
        { accepted },
        accepted ? "sorted" : "error",
    );
    yield decision;
    step += 1;

    const finalStates = new Map<string, EntityState>();
    for (const label of labels) finalStates.set(label, accepted ? "sorted" : "error");
    const finalFrame = snapshot(
        finalStates,
        new Map(),
        accepted
            ? `Strongly regular with (n, k, λ, μ) = (${n}, ${k}, ${safeLambda}, ${safeMu}).`
            : `Rejected: no consistent (n, k, λ, μ) parameter set was found.`,
        7,
        {
            n,
            k,
            lambda: safeLambda,
            mu: safeMu,
            accepted,
            eigenvalues: [r, s],
            multiplicities: [roundedMultiplicityR, multiplicityS],
        },
    );
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "strongly-regular-graph-recognition",
    name: "Strongly Regular Graph Recognition",
    category: "graph",
    complexity: { time: "O(V³)", space: "O(V²)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the degree of every vertex",
        "if the degrees differ, reject the graph",
        "for each adjacent pair count common neighbors and require λ",
        "for each non-adjacent pair count common neighbors and require μ",
        "solve x² + (μ − λ)x + (μ − k) = 0 for eigenvalues r and s",
        "multiplicities follow from n − 1 = m_r + m_s and −k = r·m_r + s·m_s",
        "accept when the parameters are consistent, otherwise reject",
        "report (n, k, λ, μ) and the nontrivial eigenvalues",
    ],
    education: {
        intuition:
            "A strongly regular graph is the most symmetric kind of graph that is neither a clique nor a disjoint union: every vertex looks the same, and every pair of vertices sees the same number of shared neighbors, with that number depending only on whether the pair is adjacent. This makes the graph's spectrum collapse to just three eigenvalues, so a handful of integers describes it completely.",
        invariants: [
            "Every vertex has the same degree k throughout the pair checks.",
            "All adjacent pairs share exactly λ neighbors and all non-adjacent pairs share exactly μ neighbors.",
            "The adjacency matrix satisfies A² = kI + λA + μ(J − I − A) exactly when the parameters hold.",
        ],
        correctness:
            "The parameter checks verify the defining conditions directly. The eigenvalue statement follows from the matrix identity: on the all-ones vector A acts as k, and on its orthogonal complement A² = (λ − μ)A + (k − μ)I, whose roots are r and s. The trace of A is zero, giving r·m_r + s·m_s = −k, and the total multiplicity is n − 1, so the two equations determine m_r and m_s uniquely. A graph passes exactly when the counts are consistent and these multiplicities are valid nonnegative integers.",
        complexityRationale:
            "There are O(V²) vertex pairs and each common-neighbor count intersects two neighbor sets of size at most V, giving O(V³) time. The adjacency sets and the per-pair bookkeeping use O(V²) space.",
        uses: [
            "Recognizing symmetric designs and association schemes",
            "Validating network models such as the Petersen or Shrikhande graph",
            "A first filter when testing a graph for distance-regularity",
        ],
        references: [
            "Brouwer, Cohen, and Neumaier, Distance-Regular Graphs, Chapter 1",
            "Biggs, Algebraic Graph Theory, Chapter 2",
        ],
        workedExample:
            "The 5-cycle has n = 5 and every degree is 2. Adjacent vertices share no neighbor, so λ = 0, and non-adjacent vertices share exactly one, so μ = 1. Then x² + (1 − 0)x + (1 − 2) = x² + x − 1 has roots 0.618 and −1.618, each with multiplicity 2, so C5 is srg(5, 2, 0, 1).",
    },
};

export default module;
