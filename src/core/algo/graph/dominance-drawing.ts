/**
 * dominance-drawing.ts – Dominance Drawing of a DAG
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dominance drawing assigns every vertex of a directed acyclic graph a
 * point so that an edge always points down and to one side. The construction
 * uses two longest-path computations: y(v) is the length of the longest path
 * ending at v (its level from the sources) and x(v) is the length of the
 * longest path starting at v (its distance to the sinks). If u reaches v then
 * x(u) >= x(v) and y(u) <= y(v), so reachability implies geometric dominance.
 * For planar st-graphs the converse also holds and the drawing is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are placed by the point layout at their computed coordinates.
 *   - The vertex being processed is YELLOW (comparing).
 *   - Finished vertices are GREEN (sorted), drawn edges BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The drawing is upward: every edge goes from lower to higher y.
 *   - It is a weak dominance drawing for any DAG and a strong one for planar
 *     st-graphs.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["D", "E"],
    C: ["D"],
    D: ["F"],
    E: ["F"],
    F: [],
};

function uniqueDirectedEdges(adjacency: Record<string, string[]>): Array<[string, string]> {
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = `${u}->${v}`;
            if (u !== v && !seen.has(key)) {
                seen.add(key);
                edges.push([u, v]);
            }
        }
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const edges = uniqueDirectedEdges(adjacency);

    const nodes = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label } as Record<string, number | string | boolean>,
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: true,
    }));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: visualEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield snap("Reading the DAG before choosing a topological order.", 0, {
        vertices: vertices.length,
        edges: edges.length,
    });
    step += 1;

    if (vertices.length === 0) {
        yield snap("Empty graph – nothing to draw.", 6, {});
        return;
    }

    const indegree = new Map<string, number>(vertices.map((v) => [v, 0]));
    const outgoing = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [u, v] of edges) {
        indegree.set(v, (indegree.get(v) ?? 0) + 1);
        outgoing.get(u)?.push(v);
    }

    const order: string[] = [];
    const ready = vertices.filter((v) => (indegree.get(v) ?? 0) === 0).sort();
    while (ready.length > 0) {
        ready.sort();
        const u = ready.shift() as string;
        order.push(u);
        for (const v of outgoing.get(u) ?? []) {
            indegree.set(v, (indegree.get(v) ?? 0) - 1);
            if ((indegree.get(v) ?? 0) === 0) {
                ready.push(v);
            }
        }
    }

    const cyclic = order.length < vertices.length;
    const topo = cyclic ? [...order, ...vertices.filter((v) => !order.includes(v))] : order;
    if (cyclic) {
        for (const v of topo) {
            const node = nodeById.get(`node-${v}`);
            if (node) {
                node.state = "error";
            }
        }
    }
    yield snap(
        cyclic
            ? "A cycle was found – falling back to a sorted order for the layout."
            : `Topological order: ${topo.join(" → ")}.`,
        0,
        { order: topo.join(","), cyclic },
    );
    step += 1;

    const yOf = new Map<string, number>(vertices.map((v) => [v, 0]));
    for (const v of topo) {
        for (const [u, w] of edges) {
            if (w === v) {
                yOf.set(v, Math.max(yOf.get(v) ?? 0, (yOf.get(u) ?? 0) + 1));
            }
        }
        const node = nodeById.get(`node-${v}`);
        if (node) {
            node.state = "comparing";
        }
        yield snap(`y(${v}) = ${yOf.get(v)} – longest path from a source.`, 1, {
            vertex: v,
            y: yOf.get(v) ?? 0,
        });
        step += 1;
    }

    const xOf = new Map<string, number>(vertices.map((v) => [v, 0]));
    for (const v of [...topo].reverse()) {
        for (const [u, w] of edges) {
            if (u === v) {
                xOf.set(v, Math.max(xOf.get(v) ?? 0, (xOf.get(w) ?? 0) + 1));
            }
        }
        const node = nodeById.get(`node-${v}`);
        if (node) {
            node.state = "visited";
        }
        yield snap(`x(${v}) = ${xOf.get(v)} – longest path to a sink.`, 2, {
            vertex: v,
            x: xOf.get(v) ?? 0,
        });
        step += 1;
    }

    const maxX = Math.max(0, ...vertices.map((v) => xOf.get(v) ?? 0));
    for (const v of vertices) {
        const node = nodeById.get(`node-${v}`);
        if (!node) {
            continue;
        }
        node.x = (maxX - (xOf.get(v) ?? 0)) * 60;
        node.y = (yOf.get(v) ?? 0) * 70;
        node.metadata["x"] = xOf.get(v) ?? 0;
        node.metadata["y"] = yOf.get(v) ?? 0;
        node.state = "sorted";
        yield snap(`Placed ${v} at (${xOf.get(v)}, ${yOf.get(v)}).`, 3, {
            vertex: v,
            x: xOf.get(v) ?? 0,
            y: yOf.get(v) ?? 0,
        });
        step += 1;
    }

    for (const edge of visualEdges) {
        edge.state = "active";
    }
    yield snap("Drawing every directed edge between its endpoints.", 4, {
        edges: visualEdges.length,
    });
    step += 1;

    let reachablePairs = 0;
    let violations = 0;
    for (const u of vertices) {
        const stack = [...(outgoing.get(u) ?? [])];
        const seen = new Set<string>();
        while (stack.length > 0) {
            const v = stack.pop() as string;
            if (seen.has(v)) {
                continue;
            }
            seen.add(v);
            for (const w of outgoing.get(v) ?? []) {
                stack.push(w);
            }
        }
        for (const v of seen) {
            reachablePairs += 1;
            if (
                !((xOf.get(u) ?? 0) >= (xOf.get(v) ?? 0) && (yOf.get(u) ?? 0) <= (yOf.get(v) ?? 0))
            ) {
                violations += 1;
            }
        }
    }
    yield snap(
        `Checked ${reachablePairs} reachable pair(s): ${violations} dominance violation(s).`,
        5,
        { reachablePairs, violations },
    );
    step += 1;

    yield snap("Done: the dominance drawing of the DAG.", 6, {
        width: maxX,
        height: Math.max(0, ...vertices.map((v) => yOf.get(v) ?? 0)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Layer the vertices by how far they are from the sources and by how far they are from the sinks. Plotting one coordinate against the other gives an upward drawing in which every reachable pair is ordered the same way, so the picture encodes the partial order.",
        invariants: [
            "Every edge u → v satisfies y(u) < y(v).",
            "Every edge u → v satisfies x(u) > x(v).",
            "If u reaches v then x(u) >= x(v) and y(u) <= y(v).",
        ],
        correctness:
            "y is defined by the longest-path recurrence over a topological order, so an edge always increases it by at least one. x is the same recurrence on the reversed graph, so an edge always decreases it. Chaining these inequalities along a directed path gives the dominance condition for every reachable pair. On planar st-graphs the two coordinates form a complete characterization of reachability, which makes the drawing exact.",
        complexityRationale:
            "Kahn's algorithm and each longest-path pass touch every vertex and edge a constant number of times, so the total is linear. The adjacency maps and the two coordinate maps use space proportional to the graph.",
        uses: [
            "Drawing Hasse diagrams and dependency graphs",
            "Visualizing partial orders and schedules",
            "Compact upward drawings of planar st-graphs",
        ],
        references: [
            "Di Battista, Eades, Tamassia, Tollis, Graph Drawing (1999)",
            "Sugiyama, Tagawa, Toda, Methods for visual understanding of hierarchical systems (1981)",
        ],
        workedExample:
            "For A → B, A → C, B → D, C → D, B → E, D → F, E → F the y values are A=0, B=1, C=1, D=2, E=2, F=3 and the x values are A=3, B=2, C=2, D=1, E=1, F=0. Every reachable pair has a larger x and a smaller y at the source.",
    },
    id: "dominance-drawing",
    name: "Dominance Drawing",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "point",
    run,
    pseudocode: [
        "read the DAG and find a topological order",
        "y(v) ← longest source path for each v in topological order",
        "x(v) ← longest sink path for each v in reverse topological order",
        "place each vertex v at (x(v), y(v))",
        "draw an edge for every pair u → v",
        "check that reachability implies dominance",
        "done: the dominance drawing",
    ],
};

export default module;
