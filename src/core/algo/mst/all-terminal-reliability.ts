/**
 * all-terminal-reliability.ts – All-Terminal Network Reliability
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every edge of a network survives independently with probability p. The
 * all-terminal reliability R(G) is the probability that the surviving edges
 * still connect every vertex. Factoring on one edge e gives the exact
 * recursion
 *
 *     R(G) = p · R(G / e) + (1 − p) · R(G − e)
 *
 * where G / e contracts e and G − e deletes it. Contracting a cycle edge is
 * cheap because parallel edges and self-loops collapse, and identical
 * subgraphs are memoized. The base cases are a single vertex (reliable, R = 1)
 * and a disconnected graph (unreliable, R = 0).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E) worst case, much less with contraction and memoization
 *   Space: O(number of distinct subgraphs)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each recursive call is a node in the recursion tree.
 *   - The contracted branch is YELLOW (comparing); the deleted branch is BLUE (active).
 *   - Base cases are GREEN (sorted) when reliable and RED (error) when not.
 *   - Memoized calls are PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - R is a probability in [0, 1].
 *   - The recursion is exact; the two branches partition the edge's outcomes.
 *   - Parallel edges and self-loops never change connectivity.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MultiGraph {
    n: number;
    edges: Array<[number, number]>;
}

interface CallNode {
    id: string;
    parentId: string | null;
    label: string;
    state: EntityState;
}

/** Is every vertex in one component? */
function connected(graph: MultiGraph): boolean {
    if (graph.n <= 1) {
        return true;
    }
    const parent = Array.from({ length: graph.n }, (_, index) => index);
    const find = (value: number): number => {
        let root = value;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        return root;
    };
    for (const [u, v] of graph.edges) {
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent[ru] = rv;
        }
    }
    const root = find(0);
    for (let vertex = 1; vertex < graph.n; vertex += 1) {
        if (find(vertex) !== root) {
            return false;
        }
    }
    return true;
}

function contract(graph: MultiGraph, edgeIndex: number): MultiGraph {
    const [a, b] = graph.edges[edgeIndex] ?? [0, 1];
    const relabel = new Map<number, number>();
    let next = 0;
    for (let vertex = 0; vertex < graph.n; vertex += 1) {
        if (vertex === b) {
            continue;
        }
        relabel.set(vertex, next);
        next += 1;
    }
    const merge = (vertex: number): number => (vertex === b ? a : vertex);
    const edges: Array<[number, number]> = [];
    graph.edges.forEach(([u, v], index) => {
        if (index === edgeIndex) {
            return;
        }
        const x = merge(u);
        const y = merge(v);
        if (x === y) {
            return;
        }
        edges.push([relabel.get(x) ?? 0, relabel.get(y) ?? 0]);
    });
    return { n: graph.n - 1, edges };
}

function deleteEdge(graph: MultiGraph, edgeIndex: number): MultiGraph {
    return { n: graph.n, edges: graph.edges.filter((_, index) => index !== edgeIndex) };
}

