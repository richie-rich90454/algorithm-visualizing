/**
 * metric-dimension-exact.ts – Metric Dimension (Resolving Set)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A resolving set S is a vertex set whose distance vectors distinguish every
 * pair of vertices: for any u ≠ v some s in S has dist(s, u) ≠ dist(s, v).
 * The metric dimension is the size of the smallest resolving set. This module
 * computes all-pairs BFS distances and then searches subsets by increasing
 * size, testing each candidate until one resolves the graph. It is exact but
 * exponential, which is expected: the problem is NP-hard.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V · V^2) worst case
 *   Space: O(V^2) for the distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Candidate vertices are ORANGE (comparing).
 *   - The first resolving set is painted GREEN (path) in the final frame.
 *   - meta tracks the size being tested and whether it resolved.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A path needs one landmark (an endpoint).
 *   - A cycle needs two.
 *   - The complete graph K_n needs n−1.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const MAX_VERTICES = 16;

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* choose(
    items: string[],
    k: number,
    start = 0,
    prefix: string[] = [],
): Generator<string[]> {
    if (prefix.length === k) {
        yield [...prefix];
        return;
    }
    for (let i = start; i < items.length; i++) {
        prefix.push(items[i]);
        yield* choose(items, k, i + 1, prefix);
        prefix.pop();
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – the metric dimension is 0.", 0, { dimension: 0 });
        return;
    }

    const distances = new Map<string, Map<string, number>>();
    for (const source of labels) {
        const d = new Map<string, number>([[source, 0]]);
        const queue = [source];
        for (let qi = 0; qi < queue.length; qi++) {
            const v = queue[qi];
            for (const u of adjacency[v]) {
                if (!d.has(u)) {
                    d.set(u, (d.get(v) as number) + 1);
                    queue.push(u);
                }
            }
        }
        distances.set(source, d);
    }

    yield snap("Compute BFS distances from every vertex to every other.", 0, {
        vertices: labels.length,
    });
    step += 1;

    if (labels.length > MAX_VERTICES) {
        yield snap(
            `Input has ${labels.length} vertices; the exact subset search is capped at ${MAX_VERTICES}, so the metric dimension is undecided.`,
            5,
            { dimension: "undecided", capped: true },
        );
        return;
    }

    const resolves = (set: string[]): boolean => {
        for (let i = 0; i < labels.length; i++) {
            for (let j = i + 1; j < labels.length; j++) {
                let distinguished = false;
                for (const s of set) {
                    const d = distances.get(s) as Map<string, number>;
                    if (d.get(labels[i]) !== d.get(labels[j])) {
                        distinguished = true;
                        break;
                    }
                }
                if (!distinguished) return false;
            }
        }
        return true;
    };

    let best: string[] | null = null;
    let checked = 0;
    search: for (let k = 0; k <= labels.length; k++) {
        const candidates = [...choose(labels, k)];
        yield snap(`Trying resolving sets of size ${k}.`, 1, { size: k, checked });
        step += 1;
        yield snap(`Enumerating ${candidates.length} candidate set(s) of size ${k}.`, 2, {
            size: k,
            candidates: candidates.length,
            checked,
        });
        step += 1;
        for (const candidate of candidates) {
            checked += 1;
            const ok = resolves(candidate);
            if (checked <= 120) {
                for (const node of nodes) node.state = "unvisited";
                for (const edge of edges) edge.state = "idle";
                for (const v of candidate) {
                    const node = byId.get(`node-${v}`);
                    if (node) node.state = "comparing";
                }
                yield snap(
                    `Test size ${k}: {${candidate.join(", ")}} ${ok ? "resolves" : "does not resolve"} the graph.`,
                    3,
                    { size: k, resolved: ok, checked },
                );
                step += 1;
            }
            if (ok) {
                best = candidate;
                break search;
            }
        }
    }

    const resolving = best ?? labels;
    for (const node of nodes) node.state = "unvisited";
    for (const v of resolving) {
        const node = byId.get(`node-${v}`);
        if (node) node.state = "path";
    }
    yield snap(`Smallest resolving set found has size ${resolving.length}.`, 4, {
        size: resolving.length,
        checked,
    });
    step += 1;
    yield snap(
        `Metric dimension ${resolving.length}: resolving set {${resolving.join(", ")}}.`,
        5,
        { dimension: resolving.length, resolvingSet: resolving.join(","), checked },
    );
}

const module: AlgorithmModule = {
    id: "metric-dimension-exact",
    name: "Metric Dimension",
    category: "graph",
    complexity: { time: "O(2^V · V^2)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "compute all-pairs shortest-path distances by BFS",
        "for size k = 1, 2, …:",
        "  enumerate every k-vertex candidate set",
        "  check that distance vectors to the set distinguish all pairs",
        "  stop at the first set that resolves the graph",
        "done: the metric dimension and a minimum resolving set",
    ],
    education: {
        intuition:
            "A resolving set is a small set of landmarks. Every vertex is identified by its tuple of distances to the landmarks, much like a GPS fix from a few beacons. Two vertices are confused exactly when every landmark is equally far from both, so a set works when no such pair exists.",
        invariants: [
            "Distance vectors are unique for all vertices once the set resolves.",
            "Every candidate of a smaller size has already failed before size k is tried.",
            "Adding a vertex to a resolving set keeps it resolving.",
        ],
        correctness:
            "The search enumerates candidates in nondecreasing size. A candidate is accepted only after checking every vertex pair, so an accepted set truly resolves the graph. Because all smaller sizes were exhausted without success, the first accepted size is the minimum, which is the definition of metric dimension.",
        complexityRationale:
            "There are 2^V vertex subsets in the worst case. Testing one candidate compares O(V^2) pairs against at most V landmarks, so the total is O(2^V · V^2). Storing every BFS distance table needs O(V^2) space.",
        uses: [
            "Placing sensors that localize faults in networks",
            "Canonical labeling and graph isomorphism heuristics",
            "Navigation and landmark selection in road networks",
        ],
        references: [
            "Slater, Leaves of trees (1975)",
            "Harary and Melter, On the metric dimension of a graph (1976)",
            "Chartrand, Eroh, Johnson, and Oellermann, Resolvability in graphs and the metric dimension of a graph (2000)",
        ],
        workedExample:
            "On a 5-cycle, one landmark leaves two vertices equidistant from it, so size 1 fails. Two suitably chosen landmarks give every vertex a distinct distance pair, so the metric dimension is 2.",
    },
};

export default module;
