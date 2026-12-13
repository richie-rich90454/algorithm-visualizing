/**
 * hakimi-orientation.ts – Degree-Constrained Orientation (Hakimi)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an undirected graph and a target out-degree b(v) for every vertex,
 * orient each edge so that every vertex has exactly b(v) outgoing edges, or
 * report that no such orientation exists. The reduction to flow is direct:
 * each edge becomes a unit-capacity node, each vertex becomes a node with
 * capacity b(v) to the sink, and a unit of flow through an edge node chooses
 * which endpoint is the tail. A maximum flow that saturates every edge node is
 * exactly an orientation meeting all targets (Hakimi's theorem).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V E^2) with augmenting paths, far less in practice
 *   Space: O(V + E) for the split network
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The split network is drawn as a bipartite graph: edge nodes on the left,
 *     vertex nodes on the right, with a source and a sink.
 *   - Augmenting-path edges are BLUE (active).
 *   - Chosen orientation arcs turn CYAN (path).
 *   - Saturated vertex capacities are GREEN (sorted).
 *   - Unused edge capacity at the end is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Feasibility needs sum(b) = |E| and b(X) >= edges inside X for all X.
 *   - The flow formulation proves both necessity and sufficiency.
 *   - The same network solves the lower/upper bound version.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeFlowEdges, makeFlowNodes } from "./flow-util";

interface Input {
    vertices?: string[];
    edges?: Array<[string, string]>;
    outDegrees?: Record<string, number>;
}

/** A residual network with breadth-first augmenting paths. */
class Network {
    private capacity = new Map<string, number>();
    private neighbors = new Map<string, Set<string>>();

    addEdge(u: string, v: string, cap: number): void {
        this.capacity.set(`${u}→${v}`, (this.capacity.get(`${u}→${v}`) ?? 0) + cap);
        if (!this.capacity.has(`${v}→${u}`)) {
            this.capacity.set(`${v}→${u}`, 0);
        }
        const outs = this.neighbors.get(u) ?? new Set<string>();
        outs.add(v);
        this.neighbors.set(u, outs);
        const ins = this.neighbors.get(v) ?? new Set<string>();
        ins.add(u);
        this.neighbors.set(v, ins);
    }

    residual(u: string, v: string): number {
        return this.capacity.get(`${u}→${v}`) ?? 0;
    }

    /** Breadth-first augmenting path from s to t, or null. */
    findPath(s: string, t: string): string[] | null {
        const parent = new Map<string, string>();
        const seen = new Set<string>([s]);
        const queue = [s];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of this.neighbors.get(u) ?? []) {
                if (!seen.has(v) && this.residual(u, v) > 0) {
                    seen.add(v);
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!seen.has(t)) {
            return null;
        }
        const path = [t];
        let cursor = t;
        while (cursor !== s) {
            cursor = parent.get(cursor) as string;
            path.push(cursor);
        }
        return path.reverse();
    }

    push(u: string, v: string, amount: number): void {
        this.capacity.set(`${u}→${v}`, this.residual(u, v) - amount);
        this.capacity.set(`${v}→${u}`, this.residual(v, u) + amount);
    }
}

