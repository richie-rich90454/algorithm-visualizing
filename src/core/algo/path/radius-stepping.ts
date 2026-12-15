/**
 * radius-stepping.ts – Radius Stepping Single-Source Shortest Paths
 *
 * Radius stepping batches Dijkstra's work. Instead of settling one vertex at
 * a time, it looks at the smallest tentative distance μ and the next nonempty
 * distance level. Every vertex closer than that next level is certainly final,
 * so the algorithm scans outward from a vertex at μ, settling the whole safe
 * band in one bounded search. The radius R = next - μ controls how much work
 * is batched, and integer edge weights let the frontier live in buckets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E + V log V) with buckets in the teaching implementation
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show their current distance.
 *   - Settled vertices are GREEN (sorted).
 *   - The vertex being scanned is YELLOW (comparing).
 *   - Relaxed edges are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No vertex is settled after a vertex with a larger final distance.
 *   - A bucket may hold stale entries; the distance check discards them.
 *   - With R = 1 the algorithm degenerates to ordinary Dijkstra.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface RadiusInput {
    graph?: Record<string, Array<[string, number]>>;
    start?: string;
}

/** The Radius Stepping generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RadiusInput | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 2],
        ],
        B: [
            ["D", 5],
            ["E", 3],
        ],
        C: [
            ["B", 1],
            ["D", 8],
        ],
        D: [
            ["E", 2],
            ["F", 6],
        ],
        E: [["F", 1]],
        F: [],
    };
    const start = task.start ?? "A";
    const vertices = Object.keys(graph);
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    const dist = new Map<string, number>();
    const settled = new Set<string>();
    const buckets: string[][] = [];
    for (const vertex of vertices) dist.set(vertex, Number.POSITIVE_INFINITY);
    dist.set(start, 0);
    buckets[0] = [start];

    let step = 0;
    let mu = 0;
    let radius = 0;
    let activeVertex: string | null = null;
    let activeEdge: string | null = null;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            const name = String(node.value);
            const value = dist.get(name) ?? Number.POSITIVE_INFINITY;
            return {
                ...node,
                label: `${name}:${value === Number.POSITIVE_INFINITY ? "∞" : value}`,
                state: settled.has(name)
                    ? "sorted"
                    : name === activeVertex
                      ? "comparing"
                      : value < Number.POSITIVE_INFINITY
                        ? "visited"
                        : "unvisited",
            };
        });
        const visualEdges: VisualEdge[] = edges.map((edge) => ({
            ...edge,
            state: edge.id === activeEdge ? "active" : "idle",
        }));
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                mu,
                radius: radius === Number.POSITIVE_INFINITY ? "∞" : radius,
                settled: settled.size,
                distances: vertices
                    .map((vertex) => {
                        const value = dist.get(vertex) ?? Number.POSITIVE_INFINITY;
                        return `${vertex}:${value === Number.POSITIVE_INFINITY ? "∞" : value}`;
                    })
                    .join(","),
                ...extra,
            },
        };
    };

    const bucketAt = (distance: number): string[] => {
        while (buckets.length <= distance) buckets.push([]);
        return buckets[distance] ?? [];
    };

    const nextUnsettled = (from: number): number | undefined => {
        for (let distance = from; distance < buckets.length; distance += 1) {
            if ((buckets[distance] ?? []).some((vertex) => !settled.has(vertex))) {
                return distance;
            }
        }
        return undefined;
    };

    yield frame(`Distances initialized: ${start} = 0, every other vertex = ∞.`, 0);
    step += 1;

    let firstIteration = true;
    for (;;) {
        const smallest = nextUnsettled(0);
        if (smallest === undefined) break;
        mu = smallest;
        if (firstIteration) {
            yield frame("Entering the radius-stepping loop.", 1);
            step += 1;
            firstIteration = false;
        }
        const vertex = (buckets[mu] ?? []).find((candidate) => !settled.has(candidate));
        if (vertex === undefined) continue;
        activeVertex = vertex;

        const next = nextUnsettled(mu + 1);
        radius = next === undefined ? Number.POSITIVE_INFINITY : next - mu;
        const limit = next ?? Number.POSITIVE_INFINITY;
        yield frame(
            `μ = ${mu}; the next level is ${next ?? "∞"}, so the radius is ${radius === Number.POSITIVE_INFINITY ? "∞" : radius}.`,
            2,
        );
        step += 1;
        yield frame(
            `Scanning from ${vertex} within radius ${radius === Number.POSITIVE_INFINITY ? "∞" : radius}.`,
            3,
        );
        step += 1;

        const queue: Array<[number, string]> = [[dist.get(vertex) ?? 0, vertex]];
        while (queue.length > 0) {
            let best = 0;
            for (let index = 1; index < queue.length; index += 1) {
                if ((queue[index]?.[0] ?? Infinity) < (queue[best]?.[0] ?? Infinity)) {
                    best = index;
                }
            }
            const entry = queue[best];
            queue[best] = queue[queue.length - 1] as [number, string];
            queue.pop();
            if (!entry) continue;
            const [distance, current] = entry;
            if (settled.has(current)) continue;
            if (distance >= limit) break;
            if (distance !== (dist.get(current) ?? Number.POSITIVE_INFINITY)) continue;

            settled.add(current);
            activeVertex = current;
            yield frame(`Settled ${current} at distance ${distance}.`, 4);
            step += 1;

            for (const [neighbor, weight] of graph[current] ?? []) {
                const candidate = distance + weight;
                if (candidate < (dist.get(neighbor) ?? Number.POSITIVE_INFINITY)) {
                    dist.set(neighbor, candidate);
                    bucketAt(candidate).push(neighbor);
                    queue.push([candidate, neighbor]);
                    activeEdge = `edge-${current}-${neighbor}`;
                    yield frame(
                        `Relaxed ${current} → ${neighbor}: ${distance} + ${weight} = ${candidate}.`,
                        5,
                    );
                    step += 1;
                }
            }
        }
        activeEdge = null;
    }

    activeVertex = null;
    yield frame(
        `Done – shortest distances from ${start}: ${vertices.map((vertex) => `${vertex}=${dist.get(vertex)}`).join(", ")}.`,
        6,
    );
}

/** The Radius Stepping module, registered with the engine. */
const module: AlgorithmModule = {
    id: "radius-stepping",
    name: "Radius Stepping",
    category: "shortest-path",
    complexity: { time: "O(E + V log V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 2],
            ],
            B: [
                ["D", 5],
                ["E", 3],
            ],
            C: [
                ["B", 1],
                ["D", 8],
            ],
            D: [
                ["E", 2],
                ["F", 6],
            ],
            E: [["F", 1]],
            F: [],
        },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize d[s] ← 0 and put s in bucket 0",
        "while some bucket holds an unsettled vertex",
        "  μ ← smallest tentative distance in the buckets",
        "  R ← distance to the next nonempty bucket (∞ if none)",
        "  scan from a vertex at μ, settling vertices with distance below μ + R",
        "  for every edge x→y from a settled x: if d[x] + w < d[y], update d[y] and bucket y",
        "done: d holds shortest distances from s",
    ],
    education: {
        intuition:
            "Dijkstra settles the closest unsettled vertex. Radius stepping asks a slightly larger question: which vertices are so close that nothing beyond the next distance level could possibly improve them? It settles that whole band at once with a bounded search. The radius is the width of the band, and a larger radius means fewer outer iterations but more work per scan.",
        invariants: [
            "Every settled vertex has its final shortest distance.",
            "Unsettled vertices have distance at least μ, the smallest bucket level.",
            "A bucket entry is ignored when it is stale or already settled.",
        ],
        correctness:
            "Let μ be the smallest tentative distance and let next be the next nonempty level. Any path to an unsettled vertex with tentative distance below next cannot be improved by a vertex at distance next or more, because edge weights are nonnegative. The bounded scan therefore settles exactly vertices that are already final. Repeating with a growing μ reproduces Dijkstra's order, so every vertex ends with its true shortest distance.",
        complexityRationale:
            "Each vertex is settled once and each edge is relaxed at most once per settled endpoint, so the total work is O(E) relaxations. Bucket insertion and stale-entry checks cost O(1) amortized per entry, and finding the next nonempty level scans a bounded range, giving O(E + V log V) for the teaching implementation. The bucket array, distance map, and graph use O(V + E) space.",
        uses: [
            "Road-network routing where edge weights are small integers",
            "Event simulation with a monotone priority queue",
            "Teaching the bridge between Dijkstra and bucket-based algorithms",
        ],
        references: [
            "Delling, Goldberg, Savchenko, and Werneck, Bounded-Hop Implementations of Dijkstra's Algorithm, Algorithmica 2011",
            "Dial, Algorithm 360: Shortest-Path Forest with Topological Ordering, Communications of the ACM 1969",
        ],
        workedExample:
            "On the six-vertex graph from A, μ = 0 is followed by the level 2, so the radius is 2. The scan settles A and relaxes A–B = 4 and A–C = 2. Next μ = 2 with radius 1 settles C, then μ = 3 settles B, and so on, ending with A = 0, B = 3, C = 2, D = 8, E = 6, F = 7.",
    },
};

export default module;
