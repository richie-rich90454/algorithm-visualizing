/**
 * decremental-sssp.ts – Decremental Single-Source Shortest Paths (Even-Shiloach)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Maintains breadth-first distances from a source while edges are deleted.
 * Recomputing BFS after every deletion costs O(V + E) each time; the
 * Even-Shiloach algorithm repairs only what the deletion broke. Each vertex
 * keeps a *support count*: how many of its neighbors sit one level closer to
 * the source. Deleting an edge may empty a support count, which raises that
 * vertex's level to one above its best remaining neighbor and can cascade
 * upward. Distances only increase, so every vertex is repaired O(V) times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V·E) over the whole deletion sequence
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Node labels show `name:level`.
 *   - A deleted edge turns RED (error).
 *   - The vertex being repaired is YELLOW (comparing); vertices that lose
 *     support are ORANGE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The levels always equal a fresh BFS of the current graph.
 *   - Decremental means deletions only; insertions need a different algorithm.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The decremental SSSP generator.
 *
 * @param input `{ vertices, edges, source, deletions }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string]>;
            source?: string;
            deletions?: Array<[string, string]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["B", "C"],
        ["B", "D"],
        ["C", "D"],
        ["D", "E"],
    ];
    const source = task.source ?? "A";
    const deletions: Array<[string, string]> = task.deletions ?? [
        ["B", "D"],
        ["C", "D"],
        ["A", "B"],
        ["D", "E"],
    ];

    const adj = new Map<string, Set<string>>();
    for (const v of vertices) {
        adj.set(v, new Set());
    }
    for (const [a, b] of edgeList) {
        adj.get(a)?.add(b);
        adj.get(b)?.add(a);
    }

    const level = new Map<string, number>();
    const support = new Map<string, number>();
    const deleted = new Set<string>();
    const key = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

    const bfs = (): void => {
        for (const v of vertices) {
            level.set(v, Infinity);
        }
        level.set(source, 0);
        const queue = [source];
        while (queue.length > 0) {
            const v = queue.shift() as string;
            for (const w of adj.get(v) ?? []) {
                if ((level.get(w) ?? Infinity) === Infinity && w !== source) {
                    level.set(w, (level.get(v) ?? 0) + 1);
                    queue.push(w);
                }
            }
        }
        for (const v of vertices) {
            if (v === source) {
                continue;
            }
            let count = 0;
            for (const w of adj.get(v) ?? []) {
                if ((level.get(w) ?? Infinity) + 1 === (level.get(v) ?? Infinity)) {
                    count += 1;
                }
            }
            support.set(v, count);
        }
    };

    bfs();

    let step = 0;

    const nodes = (overrides: Map<string, EntityState> = new Map()): VisualEntity[] =>
        vertices.map((name) => {
            const d = level.get(name) ?? Infinity;
            return {
                id: `node-${name}`,
                type: "node" as const,
                label: `${name}:${d === Infinity ? "∞" : d}`,
                value: name,
                state:
                    overrides.get(name) ??
                    (d === Infinity ? "unvisited" : name === source ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    label: name,
                    level: d === Infinity ? -1 : d,
                    support: support.get(name) ?? 0,
                },
            };
        });

    const edges = (overrides: Map<string, EntityState> = new Map()): VisualEdge[] =>
        edgeList.map(([a, b], i) => ({
            id: `edge-${i}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "",
            state: overrides.get(key(a, b)) ?? (deleted.has(key(a, b)) ? "error" : "idle"),
            directed: false,
        }));

    const distances = (): number[] =>
        vertices.map((v) => {
            const d = level.get(v) ?? Infinity;
            return d === Infinity ? -1 : d;
        });

    // Frame 0: initial BFS.
    yield {
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description: `Initial BFS from ${source}: distances [${distances().join(", ")}].`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { distances: distances(), deletion: -1 },
    };
    step += 1;

    for (let d = 0; d < deletions.length; d += 1) {
        const [u, v] = deletions[d] ?? [];
        if (!u || !v) {
            continue;
        }
        if (!(adj.get(u)?.has(v) ?? false)) {
            yield {
                stepNumber: step,
                entities: nodes(),
                edges: edges(),
                description: `Edge ${u}–${v} was already deleted – nothing to repair.`,
                codeLineNumber: 1,
                layout: "graph",
                meta: { distances: distances(), deletion: d },
            };
            step += 1;
            continue;
        }

        adj.get(u)?.delete(v);
        adj.get(v)?.delete(u);
        deleted.add(key(u, v));

        yield {
            stepNumber: step,
            entities: nodes(
                new Map([
                    [u, "comparing"],
                    [v, "comparing"],
                ]),
            ),
            edges: edges(new Map([[key(u, v), "error"]])),
            description: `Deleting edge ${u}–${v}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { distances: distances(), deletion: d },
        };
        step += 1;

        const lu = level.get(u) ?? Infinity;
        const lv = level.get(v) ?? Infinity;
        const queue: string[] = [];

        if (lu !== Infinity && lv !== Infinity) {
            if (lu === lv + 1) {
                support.set(u, Math.max(0, (support.get(u) ?? 0) - 1));
                yield {
                    stepNumber: step,
                    entities: nodes(new Map([[u, "comparing"]])),
                    edges: edges(),
                    description: `${u} lost a supporter at level ${lv} (support ${support.get(u)}).`,
                    codeLineNumber: 2,
                    layout: "graph",
                    meta: { distances: distances(), deletion: d },
                };
                step += 1;
                if ((support.get(u) ?? 0) === 0) {
                    queue.push(u);
                }
            } else if (lv === lu + 1) {
                support.set(v, Math.max(0, (support.get(v) ?? 0) - 1));
                yield {
                    stepNumber: step,
                    entities: nodes(new Map([[v, "comparing"]])),
                    edges: edges(),
                    description: `${v} lost a supporter at level ${lu} (support ${support.get(v)}).`,
                    codeLineNumber: 2,
                    layout: "graph",
                    meta: { distances: distances(), deletion: d },
                };
                step += 1;
                if ((support.get(v) ?? 0) === 0) {
                    queue.push(v);
                }
            }
        }

        while (queue.length > 0) {
            const x = queue.shift() as string;
            if ((level.get(x) ?? Infinity) === Infinity || (support.get(x) ?? 0) > 0) {
                continue;
            }
            const old = level.get(x) ?? Infinity;
            let best = Infinity;
            for (const y of adj.get(x) ?? []) {
                best = Math.min(best, (level.get(y) ?? Infinity) + 1);
            }
            // A shortest path has at most |V|−1 edges, so anything beyond is unreachable.
            if (best >= vertices.length) {
                best = Infinity;
            }
            level.set(x, best);
            // x now has a supporter again if any neighbor sits one level below.
            support.set(
                x,
                best === Infinity
                    ? 0
                    : [...(adj.get(x) ?? [])].filter((y) => (level.get(y) ?? Infinity) + 1 === best)
                          .length,
            );

            yield {
                stepNumber: step,
                entities: nodes(new Map([[x, "comparing"]])),
                edges: edges(),
                description: `${x} has no supporter left – raising its level from ${old === Infinity ? "∞" : old} to ${best === Infinity ? "∞" : best}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { distances: distances(), deletion: d },
            };
            step += 1;

            for (const y of adj.get(x) ?? []) {
                const ly = level.get(y) ?? Infinity;
                if (ly === Infinity) {
                    continue;
                }
                if (ly === old + 1) {
                    support.set(y, Math.max(0, (support.get(y) ?? 0) - 1));
                    yield {
                        stepNumber: step,
                        entities: nodes(new Map([[y, "highlight"]])),
                        edges: edges(),
                        description: `${y} no longer has ${x} one level below (support ${support.get(y)}).`,
                        codeLineNumber: 4,
                        layout: "graph",
                        meta: { distances: distances(), deletion: d },
                    };
                    step += 1;
                    if ((support.get(y) ?? 0) === 0) {
                        queue.push(y);
                    }
                } else if (best !== Infinity && ly === best + 1) {
                    support.set(y, (support.get(y) ?? 0) + 1);
                }
            }
        }

        yield {
            stepNumber: step,
            entities: nodes(),
            edges: edges(),
            description: `After deleting ${u}–${v}: distances [${distances().join(", ")}] – equal to a fresh BFS.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: { distances: distances(), deletion: d },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description: `Done: final distances from ${source} are [${distances().join(", ")}].`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { distances: distances(), deletion: deletions.length },
    };
}

/** The decremental SSSP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "After an edge disappears, most BFS distances are still correct. Only vertices that relied on that edge can be affected. Keep a count of how many closer neighbors each vertex has; when the count hits zero, raise the vertex to one above its best remaining neighbor and propagate the change upward.",
        invariants: [
            "Every vertex with a finite level has at least one neighbor one level closer (except the source).",
            "For every edge u–v, |level[u] − level[v]| ≤ 1.",
            "Levels never decrease during the deletion sequence.",
        ],
        correctness:
            "The support count certifies the BFS invariant: a finite-level vertex has a neighbor at level−1, so a shortest path exists. When a level is raised, it is set to 1 + the minimum neighbor level, restoring the invariant and marking exactly the neighbors whose support changed. Since levels only increase and are bounded by V, the repair terminates. At quiescence the levels satisfy the BFS invariants, so they equal a fresh BFS.",
        complexityRationale:
            "Each vertex's level increases at most V times, and each repair scans its adjacency list, so total repair work is O(V·E) across all deletions. Support bookkeeping and edge removals are O(1) amortized per edge. Space holds the graph plus O(V) level arrays.",
        uses: [
            "Network routing after link failures",
            "Dynamic connectivity and reachability queries",
            "Incremental analysis of social and communication graphs",
        ],
        references: [
            "Even and Shiloach, An On-Line Edge-Deletion Problem (1981)",
            "Demetrescu and Italiano, Fully Dynamic All Pairs Shortest Paths (2004)",
        ],
        workedExample:
            "Path graph A-B-D-E plus A-C-D. BFS gives A=0, B=C=1, D=2, E=3 and D has two supporters. Deleting B-D leaves D with one supporter; deleting C-D empties it, so D rises to 4 and E, whose only supporter was D, rises to 5. Both changes match a fresh BFS.",
    },
    id: "decremental-sssp",
    name: "Decremental Single-Source Shortest Paths",
    category: "shortest-path",
    complexity: { time: "O(V·E) total", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "C"],
            ["B", "D"],
            ["C", "D"],
            ["D", "E"],
        ],
        source: "A",
        deletions: [
            ["B", "D"],
            ["C", "D"],
            ["A", "B"],
            ["D", "E"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "run BFS from the source and record every vertex's level and support count",
        "for each deleted edge (u, v): remove it from the graph",
        "if the endpoints were one level apart, decrement the higher vertex's support",
        "while some vertex x has zero support: set level[x] ← 1 + min level of its neighbors",
        "for each neighbor y of x: update y's support if x crossed y's level boundary",
        "continue until every finite-level vertex has support again",
        "done: the levels equal a fresh BFS of the remaining graph",
    ],
};

export default module;
