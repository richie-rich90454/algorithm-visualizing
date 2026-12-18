/**
 * temporally-repeated-flow.ts – Maximum Flow over Time
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a dynamic network every edge has a capacity *per time step* and a transit
 * time. The maximum flow over time problem asks how many units can reach the
 * sink by a deadline T. Ford and Fulkerson proved the answer is astonishingly
 * simple: compute a static flow f, then repeat it in time. A path with transit
 * time tau can be used T - tau + 1 times, so the value delivered is
 *
 *     (T + 1) * |f| - cost(f),    cost(f) = sum of tau(e) * f(e).
 *
 * The best static flow is the one maximizing that expression, found here by
 * successive shortest augmenting paths: after each augmentation the pair
 * (value, cost) is recorded and every record is scored.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * E * F) for the successive shortest path phase (F = flow value)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each edge shows "flow / capacity" and its transit time.
 *   - The current shortest residual path is CYAN (active).
 *   - Edges carrying flow at the end are GREEN (sorted).
 *   - Paths repeated in the schedule are listed in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Waiting at a vertex is free, which is why the temporally repeated flow is
 *     optimal for the single-source single-sink case.
 *   - The static flow is a min-cost flow: cost is convex in the value, so only
 *     augmentation breakpoints need to be scored.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeFlowNodes } from "./flow-util";

interface InputEdge {
    u: string;
    v: string;
    cap: number;
    time: number;
}

interface ResEdge {
    to: number;
    rev: number;
    cap: number;
    cost: number;
}

interface HistoryEntry {
    value: number;
    cost: number;
    snapshot: number[];
}

/**
 * The Temporally Repeated Flow generator.
 *
 * @param input `{ vertices, edges, source, sink, horizon }` where each edge is
 *        `[from, to, capacity, transit time]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
            source?: string;
            sink?: string;
            horizon?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeTuples: Array<[string, string, number, number]> = task.edges ?? [
        ["S", "A", 2, 1],
        ["S", "B", 1, 1],
        ["A", "B", 1, 1],
        ["A", "T", 1, 2],
        ["B", "T", 2, 1],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const horizon = task.horizon ?? 5;

    const inputEdges: InputEdge[] = edgeTuples.map(([u, v, cap, time]) => ({ u, v, cap, time }));
    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const n = vertices.length;
    const sourceIndex = index.get(source) ?? 0;
    const sinkIndex = index.get(sink) ?? n - 1;

    const nodes = makeFlowNodes(vertices);
    const adjacency: ResEdge[][] = Array.from({ length: n }, () => []);
    const edgeToOriginal = new Map<ResEdge, number>();
    const addResidual = (
        u: number,
        v: number,
        cap: number,
        cost: number,
        original: number,
    ): ResEdge => {
        const forward: ResEdge = { to: v, rev: (adjacency[v] ?? []).length, cap, cost };
        const backward: ResEdge = { to: u, rev: (adjacency[u] ?? []).length, cap: 0, cost: -cost };
        adjacency[u]?.push(forward);
        adjacency[v]?.push(backward);
        edgeToOriginal.set(forward, original);
        edgeToOriginal.set(backward, original);
        return forward;
    };
    const forwardRefs = inputEdges.map((edge, i) =>
        addResidual(index.get(edge.u) ?? 0, index.get(edge.v) ?? 0, edge.cap, edge.time, i),
    );

    const makeEdges = (flow: number[] | undefined, active: Set<number>): VisualEdge[] =>
        inputEdges.map((edge, i) => {
            const carried = flow ? (flow[i] ?? 0) : 0;
            return {
                id: `edge-${i}`,
                sourceId: `node-${edge.u}`,
                targetId: `node-${edge.v}`,
                label: flow
                    ? `${carried}/${edge.cap} (τ${edge.time})`
                    : `${edge.cap} (τ${edge.time})`,
                state: active.has(i) ? "active" : carried > 0 ? "sorted" : "idle",
                directed: true,
            };
        });

    let step = 0;
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: makeEdges(undefined, new Set()),
        description: `Dynamic network from ${source} to ${sink} with horizon T = ${horizon} – each edge has a per-step capacity and a transit time.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { horizon, vertices: n, edges: inputEdges.length },
    };
    step += 1;

    const history: HistoryEntry[] = [{ value: 0, cost: 0, snapshot: inputEdges.map(() => 0) }];
    let value = 0;
    let cost = 0;

    for (;;) {
        // Bellman-Ford on the residual graph, deterministic by vertex order.
        const dist = new Array<number>(n).fill(Infinity);
        const parentEdge: Array<ResEdge | undefined> = new Array(n);
        const parentNode = new Array<number>(n).fill(-1);
        dist[sourceIndex] = 0;
        for (let round = 0; round < n - 1; round += 1) {
            let changed = false;
            for (let u = 0; u < n; u += 1) {
                if (dist[u] === Infinity) {
                    continue;
                }
                for (const edge of adjacency[u] ?? []) {
                    if (edge.cap <= 0) {
                        continue;
                    }
                    const next = (dist[u] as number) + edge.cost;
                    if (next < (dist[edge.to] ?? Infinity)) {
                        dist[edge.to] = next;
                        parentEdge[edge.to] = edge;
                        parentNode[edge.to] = u;
                        changed = true;
                    }
                }
            }
            if (!changed) {
                break;
            }
        }

        if (!Number.isFinite(dist[sinkIndex])) {
            break;
        }

        const pathNodes: number[] = [];
        const pathSet = new Set<number>();
        let bottleneck = Infinity;
        for (let v = sinkIndex; v !== sourceIndex; v = parentNode[v] ?? sourceIndex) {
            const edge = parentEdge[v];
            if (!edge) {
                break;
            }
            pathNodes.push(v);
            bottleneck = Math.min(bottleneck, edge.cap);
            const original = edgeToOriginal.get(edge);
            if (original !== undefined) {
                pathSet.add(original);
            }
        }
        pathNodes.push(sourceIndex);
        pathNodes.reverse();
        if (!Number.isFinite(bottleneck)) break;

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeEdges(undefined, pathSet),
            description: `Shortest residual path ${pathNodes.map((v) => vertices[v]).join(" → ")} with transit cost ${dist[sinkIndex]}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { value, cost, pathCost: dist[sinkIndex] as number },
        };
        step += 1;

        for (let v = sinkIndex; v !== sourceIndex; v = parentNode[v] ?? sourceIndex) {
            const edge = parentEdge[v];
            if (!edge) {
                break;
            }
            edge.cap -= bottleneck;
            const reverse = adjacency[v]?.[edge.rev];
            if (reverse) {
                reverse.cap += bottleneck;
            }
        }

        value += bottleneck;
        cost += bottleneck * (dist[sinkIndex] as number);
        const snapshot = forwardRefs.map((forward, i) => (inputEdges[i]?.cap ?? 0) - forward.cap);
        history.push({ value, cost, snapshot });

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeEdges(snapshot, new Set()),
            description: `Augmented ${bottleneck} unit(s) – static flow value ${value}, transit cost ${cost}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { value, cost, augmentations: history.length - 1 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: makeEdges(history[history.length - 1]?.snapshot, new Set()),
        description: "No residual source-to-sink path remains – the static flow is maximum.",
        codeLineNumber: 1,
        layout: "graph",
        meta: { value, cost },
    };
    step += 1;

    const scored = history.map((entry) => ({
        ...entry,
        score: (horizon + 1) * entry.value - entry.cost,
    }));
    const table = scored.map((entry) => `f=${entry.value}: ${entry.score}`).join(", ");
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: makeEdges(undefined, new Set()),
        description: `Score every breakpoint with (T + 1)·f − cost: ${table}.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { table },
    };
    step += 1;

    let best = scored[0] ?? { value: 0, cost: 0, snapshot: [], score: 0 };
    for (const entry of scored) {
        if (entry.score > best.score) {
            best = entry;
        }
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: makeEdges(best.snapshot, new Set()),
        description: `Best static flow has value ${best.value} and cost ${best.cost}, delivering ${best.score} unit(s) by time ${horizon}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { bestValue: best.value, bestCost: best.cost, score: best.score },
    };
    step += 1;

    // Decompose the best snapshot into simple source-to-sink paths.
    const remaining = [...best.snapshot];
    const outgoing: Array<Array<{ to: number; edgeIndex: number }>> = Array.from(
        { length: n },
        () => [],
    );
    inputEdges.forEach((edge, edgeIndex) => {
        outgoing[index.get(edge.u) ?? 0]?.push({ to: index.get(edge.v) ?? 0, edgeIndex });
    });
    const paths: Array<{ nodes: number[]; amount: number; transit: number }> = [];
    for (;;) {
        const parent = new Array<number>(n).fill(-2);
        parent[sourceIndex] = -1;
        const queue: number[] = [sourceIndex];
        while (queue.length > 0 && parent[sinkIndex] === -2) {
            const u = queue.shift() as number;
            for (const { to, edgeIndex } of outgoing[u] ?? []) {
                if ((remaining[edgeIndex] ?? 0) > 0 && parent[to] === -2) {
                    parent[to] = edgeIndex;
                    queue.push(to);
                }
            }
        }
        if ((parent[sinkIndex] ?? -2) === -2) {
            break;
        }
        const usedEdges: number[] = [];
        let amount = Infinity;
        for (let v = sinkIndex, guard = 0; v !== sourceIndex && guard <= n; guard += 1) {
            const edgeIndex = parent[v] as number;
            usedEdges.push(edgeIndex);
            amount = Math.min(amount, remaining[edgeIndex] ?? 0);
            v = index.get(inputEdges[edgeIndex]?.u ?? "") ?? 0;
        }
        usedEdges.reverse();
        if (!Number.isFinite(amount) || amount <= 0) break;
        let transit = 0;
        for (const edgeIndex of usedEdges) {
            remaining[edgeIndex] = (remaining[edgeIndex] ?? 0) - amount;
            transit += inputEdges[edgeIndex]?.time ?? 0;
        }
        paths.push({
            nodes: [
                sourceIndex,
                ...usedEdges.map((edgeIndex) => index.get(inputEdges[edgeIndex]?.v ?? "") ?? 0),
            ],
            amount,
            transit,
        });
    }

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: makeEdges(best.snapshot, new Set()),
        description: `Decomposed the static flow into ${paths.length} path(s): ${paths.map((path) => `${path.nodes.map((v) => vertices[v]).join("→")} ×${path.amount}`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            paths: paths
                .map((path) => `${path.nodes.map((v) => vertices[v]).join("→")} x${path.amount}`)
                .join("; "),
        },
    };
    step += 1;

    const schedule = paths.map((path) => ({
        route: path.nodes.map((v) => vertices[v]).join("→"),
        amount: path.amount,
        transit: path.transit,
        repeats: Math.max(0, horizon - path.transit + 1),
    }));
    const total = schedule.reduce((sum, entry) => sum + entry.amount * entry.repeats, 0);
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: makeEdges(best.snapshot, new Set()),
        description: `Temporally repeated schedule: ${schedule.map((entry) => `${entry.route} ×${entry.repeats}`).join(", ")} – total ${total} unit(s) by time ${horizon}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            total,
            value: total,
            schedule: schedule.map((entry) => `${entry.route} x${entry.repeats}`).join("; "),
        },
    };
}

/** The Temporally Repeated Flow module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A static flow can be replayed over time: send a path's flow at every time step that still lets it arrive before the deadline. A path of transit time tau is usable T - tau + 1 times, so the delivered amount is (T + 1) times the flow value minus the transit cost. The best static flow is a min-cost flow, and scoring its augmentation breakpoints finds the optimum.",
        invariants: [
            "Every recorded pair (value, cost) is the minimum cost for that flow value.",
            "The static flow is feasible: it respects every capacity.",
            "The repeated schedule respects per-step capacities because each repetition uses an edge at a distinct time offset.",
        ],
        correctness:
            "Ford and Fulkerson's flow-over-time theorem states that an optimal temporally repeated flow is optimal for the dynamic problem when storage is allowed. For a fixed static flow, repeating each path T - tau + 1 times delivers exactly (T + 1)|f| - cost(f). Since cost(f) is convex in the value, its maximum against the linear term occurs at an augmentation breakpoint, and all breakpoints are scored, so the best one is globally optimal.",
        complexityRationale:
            "Each augmentation runs Bellman-Ford in O(V * E) and there are at most F augmentations, giving O(V * E * F). Path decomposition and scheduling scan the edges once more. Residual adjacency and bookkeeping use O(V + E) space.",
        uses: [
            "Evacuation and deadline-constrained delivery planning",
            "Dynamic traffic assignment over a time horizon",
            "Bulk data transfer scheduling on a network with latencies",
        ],
        references: [
            'Ford and Fulkerson, "Constructing Maximal Dynamic Flows from Static Network Flows", Management Science, 1958',
            'Skutella, "An Introduction to Network Flows over Time", 2009',
        ],
        workedExample:
            "For S→A (2,1), S→B (1,1), A→B (1,1), A→T (1,2), B→T (2,1) and T = 5: the min-cost flow of value 3 costs 1·0 + 2·1 + 1·2 = 4, so the score is 6·3 − 4 = 14. The time-expanded network confirms 14 units can reach T by time 5.",
    },
    id: "temporally-repeated-flow",
    name: "Temporally Repeated Flow",
    category: "flow",
    complexity: { time: "O(V·E·F)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 2, 1],
            ["S", "B", 1, 1],
            ["A", "B", 1, 1],
            ["A", "T", 1, 2],
            ["B", "T", 2, 1],
        ],
        source: "S",
        sink: "T",
        horizon: 5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the residual network: capacity and transit time per edge",
        "while some source-to-sink path remains in the residual graph",
        "find the path with least total transit time (Bellman-Ford)",
        "augment its bottleneck; record the pair (flow value, cost)",
        "score every record: (T + 1)·value − cost",
        "keep the record with the largest score",
        "decompose that static flow into source-to-sink paths",
        "repeat each path T − τ + 1 times; report the total",
    ],
};

export default module;
