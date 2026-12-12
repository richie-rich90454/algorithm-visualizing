/**
 * ramalingam-reps-incremental-sssp.ts – Incremental Single-Source Shortest Paths
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ramalingam and Reps maintain a shortest-path tree under edge-weight
 * changes instead of recomputing from scratch. A decreased edge only relaxes
 * forward from its head. An increased edge matters only when it was the tree
 * edge into its head: then the whole affected subtree is cut, its distances
 * are reset, and a Dijkstra-like repair settles them again from boundary
 * edges. The work is proportional to the part of the tree whose distances
 * actually change.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + E) log V) per batch of changes in the worst case, often far less
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Settled vertices are GREEN (sorted), the vertex being repaired is YELLOW
 *     (comparing), and the changed edge is BLUE (active).
 *   - Vertices cut from the tree flash RED (error) before they are repaired.
 *   - Labels show the current distance.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - After every update the distances equal a full Dijkstra recomputation.
 *   - Only vertices downstream of a changed tree edge are ever cut.
 *   - Nonnegative weights are required, as in Dijkstra.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type WeightedGraph = Record<string, Array<[string, number]>>;

interface IncrementalInput {
    graph?: WeightedGraph;
    start?: string;
    updates?: Array<[string, string, number]>;
}

/**
 * The incremental SSSP generator.
 *
 * @param input `{ graph, start, updates }` – each update sets the weight of
 *        u→v to the new value.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IncrementalInput | null) ?? {};
    const graph: WeightedGraph = Object.fromEntries(
        Object.entries(
            task.graph ?? {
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
        ).map(([key, list]) => [key, list.map(([target, weight]) => [target, weight] as [string, number])]),
    );
    const start = task.start ?? "A";
    const updates: Array<[string, string, number]> = task.updates ?? [
        ["A", "B", 1],
        ["B", "E", 8],
        ["A", "C", 10],
        ["D", "F", 2],
    ];

    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flatMap((list) => list.map(([v]) => v))])];
    const dist = new Map<string, number>();
    const parent = new Map<string, string>();
    for (const vertex of vertices) {
        dist.set(vertex, Infinity);
    }
    if (vertices.includes(start)) {
        dist.set(start, 0);
    }

    let step = 0;
    const finiteDistances = (): Record<string, number> =>
        Object.fromEntries([...dist].filter(([, value]) => Number.isFinite(value)));

    const nodeEntities = (active: string, cut: Set<string>): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label: `${label} d=${Number.isFinite(dist.get(label)) ? dist.get(label) : "∞"}`,
            value: label,
            state: (cut.has(label)
                ? "error"
                : label === active
                  ? "comparing"
                  : Number.isFinite(dist.get(label))
                    ? "sorted"
                    : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, distance: dist.get(label) ?? -1 },
        }));

    const edgeEntities = (changed: [string, string] | null): VisualEdge[] =>
        Object.entries(graph).flatMap(([source, neighbors]) =>
            neighbors.map(([target, weight]) => ({
                id: `edge-${source}-${target}`,
                sourceId: `node-${source}`,
                targetId: `node-${target}`,
                label: String(weight),
                state: (changed && changed[0] === source && changed[1] === target
                    ? "active"
                    : "idle") as EntityState,
                directed: true,
            })),
        );

    const snap = (
        description: string,
        codeLineNumber: number,
        active = "",
        cut: Set<string> = new Set(),
        changed: [string, string] | null = null,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodeEntities(active, cut),
        edges: edgeEntities(changed),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { distances: finiteDistances(), update: changed ? `${changed[0]}-${changed[1]}` : "none" },
    });

    // ---------------------------------------------------------------- initial
    const settleAll = (): void => {
        const done = new Set<string>();
        while (done.size < vertices.length) {
            let best: string | null = null;
            let bestValue = Infinity;
            for (const [vertex, value] of dist) {
                if (!done.has(vertex) && value < bestValue) {
                    bestValue = value;
                    best = vertex;
                }
            }
            if (best === null) {
                break;
            }
            done.add(best);
            for (const [neighbor, weight] of graph[best] ?? []) {
                const candidate = bestValue + weight;
                if (candidate < (dist.get(neighbor) ?? Infinity)) {
                    dist.set(neighbor, candidate);
                    parent.set(neighbor, best);
                }
            }
        }
    };
    settleAll();
    yield snap(`Initial shortest-path tree from ${start} computed.`, 0);
    step += 1;

    // ---------------------------------------------------------------- updates
    for (const [u, v, newWeight] of updates) {
        yield snap(`Update: weight of ${u} → ${v} becomes ${newWeight}.`, 1, "", new Set(), [u, v]);
        step += 1;

        const adjacency = graph[u] ?? [];
        const entry = adjacency.find(([target]) => target === v);
        const oldWeight = entry ? entry[1] : Infinity;
        if (entry) {
            entry[1] = newWeight;
        } else {
            adjacency.push([v, newWeight]);
            graph[u] = adjacency;
        }

        if (newWeight < oldWeight) {
            const candidate = (dist.get(u) ?? Infinity) + newWeight;
            if (candidate < (dist.get(v) ?? Infinity)) {
                dist.set(v, candidate);
                parent.set(v, u);
                yield snap(`Decreased edge relaxes ${v} to ${candidate}; repairing forward.`, 2, v);
                step += 1;

                const queue: Array<{ value: number; vertex: string; from: string }> = [
                    { value: candidate, vertex: v, from: u },
                ];
                while (queue.length > 0) {
                    queue.sort((a, b) => a.value - b.value);
                    const entryItem = queue.shift();
                    if (!entryItem) {
                        break;
                    }
                    const { value, vertex, from } = entryItem;
                    if (value > (dist.get(vertex) ?? Infinity)) {
                        continue;
                    }
                    dist.set(vertex, value);
                    parent.set(vertex, from);
                    yield snap(`Settled ${vertex} at ${value}.`, 5, vertex);
                    step += 1;
                    for (const [neighbor, weight] of graph[vertex] ?? []) {
                        const relaxed = value + weight;
                        if (relaxed < (dist.get(neighbor) ?? Infinity)) {
                            dist.set(neighbor, relaxed);
                            queue.push({ value: relaxed, vertex: neighbor, from: vertex });
                        }
                    }
                }
            } else {
                yield snap(`Decreased edge does not improve ${v}; distances unchanged.`, 2);
                step += 1;
            }
            continue;
        }

        if (parent.get(v) !== u) {
            yield snap(`Increased edge is not the tree edge into ${v}; no distance can change.`, 3);
            step += 1;
            continue;
        }

        // Cut the subtree that hangs from v and reset its distances.
        const affected = new Set<string>([v]);
        let grew = true;
        while (grew) {
            grew = false;
            for (const vertex of vertices) {
                const p = parent.get(vertex);
                if (!affected.has(vertex) && p !== undefined && affected.has(p)) {
                    affected.add(vertex);
                    grew = true;
                }
            }
        }
        yield snap(`Cut ${affected.size} vertices from the tree below ${v}.`, 3, v, new Set(affected));
        step += 1;

        for (const vertex of affected) {
            dist.set(vertex, Infinity);
            parent.delete(vertex);
        }
        const queue: Array<{ value: number; vertex: string; from: string }> = [];
        for (const source of vertices) {
            if (affected.has(source)) {
                continue;
            }
            const base = dist.get(source) ?? Infinity;
            if (!Number.isFinite(base)) {
                continue;
            }
            for (const [target, weight] of graph[source] ?? []) {
                if (affected.has(target)) {
                    queue.push({ value: base + weight, vertex: target, from: source });
                }
            }
        }
        yield snap(`Reset the subtree and seeded ${queue.length} boundary candidates.`, 4, "", new Set(affected));
        step += 1;

        while (queue.length > 0) {
            queue.sort((a, b) => a.value - b.value);
            const entryItem = queue.shift();
            if (!entryItem) {
                break;
            }
            const { value, vertex, from } = entryItem;
            if (value >= (dist.get(vertex) ?? Infinity)) {
                continue;
            }
            dist.set(vertex, value);
            parent.set(vertex, from);
            affected.delete(vertex);
            yield snap(`Repaired ${vertex} at ${value}.`, 5, vertex);
            step += 1;
            for (const [neighbor, weight] of graph[vertex] ?? []) {
                if (!affected.has(neighbor)) {
                    continue;
                }
                const relaxed = value + weight;
                if (relaxed < (dist.get(neighbor) ?? Infinity)) {
                    queue.push({ value: relaxed, vertex: neighbor, from: vertex });
                }
            }
        }
    }

    yield snap("Done: every update repaired in place, distances equal a fresh Dijkstra.", 6);
}

/** The incremental SSSP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep the shortest-path tree and patch it after each weight change. A cheaper edge can only pull distances down, so relax forward from it. A costlier edge only hurts if it fed the tree; then detach the subtree that depended on it and let a Dijkstra repair reattach it through the best boundary edges.",
        invariants: [
            "Every finite distance equals the length of its parent path.",
            "Vertices outside the cut subtree keep valid final distances.",
            "The repair queue always contains a candidate no larger than the true new distance.",
        ],
        correctness:
            "For a decrease, the new edge is the only new source of improvement, and the Dijkstra-style propagation restores all shortest distances exactly as a from-scratch run would. For an increase, every shortest path that used the changed edge must enter the cut subtree through a boundary edge, so seeding all boundary crossings and settling the subtree by Dijkstra finds the new optimum. Vertices outside the subtree cannot be affected because their tree paths avoided the edge.",
        complexityRationale:
            "The initial run is O(E log V). Each update cuts at most V vertices and scans O(V + E) boundary edges, then settles each affected vertex once with a queue operation, O((V + E) log V) in the worst case per update. In practice only the changed subtree is touched. The tree, distance map, and graph use O(V + E) space.",
        uses: [
            "Road networks where edge costs change with traffic",
            "Network routing after link failures or recoveries",
            "Incremental planning and game maps with dynamic costs",
        ],
        references: [
            "Ramalingam and Reps, An Incremental Algorithm for a General Class of Shortest Path Problems, 1996",
            "Frigioni, Marchetti-Spaccamela, and Nanni, Fully Dynamic Algorithms for Shortest Paths, 2000",
        ],
        workedExample:
            "From A the distances are A0, C2, B3, E6, D8, F7. Lowering A–B to 1 improves B to 1, then D to 6, E to 4, and F to 5. Raising B–E to 8 cuts E and F because E's tree parent is B; reseeding from D gives E8 and F9. Lowering D–F to 2 then repairs F to 8.",
    },
    id: "ramalingam-reps-incremental-sssp",
    name: "Ramalingam-Reps Incremental SSSP",
    category: "shortest-path",
    complexity: { time: "O((V + E) log V) per batch", space: "O(V + E)" },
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
        updates: [
            ["A", "B", 1],
            ["B", "E", 8],
            ["A", "C", 10],
            ["D", "F", 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the initial shortest-path tree from the source",
        "for each edge update (u, v, w):",
        "    if the weight decreased: relax v from u when that is shorter",
        "    if the weight increased and v hangs from u: cut the affected subtree",
        "    reset affected distances and seed the boundary candidates",
        "    run Dijkstra's repair until every affected vertex is settled",
        "done: distances match a full recomputation after every update",
    ],
};

export default module;
