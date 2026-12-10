/**
 * median-graph-recognition.ts – Median Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The median of three vertices u, v, w is a vertex that lies on a shortest
 * path between every pair at once. A connected graph is a median graph when
 * every triple has exactly one median. Trees, grids, and hypercubes qualify;
 * odd cycles and the 6-cycle do not.
 *
 * The test is direct. Breadth-first search gives all-pairs distances, and the
 * interval I(u, v) collects every vertex x with
 * d(u, x) + d(x, v) = d(u, v). Intersecting the three intervals and counting
 * the survivors decides the triple.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^4) – O(V^3) triples, each building three O(V) intervals
 *   Space: O(V^2) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three vertices of the current triple are YELLOW (comparing).
 *   - A unique median is GREEN (sorted).
 *   - A violating triple is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every tree is a median graph: the three pairwise paths meet in exactly
 *     one vertex.
 *   - Median graphs are bipartite and closed under taking induced subgraphs.
 *   - The median, when it exists, is unique and can be computed by mutual
 *     projection along shortest paths.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeGraphEdges } from "./graph-util";

type Adjacency = Record<string, string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "F"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "F"],
        F: ["E", "A"],
    };

    const neighbors = new Map<string, Set<string>>();
    for (const [from, targets] of Object.entries(raw)) {
        if (!neighbors.has(from)) {
            neighbors.set(from, new Set());
        }
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            neighbors.get(from)?.add(to);
            if (!neighbors.has(to)) {
                neighbors.set(to, new Set());
            }
            neighbors.get(to)?.add(from);
        }
    }
    const labels = [...neighbors.keys()].sort();
    const undirected: Adjacency = {};
    for (const label of labels) {
        undirected[label] = [...(neighbors.get(label) ?? [])].sort();
    }
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(undirected);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;

    const reset = (): void => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        for (const edge of edges) {
            edge.state = "idle";
        }
    };
    const setNode = (label: string, state: EntityState): void => {
        const node = byId.get(`node-${label}`);
        if (node) {
            node.state = state;
        }
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    reset();
    yield snap(`Read ${n} vertices and ${edges.length} undirected edges.`, 0);
    step += 1;

    const dist: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(Infinity));
    for (let s = 0; s < n; s += 1) {
        const source = labels[s] as string;
        dist[s]![s] = 0;
        const queue: string[] = [source];
        while (queue.length > 0) {
            const vertex = queue.shift() as string;
            const d = dist[s]![index.get(vertex) as number] as number;
            for (const next of neighbors.get(vertex) ?? []) {
                const j = index.get(next) as number;
                if (dist[s]![j] === Infinity) {
                    dist[s]![j] = d + 1;
                    queue.push(next);
                }
            }
        }
    }
    const connected = labels.every((_, i) => dist[0]![i] !== Infinity);
    yield snap(
        connected
            ? "All-pairs shortest-path distances computed by breadth-first search."
            : "The graph is disconnected, so it cannot be a median graph.",
        1,
        { connected },
    );
    step += 1;

    if (!connected) {
        yield snap("Done: disconnected graphs have no median for all triples.", 8, {
            medianGraph: false,
            violations: 0,
        });
        return;
    }

    let violations = 0;
    let triples = 0;
    let lastMedian = -1;

    for (let a = 0; a < n; a += 1) {
        for (let b = a + 1; b < n; b += 1) {
            for (let c = b + 1; c < n; c += 1) {
                triples += 1;
                reset();
                for (const v of [a, b, c]) {
                    setNode(labels[v] as string, "comparing");
                }
                for (const edge of edges) {
                    const s = index.get(String(byId.get(edge.sourceId)?.value));
                    const t = index.get(String(byId.get(edge.targetId)?.value));
                    const inside =
                        s !== undefined &&
                        t !== undefined &&
                        [a, b, c].includes(s) &&
                        [a, b, c].includes(t);
                    if (inside) {
                        edge.state = "comparing";
                    }
                }
                yield snap(`Triple (${labels[a]}, ${labels[b]}, ${labels[c]}).`, 2, {
                    triple: `${labels[a]},${labels[b]},${labels[c]}`,
                    triples,
                });
                step += 1;

                const interval = (u: number, v: number): Set<number> => {
                    const result = new Set<number>();
                    for (let x = 0; x < n; x += 1) {
                        if (dist[u]![x]! + dist[x]![v]! === dist[u]![v]!) {
                            result.add(x);
                        }
                    }
                    return result;
                };

                const iuv = interval(a, b);
                for (const x of iuv) {
                    setNode(labels[x] as string, "visited");
                }
                for (const v of [a, b, c]) {
                    setNode(labels[v] as string, "comparing");
                }
                yield snap(
                    `I(${labels[a]}, ${labels[b]}) has ${iuv.size} vertices on shortest paths.`,
                    3,
                    { intervalSize: iuv.size, triples },
                );
                step += 1;

                const ivw = interval(b, c);
                const iwu = interval(c, a);
                const median = [...iuv].filter((x) => ivw.has(x) && iwu.has(x));
                for (const v of [a, b, c]) {
                    setNode(labels[v] as string, "comparing");
                }
                for (const x of median) {
                    setNode(labels[x] as string, "sorted");
                }
                yield snap(
                    `Intersect I(${labels[a]}, ${labels[b]}) ∩ I(${labels[b]}, ${labels[c]}) ∩ I(${labels[c]}, ${labels[a]}): ${median.length} common vertex(es).`,
                    4,
                    { medianCount: median.length, triples },
                );
                step += 1;

                if (median.length === 1) {
                    lastMedian = median[0] as number;
                    yield snap(`Exactly one median: ${labels[lastMedian]}.`, 5, {
                        median: labels[lastMedian] as string,
                        triples,
                    });
                } else {
                    violations += 1;
                    for (const v of [a, b, c]) {
                        setNode(labels[v] as string, "error");
                    }
                    yield snap(
                        median.length === 0
                            ? "No common vertex: this triple has no median."
                            : `${median.length} common vertices: the median is not unique.`,
                        6,
                        { medianCount: median.length, violations, triples },
                    );
                }
                step += 1;

                yield snap(`Triple finished; move to the next one.`, 7, {
                    violations,
                    triples,
                });
                step += 1;
            }
        }
    }

    reset();
    yield snap(
        violations === 0
            ? `Done: every one of the ${triples} triples has a unique median – the graph is median.`
            : `Done: ${violations} of ${triples} triples violate uniqueness – not a median graph.`,
        8,
        {
            medianGraph: violations === 0,
            violations,
            triples,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A median is a meeting point that is simultaneously on a shortest path between every pair of three chosen vertices. Trees always have one. Grids and hypercubes have one. A 6-cycle does not: opposite-ish triples leave the three shortest-path corridors with no common vertex, while other triples have a unique meeting point.",
        invariants: [
            "The median, if it exists, lies in all three pairwise intervals.",
            "The interval I(u, v) contains u and v and is closed under shortest paths between its members.",
            "Median graphs are connected and bipartite.",
        ],
        correctness:
            "The algorithm enumerates every triple and computes the intersection of the three intervals exactly as the definition requires. It reports a median graph only when every intersection has size one, so it accepts exactly the graphs satisfying the defining property. Because the property is hereditary, a single violating triple is a valid certificate of failure.",
        complexityRationale:
            "Breadth-first search from every vertex costs O(V(V + E)). There are O(V^3) triples and each builds three O(V) intervals, so the dominant term is O(V^4) time. Distances need O(V^2) space and the frames reuse the same entity arrays.",
        uses: [
            "Recognizing graph classes closed under gated amalgamation",
            "Location problems on networks where a meeting point must be central",
            "Testing whether a graph admits an isometric embedding into a hypercube",
            "Phylogenetic and consensus modeling",
        ],
        references: [
            "Bandelt and Chepoi, Metric graph theory and geometry: a survey (2008)",
            "Klausen, Mulder, and Schrijver, Median graphs: characterizations, location theory, and connections with hypercubes (1999)",
            "Buneman, A note on the metric properties of trees (1974)",
        ],
        workedExample:
            "On a 6-cycle labeled 0 through 5, the triple (0, 1, 2) has median 1. The triple (0, 2, 4) has I(0,2) = {0,1,2}, I(2,4) = {2,3,4}, and I(4,0) = {4,5,0}; the intersection is empty, so the graph is not median.",
    },
    id: "median-graph-recognition",
    name: "Median Graph Recognition",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: {
        graph: {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the connected undirected graph",
        "compute all-pairs shortest-path distances by BFS",
        "for each triple u < v < w",
        "I(u,v) ← vertices x with d(u,x) + d(x,v) = d(u,v)",
        "M ← I(u,v) ∩ I(v,w) ∩ I(w,u)",
        "if M has exactly one vertex, it is the median of the triple",
        "otherwise record a violation with the size of M",
        "repeat for every triple",
        "done: the graph is median iff no violation was recorded",
    ],
};

export default module;
