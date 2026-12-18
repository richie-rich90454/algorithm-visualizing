/**
 * complement-graph-bfs.ts – Breadth-First Search on the Complement Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The complement of a graph G has an edge between every pair of vertices that
 * are not adjacent in G. Running BFS on the complement is useful when the
 * complement is dense while the original graph is sparse, for example when
 * looking for a large independent set or a clique in the complement.
 *
 * Building the complement explicitly costs O(V^2), which defeats the purpose.
 * Instead we keep the set of unvisited vertices in a list and, for each
 * dequeued vertex u, scan that list once: a vertex v that is not a neighbor of
 * u is a complement neighbor of u, so it is removed and enqueued. Vertices
 * that are adjacent to u stay in the list for later rounds. Every scan is
 * charged either to an original edge or to a vertex leaving the list, which
 * keeps the whole search at O(V + E).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V) for the queue, the unvisited list, and the adjacency sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The dequeued vertex is YELLOW (comparing).
 *   - Vertices reached through the complement are ORANGE (visited).
 *   - Complement edges discovered so far are drawn as BLUE (active/path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Visits exactly the vertices in the same connected component as the start
 *     in the complement graph.
 *   - The explicit complement is never materialized.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/**
 * The complement BFS generator.
 *
 * @param input `{ graph, start }` where graph is an adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; start?: string } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "E"],
        D: ["B", "E"],
        E: ["C", "D"],
    };
    const start = task.start ?? "A";

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const neighborSets = new Map(vertices.map((vertex) => [vertex, new Set<string>()]));
    for (const [vertex, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            neighborSets.get(vertex)?.add(target);
            neighborSets.get(target)?.add(vertex);
        }
    }

    let step = 0;
    const queue: string[] = [start];
    const visited = new Set<string>([start]);
    let unvisited = vertices.filter((vertex) => vertex !== start);

    const buildFrame = (
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { queueSize: queue.length, unvisited: unvisited.length, ...extra },
    });

    const startNode = nodeById.get(`node-${start}`);
    if (startNode) {
        startNode.state = "visited";
    }

    yield buildFrame(`Start at ${start}. The unvisited list holds every other vertex.`, 0);
    step += 1;

    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) {
            continue;
        }
        const currentNode = nodeById.get(`node-${current}`);
        if (currentNode) {
            currentNode.state = "comparing";
        }
        for (const edge of edges) {
            if (edge.state === "active") {
                edge.state = "path";
            }
        }
        yield buildFrame(`Dequeue ${current} and prepare to scan the unvisited list.`, 1);
        step += 1;

        const remaining: string[] = [];
        for (const candidate of unvisited) {
            if (neighborSets.get(current)?.has(candidate)) {
                remaining.push(candidate);
                continue;
            }
            visited.add(candidate);
            queue.push(candidate);
            const complementEdge: VisualEdge = {
                id: `complement-${current}-${candidate}`,
                sourceId: `node-${current}`,
                targetId: `node-${candidate}`,
                label: "",
                state: "active",
                directed: false,
            };
            edges.push(complementEdge);
            const candidateNode = nodeById.get(`node-${candidate}`);
            if (candidateNode) {
                candidateNode.state = "visited";
            }
            yield buildFrame(
                `${candidate} is not adjacent to ${current} in G, so it is a neighbor in the complement – enqueue it.`,
                3,
                { discovered: candidate },
            );
            step += 1;
        }
        unvisited = remaining;
        if (currentNode) {
            currentNode.state = "visited";
        }
        yield buildFrame(
            `Scanned every unvisited vertex for ${current}; ${remaining.length} adjacent vertices stay for later rounds.`,
            2,
        );
        step += 1;
    }

    yield buildFrame(
        `Queue is empty: the complement component of ${start} contains ${visited.size} vertex(es).`,
        4,
        { reached: visited.size },
    );
}

const module: AlgorithmModule = {
    id: "complement-graph-bfs",
    name: "Complement Graph BFS",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "D"], C: ["A", "E"], D: ["B", "E"], E: ["C", "D"] },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start: unvisited = V minus {s}, queue = [s]",
        "dequeue the oldest vertex u",
        "scan the unvisited list once and keep only neighbors of u in G",
        "for each other v, remove it from the list and enqueue it (complement edge)",
        "stop when the queue is empty – the complement component is found",
    ],
    education: {
        intuition:
            "Breadth-first search normally follows stored edges. The complement has an edge everywhere G does not, so instead of storing those edges we test membership in u's neighbor set while sweeping a shrinking list of unvisited vertices. Removing a vertex as soon as it is discovered is what keeps the sweep cheap.",
        invariants: [
            "Every vertex outside the unvisited list is either the start or already discovered in the complement graph.",
            "The queue holds discovered vertices in nondecreasing complement distance from the start.",
            "After processing u, the unvisited list contains exactly the vertices adjacent to u in G that were not reached earlier.",
        ],
        correctness:
            "When u is dequeued, the scan enqueues precisely the vertices v that are still undiscovered and not adjacent to u, which is exactly the set of complement neighbors of u that BFS has not reached yet. Since BFS processes the queue in discovery order, the first discovery of each vertex is along a shortest complement path. The queue empties exactly when the complement component is exhausted.",
        complexityRationale:
            "Each vertex leaves the unvisited list at most once. During a scan, a vertex either leaves the list or is adjacent to u, and the latter case can be charged to an original edge. Hence the total number of scan iterations is O(V + E), and every other operation is constant per discovered vertex or per queued vertex.",
        uses: [
            "Finding independent sets and cliques through the complement",
            "Testing whether the complement of a sparse graph is connected",
            "Traversal in dense implicit graphs where edges are defined by a predicate",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 22",
            "Even, Graph Algorithms, 2nd edition (2011)",
        ],
        workedExample:
            "On the 5-cycle A-B-D-E-C-A starting at A, the unvisited list is B, C, D, E. A is adjacent to B and C, so D and E are enqueued through complement edges. Later, scanning from D reaches B, and the whole graph is covered with a handful of scans rather than building all ten possible complement edges.",
    },
};

export default module;
