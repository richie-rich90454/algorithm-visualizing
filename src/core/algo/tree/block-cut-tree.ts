/**
 * block-cut-tree.ts - Block-Cut Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A biconnected component (block) is a maximal set of edges that survives the
 * removal of any single vertex. Blocks meet only at articulation points, the
 * vertices whose removal disconnects the graph. The block-cut tree is the
 * bipartite incidence graph between blocks and vertices: a block node is
 * joined to every vertex it contains. For a connected graph this incidence
 * graph is always a tree, which is why it is called the block-cut tree.
 *
 * Tarjan's depth-first search finds the blocks. Each vertex gets a discovery
 * time and a low link, the earliest discovery time reachable from its subtree
 * using one back edge. When a child's low link is at least the parent's
 * discovery time, the edges stacked since that child form one block. A vertex
 * is an articulation point when it starts two or more such blocks, with the
 * search root handled as a special case.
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
 *   - The vertex being discovered or finished is YELLOW (comparing).
 *   - A finished block is GREEN (sorted).
 *   - Articulation points are CYAN (path).
 *   - Back edges are BLUE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge belongs to exactly one block.
 *   - A vertex is an articulation point exactly when it lies in two or more
 *     blocks.
 *   - For a connected graph the incidence graph is a tree.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { vertices?: string[]; edges?: Array<[string, string]> };

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "A"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "D"],
];

interface Block {
    id: string;
    vertices: Set<string>;
    edges: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const edges = task.edges ?? DEFAULT_EDGES;
    const vertices =
        task.vertices ??
        [...new Set(edges.flatMap(([u, v]) => [u, v]))].sort();

    const adjacency = new Map<string, Array<{ to: string; edgeId: number }>>();
    for (const vertex of vertices) {
        adjacency.set(vertex, []);
    }
    edges.forEach(([u, v], edgeId) => {
        adjacency.get(u)?.push({ to: v, edgeId });
        adjacency.get(v)?.push({ to: u, edgeId });
    });

    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const articulation = new Set<string>();
    const blocks: Block[] = [];
    const edgeStack: number[] = [];
    const activeEdges = new Set<number>();
    const highlight = new Set<string>();
    let timer = 0;
    let step = 0;

    const vertexStates = (): Map<string, EntityState> => {
        const result = new Map<string, EntityState>();
        for (const vertex of vertices) {
            if (highlight.has(vertex)) {
                result.set(vertex, "comparing");
            } else if (articulation.has(vertex)) {
                result.set(vertex, "path");
            } else if (disc.has(vertex)) {
                result.set(vertex, "visited");
            } else {
                result.set(vertex, "unvisited");
            }
        }
        return result;
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
        override?: Map<string, string | null>,
    ): VisualFrame => {
        const states = vertexStates();
        const ids = [
            ...vertices,
            ...blocks.map((block) => block.id),
        ];
        let parentMap: Map<string, string | null>;
        if (override) {
            parentMap = override;
        } else {
            parentMap = new Map<string, string | null>();
            for (const id of ids) {
                parentMap.set(id, null);
            }
            // Show the block-cut incidence graph built so far as a forest.
            for (const block of blocks) {
                for (const vertex of block.vertices) {
                    if (parentMap.get(vertex) === null) {
                        parentMap.set(vertex, block.id);
                    }
                }
            }
        }
        const visibleIds = [...parentMap.keys()];
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, visibleIds).map((entity) => {
                const id = entity.id.replace("node-", "");
                const isBlock = id.startsWith("b") && blocks.some((block) => block.id === id);
                const state: EntityState = isBlock
                    ? "sorted"
                    : states.get(id) ?? "unvisited";
                return {
                    ...entity,
                    label: id,
                    state,
                };
            }),
            edges: makeTreeEdges(parentMap, visibleIds),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                vertices: vertices.length,
                edges: edges.length,
                blocks: blocks.length,
                articulations: articulation.size,
                ...extra,
            },
        };
    };

    yield snapshot(
        `Read ${vertices.length} vertices and ${edges.length} undirected edges.`,
        0,
        { vertexList: vertices.join(",") },
    );
    step += 1;

    const popBlock = (stop: number): Block => {
        const collected: number[] = [];
        while (edgeStack.length > 0) {
            const current = edgeStack.pop() as number;
            activeEdges.delete(current);
            collected.push(current);
            if (current === stop) {
                break;
            }
        }
        const members = new Set<string>();
        for (const edgeId of collected) {
            const pair = edges[edgeId] as [string, string];
            members.add(pair[0]);
            members.add(pair[1]);
        }
        const block: Block = { id: `b${blocks.length}`, vertices: members, edges: collected };
        blocks.push(block);
        return block;
    };

    function* dfs(u: string, parentEdge: number): Generator<VisualFrame, void, unknown> {
        disc.set(u, timer);
        low.set(u, timer);
        timer += 1;
        yield snapshot(`Discover ${u} at time ${disc.get(u)}.`, 1, { vertex: u });
        step += 1;

        let childCount = 0;
        for (const { to, edgeId } of adjacency.get(u) ?? []) {
            if (edgeId === parentEdge) {
                continue;
            }
            if (!disc.has(to)) {
                edgeStack.push(edgeId);
                activeEdges.add(edgeId);
                childCount += 1;
                yield* dfs(to, edgeId);
                low.set(u, Math.min(low.get(u) as number, low.get(to) as number));
                if ((low.get(to) as number) >= (disc.get(u) as number)) {
                    const block = popBlock(edgeId);
                    yield snapshot(
                        `${to} cannot reach above ${u}, so pop block ${block.id} with vertices {${[...block.vertices].sort().join(", ")}}.`,
                        3,
                        { block: block.id },
                    );
                    step += 1;
                    if (parentEdge !== -1 || childCount > 1) {
                        articulation.add(u);
                        yield snapshot(`${u} separates this block, so it is an articulation point.`, 4, {
                            vertex: u,
                        });
                        step += 1;
                    }
                }
            } else if ((disc.get(to) as number) < (disc.get(u) as number)) {
                edgeStack.push(edgeId);
                activeEdges.add(edgeId);
                highlight.add(to);
                low.set(u, Math.min(low.get(u) as number, disc.get(to) as number));
                yield snapshot(
                    `Back edge ${u}-${to} lowers low(${u}) to ${low.get(u)}.`,
                    2,
                    { vertex: u },
                );
                step += 1;
            }
        }
    }

    for (const vertex of vertices) {
        if (!disc.has(vertex)) {
            yield* dfs(vertex, -1);
        }
    }

    // Isolated vertices still form a block of their own.
    for (const vertex of vertices) {
        if ((adjacency.get(vertex) ?? []).length === 0) {
            blocks.push({ id: `b${blocks.length}`, vertices: new Set([vertex]), edges: [] });
        }
    }

    yield snapshot(
        `The search is complete: ${blocks.length} block(s) and ${articulation.size} articulation point(s).`,
        5,
        {},
    );
    step += 1;

    const nodeIds = [...vertices, ...blocks.map((block) => block.id)];
    const incidence: Array<[string, string]> = [];
    for (const block of blocks) {
        for (const vertex of block.vertices) {
            incidence.push([block.id, vertex]);
        }
    }
    const incidenceAdjacency = new Map<string, string[]>();
    for (const id of nodeIds) {
        incidenceAdjacency.set(id, []);
    }
    for (const [block, vertex] of incidence) {
        incidenceAdjacency.get(block)?.push(vertex);
        incidenceAdjacency.get(vertex)?.push(block);
    }
    const parentMap = new Map<string, string | null>();
    const roots: string[] = [];
    for (const start of nodeIds) {
        if (parentMap.has(start)) {
            continue;
        }
        roots.push(start);
        parentMap.set(start, null);
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const neighbor of incidenceAdjacency.get(current) ?? []) {
                if (!parentMap.has(neighbor)) {
                    parentMap.set(neighbor, current);
                    queue.push(neighbor);
                }
            }
        }
    }

    const treeEdges = incidence
        .map(([block, vertex]) => `${block}|${vertex}`)
        .sort();

    yield snapshot(
        `Join every block to the vertices it contains: ${nodeIds.length} nodes and ${incidence.length} edge(s), a tree per component (${roots.length} root(s)).`,
        6,
        { treeEdges },
        parentMap,
    );
    step += 1;

    yield snapshot(
        `Done: block-cut ${roots.length === 1 ? "tree" : "forest"} with ${blocks.length} block(s) and ${articulation.size} articulation point(s).`,
        7,
        {
            blockVertices: blocks.map((block) => [...block.vertices].sort().join(",")),
            articulationList: [...articulation].sort().join(","),
            treeNodes: nodeIds.join(","),
            treeEdgeList: treeEdges,
        },
        parentMap,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Break the graph at its weak spots. Removing an articulation point splits the graph, so the pieces between such points are the biconnected blocks. Recording which blocks touch which points gives a tree that shows how the pieces hang together.",
        invariants: [
            "The edge stack always contains exactly the edges of the unfinished blocks.",
            "A child is popped into a block only when its low link cannot reach above its parent.",
            "Every vertex that belongs to two blocks is an articulation point.",
        ],
        correctness:
            "Tarjan's low link is the earliest discovery time reachable from a subtree using tree edges and at most one back edge. If low(child) >= disc(parent), no path from the child's subtree avoids the parent, so the parent separates that subtree and the stacked edges since the child form exactly one biconnected block. Popping at that moment partitions the edges with no edge in two blocks. A vertex that starts two blocks must be an articulation point, and conversely removing an articulation point separates the blocks on either side. The incidence graph is acyclic because a cycle of blocks and shared vertices would mean two blocks share two vertices, contradicting maximality, and it is connected per component, so it is a tree.",
        complexityRationale:
            "The depth-first search visits every vertex once and scans every edge once from each endpoint, so the work is O(V + E). Each edge is pushed and popped from the stack at most once. The incidence graph has V + B nodes and at most sum of block sizes edges, which is O(V + E).",
        uses: [
            "Finding articulation points in networks and road maps",
            "Analyzing the structure of control-flow or dependency graphs",
            "Planning graph augmentation to make a graph biconnected",
        ],
        references: [
            "Tarjan, Depth-first search and linear graph algorithms, SIAM Journal on Computing, 1972",
            "Hopcroft and Tarjan, Dividing a graph into triconnected components, SIAM Journal on Computing, 1973",
            "Harary, Graph Theory, Addison-Wesley, 1969",
        ],
        workedExample:
            "On two triangles ABC and DEF joined by the bridge CD, the articulation points are C and D. The blocks are {A,B,C}, {C,D}, and {D,E,F}, and the incidence tree is b0-C-b1-D-b2 with A, B, E, F as leaves.",
    },
    id: "block-cut-tree",
    name: "Block-Cut Tree",
    category: "tree",
    complexity: { time: "O(V+E)", space: "O(V+E)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the graph as vertices and undirected edges",
        "run a depth-first search recording discovery time and low link",
        "for a back edge, lower the low link to the ancestor's time",
        "when a child's low link is at least the parent's time, pop one block",
        "a vertex with two such children, or a root with two, is an articulation point",
        "create one node per block and one per vertex",
        "connect each block to every vertex that it contains",
        "done: for a connected graph the block-cut graph is a tree",
    ],
};

export default module;
