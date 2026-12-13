/**
 * maximum-flow-with-vertex-capacities.ts – Node-capacitated maximum flow
 *
 * Each vertex can carry only so much flow, so the network is transformed by
 * splitting every vertex v into v_in → v_out with capacity cap(v). Original
 * edges become u_out → v_in. A maximum flow on the split network equals the
 * minimum vertex cut of the original, by Menger's theorem. Augmenting paths
 * are found with breadth-first search (Edmonds-Karp).
 *
 * Time:  O(V·E²) on the split network
 * Space: O(V + E)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    nodeCaps?: Record<string, number>;
    source?: string;
    sink?: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "C", "T"];
    const edgeSpec: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "C", 2],
        ["B", "C", 3],
        ["B", "T", 1],
        ["C", "T", 4],
    ];
    const nodeCaps = task.nodeCaps ?? { A: 2, B: 2, C: 1 };
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";

    const big = edgeSpec.reduce((sum, [, , cap]) => sum + cap, 0) +
        Object.values(nodeCaps).reduce((sum, cap) => sum + cap, 0) + 1;
    const capOf = (vertex: string): number => nodeCaps[vertex] ?? big;

    const residual = new Map<string, Map<string, number>>();
    const touch = (vertex: string): Map<string, number> => {
        let row = residual.get(vertex);
        if (!row) {
            row = new Map();
            residual.set(vertex, row);
        }
        return row;
    };
    const addResidual = (a: string, b: string, amount: number): void => {
        const row = touch(a);
        row.set(b, (row.get(b) ?? 0) + amount);
    };
    const addArc = (a: string, b: string, capacity: number): void => {
        addResidual(a, b, capacity);
        touch(b);
    };

    const inNode = (vertex: string): string => `${vertex}#in`;
    const outNode = (vertex: string): string => `${vertex}#out`;

    for (const vertex of vertices) {
        addArc(inNode(vertex), outNode(vertex), capOf(vertex));
    }
    const edgeIndexByKey = new Map<string, { index: number; sign: number }>();
    edgeSpec.forEach(([u, v], index) => {
        edgeIndexByKey.set(`${outNode(u)}→${inNode(v)}`, { index, sign: 1 });
        edgeIndexByKey.set(`${inNode(v)}→${outNode(u)}`, { index, sign: -1 });
    });
    for (const [u, v, capacity] of edgeSpec) {
        addArc(outNode(u), inNode(v), capacity);
    }

    const edgeCapacity = edgeSpec.map(([, , capacity]) => capacity);
    const edgeFlow = edgeSpec.map(() => 0);
    const nodeUsage = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        hotNodes: Set<string> = new Set(),
        hotEdges: Set<number> = new Set(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex) => {
            const cap = capOf(vertex);
            const usage = nodeUsage.get(vertex) ?? 0;
            let state: EntityState = "unvisited";
            if (hotNodes.has(vertex)) state = "comparing";
            else if (usage >= cap) state = "sorted";
            else if (usage > 0) state = "visited";
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label: `${vertex} (${cap >= big ? "inf" : cap})`,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { usage, cap },
            };
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: edgeSpec.map(([u, v], index) => ({
                id: `edge-${index}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: `${edgeFlow[index] ?? 0}/${edgeCapacity[index] ?? 0}`,
                state: (hotEdges.has(index) ? "active" : (edgeFlow[index] ?? 0) > 0 ? "path" : "idle") as EntityState,
                directed: true,
            })),
            description,
            codeLineNumber: line,
            layout: "graph" as const,
            meta: { flow: extra.flow ?? 0, ...extra },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Split each vertex v into v_in → v_out with capacity cap(v); ${source} and ${sink} are effectively uncapped.`,
        0,
    );
    yield snap(
        `Original edges stay as u_out → v_in with their capacities: ${edgeSpec.map(([u, v, c]) => `${u}→${v}:${c}`).join(", ")}.`,
        1,
    );

    let total = 0;
    for (;;) {
        const start = outNode(source);
        const target = inNode(sink);
        const parent = new Map<string, string>();
        const seen = new Set<string>([start]);
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            if (current === target) break;
            for (const [next, capacity] of residual.get(current) ?? []) {
                if (capacity > 0 && !seen.has(next)) {
                    seen.add(next);
                    parent.set(next, current);
                    queue.push(next);
                }
            }
        }

        if (!seen.has(target)) {
            yield snap(
                `No augmenting path remains: the flow of ${total} saturates a vertex cut.`,
                5,
                new Set(),
                new Set(),
                { flow: total },
            );
            break;
        }

        const path: string[] = [];
        let cursor = target;
        while (cursor !== start) {
            path.unshift(cursor);
            cursor = parent.get(cursor) as string;
        }
        path.unshift(start);

        const hotNodes = new Set<string>();
        const hotEdges = new Set<number>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as string;
            const b = path[i + 1] as string;
            const mapped = edgeIndexByKey.get(`${a}→${b}`);
            if (mapped) hotEdges.add(mapped.index);
            if (a.endsWith("#in") && b.endsWith("#out")) hotNodes.add(a.slice(0, -3));
        }
        yield snap(
            `Augmenting path ${path.map((node) => node.replace("#in", "in").replace("#out", "out")).join(" → ")} found by BFS.`,
            2,
            hotNodes,
            hotEdges,
            { flow: total },
        );

        let bottleneck = Infinity;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as string;
            const b = path[i + 1] as string;
            bottleneck = Math.min(bottleneck, residual.get(a)?.get(b) ?? 0);
        }
        yield snap(
            `Bottleneck along the path is ${bottleneck === Infinity ? 0 : bottleneck}.`,
            3,
            hotNodes,
            hotEdges,
            { flow: total },
        );

        const pushed = bottleneck === Infinity ? 0 : bottleneck;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as string;
            const b = path[i + 1] as string;
            addResidual(a, b, -pushed);
            addResidual(b, a, pushed);
            const mapped = edgeIndexByKey.get(`${a}→${b}`);
            if (mapped) edgeFlow[mapped.index] = (edgeFlow[mapped.index] ?? 0) + mapped.sign * pushed;
            if (a.endsWith("#in") && b.endsWith("#out")) {
                const vertex = a.slice(0, -3);
                nodeUsage.set(vertex, (nodeUsage.get(vertex) ?? 0) + pushed);
            } else if (a.endsWith("#out") && b.endsWith("#in")) {
                const vertex = a.slice(0, -4);
                nodeUsage.set(vertex, (nodeUsage.get(vertex) ?? 0) - pushed);
            }
        }
        total += pushed;
        yield snap(
            `Push ${pushed} along the path: total flow is now ${total}.`,
            4,
            hotNodes,
            hotEdges,
            { flow: total },
        );
    }

    yield snap(
        `Done: maximum flow ${total} equals the minimum vertex cut of the network.`,
        6,
        new Set(),
        new Set(),
        { flow: total },
    );
}

const module: AlgorithmModule = {
    id: "maximum-flow-with-vertex-capacities",
    name: "Maximum Flow with Vertex Capacities",
    category: "flow",
    complexity: { time: "O(V·E²)", space: "O(V + E)" },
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
        nodeCaps: { A: 2, B: 2, C: 1 },
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: split every vertex v into v_in and v_out joined by capacity cap(v)",
        "keep each original edge u→v as u_out→v_in with its capacity",
        "search for an augmenting path from source_out to sink_in in the residual graph",
        "compute the bottleneck capacity along the path",
        "push the bottleneck and update residual capacities",
        "repeat until no augmenting path remains",
        "done: the maximum flow equals the minimum vertex cut",
    ],
    education: {
        intuition:
            "Ordinary max flow limits edges, but routers, registers, and rooms limit vertices too. Splitting each vertex into an input and an output copy joined by a capacity edge turns a vertex limit into an ordinary edge limit, so any max-flow engine can solve it. The split is also a proof: a vertex cut in the original network is an edge cut in the split network, and vice versa.",
        invariants: [
            "Flow conservation holds at every split vertex except the source and sink.",
            "The flow through v_in → v_out equals the flow passing through vertex v, at most cap(v).",
            "Every original edge carries flow between 0 and its capacity.",
        ],
        correctness:
            "Any feasible flow in the original network extends to a feasible flow of the same value in the split network by routing vertex throughput through v_in → v_out, and any feasible split flow projects back. So the maximum values agree. By max-flow min-cut on the split network, the maximum equals the minimum edge cut there. Every finite cut consists of original edge copies and vertex edges, and the vertex edges correspond exactly to a vertex cut of the original network of the same capacity, while every vertex cut gives such an edge cut. Hence the maximum flow equals the minimum vertex cut.",
        complexityRationale:
            "The split network has 2V vertices and E + V edges. Edmonds-Karp runs O(VE) augmenting phases with O(E) breadth-first work each, giving O(V E²) time. Residual tables, flows, and usage counters need O(V + E) space.",
        uses: [
            "Network routing where interfaces, not links, are the bottleneck",
            "Evacuation planning with room capacities",
            "Teaching node splitting and Menger's theorem",
        ],
        references: [
            "Menger, Zur allgemeinen Kurventheorie, Fundamenta Mathematicae (1927)",
            "Ford and Fulkerson, Maximal Flow Through a Network, Canadian Journal of Mathematics (1956)",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications (1993)",
        ],
        workedExample:
            "On the default network, S-A (3), S-B (2), B-T (1), C-T (4) plus internal edges A-B, A-C, B-C. Vertex caps are A 2, B 2, C 1. Removing B and C disconnects T, costing 2 + 1 = 3, so the max flow is 3: one unit S-A-C-T and two units S-B-T/S-A-B-T share the capped vertices without exceeding them.",
    },
};

export default module;