function keyOf(graph: MultiGraph): string {
    const edges = graph.edges
        .map(([u, v]) => (u < v ? `${u},${v}` : `${v},${u}`))
        .sort()
        .join(";");
    return `${graph.n}|${edges}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string]>;
            probability?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["B", "C"],
        ["C", "D"],
        ["A", "C"],
        ["B", "D"],
    ];
    const probability =
        typeof task.probability === "number" ? Math.min(1, Math.max(0, task.probability)) : 0.8;
    const index = new Map(vertices.map((vertex, position) => [vertex, position]));
    const start: MultiGraph = {
        n: vertices.length,
        edges: edgeList.map(([u, v]) => [index.get(u) ?? 0, index.get(v) ?? 0]),
    };

    const calls: CallNode[] = [];
    const memo = new Map<string, number>();
    let step = 0;
    let callCount = 0;
    let memoHits = 0;
    let frameBudget = 400;
    let result = 0;

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = calls.map((call) => ({
            id: call.id,
            type: "node",
            label: call.label,
            value: call.label,
            state: call.state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: call.parentId ?? "root" },
        }));
        if (entities.length === 0) {
            entities.push({
                id: "call-empty",
                type: "node",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            });
        }
        const edges: VisualEdge[] = calls
            .filter((call) => call.parentId !== null)
            .map((call) => ({
                id: `call-edge-${call.id}`,
                sourceId: call.parentId as string,
                targetId: call.id,
                label: "",
                state: call.state === "comparing" ? "active" : "idle",
                directed: true,
            }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                probability,
                calls: callCount,
                memoHits,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const maybe = function* (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): Generator<VisualFrame, void, unknown> {
        if (frameBudget > 0) {
            frameBudget -= 1;
            yield render(description, codeLineNumber, extra);
        }
    };

    const solve = function* (
        graph: MultiGraph,
        parentId: string | null,
    ): Generator<VisualFrame, number, unknown> {
        callCount += 1;
        const id = `call-${callCount}`;
        const call: CallNode = {
            id,
            parentId,
            label: `V${graph.n}/E${graph.edges.length}`,
            state: "comparing",
        };
        calls.push(call);

        yield* maybe(
            `Factoring subgraph ${id}: ${graph.n} vertices, ${graph.edges.length} edges.`,
            0,
        );

        if (graph.n <= 1) {
            call.state = "sorted";
            call.label = `${call.label}=1`;
            yield* maybe(`One vertex remains – this subgraph is certainly connected, R = 1.`, 1);
            return 1;
        }
        if (!connected(graph)) {
            call.state = "error";
            call.label = `${call.label}=0`;
            yield* maybe(`Subgraph ${id} is disconnected – R = 0.`, 1);
            return 0;
        }

        const key = keyOf(graph);
        const cached = memo.get(key);
        if (cached !== undefined) {
            memoHits += 1;
            call.state = "pivot";
            call.label = `${call.label}=${cached.toFixed(3)}`;
            yield* maybe(`Memo hit for ${id}: reuse R = ${cached.toFixed(3)}.`, 5, {
                memoValue: cached,
            });
            return cached;
        }

        const edgeIndex = 0;
        const [u, v] = graph.edges[edgeIndex] ?? [0, 1];
        yield* maybe(`Pick edge ${u}–${v} of ${id} and split on whether it survives.`, 1);

        call.state = "comparing";
        const contracted = contract(graph, edgeIndex);
        yield* maybe(
            `Contract branch: edge ${u}–${v} survives with probability ${probability}.`,
            2,
        );
        const withEdge = yield* solve(contracted, id);

        call.state = "active";
        const deleted = deleteEdge(graph, edgeIndex);
        yield* maybe(
            `Delete branch: edge ${u}–${v} fails with probability ${(1 - probability).toFixed(2)}.`,
            3,
        );
        const withoutEdge = yield* solve(deleted, id);

        const value = probability * withEdge + (1 - probability) * withoutEdge;
        memo.set(key, value);
        call.state = "sorted";
        call.label = `${call.label}=${value.toFixed(3)}`;
        yield* maybe(
            `Combine ${id}: R = ${probability}·${withEdge.toFixed(3)} + ${(1 - probability).toFixed(2)}·${withoutEdge.toFixed(3)} = ${value.toFixed(3)}.`,
            4,
            { value },
        );
        yield* maybe(`Store ${id} in the memo table for reuse.`, 5, { memoValue: value });
        return value;
    };

    result = yield* solve(start, null);
    yield render(
        `Done: all-terminal reliability is ${result.toFixed(4)} with edge probability ${probability}.`,
        6,
        { reliability: Number(result.toFixed(6)) },
    );
}

/** The All-Terminal Reliability module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If one edge either survives or fails, condition on it. When it survives, its endpoints are fused, so contract the edge; when it fails, delete it. Each outcome has a known probability, so the reliability is the weighted sum of the two smaller reliabilities. Base cases are immediate: one vertex is always connected, and a disconnected graph never is.",
        invariants: [
            "Every recursive call returns the exact reliability of its subgraph.",
            "Contraction preserves connectivity of the surviving edges.",
            "The two branches are disjoint and exhaustive for the chosen edge.",
        ],
        correctness:
            "Conditioning on edge e partitions the sample space into e surviving (probability p) and e failing (probability 1−p). In the surviving case two endpoints of e are connected through e, so identifying them does not change whether the graph is connected. In the failing case e is simply absent. The recursion therefore computes the exact probability by the law of total probability, and the base cases match the definition.",
        complexityRationale:
            "Each call branches into two, so the worst case is exponential in the number of edges. Contraction reduces the vertex count and removes parallel edges and self-loops, and the memo table merges identical subgraphs, which is why practical instances finish far below the worst case. Space is proportional to the number of distinct subgraphs stored.",
        uses: [
            "Reliability of communication and power networks",
            "Availability analysis of distributed storage and cluster topologies",
            "Comparing network designs with the same component failure rates",
        ],
        references: [
            "C. J. Colbourn, The Combinatorics of Network Reliability, Oxford University Press, 1987",
            "A. Satyanarayana and M. K. Chang, Network reliability and the factoring theorem, Networks 1983",
        ],
        workedExample:
            "For a triangle on A, B, C with p = 0.9, contracting A–B leaves two vertices joined by two parallel edges, which are reliable with probability 1 − 0.1² = 0.99. Deleting A–B leaves the path A–C–B, reliable with probability 0.9² = 0.81. The answer is 0.9·0.99 + 0.1·0.81 = 0.972.",
    },
    id: "all-terminal-reliability",
    name: "All-Terminal Reliability",
    category: "mst",
    complexity: { time: "O(2^E) worst", space: "O(subgraphs)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["A", "C"],
            ["B", "D"],
        ],
        probability: 0.8,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the original graph and edge probability p",
        "pick an edge e (one vertex left → R = 1, disconnected → R = 0)",
        "with probability p, contract e and recurse",
        "with probability 1 − p, delete e and recurse",
        "combine R = p·R(contract) + (1 − p)·R(delete)",
        "memoize repeated subgraphs",
        "done: R is the probability that all vertices stay connected",
    ],
};

export default module;
