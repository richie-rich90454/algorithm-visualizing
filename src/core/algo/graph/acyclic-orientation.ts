/**
 * acyclic-orientation.ts – Acyclic Orientation by Minimum-Degree Peeling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An acyclic orientation assigns a direction to every edge so that no
 * directed cycle appears. Every total order of the vertices induces one:
 * orient each edge from the earlier vertex to the later one. This module
 * builds such an order by repeatedly removing a remaining vertex of minimum
 * degree, orienting its incident edges outward, and recording the removal
 * order. Minimum degree keeps the peeling cheap and produces a natural
 * degeneracy order; any tie is broken by label so the result is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 + E) with a linear scan for the minimum-degree vertex
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The removed vertex is RED (swapped).
 *   - Edges oriented in this round are YELLOW (active).
 *   - Remaining vertices are ORANGE (visited).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "E"],
    E: ["C", "D", "F"],
    F: ["E"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const alive = new Set(labels);
    const order: string[] = [];
    const orientation = new Map<string, [string, string]>();

    const pairs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u < v) pairs.push([u, v]);
        }
    }

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        activeEdges: Set<string>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: states.get(node.label) ?? (alive.has(node.label) ? "visited" : "sorted"),
        })),
        edges: edges.map((edge) => {
            const pair = pairs.find(([u, v]) => `edge-${u}-${v}` === edge.id) as [string, string];
            const direction = orientation.get(edge.id);
            return {
                ...edge,
                sourceId: direction ? `node-${direction[0]}` : `node-${pair[0]}`,
                targetId: direction ? `node-${direction[1]}` : `node-${pair[1]}`,
                directed: Boolean(direction),
                state: activeEdges.has(edge.id) ? "active" : direction ? "visited" : "idle",
            };
        }),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snapshot(
        "Every vertex is alive and every edge is undecided.",
        0,
        new Map(labels.map((label) => [label, "unvisited" as EntityState])),
        new Set(),
        { remaining: alive.size, oriented: 0 },
    );
    step += 1;

    yield snapshot("Enter the peeling loop.", 1, new Map(), new Set(), {
        remaining: alive.size,
        oriented: 0,
    });
    step += 1;

    while (alive.size > 0) {
        const survivors = [...alive].sort();
        let picked = survivors[0] as string;
        let bestDegree = Infinity;
        for (const vertex of survivors) {
            const degree = (adjacency[vertex] ?? []).filter((other) => alive.has(other)).length;
            if (degree < bestDegree) {
                bestDegree = degree;
                picked = vertex;
            }
        }

        const active = new Set<string>();
        for (const other of adjacency[picked] ?? []) {
            if (!alive.has(other)) continue;
            const key = [picked, other].sort().join("-");
            const edgeId = `edge-${key}`;
            orientation.set(edgeId, [picked, other]);
            active.add(edgeId);
        }
        alive.delete(picked);
        order.push(picked);

        const states = new Map<string, EntityState>([[picked, "swapped"]]);
        for (const other of adjacency[picked] ?? []) {
            if (alive.has(other)) states.set(other, "comparing");
        }

        const line = order.length === 1 ? 2 : 3;
        yield snapshot(
            `Remove ${picked} (degree ${bestDegree}) and orient its ${active.size} remaining edge(s) outward.`,
            line,
            states,
            active,
            { remaining: alive.size, oriented: orientation.size, picked },
        );
        step += 1;
    }

    yield snapshot(`Peeling order: ${order.join(" -> ")}.`, 4, new Map(), new Set(), {
        order: order.join(","),
        remaining: 0,
        oriented: orientation.size,
    });
    step += 1;

    const outDegree = new Map(labels.map((label) => [label, 0]));
    const inDegree = new Map(labels.map((label) => [label, 0]));
    for (const [from, to] of orientation.values()) {
        outDegree.set(from, (outDegree.get(from) ?? 0) + 1);
        inDegree.set(to, (inDegree.get(to) ?? 0) + 1);
    }
    const sources = labels.filter((label) => (inDegree.get(label) ?? 0) === 0);
    const sinks = labels.filter((label) => (outDegree.get(label) ?? 0) === 0);

    const finalStates = new Map<string, EntityState>(
        labels.map((label) => [
            label,
            sources.includes(label) ? "pivot" : sinks.includes(label) ? "highlight" : "sorted",
        ]),
    );
    yield snapshot(
        `Acyclic orientation done with ${sources.length} source(s) and ${sinks.length} sink(s).`,
        5,
        finalStates,
        new Set(),
        {
            order: order.join(","),
            orientations: pairs
                .map(([u, v]) => {
                    const direction = orientation.get(`edge-${u}-${v}`) as [string, string];
                    return `${direction[0]}>${direction[1]}`;
                })
                .join(";"),
            sources: sources.join(","),
            sinks: sinks.join(","),
            oriented: orientation.size,
        },
    );
}

const module: AlgorithmModule = {
    id: "acyclic-orientation",
    name: "Acyclic Orientation",
    category: "graph",
    complexity: { time: "O(V^2 + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start with every vertex alive and every edge undecided",
        "while a vertex remains:",
        "  pick the remaining vertex of minimum degree (ties by label)",
        "  orient each edge from it to its remaining neighbors",
        "  remove it and append it to the order",
        "done: every edge points from earlier to later in the order",
    ],
    education: {
        intuition:
            "A directed graph is acyclic exactly when its vertices can be lined up so that every edge points forward. Peeling a vertex and orienting its edges outward builds that line-up one vertex at a time: anything removed earlier can only point to something removed later. Choosing a minimum-degree vertex keeps the work small, and the final order itself is the certificate.",
        invariants: [
            "Every oriented edge points from an earlier removed vertex to a later one.",
            "The undirected edge set is partitioned into oriented and still-undecided edges.",
            "The remaining graph loses exactly one vertex per round.",
        ],
        correctness:
            "Suppose a directed cycle existed. Let x be its vertex removed first. Its outgoing cycle edge goes to a vertex removed later, but the other cycle edge enters x from a vertex that must have been removed earlier, contradicting that x was first. Hence no directed cycle exists, and the recorded order is a topological order of the orientation.",
        complexityRationale:
            "Each round scans the surviving vertices to find the minimum degree, which costs O(V) per round and O(V^2) in total, and each edge is oriented exactly once for O(E) more work. Storing the adjacency, the order, and the orientation takes O(V + E) space.",
        uses: [
            "Deadlock-free resource ordering in operating systems",
            "Dependency resolution and build scheduling",
            "Counting acyclic orientations as an evaluation of the chromatic polynomial",
        ],
        references: [
            "Stanley, Acyclic Orientations of Graphs, 1973",
            "Matula and Beck, Smallest-Last Ordering and Clustering and Tree Colorings of Chordal Graphs, 1983",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 20",
        ],
        workedExample:
            "On a triangle A, B, C, the degrees are all two, so A is removed first and edges A to B and A to C are oriented. The remaining edge B to C is oriented when B is removed. The result A to B, A to C, B to C has one source A and one sink C, and no cycle can form because every edge follows the removal order.",
    },
};

export default module;
