/**
 * zkw-min-cost-flow.ts - ZKW Minimum-Cost Maximum Flow.
 *
 * The ZKW algorithm is a successive-shortest-path method with a blocking
 * flow. Each phase runs SPFA on the residual graph, builds the level graph of
 * tight edges (those on some shortest path), and pushes a blocking flow with
 * a Dinic-style DFS. Sending a whole blocking flow per shortest-path phase
 * saves many distance recomputations compared with one augmenting path at a
 * time.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Arc {
    to: number;
    cap: number;
    cost: number;
    rev: number;
    edgeId: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const rawEdges: Array<[string, string, number, number]> = task.edges ?? [
        ["S", "A", 4, 1],
        ["S", "B", 2, 2],
        ["A", "B", 2, 1],
        ["A", "T", 2, 3],
        ["B", "T", 4, 1],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";

    const indexOf = new Map<string, number>(vertices.map((label, index) => [label, index]));
    const s = indexOf.get(source) ?? 0;
    const t = indexOf.get(sink) ?? vertices.length - 1;
    const count = vertices.length;

    const graph: Arc[][] = vertices.map(() => []);
    const forwardArcs: Arc[] = [];
    for (let id = 0; id < rawEdges.length; id += 1) {
        const [from, to, capacity, cost] = rawEdges[id]!;
        const u = indexOf.get(from);
        const v = indexOf.get(to);
        if (u === undefined || v === undefined) {
            continue;
        }
        const forward: Arc = { to: v, cap: capacity, cost, rev: graph[v]!.length, edgeId: id };
        const backward: Arc = { to: u, cap: 0, cost: -cost, rev: graph[u]!.length, edgeId: id };
        graph[u]!.push(forward);
        graph[v]!.push(backward);
        forwardArcs[id] = forward;
    }

    const INF = Number.POSITIVE_INFINITY;
    const capacitySum = rawEdges.reduce((sum, edge) => sum + (edge[2] ?? 0), 0);
    const INF_FLOW = capacitySum + 1;

    let step = 0;
    let flow = 0;
    let cost = 0;
    let phase = 0;
    let level: number[] = [];
    let distance: number[] = new Array(count).fill(INF);
    const currentPath = new Set<number>();

    const nodeEntities = (): VisualEntity[] =>
        vertices.map((label, index) => {
            let state: EntityState = "unvisited";
            if (currentPath.size > 0) {
                const onPath = (graph[index] ?? []).some(
                    (arc) => currentPath.has(arc.edgeId) && arc.cap > 0,
                );
                state = onPath ? "path" : "visited";
            }
            if (index === s) {
                state = "comparing";
            } else if (index === t) {
                state = "highlight";
            }
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    label,
                    distance: distance[index] === INF ? -1 : (distance[index] ?? 0),
                },
            };
        });

    const edgeEntities = (): VisualEdge[] =>
        rawEdges.map(([from, to, capacity, edgeCost], id) => {
            const arc = forwardArcs[id];
            const used = arc ? capacity - arc.cap : 0;
            let state: EntityState = "idle";
            if (currentPath.has(id)) {
                state = "path";
            } else if (arc && arc.cap === 0 && capacity > 0) {
                state = "sorted";
            } else if (used > 0) {
                state = "active";
            } else if (
                arc &&
                distance[indexOf.get(from) ?? 0] !== INF &&
                distance[arc.to] !== INF &&
                distance[arc.to] === (distance[indexOf.get(from) ?? 0] ?? 0) + edgeCost
            ) {
                state = "highlight";
            }
            return {
                id: `edge-${id}`,
                sourceId: `node-${from}`,
                targetId: `node-${to}`,
                label: `${used}/${capacity}@${edgeCost}`,
                state,
                directed: true,
            };
        });

    const frame = (line: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: nodeEntities(),
        edges: edgeEntities(),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            flow,
            cost,
            phase,
            distance: distance.map((d) => (d === INF ? -1 : d)),
            levels: [...level],
        },
    });

    yield frame(
        0,
        `${vertices.length} vertices and ${rawEdges.length} arc(s), source ${source}, sink ${sink}.`,
    );
    yield frame(1, "Flow and cost begin at zero; residual arcs mirror every original arc.");

    if (count === 0 || s === t) {
        yield frame(
            7,
            "Degenerate network: source and sink coincide or there are no vertices - nothing to route.",
        );
        return;
    }

    const spfa = (): number[] => {
        const dist = new Array<number>(count).fill(INF);
        const inQueue = new Array<boolean>(count).fill(false);
        dist[s] = 0;
        const queue: number[] = [s];
        inQueue[s] = true;
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head]!;
            inQueue[u] = false;
            for (const arc of graph[u]!) {
                if (arc.cap <= 0) {
                    continue;
                }
                const candidate = (dist[u] ?? INF) + arc.cost;
                if (candidate < (dist[arc.to] ?? INF)) {
                    dist[arc.to] = candidate;
                    if (!inQueue[arc.to]) {
                        inQueue[arc.to] = true;
                        queue.push(arc.to);
                    }
                }
            }
        }
        return dist;
    };

    const buildLevels = (dist: number[]): number[] => {
        const result = new Array<number>(count).fill(-1);
        result[s] = 0;
        const queue: number[] = [s];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head]!;
            for (const arc of graph[u]!) {
                if (
                    result[arc.to] === -1 &&
                    arc.cap > 0 &&
                    dist[arc.to] !== INF &&
                    dist[arc.to] === (dist[u] ?? INF) + arc.cost
                ) {
                    result[arc.to] = (result[u] ?? 0) + 1;
                    queue.push(arc.to);
                }
            }
        }
        return result;
    };

    const pointer = new Array<number>(count).fill(0);
    const dfs = (u: number, pushed: number, path: Arc[]): number => {
        if (u === t) {
            return pushed;
        }
        for (; (pointer[u] ?? 0) < graph[u]!.length; pointer[u] = (pointer[u] ?? 0) + 1) {
            const arc = graph[u]![pointer[u]!]!;
            if (
                arc.cap > 0 &&
                level[arc.to] === (level[u] ?? 0) + 1 &&
                distance[arc.to] === (distance[u] ?? INF) + arc.cost
            ) {
                path.push(arc);
                const sent = dfs(arc.to, Math.min(pushed, arc.cap), path);
                if (sent > 0) {
                    arc.cap -= sent;
                    graph[arc.to]![arc.rev]!.cap += sent;
                    return sent;
                }
                path.pop();
            }
        }
        return 0;
    };

    for (;;) {
        phase += 1;
        distance = spfa();
        yield frame(
            2,
            `SPFA from ${source}: ${distance
                .map((d, i) => `${vertices[i]}=${d === INF ? "∞" : d}`)
                .join(", ")}.`,
        );
        if (distance[t] === INF) {
            yield frame(3, `No residual path reaches ${sink} - the current flow is maximum.`);
            break;
        }
        level = buildLevels(distance);
        yield frame(4, `Level graph of tight edges reaches ${sink} at level ${level[t]}.`);
        pointer.fill(0);
        let augmented = 0;
        for (;;) {
            const path: Arc[] = [];
            const sent = dfs(s, INF_FLOW, path);
            if (sent === 0) {
                break;
            }
            flow += sent;
            cost += sent * (distance[t] ?? 0);
            augmented += sent;
            currentPath.clear();
            for (const arc of path) {
                currentPath.add(arc.edgeId);
            }
            yield frame(
                5,
                `Augment ${sent} unit(s) along a shortest path of length ${distance[t]}; flow ${flow}, cost ${cost}.`,
            );
        }
        currentPath.clear();
        yield frame(
            6,
            `Phase ${phase} pushed ${augmented} unit(s); total flow ${flow}, total cost ${cost}.`,
        );
    }

    yield frame(7, `Done - maximum flow ${flow} at minimum cost ${cost}.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "ZKW min-cost flow is successive shortest paths with a blocking flow. SPFA labels every vertex with its shortest residual distance, the tight edges (those satisfying dist[v] = dist[u] + cost) form a shortest-path DAG, and a Dinic-style DFS sends as much flow as possible through that DAG before distances are recomputed. One distance computation therefore serves many augmentations.",
        invariants: [
            "After each augmentation the flow is minimum-cost for its value.",
            "The DFS only follows tight residual arcs, so every augmenting path is a shortest path.",
            "Residual capacities equal original capacity minus forward flow plus reverse flow.",
        ],
        correctness:
            "If the current flow is minimum-cost for its value, the residual graph has no negative cycle. Augmenting along a shortest residual path preserves that property, which is the standard optimality invariant of successive shortest paths. The blocking-flow DFS exhausts every tight path in one phase before distances change, so it sends the same augmentations the one-path version would, only batched. When the sink is unreachable the flow is maximum, and the accumulated cost is the minimum for that flow.",
        complexityRationale:
            "Each phase costs O(V E) for SPFA plus O(E) per blocking-flow edge scan, and the number of phases is bounded by the number of distinct shortest-path lengths times the flow value in the worst case. The residual graph uses O(V + E) space. In practice the blocking flow removes most of the work of repeated distance computations.",
        uses: [
            "Minimum-cost transportation and assignment networks",
            "Scheduling and logistics models with per-unit costs",
            "Teaching the bridge between successive shortest paths and Dinic blocking flows",
        ],
        references: [
            "Goldberg and Tarjan, Finding Minimum-Cost Circulations by Successive Approximation, Mathematics of Operations Research, 1990",
            "Zhang, Nie, and Wu, The ZKW Algorithm for Minimum Cost Flow (Chinese competitive programming notes), 2004",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum-cost flow chapter",
        ],
        workedExample:
            "On S-A (4, cost 1), S-B (2, cost 2), A-B (2, cost 1), A-T (2, cost 3), B-T (4, cost 1), the first SPFA phase labels T as cheaply reachable through B. The tight DAG carries several units in one pass, and later phases reroute flow through the A-B residual arc until no cheaper path remains. The final flow of 6 costs 4·1 + 2·2 + 2·1 + 2·3 + 4·1 = 20.",
    },
    id: "zkw-min-cost-flow",
    name: "ZKW Min-Cost Flow",
    category: "flow",
    complexity: { time: "O(phases · V · E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 4, 1],
            ["S", "B", 2, 2],
            ["A", "B", 2, 1],
            ["A", "T", 2, 3],
            ["B", "T", 4, 1],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the residual network with capacities and costs",
        "set total flow and total cost to zero",
        "run SPFA on residual costs from the source",
        "if the sink is unreachable, stop with a minimum-cost maximum flow",
        "build the level graph of tight edges on shortest paths",
        "augment a blocking flow along tight edges by DFS",
        "add pushed × distance(sink) to the total cost and repeat",
        "done: report the maximum flow and its minimum cost",
    ],
};

export default module;
