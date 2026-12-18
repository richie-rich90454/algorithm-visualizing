/**
 * graph-burning.ts – Graph Burning Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Burning is a fire-spreading process on a graph. At round 0 one source
 * vertex starts burning. In every later round the fire spreads to all
 * neighbors of burning vertices and one new source may be ignited. The
 * burning number b(G) is the minimum number of rounds needed to burn every
 * vertex. Equivalently, sources s_0, …, s_{k−1} chosen at times 0, …, k−1
 * must satisfy dist(s_t, v) ≤ k−1−t for every vertex v. This module computes
 * all-pairs distances and runs an exact branch-and-bound over source choices,
 * branching on the hardest still-uncovered vertex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the burning number times V
 *   Space: O(V^2) for distances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Burned vertices are GREEN (sorted) round by round.
 *   - The source ignited that round flashes RED (swapped).
 *   - Unburned vertices stay gray (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A path on n vertices has burning number ceil(sqrt(n)).
 *   - Adding edges can only decrease or keep the burning number.
 *   - The burning number is at most ceil(sqrt(n)) + 1 for connected graphs.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E"],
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels);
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
        yield snap("Empty graph – burning number 0.", 0, { burningNumber: 0 });
        return;
    }

    const n = labels.length;
    const dist = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let s = 0; s < n; s++) {
        const d = new Array<number>(n).fill(-1);
        d[s] = 0;
        const queue = [s];
        for (let qi = 0; qi < queue.length; qi++) {
            const v = queue[qi];
            for (const u of adjacency[labels[v]]) {
                const j = labels.indexOf(u);
                if (j >= 0 && d[j] === -1) {
                    d[j] = d[v] + 1;
                    queue.push(j);
                }
            }
        }
        for (let j = 0; j < n; j++) if (d[j] === -1) d[j] = Number.MAX_SAFE_INTEGER;
        dist[s] = d;
    }

    const findBurning = (): { k: number; sources: number[] } => {
        for (let k = 1; k <= n; k++) {
            const chosen: number[] = [];
            const cover = (): number[] => {
                const times = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
                for (let i = 0; i < chosen.length; i++) {
                    for (let v = 0; v < n; v++) {
                        times[v] = Math.min(times[v], i + dist[chosen[i]][v]);
                    }
                }
                return times;
            };
            const search = (t: number): boolean => {
                const times = cover();
                if (times.every((x) => x <= k - 1)) return true;
                if (t === k) return false;
                const radius = k - 1 - t;
                let target = -1;
                let candidates: number[] = [];
                for (let v = 0; v < n; v++) {
                    if (times[v] <= k - 1) continue;
                    const options: number[] = [];
                    for (let s = 0; s < n; s++) {
                        if (dist[s][v] <= radius && !chosen.includes(s)) options.push(s);
                    }
                    if (options.length === 0) return false;
                    if (target === -1 || options.length < candidates.length) {
                        target = v;
                        candidates = options;
                    }
                }
                if (target === -1) return true;
                for (const s of candidates) {
                    chosen.push(s);
                    if (search(t + 1)) return true;
                    chosen.pop();
                }
                return false;
            };
            if (search(0)) return { k, sources: [...chosen] };
        }
        return { k: n, sources: [] };
    };

    yield snap("Grow burning balls backward: source t covers radius k−1−t.", 0, {
        vertices: n,
    });
    step += 1;

    yield snap("Try k = 1, 2, ... until every vertex is covered within k - 1 rounds.", 1, {
        vertices: n,
    });
    step += 1;

    const MAX_VERTICES = 14;
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact burning search is capped at ${MAX_VERTICES}, so the burning number is undecided.`,
            0,
            { burningNumber: "undecided", capped: true },
        );
        return;
    }

    const { k, sources } = findBurning();

    yield snap(`Branching search settled on k = ${k} with ${sources.length} source(s).`, 3, {
        burningNumber: k,
        sources: sources.map((s) => labels[s]).join(","),
    });
    step += 1;

    const burnTime = (v: number): number => {
        let best = Number.POSITIVE_INFINITY;
        for (let i = 0; i < sources.length; i++) best = Math.min(best, i + dist[sources[i]][v]);
        return best;
    };

    for (let round = 0; round < k; round++) {
        for (let v = 0; v < n; v++) {
            const node = byId.get(`node-${labels[v]}`);
            if (!node) continue;
            if (burnTime(v) <= round) node.state = "sorted";
            else node.state = "unvisited";
        }
        if (round < sources.length) {
            const node = byId.get(`node-${labels[sources[round]]}`);
            if (node) node.state = "swapped";
        }
        yield snap(`Round ${round}: fire spreads and a new source may ignite.`, 2, {
            round,
            burningNumber: k,
            sources: sources.map((s) => labels[s]).join(","),
        });
        step += 1;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Burning number ${k} with sources ${sources.map((s) => labels[s]).join("→") || "none"}.`,
        4,
        { burningNumber: k, sources: sources.map((s) => labels[s]).join(","), rounds: k },
    );
}

const module: AlgorithmModule = {
    id: "graph-burning",
    name: "Graph Burning",
    category: "graph",
    complexity: { time: "O(V^2 · branching)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "compute all-pairs shortest-path distances",
        "for k = 1, 2, …:",
        "  choose a source for each time t from 0 to k−1",
        "  branch on the uncovered vertex with the fewest possible sources",
        "done: the smallest k that can cover every vertex",
    ],
    education: {
        intuition:
            "Picture the process backward. A fire that must be everywhere by round k−1 could have started at a source with radius k−1 at time 0, a smaller radius at time 1, and so on. So deciding whether k rounds suffice is a covering problem: can k balls with shrinking radii cover all vertices? Searching k upward gives the burning number.",
        invariants: [
            "A source ignited at time t can only burn vertices within distance k−1−t by the deadline.",
            "Every uncovered vertex must lie within the remaining radius of some future source.",
            "The fire never un-burns a vertex once its burn time is reached.",
        ],
        correctness:
            "The characterization dist(s_t, v) ≤ k−1−t for all v is exactly the statement that all vertices burn within k−1 rounds. The backtracking tries every feasible source for the hardest uncovered vertex, so it succeeds exactly when such a sequence exists. Iterating k from 1 upward therefore returns the minimum.",
        complexityRationale:
            "Distances cost O(V(V+E)). The search branches over source choices with pruning, exponential in the worst case but tiny when the burning number is small, as it is for most graphs. The distance matrix dominates space at O(V^2).",
        uses: [
            "Modeling rumor and wildfire spread with limited ignition points",
            "Measuring how fast information can cover a network",
            "Benchmarking heuristics for social-network influence seeding",
        ],
        references: [
            "Bonato, Janssen, and Roshanbin, Burning a graph as a model of social contagion (2014)",
            "Bonato, Kaminski, and Prałat, The burning number of paths (2015)",
            "Bessy, Bonato, Janssen, Rautenbach, and Roshanbin, Burning a graph is hard (2017)",
        ],
        workedExample:
            "On a path of six vertices, k = 2 fails: one source covers at most radius 1 and another radius 0, too few for six vertices. With k = 3, a source at the middle covers three vertices at radius 2, and two more sources cover the ends, so the burning number is 3.",
    },
};

export default module;
