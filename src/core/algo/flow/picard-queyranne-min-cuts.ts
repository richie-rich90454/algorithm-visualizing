/**
 * picard-queyranne-min-cuts.ts – All Minimum s-t Cuts (Picard-Queyranne)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * After a maximum flow, the residual graph encodes every minimum s-t cut. A
 * set X containing s and not t is a minimum cut exactly when no residual edge
 * leaves X. Contracting the strongly connected components of the residual
 * graph produces a DAG, and the minimum cuts are precisely its closed sets
 * (sets closed under outgoing edges) that contain the source component and
 * avoid the sink component. Enumerating those closed sets enumerates every
 * minimum cut, not just the smallest or largest one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V E^2) for Edmonds-Karp plus O(2^c) for c residual components
 *   Space: O(V + E) for the residual graph and component data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Augmenting-path edges are BLUE (active).
 *   - Saturated edges are GREEN (sorted).
 *   - Residual-reachable vertices are YELLOW (visited).
 *   - Cut edges of the displayed minimum cut are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every minimum cut has the same capacity, the maximum flow value.
 *   - The smallest and largest minimum cuts are the reachable set and its dual.
 *   - The family of minimum cuts forms a distributive lattice.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeFlowEdges, makeFlowNodes } from "./flow-util";

type EdgeList = Array<[string, string, number]>;

/** The residual network keyed by "u→v", with adjacency in both directions. */
interface Residual {
    capacity: Map<string, number>;
    neighbors: Map<string, string[]>;
}

/** Build a residual network from directed capacity edges. */
function buildResidual(vertices: string[], edges: EdgeList): Residual {
    const capacity = new Map<string, number>();
    const neighbors = new Map<string, string[]>();
    for (const vertex of vertices) {
        neighbors.set(vertex, []);
    }
    const addArc = (u: string, v: string): void => {
        const list = neighbors.get(u) ?? [];
        if (!list.includes(v)) {
            list.push(v);
        }
        neighbors.set(u, list);
        if (!capacity.has(`${u}→${v}`)) {
            capacity.set(`${u}→${v}`, 0);
        }
    };
    for (const [u, v, cap] of edges) {
        addArc(u, v);
        addArc(v, u);
        capacity.set(`${u}→${v}`, (capacity.get(`${u}→${v}`) ?? 0) + cap);
    }
    return { capacity, neighbors };
}

/** Breadth-first augmenting path; returns the vertex path or null. */
function findPath(residual: Residual, source: string, sink: string): string[] | null {
    const parent = new Map<string, string>();
    const seen = new Set<string>([source]);
    const queue = [source];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        if (u === sink) {
            break;
        }
        for (const v of residual.neighbors.get(u) ?? []) {
            if (!seen.has(v) && (residual.capacity.get(`${u}→${v}`) ?? 0) > 0) {
                seen.add(v);
                parent.set(v, u);
                queue.push(v);
            }
        }
    }
    if (!seen.has(sink)) {
        return null;
    }
    const path = [sink];
    let cursor = sink;
    while (cursor !== source) {
        cursor = parent.get(cursor) as string;
        path.push(cursor);
    }
    return path.reverse();
}

/** Tarjan strongly connected components (iterative to avoid deep recursion). */
function stronglyConnected(vertices: string[], residual: Residual): Map<string, number> {
    const index = new Map<string, number>();
    const low = new Map<string, number>();
    const onStack = new Set<string>();
    const stack: string[] = [];
    const component = new Map<string, number>();
    let nextIndex = 0;
    let nextComponent = 0;

    for (const start of vertices) {
        if (index.has(start)) {
            continue;
        }
        const work: Array<{ vertex: string; edge: number }> = [{ vertex: start, edge: 0 }];
        index.set(start, nextIndex);
        low.set(start, nextIndex);
        nextIndex += 1;
        stack.push(start);
        onStack.add(start);

        while (work.length > 0) {
            const top = work[work.length - 1] as { vertex: string; edge: number };
            const outs = (residual.neighbors.get(top.vertex) ?? []).filter(
                (v) => (residual.capacity.get(`${top.vertex}→${v}`) ?? 0) > 0,
            );
            if (top.edge < outs.length) {
                const v = outs[top.edge] as string;
                top.edge += 1;
                if (!index.has(v)) {
                    index.set(v, nextIndex);
                    low.set(v, nextIndex);
                    nextIndex += 1;
                    stack.push(v);
                    onStack.add(v);
                    work.push({ vertex: v, edge: 0 });
                } else if (onStack.has(v)) {
                    low.set(top.vertex, Math.min(low.get(top.vertex) as number, index.get(v) as number));
                }
            } else {
                work.pop();
                if (work.length > 0) {
                    const parent = work[work.length - 1].vertex;
                    low.set(parent, Math.min(low.get(parent) as number, low.get(top.vertex) as number));
                }
                if (low.get(top.vertex) === index.get(top.vertex)) {
                    for (;;) {
                        const member = stack.pop() as string;
                        onStack.delete(member);
                        component.set(member, nextComponent);
                        if (member === top.vertex) {
                            break;
                        }
                    }
                    nextComponent += 1;
                }
            }
        }
    }
    return component;
}

