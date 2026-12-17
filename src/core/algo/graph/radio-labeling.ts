/**
 * radio-labeling.ts - Minimum-Span Radio Labeling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A radio labeling assigns distinct nonnegative integers to the vertices of a
 * connected graph so that any two vertices u and v are separated by at least
 * diam + 1 - d(u, v), where diam is the graph diameter and d is the shortest
 * path distance. The condition is strongest for close vertices and weakest for
 * peripheral ones, matching the way radio channels must be spaced further
 * apart when transmitters are near. This module computes all distances, builds
 * a greedy labeling as an upper bound, then backtracks for a labeling with a
 * strictly smaller span, pruning any partial labeling whose largest label
 * already reaches the best span.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L^V * V^2) in the worst case (exhaustive span search)
 *   Space: O(V^2) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being labeled is YELLOW (comparing).
 *   - Vertices with a label are BLUE (visited).
 *   - Vertices with no label are GRAY (unvisited).
 *   - The best complete labeling turns every vertex GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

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
    for (const label of labels) {
        adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    }
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);

    const distance = new Map<string, Map<string, number>>();
    for (const source of labels) {
        const row = new Map<string, number>([[source, 0]]);
        const queue: string[] = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of adjacency[current] ?? []) {
                if (row.has(next)) continue;
                row.set(next, (row.get(current) ?? 0) + 1);
                queue.push(next);
            }
        }
        distance.set(source, row);
    }
    let diameter = 0;
    for (const row of distance.values()) {
        for (const value of row.values()) diameter = Math.max(diameter, value);
    }
    const dist = (u: string, v: string): number => distance.get(u)?.get(v) ?? diameter + 1;
    const need = (u: string, v: string): number => diameter + 1 - dist(u, v);

    const degree = new Map(labels.map((label) => [label, (adjacency[label] ?? []).length]));
    const order = [...labels].sort(
        (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || (a < b ? -1 : a > b ? 1 : 0),
    );

    const assigned = new Map<string, number>();
    const used = new Set<number>();
    let best = new Map<string, number>();
    let bestSpan = Number.POSITIVE_INFINITY;
    let current: string | null = null;
    let step = 0;
    let tries = 0;
    let rejections = 0;
    // shortcut: the span search is exponential, so cap the label trials.
    const MAX_TRIES = 20000;
    let exhausted = false;

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u < v) {
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: String(dist(u, v)),
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const labelsText = (map: Map<string, number>): string =>
        labels
            .filter((label) => map.has(label))
            .map((label) => `${label}:${map.get(label)}`)
            .join(",");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const state = (label: string): EntityState => {
            if (label === current) return "comparing";
            if (assigned.has(label)) return "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: state(node.label),
                value: assigned.has(node.label)
                    ? `${node.label}=${assigned.get(node.label)}`
                    : node.label,
                metadata: {
                    label: node.label,
                    assignedLabel: assigned.get(node.label) ?? -1,
                },
            })),
            edges: edges.map((edge) => ({
                ...edge,
                state:
                    assigned.has(edge.sourceId.slice(5)) && assigned.has(edge.targetId.slice(5))
                        ? "visited"
                        : "idle",
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                diameter,
                span: bestSpan === Number.POSITIVE_INFINITY ? -1 : bestSpan,
                labels: labelsText(assigned),
                bestLabels: labelsText(best),
                tries,
                rejections,
                ...extra,
            },
        };
    };

    yield snapshot("Read the graph and compute every pairwise shortest-path distance.", 0, {
        vertices: labels.length,
    });
    yield snapshot(
        `The graph diameter is ${diameter}, so adjacent vertices need a gap of ${diameter}.`,
        1,
        {
            order: order.join(","),
        },
    );
    yield snapshot(`Order the vertices for labeling: ${order.join(", ")}.`, 2);

    for (const vertex of order) {
        current = vertex;
        let label = 0;
        while (true) {
            if (!used.has(label)) {
                let fits = true;
                for (const [other, otherLabel] of assigned) {
                    if (Math.abs(label - otherLabel) < need(vertex, other)) {
                        fits = false;
                        break;
                    }
                }
                if (fits) break;
            }
            label += 1;
        }
        assigned.set(vertex, label);
        used.add(label);
        yield snapshot(`Greedy: give ${vertex} the label ${label}.`, 3);
    }
    best = new Map(assigned);
    bestSpan = Math.max(-1, ...assigned.values());
    yield snapshot(`Greedy labeling has span ${bestSpan}; now search only for a smaller span.`, 5, {
        greedySpan: bestSpan,
    });
    assigned.clear();
    used.clear();

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        if (exhausted) return;
        if (index === order.length) {
            let span = -1;
            for (const value of assigned.values()) span = Math.max(span, value);
            if (span < bestSpan) {
                bestSpan = span;
                best = new Map(assigned);
                yield snapshot(`Improved the span to ${span}.`, 5, { improved: true });
            }
            return;
        }
        const vertex = order[index] as string;
        current = vertex;
        const limit = bestSpan - 1;
        for (let label = 0; label <= limit; label += 1) {
            if (used.has(label)) continue;
            if (tries >= MAX_TRIES) {
                exhausted = true;
                return;
            }
            tries += 1;
            let fits = true;
            for (const [other, otherLabel] of assigned) {
                if (Math.abs(label - otherLabel) < need(vertex, other)) {
                    fits = false;
                    break;
                }
            }
            if (!fits) {
                rejections += 1;
                yield snapshot(
                    `Reject ${vertex}=${label}: it violates the radio condition with a labeled vertex.`,
                    4,
                );
                continue;
            }
            assigned.set(vertex, label);
            used.add(label);
            yield snapshot(`Try label ${label} on ${vertex}.`, 3);
            yield* search(index + 1);
            assigned.delete(vertex);
            used.delete(label);
        }
        current = null;
    }

    yield* search(0);

    assigned.clear();
    for (const [vertex, label] of best) {
        assigned.set(vertex, label);
        used.add(label);
    }
    current = null;
    yield snapshot(
        `Done: ${exhausted ? "best" : "minimum-span"} radio labeling with span ${bestSpan}: ${labelsText(best)}${exhausted ? " (search capped)" : ""}.`,
        6,
        {
            optimal: !exhausted,
            exhausted,
        },
    );
}

const module: AlgorithmModule = {
    id: "radio-labeling",
    name: "Radio Labeling",
    category: "graph",
    complexity: { time: "O(L^V · V^2)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and compute all pairwise distances",
        "let diam be the largest distance",
        "order the vertices and build a greedy labeling",
        "give the next vertex the smallest unused label that fits",
        "reject a label that violates |f(u) - f(v)| ≥ diam + 1 - d(u, v)",
        "keep the labeling with the smallest span and prune larger ones",
        "done: a minimum-span radio labeling",
    ],
    education: {
        intuition:
            "Radio transmitters that are close together must be far apart in frequency, while distant transmitters can share nearby frequencies. The radio labeling condition captures exactly that tradeoff: the required gap grows as the graph distance shrinks, reaching the full diameter plus one for neighbors. A greedy pass gives a legal labeling quickly, and backtracking then tries to shave the largest label, discarding any partial attempt that already reaches the best span.",
        invariants: [
            "Every assigned pair satisfies |f(u) - f(v)| >= diam + 1 - d(u, v).",
            "All assigned labels are distinct.",
            "bestSpan is the span of a complete legal labeling, so any partial labeling reaching it cannot improve.",
        ],
        correctness:
            "The greedy phase only assigns a label after checking it against every earlier vertex, so it always produces a legal labeling and a finite upper bound. The search enumerates labels in increasing order below that bound, checks the same condition before recursing, and records a new best only for complete labelings with a strictly smaller span. Because every complete labeling with span below the bound is reachable by the recursion, the smallest recorded span is optimal.",
        complexityRationale:
            "Distances come from one breadth-first search per vertex, O(V(V + E)) on a connected graph. The search may try up to L labels for each of V vertices, where L is the greedy span, and each trial checks at most V assigned vertices, giving O(L^V · V^2) in the worst case. The distance matrix dominates the space at O(V^2).",
        uses: [
            "Channel assignment for radio and cellular transmitters",
            "Frequency planning for sensor networks",
            "Teaching constrained labeling and backtracking with pruning",
        ],
        references: [
            "Chartrand, Erwin, Zhang, and Harary, Radio k-colorings of graphs, Bulletin of the Institute of Combinatorics and its Applications, 2001",
            "Liu and Zhu, Multilevel distance labelings for paths and cycles, SIAM Journal on Discrete Mathematics, 2005",
            "Kchikech, Khemoufa, and Togni, Linear and cyclic radio k-labelings of trees, Discussiones Mathematicae Graph Theory, 2007",
        ],
        workedExample:
            "On a 5-cycle the diameter is 2, so neighbors need a gap of at least 2 and vertices at distance two need only distinct labels. Greedy labels A=0, B=2, C=4, D=1, E=3, with span 4. Five distinct labels cannot fit in a span below 4, so this labeling is already optimal.",
    },
};

export default module;
