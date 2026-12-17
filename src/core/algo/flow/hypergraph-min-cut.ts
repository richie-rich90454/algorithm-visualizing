/**
 * hypergraph-min-cut.ts - Minimum s-t Cut in a Hypergraph.
 *
 * A hyperedge is cut when its vertices end up on both sides of a partition.
 * The standard reduction replaces every hyperedge e with an in-node and an
 * out-node joined by an arc of capacity w(e), and joins each vertex v in e to
 * those nodes with infinite-capacity arcs. A maximum flow in that auxiliary
 * digraph equals the minimum weight of hyperedges whose removal disconnects
 * the source from the sink.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Hyperedge {
    vertices: string[];
    weight: number;
}

interface Arc {
    to: number;
    cap: number;
    rev: number;
    edgeId: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            hyperedges?: Hyperedge[];
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertexLabels = task.vertices ?? ["S", "A", "B", "T"];
    const hyperedges: Hyperedge[] = task.hyperedges ?? [
        { vertices: ["S", "A"], weight: 3 },
        { vertices: ["A", "B"], weight: 1 },
        { vertices: ["B", "T"], weight: 2 },
        { vertices: ["S", "B"], weight: 5 },
        { vertices: ["A", "T"], weight: 4 },
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";

    const labels: string[] = [...vertexLabels];
    hyperedges.forEach((_, index) => {
        labels.push(`e${index}.in`, `e${index}.out`);
    });
    const indexOf = new Map<string, number>(labels.map((label, index) => [label, index]));
    const s = indexOf.get(source) ?? 0;
    const t = indexOf.get(sink) ?? vertexLabels.length - 1;
    const nodeCount = labels.length;

    const totalWeight = hyperedges.reduce((sum, edge) => sum + edge.weight, 0);
    const INF = totalWeight + 1;

    const graph: Arc[][] = labels.map(() => []);
    const edgeInfo = new Map<
        string,
        { sourceId: string; targetId: string; label: string; group: "cap" | "inf" }
    >();
    const forwardArc = new Map<string, Arc>();
    const edgeOrder: string[] = [];

    const addArc = (
        u: number,
        v: number,
        capacity: number,
        edgeId: string,
        group: "cap" | "inf",
    ): void => {
        const forward: Arc = { to: v, cap: capacity, rev: graph[v]!.length, edgeId };
        const backward: Arc = { to: u, cap: 0, rev: graph[u]!.length, edgeId };
        graph[u]!.push(forward);
        graph[v]!.push(backward);
        forwardArc.set(edgeId, forward);
        edgeInfo.set(edgeId, {
            sourceId: `node-${labels[u]}`,
            targetId: `node-${labels[v]}`,
            label: group === "cap" ? String(capacity) : "∞",
            group,
        });
        edgeOrder.push(edgeId);
    };

    hyperedges.forEach((edge, index) => {
        const inNode = indexOf.get(`e${index}.in`)!;
        const outNode = indexOf.get(`e${index}.out`)!;
        addArc(inNode, outNode, edge.weight, `cap-${index}`, "cap");
        for (const vertex of edge.vertices) {
            const v = indexOf.get(vertex);
            if (v === undefined) {
                continue;
            }
            addArc(v, inNode, INF, `vin-${index}-${vertex}`, "inf");
            addArc(outNode, v, INF, `vout-${index}-${vertex}`, "inf");
        }
    });

    const visible = new Set<string>();
    const currentPath = new Set<string>();
    const cutEdges = new Set<string>();
    const level = new Array<number>(nodeCount).fill(-1);
    const reachable = new Array<boolean>(nodeCount).fill(false);

    let step = 0;
    let flow = 0;
    let phase: "build" | "flow" | "reach" | "cut" | "done" = "build";
    let cutWeight = 0;
    let cutLabels: string[] = [];

    const nodeEntities = (): VisualEntity[] =>
        labels.map((label, index) => {
            let state: EntityState = "unvisited";
            if (phase === "build") {
                state = index < vertexLabels.length ? "sorted" : "idle";
            } else if (phase === "flow") {
                state = level[index] >= 0 ? "visited" : "unvisited";
            } else if (phase === "reach" || phase === "cut" || phase === "done") {
                state = reachable[index] ? "sorted" : "unvisited";
            }
            if (index === s) {
                state = "comparing";
            } else if (index === t) {
                state = "highlight";
            }
            if (phase === "cut" || phase === "done") {
                for (let index2 = 0; index2 < hyperedges.length; index2 += 1) {
                    if (
                        cutLabels.includes(`e${index2}`) &&
                        (label === `e${index2}.in` || label === `e${index2}.out`)
                    ) {
                        state = "error";
                    }
                }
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
                metadata: { label, reachable: reachable[index] ?? false },
            };
        });

    const edgeEntities = (): VisualEdge[] =>
        edgeOrder
            .filter((id) => visible.has(id))
            .map((id) => {
                const info = edgeInfo.get(id)!;
                const arc = forwardArc.get(id);
                let state: EntityState = "idle";
                if (currentPath.has(id)) {
                    state = "path";
                } else if (cutEdges.has(id)) {
                    state = "error";
                } else if (info.group === "cap" && arc && arc.cap === 0) {
                    state = "sorted";
                } else if (info.group === "cap" && arc && arc.cap < Number(info.label)) {
                    state = "active";
                }
                const label =
                    info.group === "cap" && arc
                        ? `${Number(info.label) - arc.cap}/${info.label}`
                        : info.label;
                return {
                    id,
                    sourceId: info.sourceId,
                    targetId: info.targetId,
                    label,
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
            cutWeight,
            cut: cutLabels,
            reachable: labels.filter((_, index) => reachable[index]),
        },
    });

    yield frame(
        0,
        `Hypergraph with ${vertexLabels.length} vertices and ${hyperedges.length} hyperedge(s); source ${source}, sink ${sink}.`,
    );

    yield frame(
        1,
        `Created ${hyperedges.length * 2} auxiliary node(s), one in-node and one out-node per hyperedge.`,
    );

    for (let i = 0; i < hyperedges.length; i += 1) {
        visible.add(`cap-${i}`);
    }
    yield frame(
        2,
        "Added the capacity arc from each in-node to its out-node, weighted by the hyperedge.",
    );

    for (const id of edgeOrder) {
        if (edgeInfo.get(id)?.group === "inf") {
            visible.add(id);
        }
    }
    yield frame(
        3,
        "Added infinite-capacity arcs between every hyperedge node pair and its vertices.",
    );

    phase = "flow";
    const pointer = new Array<number>(nodeCount).fill(0);
    const bfs = (): boolean => {
        level.fill(-1);
        level[s] = 0;
        const queue: number[] = [s];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head]!;
            for (const arc of graph[u]!) {
                if (arc.cap > 0 && level[arc.to] === -1) {
                    level[arc.to] = (level[u] ?? 0) + 1;
                    queue.push(arc.to);
                }
            }
        }
        return (level[t] ?? -1) >= 0;
    };
    const dfs = (u: number, pushed: number, path: Arc[]): number => {
        if (u === t) {
            return pushed;
        }
        for (; (pointer[u] ?? 0) < graph[u]!.length; pointer[u] = (pointer[u] ?? 0) + 1) {
            const arc = graph[u]![pointer[u]!]!;
            if (arc.cap > 0 && level[arc.to] === (level[u] ?? 0) + 1) {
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

    while (s !== t && bfs()) {
        pointer.fill(0);
        for (;;) {
            const path: Arc[] = [];
            const sent = dfs(s, INF, path);
            if (sent === 0) {
                break;
            }
            flow += sent;
            currentPath.clear();
            for (const arc of path) {
                currentPath.add(arc.edgeId);
            }
            yield frame(
                4,
                `Augmented ${sent} unit(s) along an auxiliary path; max flow is now ${flow}.`,
            );
        }
    }
    currentPath.clear();
    yield frame(4, `No augmenting path remains - the maximum flow is ${flow}.`);

    phase = "reach";
    reachable.fill(false);
    reachable[s] = true;
    const queue: number[] = [s];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head]!;
        for (const arc of graph[u]!) {
            if (arc.cap > 0 && !reachable[arc.to]) {
                reachable[arc.to] = true;
                queue.push(arc.to);
            }
        }
    }
    yield frame(
        5,
        `Source side S is reachable through residual arcs: ${labels.filter((_, i) => reachable[i]).join(", ")}.`,
    );

    phase = "cut";
    cutLabels = [];
    cutWeight = 0;
    hyperedges.forEach((edge, index) => {
        const split =
            edge.vertices.some((v) => reachable[indexOf.get(v) ?? -1] === true) &&
            edge.vertices.some((v) => reachable[indexOf.get(v) ?? -1] !== true);
        if (split) {
            cutLabels.push(`e${index}`);
            cutWeight += edge.weight;
            cutEdges.add(`cap-${index}`);
        }
    });
    yield frame(
        6,
        `Cut hyperedge(s) ${cutLabels.length > 0 ? cutLabels.join(", ") : "none"} with total weight ${cutWeight}.`,
    );

    phase = "done";
    yield frame(
        7,
        `Done - minimum hyperedge cut has weight ${cutWeight}, equal to the maximum flow ${flow}.`,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Removing a hyperedge disconnects nothing by itself unless its vertices are split across the two sides of a partition. Model each hyperedge with an in-node and an out-node joined by a capacity equal to its weight, and wire every vertex of the hyperedge to both nodes with unlimited capacity. Then a finite cut must either keep the whole hyperedge on one side or pay its weight, so the cheapest way to separate the source from the sink is exactly the cheapest set of hyperedges to delete.",
        invariants: [
            "The auxiliary graph has one capacity arc per hyperedge and infinite arcs between hyperedge nodes and their vertices.",
            "Any finite s-t cut pays a hyperedge's weight exactly when its vertices lie on both sides.",
            "The maximum flow value equals the minimum cut capacity by max-flow min-cut.",
        ],
        correctness:
            "For a hyperedge entirely on one side, placing both auxiliary nodes on that side avoids every infinite arc. If its vertices are split, one of the two auxiliary nodes must cross the capacity arc, contributing exactly the hyperedge weight, because any other placement cuts an infinite arc. So finite cuts correspond one-to-one with vertex partitions, and their capacities are the total weight of split hyperedges. Maximizing flow therefore finds the minimum weight whose removal disconnects the source from the sink.",
        complexityRationale:
            "The auxiliary graph has V + 2H nodes and 2 sum of hyperedge sizes plus H arcs. Dinic runs in O(V^2 E) on general capacities, and the extracted cut takes one linear residual traversal. Space is O(V + H + sum of hyperedge sizes).",
        uses: [
            "Network reliability when a failure takes out a group of links at once",
            "Clustering and VLSI partitioning with multi-pin nets",
            "Teaching the max-flow reduction for generalized cut problems",
        ],
        references: [
            "Lawler, Cutsets and Partitions of Hypergraphs, Networks, 1973",
            "Ihler, Min-cut formulations for hypergraphs, 2009 notes",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, maximum flow",
        ],
        workedExample:
            "With hyperedges {S,A} weight 3, {A,B} weight 1, {B,T} weight 2, {S,B} weight 5, {A,T} weight 4, the partition {S,B} versus {A,T} splits {S,A}, {A,B}, and {B,T}, weighing 3 + 1 + 2 = 6. Keeping A with S instead splits {B,T} and {A,T}, also weighing 6. The minimum is 6, and the auxiliary maximum flow equals 6.",
    },
    id: "hypergraph-min-cut",
    name: "Hypergraph Minimum Cut",
    category: "flow",
    complexity: { time: "O(V²·E)", space: "O(V + H + Σ|e|)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        hyperedges: [
            { vertices: ["S", "A"], weight: 3 },
            { vertices: ["A", "B"], weight: 1 },
            { vertices: ["B", "T"], weight: 2 },
            { vertices: ["S", "B"], weight: 5 },
            { vertices: ["A", "T"], weight: 4 },
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read hyperedges with weights, source s, and sink t",
        "create an in-node and an out-node for every hyperedge",
        "add arc in(e) → out(e) with capacity w(e)",
        "for every vertex v in e add v → in(e) and out(e) → v with capacity ∞",
        "compute a maximum flow from s to t in this auxiliary digraph",
        "let S be the vertices reachable from s in the residual graph",
        "a hyperedge is cut when its vertices lie on both sides of S",
        "done: report the cut hyperedges and their total weight",
    ],
};

export default module;