/** The Hakimi orientation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C"];
    const edgeList = task.edges ?? [
        ["A", "B"],
        ["B", "C"],
        ["C", "A"],
    ];
    const targets = task.outDegrees ?? { A: 1, B: 1, C: 1 };

    const edgeNodes = edgeList.map((_, index) => `e${index}`);
    const allNodes = ["S", "T", ...vertices, ...edgeNodes];
    const nodes = makeFlowNodes(allNodes);

    const networkEdges: Array<[string, string, number]> = [];
    edgeList.forEach((edge, index) => {
        networkEdges.push(["S", `e${index}`, 1]);
        networkEdges.push([`e${index}`, edge[0], 1]);
        networkEdges.push([`e${index}`, edge[1], 1]);
    });
    for (const vertex of vertices) {
        networkEdges.push([vertex, "T", targets[vertex] ?? 0]);
    }
    const visualEdges: VisualEdge[] = makeFlowEdges(networkEdges);
    const network = new Network();
    for (const [u, v, cap] of networkEdges) {
        network.addEdge(u, v, cap);
    }

    const resetEdges = (): void => {
        for (const edge of visualEdges) {
            edge.state = "idle";
        }
    };
    const markPair = (u: string, v: string, state: EntityState): void => {
        networkEdges.forEach(([a, b], index) => {
            const edge = visualEdges[index];
            if (!edge) {
                return;
            }
            if ((a === u && b === v) || (a === v && b === u)) {
                edge.state = state;
            }
        });
    };

    let stepNumber = 0;
    let flow = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, string | number | string[]> = {},
        path: string[] = [],
    ): VisualFrame => {
        const onPath = new Set(path);
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (onPath.has(label)) {
                state = "comparing";
            } else if (label === "S" || label === "T") {
                state = "idle";
            }
            return { ...node, state };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { flow, ...meta },
        };
    };

    resetEdges();
    yield frame(`Source feeds ${edgeList.length} edge nodes, one unit each.`, 0, {
        totalEdges: edgeList.length,
    });

    yield frame("Each edge node reaches both of its endpoints, so flow chooses the tail.", 1, {
        totalEdges: edgeList.length,
    });

    yield frame(
        `Each vertex drains to the sink with capacity equal to its target out-degree (${vertices
            .map((vertex) => `${vertex}:${targets[vertex] ?? 0}`)
            .join(", ")}).`,
        2,
        { totalEdges: edgeList.length, targets: vertices.map((v) => `${v}:${targets[v] ?? 0}`) },
    );

    for (;;) {
        resetEdges();
        const path = network.findPath("S", "T");
        if (!path) {
            break;
        }
        for (let i = 0; i < path.length - 1; i += 1) {
            markPair(path[i] as string, path[i + 1] as string, "active");
        }
        yield frame(`Augmenting path ${path.join(" → ")} in the split network.`, 3, {}, path);

        for (let i = 0; i < path.length - 1; i += 1) {
            network.push(path[i] as string, path[i + 1] as string, 1);
        }
        flow += 1;
        resetEdges();
        for (let i = 0; i < path.length - 1; i += 1) {
            markPair(path[i] as string, path[i + 1] as string, "path");
        }
        yield frame(
            `Push one unit: the edge on the path is oriented toward ${path[path.length - 2]}.`,
            4,
            {},
            path,
        );
    }

    const orientation: string[] = [];
    const choice = new Map<number, string>();
    const outDegrees: Record<string, number> = {};
    for (const vertex of vertices) {
        outDegrees[vertex] = 0;
    }
    edgeList.forEach(([u, v], index) => {
        const toU = 1 - network.residual(`e${index}`, u);
        const toV = 1 - network.residual(`e${index}`, v);
        if (toU >= 1) {
            choice.set(index, u);
            orientation.push(`${u}→${v}`);
            outDegrees[u] = (outDegrees[u] ?? 0) + 1;
        } else if (toV >= 1) {
            choice.set(index, v);
            orientation.push(`${v}→${u}`);
            outDegrees[v] = (outDegrees[v] ?? 0) + 1;
        }
    });

    const feasible =
        flow === edgeList.length &&
        vertices.every((vertex) => (outDegrees[vertex] ?? 0) === (targets[vertex] ?? 0));
    resetEdges();
    networkEdges.forEach(([u, v], index) => {
        const edge = visualEdges[index];
        if (!edge) {
            return;
        }
        if (u === "S" && v.startsWith("e")) {
            edge.state = feasible ? "sorted" : "error";
        } else if (u.startsWith("e") && !v.startsWith("e")) {
            const edgeIndex = Number(u.slice(1));
            if (choice.get(edgeIndex) === v) {
                edge.state = "path";
            }
        } else if (v === "T") {
            edge.state = (outDegrees[u] ?? 0) === (targets[u] ?? 0) ? "sorted" : "idle";
        }
    });

    yield frame(
        `Maximum flow is ${flow}; the network has ${edgeList.length} edge nodes to saturate.`,
        5,
        { flow, totalEdges: edgeList.length },
    );

    yield {
        stepNumber: stepNumber++,
        entities: nodes.map((node) => {
            const label = String(node.value);
            if (label === "S" || label === "T") {
                return { ...node, state: "idle" as EntityState };
            }
            if (edgeNodes.includes(label)) {
                return { ...node, state: (feasible ? "sorted" : "error") as EntityState };
            }
            return {
                ...node,
                state: ((outDegrees[label] ?? 0) === (targets[label] ?? 0)
                    ? "sorted"
                    : "error") as EntityState,
            };
        }),
        edges: visualEdges.map((edge) => ({ ...edge })),
        description: feasible
            ? `Every edge node is saturated, so the orientation exists: ${orientation.join(", ")}.`
            : "Some edge node is unsaturated, so no orientation meets all out-degree targets.",
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            flow,
            totalEdges: edgeList.length,
            feasible: feasible ? "yes" : "no",
            orientation,
        },
    };

    yield frame(
        feasible
            ? `Done: out-degrees ${vertices.map((v) => `${v}=${outDegrees[v] ?? 0}`).join(", ")} match the targets.`
            : "Done: report infeasibility; the targets cannot all be met.",
        7,
        {
            feasible: feasible ? "yes" : "no",
            outDegrees: vertices.map((v) => `${v}=${outDegrees[v] ?? 0}`),
        },
    );
}

/** The Hakimi orientation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "hakimi-orientation",
    name: "Degree-Constrained Orientation (Hakimi)",
    category: "flow",
    complexity: { time: "O(V E^2)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C"],
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "A"],
        ],
        outDegrees: { A: 1, B: 1, C: 1 },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build a flow network: source → edge node (capacity 1)",
        "connect each edge node to both of its endpoints (capacity 1)",
        "connect each vertex to the sink (capacity = target out-degree)",
        "augment flow until no source-sink path remains",
        "each unit routed to a vertex orients that edge away from it",
        "if every edge node is saturated the orientation is feasible",
        "otherwise the requested out-degrees cannot be realized",
        "done: report the orientation or the infeasibility",
    ],
    education: {
        intuition:
            "Think of every undirected edge as a token that must be given to one of its endpoints. The endpoint that receives the token becomes the tail of the oriented edge, so its out-degree grows by one. Each vertex may receive at most b(v) tokens, and every edge must be assigned, which is exactly a flow with unit edge capacities and vertex capacities b(v).",
        invariants: [
            "Each edge node sends its unit of flow to exactly one endpoint when saturated.",
            "A vertex's flow to the sink never exceeds its target out-degree.",
            "The orientation derived from the flow has out-degree equal to the flow into the sink at each vertex.",
        ],
        correctness:
            "If a saturating flow exists, orient each edge away from the endpoint that received its unit; each vertex receives exactly the flow entering it, at most b(v), and saturation makes the total equal to sum b. Conversely, any valid orientation routes each edge's unit to its tail, giving a saturating flow. So feasibility of the flow and of the orientation are equivalent, and the constructed orientation is valid whenever the flow saturates.",
        complexityRationale:
            "The split network has O(V + E) nodes and O(V + E) edges. Edmonds-Karp uses at most O(VE) augmentations of O(E) search each, giving O(VE^2); the residual and path storage are linear.",
        uses: [
            "Scheduling unit jobs on machines with load targets",
            "Designing tournament schedules with prescribed wins",
            "Rounding fractional assignments to a balanced orientation",
        ],
        references: [
            "Hakimi, On the realizability of a set of integers as degrees of a graph, 1962",
            "Ahuja, Magnanti, Orlin, Network Flows, Chapter 6 on flow reductions",
        ],
        workedExample:
            "On the triangle A-B-C with targets A=1, B=1, C=1, a saturating flow can route A-B toward B, B-C toward C, and C-A toward A. The resulting orientation is A→B, B→C, C→A, and every vertex has out-degree 1. Changing A's target to 3 is infeasible because the two edges not incident to A cannot contribute to A.",
    },
};

export default module;
