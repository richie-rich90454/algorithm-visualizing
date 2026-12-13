/**
 * disparity-filter.ts – Disparity Filter (Multiscale Backbone)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The disparity filter keeps the statistically surprising edges of a weighted
 * network instead of a global threshold. For a vertex i of degree k with
 * strength s and an incident edge of weight w, the fraction p = w / s is
 * compared with a null model that scatters the strength uniformly over the k
 * edges. The probability of observing a fraction at least p is
 * α = (1 − p)^(k−1). An edge is kept when α is below a significance level at
 * either endpoint, so strong edges survive at every scale while weak edges in
 * dense regions are pruned.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) after normalization
 *   Space: O(V + E) for strengths, degrees, and weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex whose strength is being computed is YELLOW (comparing).
 *   - The inspected edge is BLUE (active).
 *   - Kept edges turn GREEN (path); filtered edges fade to GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A leaf edge always has α = 0 and is always kept.
 *   - Lowering α0 keeps more edges; α0 = 1 keeps everything.
 *   - The filter is local: it never compares weights across the whole graph.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type WeightedNeighbors = Array<[string, number] | string>;
type Adjacency = Record<string, WeightedNeighbors>;
type Meta = Record<string, number | string | boolean | Array<number | string>>;

interface DisparityInput {
    graph?: Adjacency;
    alpha0?: number;
}

const DEFAULT_GRAPH: Adjacency = {
    A: [
        ["B", 5],
        ["C", 1],
        ["D", 1],
    ],
    B: [
        ["A", 5],
        ["C", 1],
    ],
    C: [
        ["A", 1],
        ["B", 1],
        ["D", 3],
    ],
    D: [
        ["A", 1],
        ["C", 3],
    ],
};

const edgeKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function normalize(source: Adjacency): { labels: string[]; weights: Map<string, number> } {
    const labels = new Set<string>(Object.keys(source));
    const sums = new Map<string, { total: number; count: number }>();
    for (const [u, neighbors] of Object.entries(source)) {
        for (const entry of neighbors) {
            const v = Array.isArray(entry) ? entry[0] : entry;
            const w = Array.isArray(entry) ? Number(entry[1]) : 1;
            labels.add(v);
            if (u === v || !Number.isFinite(w) || w <= 0) continue;
            const key = edgeKey(u, v);
            const acc = sums.get(key) ?? { total: 0, count: 0 };
            acc.total += w;
            acc.count += 1;
            sums.set(key, acc);
        }
    }
    const weights = new Map([...sums].map(([key, acc]) => [key, acc.total / acc.count]));
    return { labels: [...labels].sort(), weights };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DisparityInput | null) ?? {};
    const { labels, weights } = normalize(task.graph ?? DEFAULT_GRAPH);
    const alpha0 = Math.min(1, Math.max(0, Number(task.alpha0 ?? 0.05)));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);

    const strength = new Map<string, number>(labels.map((label) => [label, 0]));
    const degree = new Map<string, number>(labels.map((label) => [label, 0]));
    for (const [key, w] of weights) {
        const [a, b] = key.split("|") as [string, string];
        strength.set(a, (strength.get(a) ?? 0) + w);
        strength.set(b, (strength.get(b) ?? 0) + w);
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
    }
    const sortedEdges = [...weights.keys()].sort();

    const alphaAt = (from: string, to: string): number => {
        const k = degree.get(from) ?? 0;
        if (k <= 1) return 0;
        const s = strength.get(from) ?? 0;
        const p = s > 0 ? (weights.get(edgeKey(from, to)) ?? 0) / s : 0;
        return Math.pow(1 - p, k - 1);
    };

    const kept = new Set<string>();
    const alphaOf = new Map<string, number>();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Meta,
        currentNode?: string,
        activeEdge?: string,
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (node.label === currentNode) state = "comparing";
            else if (strength.has(node.label)) state = "visited";
            return { ...node, state };
        });
        const edges: VisualEdge[] = sortedEdges.map((key) => {
            const [a, b] = key.split("|") as [string, string];
            let state: EntityState = "idle";
            if (key === activeEdge) state = "active";
            else if (kept.has(key)) state = "path";
            return {
                id: `edge-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: String(weights.get(key)),
                state,
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield snap("Read the weighted graph and the significance level α0.", 0, { alpha0 });

    for (const label of labels) {
        yield snap(
            `${label}: degree ${degree.get(label)}, strength ${strength.get(label)}.`,
            1,
            {
                vertex: label,
                degree: degree.get(label) ?? 0,
                strength: strength.get(label) ?? 0,
            },
            label,
        );
    }

    for (const key of sortedEdges) {
        const [a, b] = key.split("|") as [string, string];
        const fromA = alphaAt(a, b);
        yield snap(
            `Edge ${a}–${b}: from ${a}, α = ${fromA.toFixed(4)}.`,
            2,
            { edge: `${a}-${b}`, endpoint: a, alpha: fromA },
            a,
            key,
        );
        const fromB = alphaAt(b, a);
        yield snap(
            `Edge ${a}–${b}: from ${b}, α = ${fromB.toFixed(4)}.`,
            3,
            { edge: `${a}-${b}`, endpoint: b, alpha: fromB },
            b,
            key,
        );
        const best = Math.min(fromA, fromB);
        alphaOf.set(key, best);
        if (best < alpha0) kept.add(key);
        yield snap(
            best < alpha0
                ? `Keep ${a}–${b}: min α = ${best.toFixed(4)} < ${alpha0}.`
                : `Filter ${a}–${b}: min α = ${best.toFixed(4)} ≥ ${alpha0}.`,
            4,
            { edge: `${a}-${b}`, alpha: best, kept: best < alpha0 },
            undefined,
            key,
        );
    }

    const keptEdges = sortedEdges.filter((key) => kept.has(key));
    yield snap(`Backbone complete: ${keptEdges.length} of ${sortedEdges.length} edges kept.`, 5, {
        keptEdges,
        filteredEdges: sortedEdges.length - keptEdges.length,
        alpha0,
        alphas: sortedEdges.map((key) => Number((alphaOf.get(key) ?? 0).toFixed(6))),
    });
}

const module: AlgorithmModule = {
    id: "disparity-filter",
    name: "Disparity Filter",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, alpha0: 0.05 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the weighted undirected graph and the significance level α0",
        "compute each vertex strength s_i and degree k_i",
        "for each edge (i, j), let p = w_ij / s_i",
        "compute the null probability α_ij = (1 − p)^(k_i − 1)",
        "keep the edge when α_ij < α0 at either endpoint",
        "done: the kept edges form the multiscale backbone",
    ],
    education: {
        intuition:
            "A global weight threshold hides edges that are strong for a low-degree vertex but weak in absolute terms. The disparity filter instead asks, at each vertex, whether one edge carries more of that vertex's strength than chance would give. An edge that is surprising for even one endpoint is retained, so the backbone keeps both hubs and the strong links of sparsely connected vertices.",
        invariants: [
            "For every vertex, the fractions p over its incident edges sum to one.",
            "An edge with a single incident edge at an endpoint has α = 0 there.",
            "The kept set only grows as α0 increases.",
        ],
        correctness:
            "Under the null model the strength is spread uniformly over the k incident edges, so each edge's share is Dirichlet(1, ..., 1). The probability that a given edge's share is at least p is exactly (1 − p)^(k−1). An edge is significant when that tail probability is below α0; taking the minimum over the two endpoints keeps an edge that is significant from either side. This is the criterion of Serrano, Boguñá, and Vespignani.",
        complexityRationale:
            "Normalization touches each endpoint once, and the filter evaluates one closed-form expression per directed endpoint. Strengths, degrees, and weights are stored in hash maps, so both time and space are linear in V + E.",
        uses: [
            "Extracting backbones from weighted social and biological networks",
            "Denoising dense similarity graphs before clustering",
            "Finding multiscale structure that a global threshold would erase",
        ],
        references: [
            "Serrano, Boguñá, and Vespignani, Extracting the multiscale backbone of complex weighted networks, PNAS 2009",
            "Barrat, Barthélemy, Pastor-Satorras, and Vespignani, The architecture of complex weighted networks, PNAS 2004",
        ],
        workedExample:
            "Vertex A has strength 7 over three edges of weights 5, 1, 1. The heavy edge has p = 5/7 ≈ 0.714 and α = (0.286)^2 ≈ 0.082; with α0 = 0.05 it is not significant from A alone. If its other endpoint has degree 1, that endpoint gives α = 0, so the edge is kept anyway. The two unit edges have α = (6/7)^2 ≈ 0.735 and are filtered unless an endpoint is surprising too.",
    },
};

export default module;
