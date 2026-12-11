/**
 * shortest-hyperpath.ts – Shortest Hyperpath (Knuth's Generalized Dijkstra)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hypergraph has hyperedges with several tails and one head. The cost of
 * deriving the head is the hyperedge weight plus the cost of every tail, so
 * the shortest-derivation distances satisfy
 *
 *   dist[head] = min over hyperedges h of ( weight(h) + Σ dist[tail] ).
 *
 * This is a monotone system, and Knuth's algorithm solves it exactly for
 * nonnegative weights by generalizing Dijkstra: settle vertices in increasing
 * distance, accumulate each hyperedge's tail sum, and when the last tail is
 * settled the head becomes a candidate. It is the engine behind shortest
 * derivations in context-free grammars and optimal AND-OR evaluation orders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + H)·log V + Σ|tail(h)|) – one settle per vertex
 *   Space: O(V + H + Σ|tail(h)|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A settled vertex is GREEN (sorted); the current minimum is YELLOW.
 *   - Hyperedges are drawn as one edge per tail, labeled with the weight.
 *   - Edges of the final derivation tree are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires nonnegative hyperedge weights.
 *   - Handles cyclic hypergraphs, unlike a plain acyclic AND-OR search.
 *   - With only single-tail hyperedges it reduces to ordinary Dijkstra.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Hyperedge {
    tail: string[];
    head: string;
    weight: number;
}

/** Build node entities with distance labels and state overrides. */
function makeNodes(
    vertices: string[],
    dist: Map<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => {
        const d = dist.get(label) ?? Infinity;
        return {
            id: `node-${label}`,
            type: "node" as const,
            label: d === Infinity ? label : `${label}(${d})`,
            value: label,
            state: states.get(label) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, distance: d === Infinity ? -1 : d },
        };
    });
}

