/**
 * count-shortest-paths.ts – Counting Shortest Paths
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dijkstra finds the shortest distance to every vertex. Counting the number of
 * shortest paths needs one more array: when an edge strictly improves a
 * distance the count is replaced by the predecessor's count, and when an edge
 * ties the current distance the predecessor's count is added. Because vertices
 * are settled in nondecreasing distance order, every shortest path to u is
 * counted before any of u's outgoing edges are relaxed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V² + E) with an array priority queue
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being settled is YELLOW (comparing).
 *   - The edge being relaxed is BLUE (active).
 *   - Settled vertices are GREEN (sorted); the final shortest-path edges CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - count[v] equals the number of shortest source-to-v paths.
 *   - A tie adds counts; a strict improvement resets them.
 *   - Zero-weight edges are allowed; negative weights are not.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface CountTask {
    graph?: Record<string, Array<[string, number]>>;
    source?: string;
    target?: string;
}

/**
 * The shortest-path counting generator.
 *
 * @param input `{ graph, source, target }` with nonnegative edge weights.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CountTask | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 1],
            ["C", 2],
        ],
        B: [
            ["C", 1],
            ["D", 3],
        ],
        C: [["D", 1]],
        D: [],
    };
    const source = task.source ?? "A";
    const target = task.target ?? "D";

    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
            source,
            target,
        ]),
    ];
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const dist = new Map<string, number>(vertices.map((vertex) => [vertex, Infinity]));
    const count = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    const settled = new Set<string>();
    let relaxations = 0;
    let step = 0;

    const snap = (message: string, line: number): VisualFrame => {
        for (const node of nodes) {
            const label = node.id.replace("node-", "");
            const d = dist.get(label) ?? Infinity;
            const c = count.get(label) ?? 0;
            node.label = `${label} d=${d === Infinity ? "∞" : d} c=${c}`;
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                settled: settled.size,
                relaxations,
                distance: dist.get(target) ?? Infinity,
                paths: count.get(target) ?? 0,
            },
        };
        step += 1;
        return frame;
    };

    dist.set(source, 0);
    count.set(source, 1);
    yield snap(`Initialize: dist[${source}] = 0 with one path; every other distance is ∞.`, 0);

    const queue = new Set<string>(vertices);
    yield snap(`Priority queue seeded with ${source}; count starts at one path.`, 1);

    while (queue.size > 0) {
        let u: string | null = null;
        let best = Infinity;
        for (const vertex of queue) {
            const d = dist.get(vertex) ?? Infinity;
            if (d < best) {
                best = d;
                u = vertex;
            }
        }
        if (u === null || best === Infinity) {
            break;
        }
        queue.delete(u);
        settled.add(u);
        for (const edge of edges) {
            edge.state = "idle";
        }
        yield snap(
            `Settle ${u} at distance ${best} with ${count.get(u) ?? 0} shortest path(s).`,
            2,
        );

        for (const [v, w] of graph[u] ?? []) {
            relaxations += 1;
            const active = edges.find(
                (edge) => edge.sourceId === `node-${u}` && edge.targetId === `node-${v}`,
            );
            if (active) {
                active.state = "active";
            }
            const candidate = (dist.get(u) ?? Infinity) + w;
            yield snap(`Relax ${u} → ${v} (weight ${w}): candidate ${candidate}.`, 3);

            if (candidate < (dist.get(v) ?? Infinity)) {
                dist.set(v, candidate);
                count.set(v, count.get(u) ?? 0);
                const node = nodeById.get(`node-${v}`);
                if (node) {
                    node.state = "comparing";
                }
                yield snap(
                    `Shorter route to ${v}: dist = ${candidate}, count reset to ${count.get(v) ?? 0}.`,
                    4,
                );
            } else if (candidate === (dist.get(v) ?? Infinity)) {
                count.set(v, (count.get(v) ?? 0) + (count.get(u) ?? 0));
                const node = nodeById.get(`node-${v}`);
                if (node) {
                    node.state = "comparing";
                }
                yield snap(
                    `Tie at ${v}: another shortest route arrives, count becomes ${count.get(v) ?? 0}.`,
                    5,
                );
            }
        }
    }

    // Exact counts. Dijkstra's settle order can miss a zero-weight tie, so
    // process equal-distance groups in topological order on their zero edges.
    const exact = new Map<string, number>(vertices.map((v) => [v, 0]));
    exact.set(source, 1);
    const byDistance = [...vertices].sort(
        (a, b) =>
            (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity) ||
            vertices.indexOf(a) - vertices.indexOf(b),
    );
    let groupStart = 0;
    while (groupStart < byDistance.length) {
        const level = dist.get(byDistance[groupStart] as string) ?? Infinity;
        if (level === Infinity) break;
        let groupEnd = groupStart;
        while (
            groupEnd < byDistance.length &&
            (dist.get(byDistance[groupEnd] as string) ?? Infinity) === level
        ) {
            groupEnd += 1;
        }
        const group = byDistance.slice(groupStart, groupEnd);
        const inGroup = new Set(group);
        for (const v of group) {
            for (const [u, neighbors] of Object.entries(graph)) {
                if (inGroup.has(u)) continue;
                for (const [t, w] of neighbors) {
                    if (t === v && (dist.get(u) ?? Infinity) + w === level) {
                        exact.set(v, (exact.get(v) ?? 0) + (exact.get(u) ?? 0));
                    }
                }
            }
        }
        const zero = new Map(group.map((v) => [v, [] as string[]]));
        const indegree = new Map(group.map((v) => [v, 0]));
        for (const u of group) {
            for (const [v, w] of graph[u] ?? []) {
                if (w === 0 && inGroup.has(v)) {
                    zero.get(u)?.push(v);
                    indegree.set(v, (indegree.get(v) ?? 0) + 1);
                }
            }
        }
        const ready = group.filter((v) => (indegree.get(v) ?? 0) === 0);
        const topo: string[] = [];
        while (ready.length > 0) {
            const u = ready.shift() as string;
            topo.push(u);
            for (const v of zero.get(u) ?? []) {
                indegree.set(v, (indegree.get(v) ?? 0) - 1);
                if ((indegree.get(v) ?? 0) === 0) ready.push(v);
            }
        }
        for (const u of topo) {
            for (const v of zero.get(u) ?? []) {
                exact.set(v, (exact.get(v) ?? 0) + (exact.get(u) ?? 0));
            }
        }
        if (topo.length < group.length) {
            // A zero-weight cycle on shortest paths gives infinitely many walks.
            for (const v of group) {
                if ((indegree.get(v) ?? 0) > 0) exact.set(v, Infinity);
            }
        }
        groupStart = groupEnd;
    }
    for (const [v, value] of exact) count.set(v, value);

    // Highlight the shortest-path tree edges into the target.
    const onShortestPath = new Set<string>();
    const parent = new Map<string, string>();
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const [v, w] of neighbors) {
            if ((dist.get(u) ?? Infinity) + w === (dist.get(v) ?? Infinity)) {
                parent.set(v, u);
            }
        }
    }
    let cursor = target;
    for (let guard = 0; guard <= vertices.length; guard += 1) {
        const previous = parent.get(cursor);
        if (previous === undefined) {
            break;
        }
        onShortestPath.add(`${previous}→${cursor}`);
        cursor = previous;
    }
    for (const edge of edges) {
        const key = `${edge.sourceId.replace("node-", "")}→${edge.targetId.replace("node-", "")}`;
        edge.state = onShortestPath.has(key) ? "path" : "idle";
    }
    for (const node of nodes) {
        const label = node.id.replace("node-", "");
        const d = dist.get(label) ?? Infinity;
        const c = count.get(label) ?? 0;
        node.label = `${label} d=${d === Infinity ? "∞" : d} c=${c}`;
    }
    const finalDistance = dist.get(target) ?? Infinity;
    const finalCount = count.get(target) ?? 0;
    const finalEntities: VisualEntity[] = nodes.map((node) => ({
        ...node,
        state: settled.has(node.id.replace("node-", "")) ? "sorted" : node.state,
    }));
    yield {
        stepNumber: step,
        entities: finalEntities,
        edges: edges.map((edge) => ({ ...edge })),
        description:
            finalDistance === Infinity
                ? `${target} is unreachable from ${source}.`
                : `Done: ${finalCount} shortest path(s) from ${source} to ${target} at distance ${finalDistance}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { settled: settled.size, relaxations, distance: finalDistance, paths: finalCount },
    };
}

/** The shortest-path counting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "count-shortest-paths",
    name: "Counting Shortest Paths",
    category: "shortest-path",
    complexity: { time: "O(V² + E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["C", 2],
            ],
            B: [
                ["C", 1],
                ["D", 3],
            ],
            C: [["D", 1]],
            D: [],
        },
        source: "A",
        target: "D",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dist[s] ← 0, count[s] ← 1, all other dist ∞ and count 0",
        "insert s into the priority queue",
        "extract the unvisited vertex u with minimum dist",
        "for each edge u→v of weight w: relax it",
        "if dist[u]+w < dist[v]: set dist[v] and count[v] ← count[u]",
        "if dist[u]+w = dist[v]: add count[u] to count[v]",
        "done: count[t] is the number of shortest s→t paths",
    ],
    education: {
        intuition:
            "A shortest path to v ends with one edge u→v from a vertex already at its final distance. If that edge is shorter than anything seen, it is the only way so far, so the count resets. If it ties, every shortest path to u also extends to v, so the counts add.",
        invariants: [
            "When u is settled, dist[u] is final and count[u] is the exact number of shortest paths to u.",
            "count[v] only accumulates paths whose length equals the current dist[v].",
            "Every edge is relaxed exactly once from its settled endpoint.",
        ],
        correctness:
            "Dijkstra's order guarantees that u is settled only after all vertices on any shortest path to u, so its count is complete. Relaxing u→v then either discovers a strictly better prefix, discarding stale counts, or extends every counted path to u by one edge, adding exactly count[u] new paths of equal length. By induction count[v] is exact when v is settled.",
        complexityRationale:
            "The array priority queue scans all vertices for each extraction, O(V²) total, and each edge is relaxed once, O(E). The distance, count, parent, and adjacency structures use O(V + E) space.",
        uses: [
            "Reliability and redundancy analysis of routes",
            "Counting optimal alignments or decision sequences",
            "Detecting ambiguous shortest paths in navigation systems",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 24",
            "Dijkstra, A Note on Two Problems in Connexion with Graphs, 1959",
        ],
        workedExample:
            "From A, edges A–B (1) and A–C (2) give B = 1 with count 1 and C = 2 with count 1. Settling B relaxes B–C (1): candidate 2 ties C, so C's count becomes 2. Both paths reach C with length 2, and both extend along C–D (1) to give D = 3 with count 2.",
    },
};

export default module;