/** The Picard-Queyranne generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: EdgeList;
            source?: string;
            sink?: string;
        } | null) ?? {};
    const edgeList: EdgeList = task.edges ?? [
        ["S", "A", 2],
        ["S", "B", 1],
        ["A", "B", 1],
        ["A", "T", 1],
        ["B", "T", 2],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const vertices = [
        ...new Set([
            ...(task.vertices ?? []),
            source,
            sink,
            ...edgeList.flatMap(([u, v]) => [u, v]),
        ]),
    ];

    const nodes = makeFlowNodes(vertices);
    const visualEdges: VisualEdge[] = makeFlowEdges(edgeList);
    const residual = buildResidual(vertices, edgeList);

    const resetEdges = (): void => {
        for (const edge of visualEdges) {
            edge.state = "idle";
        }
    };
    const markEdge = (u: string, v: string, state: EntityState): void => {
        visualEdges.forEach((edge, index) => {
            const [a, b] = edgeList[index] ?? [];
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
        options: { reachable?: Set<string>; cut?: Set<string>; meta?: Record<string, string | number | string[]> } = {},
    ): VisualFrame => {
        const reachable = options.reachable;
        const cut = options.cut;
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (cut?.has(label)) {
                state = "path";
            } else if (label === source) {
                state = "comparing";
            } else if (label === sink) {
                state = "error";
            } else if (reachable?.has(label)) {
                state = "visited";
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
            meta: { flow, ...(options.meta ?? {}) },
        };
    };

    yield frame(`Residual network built for ${vertices.length} vertices and ${edgeList.length} edges.`, 0, {
        meta: { maxFlow: 0 },
    });

    for (;;) {
        resetEdges();
        const path = findPath(residual, source, sink);
        if (!path) {
            break;
        }
        for (let i = 0; i < path.length - 1; i += 1) {
            markEdge(path[i] as string, path[i + 1] as string, "active");
        }
        yield frame(`Augmenting path ${path.join(" → ")} found in the residual graph.`, 1, {
            reachable: new Set(path),
            meta: { path: path.join("→") },
        });

        let bottleneck = Infinity;
        for (let i = 0; i < path.length - 1; i += 1) {
            const cap = residual.capacity.get(`${path[i]}→${path[i + 1]}`) ?? 0;
            bottleneck = Math.min(bottleneck, cap);
        }
        for (let i = 0; i < path.length - 1; i += 1) {
            const u = path[i] as string;
            const v = path[i + 1] as string;
            residual.capacity.set(`${u}→${v}`, (residual.capacity.get(`${u}→${v}`) ?? 0) - bottleneck);
            residual.capacity.set(`${v}→${u}`, (residual.capacity.get(`${v}→${u}`) ?? 0) + bottleneck);
        }
        flow += bottleneck;
        resetEdges();
        for (let i = 0; i < path.length - 1; i += 1) {
            markEdge(path[i] as string, path[i + 1] as string, "sorted");
        }
        yield frame(`Push ${bottleneck} along the path; total flow is now ${flow}.`, 2, {
            meta: { augment: bottleneck, maxFlow: flow },
        });
    }

    yield frame(`No augmenting path remains, so ${flow} is both the maximum flow and the minimum cut capacity.`, 3, {
        meta: { maxFlow: flow },
    });

    // Reachable set in the final residual graph: the smallest minimum cut.
    const reachable = new Set<string>();
    const queue = [source];
    reachable.add(source);
    while (queue.length > 0) {
        const u = queue.shift() as string;
        for (const v of residual.neighbors.get(u) ?? []) {
            if (!reachable.has(v) && (residual.capacity.get(`${u}→${v}`) ?? 0) > 0) {
                reachable.add(v);
                queue.push(v);
            }
        }
    }
    yield frame(`Residual reachable set from ${source}: ${[...reachable].join(", ")} (the smallest minimum cut).`, 4, {
        reachable,
        cut: reachable,
        meta: { maxFlow: flow },
    });

    const component = stronglyConnected(vertices, residual);
    const componentCount = Math.max(...[...component.values()], -1) + 1;
    const componentOf = (vertex: string): number => component.get(vertex) ?? 0;
    const sourceComponent = componentOf(source);
    const sinkComponent = componentOf(sink);

    const dag = new Map<number, Set<number>>();
    for (let c = 0; c < componentCount; c += 1) {
        dag.set(c, new Set());
    }
    for (const u of vertices) {
        for (const v of residual.neighbors.get(u) ?? []) {
            if ((residual.capacity.get(`${u}→${v}`) ?? 0) > 0 && componentOf(u) !== componentOf(v)) {
                dag.get(componentOf(u))?.add(componentOf(v));
            }
        }
    }
    yield frame(
        `Contracted ${componentCount} strongly connected components of the residual graph into a DAG.`,
        5,
        {
            reachable,
            meta: {
                maxFlow: flow,
                components: componentCount,
                sourceComponent,
                sinkComponent,
            },
        },
    );

    // Enumerate closed sets of components that contain the source and not the sink.
    const masks: number[] = [];
    for (let mask = 0; mask < 1 << componentCount; mask += 1) {
        if ((mask & (1 << sourceComponent)) === 0 || (mask & (1 << sinkComponent)) !== 0) {
            continue;
        }
        let closed = true;
        for (const [from, outs] of dag) {
            if ((mask & (1 << from)) === 0) {
                continue;
            }
            for (const to of outs) {
                if ((mask & (1 << to)) === 0) {
                    closed = false;
                    break;
                }
            }
            if (!closed) {
                break;
            }
        }
        if (closed) {
            masks.push(mask);
        }
    }
    masks.sort((a, b) => a - b);

    const cutNames: string[] = [];
    for (const mask of masks) {
        const side = new Set(
            vertices.filter((vertex) => (mask & (1 << componentOf(vertex))) !== 0),
        );
        let capacity = 0;
        for (const [u, v, cap] of edgeList) {
            if (side.has(u) && !side.has(v)) {
                capacity += cap;
            }
        }
        const name = vertices.filter((vertex) => side.has(vertex)).join(",");
        cutNames.push(name);
        resetEdges();
        for (const [u, v] of edgeList) {
            if (side.has(u) && !side.has(v)) {
                markEdge(u, v, "path");
            }
        }
        yield frame(
            `Closed set {${name}} gives a cut of capacity ${capacity}${capacity === flow ? " (minimum)" : ""}.`,
            6,
            {
                cut: side,
                meta: { cut: name, capacity, maxFlow: flow },
            },
        );
    }

    yield frame(`Enumerated ${cutNames.length} minimum cuts from the closed sets.`, 7, {
        meta: { maxFlow: flow, minCuts: cutNames },
    });

    yield frame(`Done: every minimum cut has capacity ${flow}, the maximum flow value.`, 8, {
        meta: { maxFlow: flow, minCuts: cutNames },
    });
}

/** The Picard-Queyranne module, registered with the engine. */
const module: AlgorithmModule = {
    id: "picard-queyranne-min-cuts",
    name: "All Minimum Cuts (Picard-Queyranne)",
    category: "flow",
    complexity: { time: "O(V E^2 + 2^c)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 2],
            ["S", "B", 1],
            ["A", "B", 1],
            ["A", "T", 1],
            ["B", "T", 2],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the residual network from the capacities",
        "while an augmenting path exists: find one by breadth-first search",
        "push the bottleneck along the path and update residual capacities",
        "when no path remains, the flow is maximum and equals the minimum cut",
        "mark vertices reachable from the source in the residual graph",
        "contract strongly connected components of the residual graph",
        "each closed set of components between source and sink is a minimum cut",
        "enumerate the closed sets and read off their cut edges",
        "done: every listed cut has capacity equal to the maximum flow",
    ],
    education: {
        intuition:
            "A cut is minimum exactly when the residual graph has no edge leaving its source side. After a maximum flow, the residual graph still contains reverse edges, so several sets can satisfy that closure condition. Contracting strongly connected components leaves a DAG, and every closed set in that DAG between the source and sink corresponds to one minimum cut.",
        invariants: [
            "The residual capacity of every edge is capacity minus flow plus reverse flow.",
            "The maximum flow value equals the capacity of every minimum cut.",
            "A set containing s and not t is a minimum cut exactly when it has no outgoing residual edge.",
        ],
        correctness:
            "For any s-t cut X, its capacity equals the current flow value plus the residual capacity leaving X. When the flow is maximum, a cut has minimum capacity exactly when that residual capacity is zero, that is, when X is closed under residual edges. Strongly connected vertices must be on the same side of every such cut, so closed sets of the condensation DAG are in one-to-one correspondence with minimum cuts.",
        complexityRationale:
            "Edmonds-Karp performs O(V E) augmentations with O(E) search each, giving O(V E^2). Tarjan's algorithm is linear in the residual graph. Enumerating closed sets is exponential in the number c of components in the worst case, which is unavoidable because a graph can have exponentially many minimum cuts; total space is linear.",
        uses: [
            "Identifying all critical partitions in network design",
            "Analyzing ambiguity in image segmentation and clustering cuts",
            "Finding the lattice of optimal solutions in project selection",
        ],
        references: [
            "Picard and Queyranne, On the structure of all minimum cuts in a network, 1980",
            "Ahuja, Magnanti, Orlin, Network Flows, Chapter 6 on cuts",
        ],
        workedExample:
            "In the default network the maximum flow is 3. The residual condensation yields three closed sets: {S}, {S,A}, and {S,A,B}, corresponding to cuts of capacity 2 + 1 = 3, 1 + 1 + 1 = 3, and 1 + 2 = 3. All three are minimum cuts even though their source sides differ.",
    },
};

export default module;
