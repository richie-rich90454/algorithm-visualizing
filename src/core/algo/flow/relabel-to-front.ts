/**
 * relabel-to-front.ts – Relabel-to-Front Maximum Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Relabel-to-front is the push–relabel maximum-flow algorithm with a specific
 * work order. It keeps the vertices (except source and sink) in a list. The
 * front vertex is *discharged*: while it has excess, it pushes along
 * admissible edges (height[u] = height[v] + 1) or, when none exist, relabels
 * itself to one above its lowest residual neighbor. A vertex that was
 * relabeled moves to the front of the list, which keeps the height labels
 * nearly monotone and gives O(V³) time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Node labels show `height` and current `excess`.
 *   - A pushed edge is BLUE (active); saturated edges turn CYAN (path).
 *   - The vertex being discharged is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Same preflow–push–relabel family as FIFO and highest-label, but the
 *     move-to-front rule is its own distinct ordering heuristic.
 *   - Heights only increase, and they never exceed 2·|V| − 1.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The relabel-to-front generator.
 *
 * @param input `{ vertices, edges, source, sink }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "C", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "C", 2],
        ["B", "C", 3],
        ["B", "T", 1],
        ["C", "T", 4],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";

    const index = new Map(vertices.map((label, i) => [label, i]));
    const n = vertices.length;
    const s = index.get(source) ?? 0;
    const t = index.get(sink) ?? n - 1;

    // Paired edge arrays: e and e^1 are the forward and reverse residual arcs.
    const to: number[] = [];
    const cap: number[] = [];
    const adj: number[][] = Array.from({ length: n }, () => []);
    const original: Array<{ forward: number; capacity: number; from: number; to: number }> = [];

    const addEdge = (u: number, v: number, capacity: number): number => {
        const forward = to.length;
        to.push(v);
        cap.push(capacity);
        adj[u]?.push(forward);
        to.push(u);
        cap.push(0);
        adj[v]?.push(forward + 1);
        return forward;
    };

    for (const [a, b, capacity] of edgeList) {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined) {
            continue;
        }
        const forward = addEdge(u, v, capacity);
        original.push({ forward, capacity, from: u, to: v });
    }

    const height = new Array<number>(n).fill(0);
    const excess = new Array<number>(n).fill(0);
    const current = new Array<number>(n).fill(0);
    const flowOn = new Array<number>(original.length).fill(0);

    let step = 0;

    const nodes = (active: number, states: Map<number, VisualEntity["state"]> = new Map()): VisualEntity[] =>
        vertices.map((label, i) => ({
            id: `node-${label}`,
            type: "node" as const,
            label: `${label} h${height[i]} e${excess[i]}`,
            value: label,
            state: states.get(i) ?? (i === active ? "comparing" : excess[i] > 0 ? "active" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, height: height[i] ?? 0, excess: excess[i] ?? 0 },
        }));

    const edges = (states: Map<number, VisualEntity["state"]> = new Map()): VisualEdge[] =>
        original.map((edge, i) => {
            const used = flowOn[i] ?? 0;
            return {
                id: `edge-${i}`,
                sourceId: `node-${vertices[edge.from]}`,
                targetId: `node-${vertices[edge.to]}`,
                label: `${used}/${edge.capacity}`,
                state: states.get(i) ?? (used >= edge.capacity ? "path" : used > 0 ? "visited" : "idle"),
                directed: true,
            };
        });

    // Frame 0: the untouched network.
    yield {
        stepNumber: step,
        entities: nodes(-1),
        edges: edges(),
        description: `Relabel-to-front from ${source} to ${sink} – saturating the source edges to build a preflow.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { flow: 0, heights: [...height] },
    };
    step += 1;

    // Preflow: saturate every source edge.
    height[s] = n;
    for (const e of adj[s] ?? []) {
        const amount = cap[e] ?? 0;
        if (amount <= 0) {
            continue;
        }
        const v = to[e] ?? 0;
        cap[e] = 0;
        cap[e ^ 1] = (cap[e ^ 1] ?? 0) + amount;
        excess[v] = (excess[v] ?? 0) + amount;
        excess[s] = (excess[s] ?? 0) - amount;
        const match = original.findIndex((edge) => edge.forward === e);
        if (match !== -1) {
            flowOn[match] = amount;
        }
    }

    // The work list excludes source and sink.
    const list: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (i !== s && i !== t) {
            list.push(i);
        }
    }

    yield {
        stepNumber: step,
        entities: nodes(-1),
        edges: edges(),
        description: `Preflow initialized – working list is [${list.map((i) => vertices[i]).join(", ")}].`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { flow: 0, heights: [...height] },
    };
    step += 1;

    // Discharge one vertex until its excess is zero.
    const discharge = function* (u: number): Generator<VisualFrame, boolean, unknown> {
        let relabeled = false;
        while ((excess[u] ?? 0) > 0) {
            const arc = adj[u]?.[current[u] ?? 0];
            if (arc !== undefined) {
                const v = to[arc] ?? 0;
                if ((cap[arc] ?? 0) > 0 && height[u] === (height[v] ?? 0) + 1) {
                    const amount = Math.min(excess[u] ?? 0, cap[arc] ?? 0);
                    cap[arc] = (cap[arc] ?? 0) - amount;
                    cap[arc ^ 1] = (cap[arc ^ 1] ?? 0) + amount;
                    excess[u] = (excess[u] ?? 0) - amount;
                    excess[v] = (excess[v] ?? 0) + amount;

                    const forward = arc % 2 === 0 ? arc : arc ^ 1;
                    const match = original.findIndex((edge) => edge.forward === forward);
                    if (match !== -1) {
                        flowOn[match] = Math.max(
                            0,
                            (flowOn[match] ?? 0) + (arc % 2 === 0 ? amount : -amount),
                        );
                    }

                    yield {
                        stepNumber: step,
                        entities: nodes(u, new Map([[v, "active"]])),
                        edges: edges(match === -1 ? new Map() : new Map([[match, "active"]])),
                        description: `Pushed ${amount} from ${vertices[u]} to ${vertices[v]} (heights ${height[u]} → ${height[v]}).`,
                        codeLineNumber: 3,
                        layout: "graph",
                        meta: { flow: excess[t] ?? 0, heights: [...height] },
                    };
                    step += 1;
                } else {
                    current[u] = (current[u] ?? 0) + 1;
                }
            } else {
                // No admissible arc: relabel to one above the lowest neighbor.
                let lowest = Infinity;
                for (const e of adj[u] ?? []) {
                    if ((cap[e] ?? 0) > 0) {
                        lowest = Math.min(lowest, height[to[e] ?? 0] ?? 0);
                    }
                }
                height[u] = lowest === Infinity ? (height[u] ?? 0) + 1 : lowest + 1;
                current[u] = 0;
                relabeled = true;

                yield {
                    stepNumber: step,
                    entities: nodes(u),
                    edges: edges(),
                    description: `Relabeled ${vertices[u]} to height ${height[u]} – no admissible edge remained.`,
                    codeLineNumber: 4,
                    layout: "graph",
                    meta: { flow: excess[t] ?? 0, heights: [...height] },
                };
                step += 1;
                return relabeled;
            }
        }
        return relabeled;
    };

    let cursor = 0;
    while (cursor < list.length) {
        const u = list[cursor] ?? 0;

        yield {
            stepNumber: step,
            entities: nodes(u),
            edges: edges(),
            description: `Discharging ${vertices[u]} with excess ${excess[u]}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { flow: excess[t] ?? 0, heights: [...height] },
        };
        step += 1;

        const oldHeight = height[u] ?? 0;
        yield* discharge(u);

        if ((height[u] ?? 0) > oldHeight) {
            // Move the relabeled vertex to the front of the list.
            list.splice(cursor, 1);
            list.unshift(u);
            cursor = 0;

            yield {
                stepNumber: step,
                entities: nodes(u),
                edges: edges(),
                description: `${vertices[u]} was relabeled and moved to the front of the list.`,
                codeLineNumber: 5,
                layout: "graph",
                meta: { flow: excess[t] ?? 0, heights: [...height] },
            };
            step += 1;
        } else {
            cursor += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: nodes(-1),
        edges: edges(),
        description: "Every vertex is discharged – no active vertex remains.",
        codeLineNumber: 6,
        layout: "graph",
        meta: { flow: excess[t] ?? 0, heights: [...height] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes(-1),
        edges: edges(),
        description: `Maximum flow from ${source} to ${sink} is ${excess[t] ?? 0}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: { flow: excess[t] ?? 0, heights: [...height] },
    };
}

/** The relabel-to-front module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Start by flooding the source's edges, then repeatedly fix the vertices that hold too much flow. A vertex with excess either pushes it down an admissible edge (one that steps exactly one height level down) or raises its own height until such an edge exists. Processing the list front to back and moving relabeled vertices to the front keeps the work local.",
        invariants: [
            "The residual network plus the current flow is a valid preflow: every vertex except the source has nonnegative excess.",
            "For every residual edge u→v, height[u] ≤ height[v] + 1.",
            "The source has height |V| and the sink has height 0.",
        ],
        correctness:
            "The height invariant is maintained by pushes (along height[v]+1 edges) and relabels (set to one above the lowest residual neighbor). No flow is ever lost, so any excess that cannot reach the sink must return to the source. When no active vertex remains, the preflow is a flow, and the height invariant certifies no augmenting path exists. Hence the excess at the sink is maximum by max-flow min-cut.",
        complexityRationale:
            "Heights only increase and are bounded by 2V−1, so relabels are O(V²) total. Each relabel resets the current arc, and each arc is scanned O(1) times between relabels, giving O(VE) saturated-push and scan work; the move-to-front list adds O(V) per relabel. The standard bound is O(V³).",
        uses: [
            "Maximum throughput in communication and transport networks",
            "Bipartite matching and other reductions solved as max flow",
            "Image segmentation graph cuts",
        ],
        references: [
            "Goldberg and Tarjan, A New Approach to the Maximum-Flow Problem (1988)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 26",
        ],
        workedExample:
            "Network S-A 3, S-B 2, A-B 1, A-C 2, B-C 3, B-T 1, C-T 4. The preflow sends 3 to A and 2 to B. Discharging A pushes 2 to C and 1 to B; B then pushes 1 to T and 3 to C; C pushes 4 to T. The final excess at T is 5, matching the minimum cut {S}.",
    },
    id: "relabel-to-front",
    name: "Relabel-to-Front Max Flow",
    category: "flow",
    complexity: { time: "O(V³)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "C", "T"],
        edges: [
            ["S", "A", 3],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "C", 2],
            ["B", "C", 3],
            ["B", "T", 1],
            ["C", "T", 4],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "saturate every edge out of s and set height[s] ← |V|",
        "build the list of vertices other than s and t",
        "take the front vertex u and discharge it",
        "while excess[u] > 0: push along an admissible edge u→v with height[u] = height[v] + 1",
        "if no admissible edge remains: relabel height[u] ← 1 + min height of residual neighbors",
        "if u was relabeled, move it to the front of the list",
        "continue until every vertex is discharged",
        "done: the excess at t equals the maximum flow value",
    ],
};

export default module;