/** Build one directed edge per (tail, head) pair of each hyperedge. */
function makeEdges(
    hyperedges: Hyperedge[],
    states: Map<string, EntityState> = new Map(),
): VisualEdge[] {
    const edges: VisualEdge[] = [];
    hyperedges.forEach((hyperedge, h) => {
        hyperedge.tail.forEach((tail, t) => {
            edges.push({
                id: `hyper-${h}-${t}`,
                sourceId: `node-${tail}`,
                targetId: `node-${hyperedge.head}`,
                label: String(hyperedge.weight),
                state: states.get(`${h}-${t}`) ?? "idle",
                directed: true,
            });
        });
    });
    return edges;
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; hyperedges?: Hyperedge[] } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const hyperedges: Hyperedge[] = task.hyperedges ?? [
        { tail: [], head: "A", weight: 2 },
        { tail: [], head: "B", weight: 3 },
        { tail: ["A"], head: "C", weight: 1 },
        { tail: ["A", "B"], head: "D", weight: 2 },
        { tail: ["C", "D"], head: "E", weight: 1 },
    ];

    const n = vertices.length;
    const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
    const remaining = hyperedges.map((hyperedge) => hyperedge.tail.length);
    const sums = hyperedges.map(() => 0);
    const incident = new Map<string, number[]>(vertices.map((v) => [v, []]));
    hyperedges.forEach((hyperedge, h) => {
        for (const tail of hyperedge.tail) {
            incident.get(tail)?.push(h);
        }
    });

    const settled = new Set<string>();
    let step = 0;
    let activeVertex = "";
    let activeHyperedge = -1;
    let treeKeys = new Set<string>();

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeStates = new Map<string, EntityState>();
        for (const v of settled) {
            nodeStates.set(v, "sorted");
        }
        if (activeVertex) {
            nodeStates.set(activeVertex, "active");
        }
        const edgeStates = new Map<string, EntityState>();
        for (const key of treeKeys) {
            edgeStates.set(key, "path");
        }
        if (activeHyperedge >= 0) {
            const hyperedge = hyperedges[activeHyperedge];
            hyperedge?.tail.forEach((_, t) => {
                edgeStates.set(`${activeHyperedge}-${t}`, "active");
            });
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, dist, nodeStates),
            edges: makeEdges(hyperedges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: n,
                hyperedges: hyperedges.length,
                settled: settled.size,
                ...meta,
            },
        };
    };

    yield snap("Initialize every distance to ∞ and read the hyperedges.", 0);
    step += 1;

    yield snap(
        `Each hyperedge starts with all ${hyperedges.reduce((sum, h) => sum + h.tail.length, 0)} tail slots unsettled and a running sum of 0.`,
        1,
        { pending: remaining.reduce((sum, value) => sum + value, 0) },
    );
    step += 1;

    // Base hyperedges with no tails are available immediately.
    hyperedges.forEach((hyperedge, h) => {
        if (hyperedge.tail.length === 0) {
            if (hyperedge.weight < (dist.get(hyperedge.head) ?? Infinity)) {
                dist.set(hyperedge.head, hyperedge.weight);
            }
        }
    });

    for (;;) {
        let u: string | null = null;
        let best = Infinity;
        for (const vertex of vertices) {
            if (!settled.has(vertex) && (dist.get(vertex) ?? Infinity) < best) {
                best = dist.get(vertex) ?? Infinity;
                u = vertex;
            }
        }
        if (u === null) {
            break;
        }
        settled.add(u);
        activeVertex = u;
        activeHyperedge = -1;

        yield snap(`Settle ${u} with shortest derivation cost ${best}.`, 2, {
            vertex: u,
            distance: best,
        });
        step += 1;

        for (const h of incident.get(u) ?? []) {
            const hyperedge = hyperedges[h] as Hyperedge;
            sums[h] = (sums[h] ?? 0) + (dist.get(u) ?? 0);
            remaining[h] = (remaining[h] ?? 1) - 1;
            activeHyperedge = h;
            yield snap(
                `Tail ${u} of hyperedge ${hyperedge.tail.join("+")} → ${hyperedge.head} settles; running sum ${sums[h]}.`,
                3,
                { hyperedge: h, sum: sums[h] ?? 0, pending: remaining[h] ?? 0 },
            );
            step += 1;

            if (remaining[h] === 0) {
                const candidate = hyperedge.weight + (sums[h] ?? 0);
                if (candidate < (dist.get(hyperedge.head) ?? Infinity)) {
                    dist.set(hyperedge.head, candidate);
                    yield snap(
                        `All tails ready: relax ${hyperedge.head} to ${candidate} = ${hyperedge.weight} + ${sums[h]}.`,
                        4,
                        { hyperedge: h, distance: candidate },
                    );
                    step += 1;
                    yield snap(`Push ${hyperedge.head} with distance ${candidate}.`, 5, {
                        vertex: hyperedge.head,
                        distance: candidate,
                    });
                    step += 1;
                }
            }
        }
        activeHyperedge = -1;
    }

    // Reconstruct the derivation tree for the farthest settled vertex.
    let root = "";
    let rootDistance = -1;
    for (const vertex of vertices) {
        const d = dist.get(vertex) ?? Infinity;
        if (settled.has(vertex) && d !== Infinity && d > rootDistance) {
            rootDistance = d;
            root = vertex;
        }
    }
    const guard = new Set<string>();
    const expand = (vertex: string): void => {
        if (guard.has(vertex)) {
            return;
        }
        guard.add(vertex);
        let chosen: Hyperedge | null = null;
        let chosenIndex = -1;
        hyperedges.forEach((hyperedge, h) => {
            if (hyperedge.head !== vertex) {
                return;
            }
            const total =
                hyperedge.weight +
                hyperedge.tail.reduce((sum, tail) => sum + (dist.get(tail) ?? Infinity), 0);
            if (total === dist.get(vertex)) {
                chosen = hyperedge;
                chosenIndex = h;
            }
        });
        if (!chosen) {
            return;
        }
        (chosen as Hyperedge).tail.forEach((tail, t) => {
            treeKeys.add(`${chosenIndex}-${t}`);
            expand(tail);
        });
    };
    if (root) {
        expand(root);
    }

    const distances = Object.fromEntries(
        vertices.map((v) => {
            const d = dist.get(v) ?? Infinity;
            return [v, d === Infinity ? null : d];
        }),
    );

    yield snap(
        root
            ? `Derivation tree for ${root}: edges in cyan, total cost ${rootDistance}.`
            : "No vertex is reachable from the base hyperedges.",
        6,
        {
            root: root || null,
            distances: distances as Record<string, MetaValue>,
            done: true,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each hyperedge as a recipe: once every ingredient is ready, the dish can be made at the recipe's cost plus the ingredients' costs. Settle ingredients from cheapest to dearest, exactly like Dijkstra, and watch each recipe's counter tick down until it fires.",
        invariants: [
            "Settled vertices have final shortest derivation costs.",
            "For an unsettled hyperedge, the running sum is the cost of its already-settled tails and the counter is the number of unsettled ones.",
            "Every candidate pushed to the head is the exact cost of one complete derivation.",
        ],
        correctness:
            "The same exchange argument as Dijkstra applies. Take the unsettled vertex u with minimum tentative distance. Any other derivation of u must use a hyperedge whose last tail is unsettled and has distance at least that of u, and weights are nonnegative, so it cannot be cheaper. Settling u is safe. When a hyperedge's last tail settles, its candidate is the exact cost of that derivation, so every relaxation is justified. Induction over the settle order gives optimal distances.",
        complexityRationale:
            "Each vertex settles once and each hyperedge tail is processed once, so the total is O(V + Σ|tail|) work plus heap or scan overhead of O((V + H)·log V) with a heap. Distances, counters, and incidence lists use O(V + H + Σ|tail|) space.",
        uses: [
            "Shortest derivation in context-free grammars and parsing",
            "Optimal evaluation of AND-OR circuits and query plans",
            "Cost-based plan selection in deductive databases",
        ],
        references: [
            "Knuth, A generalization of Dijkstra's algorithm (1977)",
            "Ramalingam and Reps, An incremental algorithm for a generalization of the shortest-path problem (1996)",
            "Gallo, Longo, Pallottino, and Nguyen, Directed hypergraphs and applications (1993)",
        ],
        workedExample:
            "Base recipes give A cost 2 and B cost 3. The recipe A → C costs 1, so C is 3. The recipe A + B → D costs 2, so D is 2 + 2 + 3 = 7. The recipe C + D → E costs 1, so E is 1 + 3 + 7 = 11.",
    },
    id: "shortest-hyperpath",
    name: "Shortest Hyperpath",
    category: "shortest-path",
    complexity: { time: "O((V + H)·log V + Σ|tail|)", space: "O(V + H + Σ|tail|)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        hyperedges: [
            { tail: [], head: "A", weight: 2 },
            { tail: [], head: "B", weight: 3 },
            { tail: ["A"], head: "C", weight: 1 },
            { tail: ["A", "B"], head: "D", weight: 2 },
            { tail: ["C", "D"], head: "E", weight: 1 },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize dist[v] ← ∞, dist[base] ← weight and a queue with the base heads",
        "for each hyperedge h, track the number of unsettled tails and their cost sum",
        "pop the unsettled vertex u with the smallest distance and settle it",
        "for each hyperedge h with u in its tail: add dist[u] to its sum",
        "when every tail of h is settled, relax dist[head] ← min(dist[head], weight(h) + sum)",
        "push the head if its distance improves, and repeat until the queue is empty",
        "return the shortest hyperpath distances to every vertex",
    ],
};

export default module;
