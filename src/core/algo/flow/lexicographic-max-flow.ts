/**
 * lexicographic-max-flow.ts - Lexicographic Maximum Flow
 *
 * Among all maximum s-t flows, the lexicographic maximum maximizes the flow on
 * the first edge, then the second, and so on. The algorithm fixes edges in the
 * given order: for each edge it tries the largest value that still admits a
 * flow of the maximum value, using lower and upper bounds plus a feasible
 * circulation check.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Residual {
    to: number[];
    cap: number[];
    adj: number[][];
}

const addArc = (res: Residual, u: number, v: number, c: number): void => {
    res.adj[u]?.push(res.to.length);
    res.to.push(v);
    res.cap.push(c);
    res.adj[v]?.push(res.to.length);
    res.to.push(u);
    res.cap.push(0);
};

const maxFlow = (nodeCount: number, arcs: Array<[number, number, number]>, source: number, sink: number): number => {
    const res: Residual = { to: [], cap: [], adj: Array.from({ length: nodeCount }, () => []) };
    for (const [u, v, c] of arcs) addArc(res, u, v, c);
    let total = 0;
    for (;;) {
        const parentEdge = new Array<number>(nodeCount).fill(-1);
        const queue = [source];
        parentEdge[source] = -2;
        while (queue.length > 0 && parentEdge[sink] === -1) {
            const u = queue.shift() as number;
            for (const e of res.adj[u] ?? []) {
                const v = res.to[e] as number;
                if ((res.cap[e] as number) > 0 && parentEdge[v] === -1) {
                    parentEdge[v] = e;
                    queue.push(v);
                }
            }
        }
        if (parentEdge[sink] === -1) break;
        let bottleneck = Infinity;
        for (let v = sink; v !== source; ) {
            const e = parentEdge[v] as number;
            bottleneck = Math.min(bottleneck, res.cap[e] as number);
            v = res.to[e ^ 1] as number;
        }
        for (let v = sink; v !== source; ) {
            const e = parentEdge[v] as number;
            res.cap[e] = (res.cap[e] as number) - bottleneck;
            res.cap[e ^ 1] = (res.cap[e ^ 1] as number) + bottleneck;
            v = res.to[e ^ 1] as number;
        }
        total += bottleneck;
    }
    return total;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Array<[string, string, number]>; source?: string; sink?: string } | null) ??
        {};
    const edges: Array<[string, string, number]> = Array.isArray(task.edges)
        ? task.edges.map((e) => [String(e[0]), String(e[1]), Number(e[2])] as [string, string, number])
        : [
              ["S", "A", 2],
              ["S", "B", 2],
              ["A", "B", 1],
              ["A", "T", 2],
              ["B", "T", 2],
          ];
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of edges) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet];
    const index = new Map(vertices.map((v, i) => [v, i]));
    const source = typeof task.source === "string" ? task.source : "S";
    const sink = typeof task.sink === "string" ? task.sink : "T";
    const s = index.get(source) as number;
    const t = index.get(sink) as number;
    const n = vertices.length;
    const m = edges.length;
    const lo = edges.map(() => 0);
    const hi = edges.map(([, , capacity]) => capacity);
    const flow = edges.map(() => 0);
    let step = 0;

    const nodes = (hot: Map<string, EntityState> = new Map()): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: hot.get(label) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label },
        }));

    const visualEdges = (hot: Map<number, EntityState> = new Map()): VisualEdge[] =>
        edges.map(([u, v, capacity], e) => ({
            id: `edge-${e}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: `${flow[e] ?? 0}/${capacity}`,
            state: hot.get(e) ?? ((lo[e] ?? 0) === (hi[e] ?? 0) ? "sorted" : "idle"),
            directed: true,
        }));

    const frame = (
        line: number,
        description: string,
        hotEdges: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(),
        edges: visualEdges(hotEdges),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(0, `Ordered network: ${n} vertices, ${m} edges, source ${source}, sink ${sink}.`, new Map(), {
        edges: m,
    });

    const feasible = (target: number): boolean => {
        const ss = n;
        const tt = n + 1;
        const arcs: Array<[number, number, number]> = [];
        const demand = new Array<number>(n).fill(0);
        for (let e = 0; e < m; e += 1) {
            const [u, v] = edges[e] as [string, string, number];
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            const low = lo[e] as number;
            const cap = (hi[e] as number) - low;
            if (cap > 0) arcs.push([a, b, cap]);
            demand[a] = (demand[a] as number) - low;
            demand[b] = (demand[b] as number) + low;
        }
        demand[t] = (demand[t] as number) - target;
        demand[s] = (demand[s] as number) + target;
        let required = 0;
        for (let v = 0; v < n; v += 1) {
            const d = demand[v] as number;
            if (d > 0) {
                arcs.push([ss, v, d]);
                required += d;
            } else if (d < 0) {
                arcs.push([v, tt, -d]);
            }
        }
        return maxFlow(n + 2, arcs, ss, tt) === required;
    };

    const plainArcs: Array<[number, number, number]> = edges.map(([u, v, capacity]) => [
        index.get(u) as number,
        index.get(v) as number,
        capacity,
    ]);
    const maximum = maxFlow(n, plainArcs, s, t);
    yield frame(1, `Initial maximum flow value is ${maximum}.`, new Map(), { maximum });

    for (let e = 0; e < m; e += 1) {
        yield frame(2, `Fix edge ${e} (${edges[e]?.[0]} -> ${edges[e]?.[1]}) as early as possible.`, new Map([[e, "active"]]), {
            edge: e,
        });
        const originalLo = lo[e] as number;
        const originalHi = hi[e] as number;
        for (let x = originalHi; x >= originalLo; x -= 1) {
            yield frame(3, `Try ${edges[e]?.[0]} -> ${edges[e]?.[1]} = ${x}.`, new Map([[e, "comparing"]]), {
                edge: e,
                candidate: x,
            });
            lo[e] = x;
            hi[e] = x;
            const ok = feasible(maximum);
            yield frame(4, ok ? `A flow of value ${maximum} exists with edge ${e} = ${x}.` : `No flow of value ${maximum} can give edge ${e} = ${x}.`, new Map([[e, ok ? "sorted" : "error"]]), {
                edge: e,
                candidate: x,
                feasible: ok,
            });
            if (ok) {
                flow[e] = x;
                yield frame(5, `Keep edge ${e} = ${x}; it is fixed from now on.`, new Map([[e, "sorted"]]), {
                    edge: e,
                    fixed: x,
                });
                break;
            }
            lo[e] = originalLo;
            hi[e] = originalHi;
            yield frame(5, `Lower the trial for edge ${e} and retry.`, new Map([[e, "comparing"]]), {
                edge: e,
                retry: x - 1,
            });
        }
    }

    yield frame(6, "All edges are fixed; read the lexicographic flow vector.", new Map(), {
        flow: flow.join(","),
    });
    yield frame(7, `Done: maximum value ${maximum} with lexicographic vector (${flow.join(", ")}).`, new Map(), {
        value: maximum,
        flow,
    });
}

const module: AlgorithmModule = {
    id: "lexicographic-max-flow",
    name: "Lexicographic Maximum Flow",
    category: "flow",
    complexity: { time: "O(E * C * (V E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 2],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "T", 2],
            ["B", "T", 2],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the ordered edge list and capacities",
        "compute the maximum flow value F",
        "fix edges one at a time in the given order",
        "try the largest remaining value for the current edge",
        "check feasibility of value F with lower and upper bounds",
        "keep the value if a feasible flow exists, else lower it",
        "project the fixed bounds to the final flow",
        "done: report the lexicographically maximum flow",
    ],
    education: {
        intuition:
            "A maximum flow is rarely unique. Lexicographic maximum flow picks the best one by a fixed priority: make the first edge as large as possible, then the second, and so on. Each choice is kept only if the network can still carry the full maximum value, which is a feasibility question with lower and upper bounds.",
        invariants: [
            "The lower and upper bounds always admit at least one flow of value F.",
            "Edges before the current one have identical lower and upper bounds.",
            "The chosen value for an edge is the largest feasible one given earlier choices.",
        ],
        correctness:
            "At each edge the algorithm scans candidates from largest to smallest and keeps the first for which a flow of value F exists. All smaller candidates are then dominated for the lexicographic objective, and earlier edges remain fixed. When the last edge is fixed, the resulting flow is maximum and no other maximum flow can improve any coordinate without worsening an earlier one, so it is lexicographically maximum.",
        complexityRationale:
            "Each edge tests at most C + 1 candidates, where C is its capacity, and each test runs one feasible-circulation max flow costing O(V E) with augmenting paths. The total is O(E C V E), and the graph plus bounds use O(V + E) space.",
        uses: [
            "Tie-breaking among maximum flows in routing and scheduling",
            "Fair allocation where earlier commodities have priority",
            "Testing flow feasibility with fixed edge values",
        ],
        references: [
            "A. Schrijver, Combinatorial Optimization: Polyhedra and Efficiency, Chapter 10 on flows",
            "R. K. Ahuja, T. L. Magnanti, and J. B. Orlin, Network Flows, Chapter 6",
        ],
        workedExample:
            "On S-A(2), S-B(2), A-B(1), A-T(2), B-T(2) the maximum is 4. The first edge S-A is fixed at its capacity 2 because 4 units still fit. S-B is then fixed at 2, A-B at 0, and A-T and B-T split the remaining 2 and 2. The final vector is (2, 2, 0, 2, 2), lexicographically largest among all value-4 flows.",
    },
};

export default module;
