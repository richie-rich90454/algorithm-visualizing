/**
 * cactus-graph-recognition.ts - Recognizing a Cactus Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cactus is a connected graph in which every edge lies on at most one simple
 * cycle, equivalently every biconnected block is a single edge or a simple
 * cycle. The module runs a depth-first search with discovery and low values,
 * keeps the traversed edges on a stack, and pops one biconnected block each
 * time a child's low value reaches its parent's discovery time. A block is
 * accepted when it is one edge or a cycle whose vertices all have degree two
 * inside the block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V + E) for adjacency, the DFS stacks, and the edge stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being explored is YELLOW (comparing).
 *   - Finished vertices are BLUE (visited) and block edges are PURPLE (path).
 *   - A rejected block turns RED (error).
 *   - The final verdict turns the graph GREEN (sorted) when it is a cactus.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A connected cactus with c cycles has exactly E = V - 1 + c edges.
 *   - Every block is either a bridge or a cycle.
 *   - A tree is a cactus with no cycles.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface CactusInput {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C"],
    C: ["A", "B", "F"],
    D: ["A", "E"],
    E: ["A", "D"],
    F: ["C"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CactusInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const safeLabels = labels.length > 0 ? labels : ["A"];
    const neighbors = new Map<string, string[]>(safeLabels.map((label) => [label, []]));
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (!neighbors.has(u) || !neighbors.has(v) || u === v) continue;
            if (!neighbors.get(u)!.includes(v)) neighbors.get(u)!.push(v);
            if (!neighbors.get(v)!.includes(u)) neighbors.get(v)!.push(u);
        }
    }
    for (const list of neighbors.values()) list.sort();

    const nodes = makeGraphNodes(safeLabels);
    const edges: VisualEdge[] = [];
    for (const u of safeLabels) {
        for (const v of neighbors.get(u) ?? []) {
            if (u < v) {
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const parent = new Map<string, string | null>();
    const edgeStack: Array<[string, string]> = [];
    const blockEdges: Array<[string, string]> = [];
    let time = 0;
    let step = 0;
    let cactus = true;
    let blocks = 0;
    let active: string | null = null;
    let blockKind = "";
    let blockValid = true;

    const edgeKey = (u: string, v: string): string => (u < v ? `${u}|${v}` : `${v}|${u}`);

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const inBlock = new Set(blockEdges.flat());
        return {
            stepNumber: step++,
            entities: nodes.map((node) => {
                let state: EntityState;
                if (final) state = cactus ? "sorted" : "error";
                else if (node.label === active) state = blockValid ? "comparing" : "error";
                else if (inBlock.has(node.label)) state = "highlight";
                else if (disc.has(node.label)) state = "visited";
                else state = "unvisited";
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const u = edge.sourceId.replace(/^node-/, "");
                const v = edge.targetId.replace(/^node-/, "");
                const key = edgeKey(u, v);
                const inCurrent = blockEdges.some(([a, b]) => edgeKey(a, b) === key);
                const onStack = edgeStack.some(([a, b]) => edgeKey(a, b) === key);
                const state: EntityState = inCurrent
                    ? blockValid
                        ? "path"
                        : "error"
                    : onStack
                      ? "active"
                      : "idle";
                return { ...edge, state };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                discovery: safeLabels.map((label) => `${label}:${disc.get(label) ?? "-"}`),
                low: safeLabels.map((label) => `${label}:${low.get(label) ?? "-"}`),
                stackSize: edgeStack.length,
                blocks,
                cactus,
                blockKind,
                ...extra,
            },
        };
    };

    yield snap(`Read ${safeLabels.length} vertices and ${edges.length} edges.`, 0);

    function* dfs(vertex: string): Generator<VisualFrame, void, unknown> {
        disc.set(vertex, time);
        low.set(vertex, time);
        time += 1;
        for (const neighbor of neighbors.get(vertex) ?? []) {
            if (neighbor === (parent.get(vertex) ?? null)) continue;
            if (!disc.has(neighbor)) {
                parent.set(neighbor, vertex);
                edgeStack.push([vertex, neighbor]);
                active = vertex;
                blockEdges.length = 0;
                blockValid = true;
                yield snap(`Tree edge ${vertex}-${neighbor}; push it.`, 1, {
                    from: vertex,
                    to: neighbor,
                });
                yield* dfs(neighbor);
                const newLow = Math.min(low.get(vertex) ?? 0, low.get(neighbor) ?? 0);
                low.set(vertex, newLow);
                if ((low.get(neighbor) ?? 0) >= (disc.get(vertex) ?? 0)) {
                    const popped: Array<[string, string]> = [];
                    while (edgeStack.length > 0) {
                        const edge = edgeStack.pop() as [string, string];
                        popped.push(edge);
                        if (edgeKey(edge[0], edge[1]) === edgeKey(vertex, neighbor)) break;
                    }
                    blockEdges.length = 0;
                    blockEdges.push(...popped);
                    const vertices = new Set(popped.flat());
                    const degree = new Map<string, number>();
                    for (const [u, v] of popped) {
                        degree.set(u, (degree.get(u) ?? 0) + 1);
                        degree.set(v, (degree.get(v) ?? 0) + 1);
                    }
                    blocks += 1;
                    active = vertex;
                    yield snap(
                        `low[${neighbor}] = ${low.get(neighbor)} reaches disc[${vertex}] = ${disc.get(vertex)}: pop a block of ${popped.length} edge(s).`,
                        3,
                        { blockSize: popped.length, vertices: [...vertices] },
                    );
                    if (popped.length === 1) {
                        blockKind = "bridge";
                        blockValid = true;
                    } else if (
                        popped.length === vertices.size &&
                        [...degree.values()].every((d) => d === 2)
                    ) {
                        blockKind = "cycle";
                        blockValid = true;
                    } else {
                        blockKind = "invalid";
                        blockValid = false;
                        cactus = false;
                    }
                    yield snap(
                        `Block ${blocks} is a ${blockKind}: ${blockValid ? "accepted" : "rejected"}.`,
                        4,
                        { blockKind },
                    );
                }
            } else if ((disc.get(neighbor) ?? 0) < (disc.get(vertex) ?? 0)) {
                edgeStack.push([vertex, neighbor]);
                low.set(vertex, Math.min(low.get(vertex) ?? 0, disc.get(neighbor) ?? 0));
                active = vertex;
                blockEdges.length = 0;
                blockValid = true;
                yield snap(`Back edge ${vertex}-${neighbor}; lower low[${vertex}].`, 2, {
                    from: vertex,
                    to: neighbor,
                });
            }
        }
    }

    for (const label of safeLabels) {
        if (!disc.has(label)) {
            parent.set(label, null);
            yield* dfs(label);
        }
    }

    active = null;
    blockEdges.length = 0;
    blockValid = true;
    yield snap(
        `Checked ${blocks} block(s); ${cactus ? "every block is a bridge or a cycle" : "at least one block is neither"}.`,
        5,
        { blocks },
    );
    yield snap(
        cactus ? "The graph is a cactus." : "The graph is not a cactus.",
        6,
        { cactus },
        true,
    );
}

const module: AlgorithmModule = {
    id: "cactus-graph-recognition",
    name: "Cactus Graph Recognition",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and start a DFS from each component",
        "assign discovery and low values, pushing tree edges",
        "update low values along back edges",
        "when a low value reaches the parent, pop one block",
        "a block is valid if it is one edge or one simple cycle",
        "if every block is valid the graph is a cactus",
        "return the verdict",
    ],
    education: {
        intuition:
            "In a cactus, cycles may touch at vertices but never share an edge. The DFS low value tells us when a subtree can reach no higher than its parent, which is exactly when a biconnected block is complete. Inspecting the popped block's shape then decides whether that block is a bridge, a single cycle, or something that violates the cactus rule.",
        invariants: [
            "The edge stack holds the edges of the block currently being explored.",
            "low[v] is the smallest discovery time reachable from v's subtree using at most one back edge.",
            "Every popped block is edge-disjoint from all previously popped blocks.",
        ],
        correctness:
            "Tarjan's low-link rule pops exactly the edges of one biconnected component when low[child] reaches disc[parent], so the blocks partition the edges. A biconnected component is a bridge when it has one edge, and it is a simple cycle exactly when it has as many edges as vertices and every vertex has degree two inside it. A graph is a cactus precisely when every block is one of those two shapes, so the verdict is exact.",
        complexityRationale:
            "Each edge is examined once from each endpoint and pushed and popped at most once, so the DFS and block handling are linear. The adjacency lists, discovery and low maps, and edge stack each use O(V + E) space.",
        uses: [
            "Validating network topologies where cycles may share only equipment sites",
            "Dynamic programming on cactus graphs, such as maximum independent set",
            "Teaching biconnected components and low-link values",
        ],
        references: [
            "R. E. Tarjan, Depth-First Search and Linear Graph Algorithms, SIAM Journal on Computing, 1972",
            "J. A. Bondy and U. S. R. Murty, Graph Theory with Applications, Macmillan, 1976",
        ],
        workedExample:
            "A bowtie of two triangles sharing vertex A has six edges and five vertices. The DFS pops the first triangle as a block with three edges and three degree-two vertices, then the second triangle the same way, and finally the bridge to an extra leaf as a one-edge block. Every block is valid, so the graph is a cactus. Joining the triangles along an edge instead would pop one block with five edges and four vertices, which is rejected.",
    },
};

export default module;
