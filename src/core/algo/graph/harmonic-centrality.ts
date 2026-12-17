/**
 * harmonic-centrality.ts – Harmonic Centrality
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Harmonic centrality scores a vertex by the sum of reciprocal distances to
 * every other vertex. A close neighbor contributes 1, a vertex two hops away
 * contributes 1/2, and so on. Unlike closeness centrality it needs no special
 * case for disconnected graphs: an unreachable vertex simply contributes
 * zero because its distance is treated as infinite, so the score stays finite
 * and comparable across components.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E)) using one breadth-first search per source
 *   Space: O(V + E) for the graph, queue, distances, and scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current source vertex is YELLOW (comparing).
 *   - Vertices reached by its BFS are BLUE (visited); tree edges are BLUE.
 *   - The final ranking paints every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A vertex adjacent to all others scores exactly its degree.
 *   - Adding an edge can only increase every score, never decrease one.
 *   - On a connected graph the ranking usually agrees with closeness, but
 *     the two diverge when distances are very uneven.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C"],
    E: ["F"],
    F: ["E"],
};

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

/** Breadth-first search returning distances and the parent of each vertex. */
function bfs(
    adjacency: Record<string, string[]>,
    source: string,
): {
    distance: Map<string, number>;
    parent: Map<string, string>;
} {
    const distance = new Map<string, number>([[source, 0]]);
    const parent = new Map<string, string>();
    const queue: string[] = [source];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        for (const v of adjacency[u]) {
            if (distance.has(v)) continue;
            distance.set(v, (distance.get(u) as number) + 1);
            parent.set(v, u);
            queue.push(v);
        }
    }
    return { distance, parent };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const scores = new Map<string, number>(labels.map((label) => [label, 0]));
    let step = 0;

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
        meta: { labels: labels.join(","), scores: labels.map((l) => scores.get(l) ?? 0), ...meta },
    });

    const paint = (
        source: string,
        distance: Map<string, number>,
        parent: Map<string, string>,
    ): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
        for (const [v, d] of distance) {
            const node = byId.get(`node-${v}`);
            if (node) node.state = d === 0 ? "comparing" : "visited";
        }
        for (const [v, u] of parent) {
            const edge = edges.find(
                (e) =>
                    (e.sourceId === `node-${u}` && e.targetId === `node-${v}`) ||
                    (e.sourceId === `node-${v}` && e.targetId === `node-${u}`),
            );
            if (edge) edge.state = "active";
        }
    };

    if (labels.length === 0) {
        yield snap("Empty graph – every harmonic score is zero.", 0);
        return;
    }

    yield snap("Start with every harmonic score at zero.", 0, { source: "", round: 0 });

    for (const source of labels) {
        const { distance, parent } = bfs(adjacency, source);
        paint(source, distance, parent);
        yield snap(
            `Breadth-first search from ${source} reaches ${distance.size - 1} other node(s).`,
            1,
            { source, reached: distance.size - 1 },
        );

        for (const [v, d] of distance) {
            if (d === 0) continue;
            scores.set(v, (scores.get(v) as number) + 1 / d);
        }
        yield snap(`Add 1 / d(${source}, v) to every reached vertex v; scores update.`, 2, {
            source,
        });

        const unreachable = labels.length - distance.size;
        yield snap(`${unreachable} unreachable pair(s) from ${source} contribute zero.`, 3, {
            source,
            unreachable,
        });
    }

    const ranking = [...labels].sort(
        (a, b) => (scores.get(b) as number) - (scores.get(a) as number) || a.localeCompare(b),
    );
    for (const n of nodes) n.state = "sorted";
    for (const e of edges) e.state = "idle";
    yield snap(`Done: harmonic ranking ${ranking.join(" > ")}.`, 4, {
        ranking: ranking.join(","),
        top: ranking[0] ?? "",
    });
}

const module: AlgorithmModule = {
    id: "harmonic-centrality",
    name: "Harmonic Centrality",
    category: "graph",
    complexity: { time: "O(V * (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "set every harmonic score to zero",
        "for each source vertex s, run a BFS to get distances d(s, v)",
        "for every reachable target v other than s, add 1 / d(s, v) to score[v]",
        "unreachable pairs contribute zero, so the score stays defined on disconnected graphs",
        "done: rank vertices by harmonic score",
    ],
    education: {
        intuition:
            "Centrality asks how well placed a vertex is. Closeness adds up distances, which punishes a vertex for one far-away group; harmonic centrality adds up reciprocal distances instead, so near neighbors dominate and far ones fade smoothly. The reciprocal also removes the infinity that closeness hits when the graph is disconnected.",
        invariants: [
            "Every score is nonnegative and only grows as sources are processed.",
            "A pair at distance d contributes exactly 1/d to each endpoint's score.",
            "Unreachable pairs contribute zero rather than making the score infinite.",
        ],
        correctness:
            "The breadth-first search from a source returns shortest-path distances because it explores in layers, so 1/d is the correct reciprocal shortest-path contribution. Summing those terms over every ordered source-target pair counts each unordered pair twice, once from each endpoint, which is exactly the symmetric definition of harmonic centrality. Vertices never reached are absent from the distance map and therefore add nothing.",
        complexityRationale:
            "One breadth-first search touches every vertex and edge of a component, costing O(V + E), and it is repeated for each of the V sources for O(V * (V + E)) time. Distances, parents, scores, and the queue each hold O(V) entries, and the adjacency list holds O(V + E), giving O(V + E) space.",
        uses: [
            "Ranking nodes in social and citation networks, including disconnected ones",
            "Comparing the influence of stations in transit networks",
            "A robust alternative to closeness when a network has isolated regions",
        ],
        references: [
            "Boldi and Vigna, Axioms for Centrality, Internet Mathematics (2014)",
            "Rochat, Closeness Centrality Extended to Unconnected Graphs: the Harmonic Centrality Index, ASNA (2009)",
            "Newman, Networks: An Introduction, Oxford University Press (2010)",
        ],
        workedExample:
            "Take a star with center A joined to four leaves. From A the distances are 1 to each leaf, so A scores 4. From a leaf the distance to A is 1 and to each other leaf is 2, so the leaf scores 1 + 3 * (1/2) = 2.5. The center ranks first, and every leaf ties.",
    },
};

export default module;
