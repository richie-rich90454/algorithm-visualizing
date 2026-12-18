/**
 * bootstrap-percolation.ts – Bootstrap Percolation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bootstrap percolation is a threshold activation process on a graph. Some
 * vertices start active; every inactive vertex becomes active once it has at
 * least r active neighbors, where r is the threshold. Activations are applied
 * in rounds, all vertices that qualify at the start of a round activate
 * together, and the process stops when a round changes nothing. The final set
 * is the closure of the seeds under the threshold rule.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * (V + E)), at most V rounds because each activates a vertex
 *   Space: O(V + E) for the graph, active set, and per-round counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Active vertices are GREEN (sorted); the newest ones are GOLD (active).
 *   - Inactive vertices are gray (unvisited).
 *   - Each round reports the neighbor counts that drive the decision.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The active set only grows.
 *   - With r = 1 the closure is exactly the union of the seed components.
 *   - With r larger than every degree only the seeds stay active.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C", "E"],
    C: ["B", "F"],
    D: ["A", "E", "G"],
    E: ["B", "D", "F", "H"],
    F: ["C", "E", "I"],
    G: ["D", "H"],
    H: ["E", "G", "I"],
    I: ["F", "H"],
};

const DEFAULT_SEEDS = ["B", "D", "E", "F", "H"];

/** Turn the input into a symmetric, sorted adjacency list. */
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            threshold?: number;
            seeds?: string[];
        } | null) ?? {};
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const rawThreshold = Math.floor(Number(task.threshold ?? 2));
    const threshold = Number.isFinite(rawThreshold) ? Math.max(1, rawThreshold) : 2;
    const rawSeeds = Array.isArray(task.seeds) ? task.seeds.map(String) : DEFAULT_SEEDS;
    const seeds = rawSeeds.filter((s) => labels.includes(s));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const active = new Set<string>(seeds);
    let round = 0;
    let step = 0;

    const paint = (fresh: Set<string>): void => {
        for (const n of nodes) {
            const label = n.label;
            n.state = (
                fresh.has(label) ? "active" : active.has(label) ? "sorted" : "unvisited"
            ) as EntityState;
        }
        for (const e of edges) e.state = "idle";
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            labels: labels.join(","),
            activeList: [...active].sort(),
            activeCount: active.size,
            threshold,
            round,
            ...meta,
        },
    });

    if (labels.length === 0) {
        yield snap("Empty graph – nothing can activate.", 0);
        return;
    }

    paint(new Set(active));
    yield snap(
        `Seeds [${[...active].sort().join(", ")}] start active with threshold ${threshold}.`,
        0,
    );

    for (;;) {
        const counts: Record<string, number> = {};
        for (const v of labels) {
            if (active.has(v)) continue;
            counts[v] = adjacency[v].filter((u) => active.has(u)).length;
        }
        const checkNode = byId.get(`node-${labels[0]}`);
        if (checkNode) checkNode.state = "comparing";
        yield snap("Count the active neighbors of every inactive vertex.", 1, { counts });

        const freshly = labels.filter((v) => !active.has(v) && (counts[v] ?? 0) >= threshold);
        for (const v of freshly) active.add(v);
        round += 1;
        paint(new Set(freshly));
        yield snap(
            freshly.length > 0
                ? `Round ${round}: activate [${freshly.join(", ")}] – each has at least ${threshold} active neighbor(s).`
                : `Round ${round}: no inactive vertex reaches the threshold.`,
            2,
            { newlyActive: freshly, counts },
        );

        yield snap(
            freshly.length > 0
                ? "The active set grew, so run another round."
                : "Nothing changed, so the process has stabilized.",
            3,
            { stable: freshly.length === 0 },
        );
        if (freshly.length === 0) break;
    }

    for (const n of nodes) n.state = "sorted";
    yield snap(
        `Done: ${active.size} node(s) active after ${round} round(s): [${[...active].sort().join(", ")}].`,
        4,
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "bootstrap-percolation",
    name: "Bootstrap Percolation",
    category: "graph",
    complexity: { time: "O(rounds * (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, threshold: 2, seeds: DEFAULT_SEEDS },
    visualType: "graph",
    run,
    pseudocode: [
        "mark the seed vertices active",
        "count the active neighbors of every inactive vertex",
        "activate each vertex whose count reaches the threshold",
        "stop when a round activates nothing",
        "done: report the final active set and the number of rounds",
    ],
    education: {
        intuition:
            "Think of a rumor that needs to hear from several friends before it is believed. A vertex flips from inactive to active only after enough of its neighbors are already active. Once flipped it stays active and can convince others, so activations cascade outward from the seeds until no vertex has enough active neighbors to flip.",
        invariants: [
            "The active set never shrinks; a vertex activates at most once.",
            "Every activation in a round is justified by the counts taken at the start of that round.",
            "When the process stops, every inactive vertex has fewer than r active neighbors.",
        ],
        correctness:
            "The update is monotone: counts are computed from the current active set and all qualifying vertices are added simultaneously, which can only increase future counts. Since there are finitely many vertices and each round either adds at least one or stops, the process terminates. At termination no inactive vertex meets the threshold, which is precisely the definition of the threshold closure of the seeds, so the returned set is the unique least fixed point containing the seeds.",
        complexityRationale:
            "A round scans every vertex and inspects its adjacency to count active neighbors, costing O(V + E). Each non-final round activates at least one vertex, so there are at most V rounds and the total is O(V * (V + E)) in the worst case, written here as O(rounds * (V + E)). Storage is the adjacency list plus the active set and count table, both O(V + E) and O(V).",
        uses: [
            "Modeling cascading failures in power grids and infrastructure",
            "Studying the spread of behavior under complex contagion",
            "Analyzing activation and bootstrap processes in social networks",
        ],
        references: [
            "Chalupa, Leath, and Reich, Bootstrap percolation on a Bethe lattice, Journal of Physics C (1979)",
            "Balogh, Bollobas, Duminil-Copin, and Morris, The sharp threshold for bootstrap percolation, Annals of Probability (2012)",
            "Adler, Bootstrap percolation, Physica A (1991)",
        ],
        workedExample:
            "On a 3x3 grid with threshold 2 and the plus-shaped seed set B, D, E, F, H active, each corner (A, C, G, I) already has two active neighbors and flips in round one, so the whole grid activates immediately.",
    },
};

export default module;
