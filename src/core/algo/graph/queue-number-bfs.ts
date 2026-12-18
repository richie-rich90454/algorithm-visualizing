/**
 * queue-number-bfs.ts - Queue Number of a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A k-queue layout orders the vertices on a line and splits the edges into k
 * queues such that no two edges in one queue nest: there are no edges (a,b)
 * and (c,d) with a < c < d < b in the order. The queue number is the smallest
 * such k. Computing it exactly is hard, so this module uses a BFS order and
 * then assigns each edge greedily to the first queue without a nested edge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for BFS plus O(E^2) for the greedy assignment
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being placed is active.
 *   - A nested edge that blocks a queue is marked as an error.
 *   - Edges already placed carry their queue number as the label.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Trees always have queue number 1.
 *   - The greedy result is always a valid layout, so it is an upper bound.
 *   - Nesting is a strict containment of the endpoint positions.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface QueueEdge {
    id: string;
    a: string;
    b: string;
    pa: number;
    pb: number;
}

/** True when one edge's endpoints strictly contain the other's. */
function nests(edge: QueueEdge, other: QueueEdge): boolean {
    return (edge.pa < other.pa && other.pb < edge.pb) || (other.pa < edge.pa && edge.pb < other.pb);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Record<string, string[]>; start?: string } | null) ?? {};
    const adjacency: Record<string, string[]> = task.adjacency ?? {
        A: ["B", "C", "D", "E"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["A", "B", "C"],
        E: ["A"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const known = new Set(vertices);
    const nodes = makeGraphNodes(vertices);
    const neighborSets = new Map<string, Set<string>>(
        vertices.map((vertex) => [vertex, new Set<string>()]),
    );
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const rawTarget of targets) {
            const v = String(rawTarget);
            if (u === v || !known.has(u) || !known.has(v)) continue;
            neighborSets.get(u)?.add(v);
            neighborSets.get(v)?.add(u);
        }
    }
    const neighbors = new Map<string, string[]>();
    for (const vertex of vertices) {
        neighbors.set(vertex, [...(neighborSets.get(vertex) ?? [])].sort());
    }

    const start = task.start && known.has(task.start) ? task.start : (vertices[0] ?? "");
    const order: string[] = [];
    const seen = new Set<string>();
    const visitComponent = (source: string): void => {
        const queue: string[] = [source];
        seen.add(source);
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) {
                continue;
            }
            order.push(current);
            for (const neighbor of neighbors.get(current) ?? []) {
                if (!seen.has(neighbor)) {
                    seen.add(neighbor);
                    queue.push(neighbor);
                }
            }
        }
    };
    if (start) {
        visitComponent(start);
    }
    for (const vertex of vertices) {
        if (!seen.has(vertex)) {
            visitComponent(vertex);
        }
    }
    const position = new Map(order.map((vertex, index) => [vertex, index] as const));

    const edgeKeys = new Set<string>();
    const visualEdges: VisualEdge[] = [];
    for (const a of vertices) {
        for (const b of neighbors.get(a) ?? []) {
            if (a >= b) {
                continue;
            }
            const key = `${a}|${b}`;
            if (edgeKeys.has(key)) {
                continue;
            }
            edgeKeys.add(key);
            visualEdges.push({
                id: `edge-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const sortedEdges: QueueEdge[] = [...edgeKeys]
        .map((key) => {
            const [a, b] = key.split("|") as [string, string];
            const pa = position.get(a) ?? 0;
            const pb = position.get(b) ?? 0;
            return pa <= pb
                ? { id: `edge-${a}-${b}`, a, b, pa, pb }
                : { id: `edge-${a}-${b}`, a: b, b: a, pa: pb, pb: pa };
        })
        .sort((first, second) => first.pa - second.pa || first.pb - second.pb);

    const queues: QueueEdge[][] = [];
    const placement = new Map<string, number>();
    const currentEndpoints = new Set<string>();
    const placedEndpoints = new Set<string>();
    let currentEdge = "";
    let conflictEdge = "";
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const label = String(node.value);
            if (line === 7) {
                node.state = "sorted";
            } else if (currentEndpoints.has(label)) {
                node.state = "comparing";
            } else if (placedEndpoints.has(label)) {
                node.state = "visited";
            } else {
                node.state = "idle";
            }
        }
        for (const edge of visualEdges) {
            if (edge.id === currentEdge) {
                edge.state = "active";
                edge.label = "?";
            } else if (edge.id === conflictEdge) {
                edge.state = "error";
            } else if (placement.has(edge.id)) {
                edge.state = "highlight";
                edge.label = `q${placement.get(edge.id)}`;
            } else {
                edge.state = "idle";
                edge.label = "";
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                order,
                queueNumber: queues.length,
                queues: queues.map((queue) => queue.map((edge) => edge.id)),
                ...meta,
            },
        };
    };

    yield snapshot(0, `Starting BFS from ${start || "none"} to choose a vertex order.`);
    yield snapshot(1, `Order: ${order.join(" < ")}.`);
    yield snapshot(2, `Sorted ${sortedEdges.length} edges by left then right endpoint.`);

    for (const edge of sortedEdges) {
        currentEdge = edge.id;
        currentEndpoints.clear();
        currentEndpoints.add(edge.a);
        currentEndpoints.add(edge.b);
        conflictEdge = "";
        yield snapshot(3, `Placing ${edge.id} at positions ${edge.pa} < ${edge.pb}.`, {
            edge: edge.id,
        });

        let placed = false;
        for (let queueIndex = 0; queueIndex < queues.length; queueIndex += 1) {
            const queue = queues[queueIndex]!;
            const conflict = queue.find((other) => nests(other, edge));
            conflictEdge = conflict?.id ?? "";
            yield snapshot(
                4,
                conflict
                    ? `Queue ${queueIndex} is blocked by nested edge ${conflict.id}.`
                    : `Queue ${queueIndex} has no nested edge, so it is free.`,
                { queue: queueIndex, conflict: conflictEdge },
            );
            if (!conflict) {
                queue.push(edge);
                placement.set(edge.id, queueIndex);
                placedEndpoints.add(edge.a);
                placedEndpoints.add(edge.b);
                yield snapshot(6, `Placed ${edge.id} in queue ${queueIndex}.`, {
                    queue: queueIndex,
                });
                placed = true;
                break;
            }
        }

        if (!placed) {
            queues.push([edge]);
            placement.set(edge.id, queues.length - 1);
            placedEndpoints.add(edge.a);
            placedEndpoints.add(edge.b);
            yield snapshot(5, `Every queue was blocked; opened queue ${queues.length - 1}.`);
            yield snapshot(6, `Placed ${edge.id} in the new queue.`, {
                queue: queues.length - 1,
            });
        }
    }

    currentEdge = "";
    currentEndpoints.clear();
    conflictEdge = "";
    yield snapshot(7, `Greedy BFS queue layout uses ${queues.length} queue(s).`, {
        queues: queues.map((queue) => queue.map((edge) => edge.id)),
    });
}

const module: AlgorithmModule = {
    id: "queue-number-bfs",
    name: "Queue Number (BFS Greedy)",
    category: "graph",
    complexity: { time: "O(V + E^2)", space: "O(V + E)" },
    defaultInput: {
        adjacency: {
            A: ["B", "C", "D", "E"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
            E: ["A"],
        },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute a BFS order of the vertices from a source",
        "number the vertices by their position in that order",
        "sort the edges by left endpoint and then right endpoint",
        "for each edge (u,v) with u before v",
        "  scan the queues: an edge nests if its endpoints lie strictly inside (u,v)",
        "  if no queue is free, open a new queue",
        "  place (u,v) in the chosen queue",
        "report the number of queues used",
    ],
    education: {
        intuition:
            "A queue behaves like a line: edges enter and leave in order, so one edge cannot enclose another inside the same queue. Ordering vertices with BFS groups nearby vertices together, and then a greedy first-fit assignment packs edges into as few non-nesting queues as it can.",
        invariants: [
            "Every queue contains a set of pairwise non-nesting edges.",
            "Every edge belongs to exactly one queue.",
            "The reported queue number is an upper bound on the true queue number.",
        ],
        correctness:
            "The greedy rule only places an edge in a queue after checking it against every edge already there, so the final layout is valid by construction. Because the true queue number is the minimum over all orders and assignments, any valid layout gives an upper bound. For trees a one-queue layout always exists with a BFS order, which is why the heuristic reaches 1 on trees.",
        complexityRationale:
            "BFS touches each vertex and edge once. Assigning an edge scans at most E existing edges per queue and there are at most E queues, giving O(E^2) in the worst case. The order, queue lists, and edge records use O(V + E) space.",
        uses: [
            "Visualizing graph layout constraints",
            "Three-dimensional chip design and network on chip routing",
            "Teaching the difference between queue and stack layouts",
        ],
        references: [
            "Heath and Rosenberg, Laying out graphs using queues, SIAM Journal on Computing 1992",
            "Dujmovic and Wood, On linear layouts of graphs, Discrete Mathematics and Theoretical Computer Science 2004",
        ],
        workedExample:
            "On K4 with order A < B < C < D, edges (A,D) and (B,C) nest because A < B < C < D, so they cannot share a queue. Two queues suffice, matching the queue number of K4.",
    },
};

export default module;
