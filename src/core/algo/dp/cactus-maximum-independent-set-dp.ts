/**
 * cactus-maximum-independent-set-dp.ts - Maximum Independent Set on a Cactus.
 *
 * A cactus is a connected graph where every edge lies in at most one simple
 * cycle. Its blocks are bridges or cycles, and contracting each block gives a
 * block-cut tree. Root that tree at a vertex and solve it bottom-up:
 *
 *   dp0[v] = best total in v's subtree when v is not selected,
 *   dp1[v] = best total in v's subtree when v is selected (counts v once).
 *
 * For a bridge to u the contribution is max(dp0[u], dp1[u]) when v is free,
 * and dp0[u] when v is taken. For a cycle, fix the parent's state and run a
 * linear DP around the ring, closing the edge back to the parent.
 *
 * Time O(V + E), space O(V + E).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = [number, number];

const DEFAULT_EDGES: Edge[] = [
    [0, 1],
    [1, 2],
    [2, 0],
    [0, 3],
    [3, 4],
    [4, 0],
    [2, 5],
    [5, 6],
    [6, 7],
    [7, 5],
];

interface BlockEvent {
    block: number;
    owner: number;
    vertices: number[];
    bridge: boolean;
    c0: number;
    c1: number;
}

interface RootEvent {
    root: number;
    skip: number;
    take: number;
}

interface Solved {
    edges: Edge[];
    blocks: number[][];
    trace: BlockEvent[];
    roots: RootEvent[];
    final: number[];
    answer: number;
}

/** Put the vertices of one cycle block into cyclic order. */
function cycleOrder(component: Edge[]): number[] {
    const local = new Map<number, number[]>();
    for (const [u, v] of component) {
        if (!local.has(u)) local.set(u, []);
        if (!local.has(v)) local.set(v, []);
        local.get(u)!.push(v);
        local.get(v)!.push(u);
    }
    const start = component[0]?.[0] ?? 0;
    const order = [start];
    let previous = -1;
    let current = start;
    for (;;) {
        const next = (local.get(current) ?? []).find((x) => x !== previous) ?? -1;
        if (next === -1 || next === start) break;
        order.push(next);
        previous = current;
        current = next;
    }
    return order;
}

/** Best contribution of a cycle block to a parent vertex with a fixed state. */
function cycleContribution(
    order: number[],
    parent: number,
    acc0: number[],
    acc1: number[],
): [number, number] {
    const at = order.indexOf(parent);
    const seq = [...order.slice(at), ...order.slice(0, at)];
    const k = seq.length;
    const result: [number, number] = [0, 0];
    for (let parentState = 0; parentState <= 1; parentState += 1) {
        let best = -Infinity;
        for (let firstState = 0; firstState <= 1; firstState += 1) {
            if (parentState === 1 && firstState === 1) continue;
            const first = seq[1] ?? 0;
            let previous: [number, number] =
                firstState === 1
                    ? [-Infinity, acc1[first] ?? 0]
                    : [acc0[first] ?? 0, -Infinity];
            for (let i = 2; i < k; i += 1) {
                const vertex = seq[i] ?? 0;
                const current: [number, number] = [-Infinity, -Infinity];
                for (let state = 0; state <= 1; state += 1) {
                    const weight = state === 1 ? (acc1[vertex] ?? 0) : (acc0[vertex] ?? 0);
                    for (let before = 0; before <= 1; before += 1) {
                        if (state === 1 && before === 1) continue;
                        const base = previous[before] ?? -Infinity;
                        if (base === -Infinity) continue;
                        current[state] = Math.max(current[state] ?? -Infinity, base + weight);
                    }
                }
                previous = current;
            }
            for (let lastState = 0; lastState <= 1; lastState += 1) {
                if (lastState === 1 && parentState === 1) continue;
                const value = previous[lastState] ?? -Infinity;
                if (value > best) best = value;
            }
        }
        result[parentState] = best === -Infinity ? 0 : best;
    }
    return result;
}

/** Run the block-cut DP and record the events for narration. */
function solve(vertexCount: number, edges: Edge[]): Solved {
    const n = vertexCount;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }

    const discovery = new Array<number>(n).fill(-1);
    const low = new Array<number>(n).fill(0);
    const stack: Edge[] = [];
    const components: Edge[][] = [];
    let timer = 0;

    const dfs = (u: number, parent: number): void => {
        discovery[u] = timer;
        low[u] = timer;
        timer += 1;
        for (const v of adjacency[u] ?? []) {
            if (v === parent) continue;
            if ((discovery[v] ?? -1) === -1) {
                stack.push([u, v]);
                dfs(v, u);
                low[u] = Math.min(low[u] ?? 0, low[v] ?? 0);
                if ((low[v] ?? 0) >= (discovery[u] ?? 0)) {
                    const component: Edge[] = [];
                    for (;;) {
                        const edge = stack.pop();
                        if (!edge) break;
                        component.push(edge);
                        if (
                            (edge[0] === u && edge[1] === v) ||
                            (edge[0] === v && edge[1] === u)
                        ) {
                            break;
                        }
                    }
                    components.push(component);
                }
            } else if ((discovery[v] ?? 0) < (discovery[u] ?? 0)) {
                stack.push([u, v]);
                low[u] = Math.min(low[u] ?? 0, discovery[v] ?? 0);
            }
        }
    };

    for (let root = 0; root < n; root += 1) {
        if ((discovery[root] ?? -1) === -1) dfs(root, -1);
    }

    const blocks = components.map((component) =>
        component.length === 1 ? [...(component[0] ?? [0, 0])] : cycleOrder(component),
    );

    const blockCount = blocks.length;
    const tree: number[][] = Array.from({ length: n + blockCount }, () => []);
    blocks.forEach((vertices, b) => {
        for (const vertex of vertices) {
            tree[vertex]?.push(n + b);
            tree[n + b]?.push(vertex);
        }
    });

    const acc0 = new Array<number>(n).fill(0);
    const acc1 = new Array<number>(n).fill(1);
    const seen = new Array<boolean>(n + blockCount).fill(false);
    const trace: BlockEvent[] = [];
    const roots: RootEvent[] = [];
    let answer = 0;

    for (let root = 0; root < n; root += 1) {
        if (seen[root]) continue;
        const order: number[] = [];
        const parent = new Map<number, number>();
        const queue = [root];
        seen[root] = true;
        while (queue.length > 0) {
            const node = queue.shift() as number;
            order.push(node);
            for (const neighbor of tree[node] ?? []) {
                if (!seen[neighbor]) {
                    seen[neighbor] = true;
                    parent.set(neighbor, node);
                    queue.push(neighbor);
                }
            }
        }
        for (let index = order.length - 1; index >= 0; index -= 1) {
            const node = order[index] ?? 0;
            if (node < n) continue;
            const blockIndex = node - n;
            const vertices = blocks[blockIndex] ?? [];
            const owner = parent.get(node);
            if (owner === undefined) continue;
            const others = vertices.filter((v) => v !== owner);
            if (others.length === 0) continue;
            if (others.length === 1) {
                const child = others[0] ?? 0;
                const c0 = Math.max(acc0[child] ?? 0, acc1[child] ?? 0);
                const c1 = acc0[child] ?? 0;
                acc0[owner] = (acc0[owner] ?? 0) + c0;
                acc1[owner] = (acc1[owner] ?? 0) + c1;
                trace.push({ block: blockIndex, owner, vertices, bridge: true, c0, c1 });
            } else {
                const [c0, c1] = cycleContribution(vertices, owner, acc0, acc1);
                acc0[owner] = (acc0[owner] ?? 0) + c0;
                acc1[owner] = (acc1[owner] ?? 0) + c1;
                trace.push({ block: blockIndex, owner, vertices, bridge: false, c0, c1 });
            }
        }
        const skip = acc0[root] ?? 0;
        const take = acc1[root] ?? 0;
        roots.push({ root, skip, take });
        answer += Math.max(skip, take);
    }

    const final = acc0.map((value, v) => Math.max(value, acc1[v] ?? 0));
    return { edges, blocks, trace, roots, final, answer };
}

function makeEntities(
    vertexCount: number,
    edges: Edge[],
    highlighted: Set<number>,
    parent: number,
    values?: number[],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    for (let v = 0; v < vertexCount; v += 1) {
        let state: EntityState = "idle";
        if (v === parent) state = "comparing";
        else if (highlighted.has(v)) state = "active";
        entities.push({
            id: `node-${v}`,
            type: "node" as const,
            label: values ? `${v}:${values[v] ?? 0}` : String(v),
            value: v,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { vertex: v },
        });
    }
    const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: highlighted.has(u) && highlighted.has(v) ? "active" : "idle",
        directed: false,
    }));
    return { entities, edges: visualEdges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: number; edges?: Edge[] } | null) ?? {};
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const cleaned: Edge[] = [];
    let maxVertex = 0;
    for (const edge of rawEdges) {
        if (!Array.isArray(edge) || edge.length < 2) continue;
        const u = Math.floor(Number(edge[0]));
        const v = Math.floor(Number(edge[1]));
        if (!Number.isFinite(u) || !Number.isFinite(v) || u === v || u < 0 || v < 0) continue;
        cleaned.push([u, v]);
        maxVertex = Math.max(maxVertex, u, v);
    }
    const requested =
        typeof task.vertices === "number" && Number.isFinite(task.vertices)
            ? Math.max(Math.floor(task.vertices), maxVertex + 1)
            : maxVertex + 1;
    const vertexCount = Math.max(1, Math.min(14, requested));
    const edges = cleaned.filter(([u, v]) => u < vertexCount && v < vertexCount);

    const solved = solve(vertexCount, edges);
    let step = 0;
    const frame = (
        line: number,
        states: Set<number>,
        parent: number,
        description: string,
        meta: Record<string, number | boolean> = {},
        values?: number[],
    ): VisualFrame => {
        const drawn = makeEntities(vertexCount, edges, states, parent, values);
        return {
            stepNumber: step++,
            entities: drawn.entities,
            edges: drawn.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield frame(
        0,
        new Set(),
        -1,
        `Root a cactus with ${vertexCount} vertices and ${edges.length} edges at vertex 0.`,
        { vertices: vertexCount, edges: edges.length },
    );

    for (let index = 0; index < solved.blocks.length; index += 1) {
        const vertices = solved.blocks[index] ?? [];
        yield frame(
            1,
            new Set(vertices),
            -1,
            `Block ${index} is a ${vertices.length === 2 ? "bridge" : "cycle"} on {${vertices.join(", ")}}.`,
            { block: index, size: vertices.length },
        );
    }

    for (const event of solved.trace) {
        yield frame(
            2,
            new Set(event.vertices),
            event.owner,
            `Solve block {${event.vertices.join(", ")}} with parent ${event.owner}.`,
            { block: event.block, parent: event.owner },
        );
        if (event.bridge) {
            yield frame(
                3,
                new Set(event.vertices),
                event.owner,
                `Bridge: skipping ${event.owner} allows ${event.c0}, taking ${event.owner} forces ${event.c1}.`,
                { block: event.block, parent: event.owner, contribution0: event.c0, contribution1: event.c1 },
            );
        } else {
            yield frame(
                4,
                new Set(event.vertices),
                event.owner,
                `Cycle: with ${event.owner} skipped the ring gives ${event.c0}; with ${event.owner} taken it gives ${event.c1}.`,
                { block: event.block, parent: event.owner, contribution0: event.c0, contribution1: event.c1 },
            );
        }
        yield frame(
            5,
            new Set(event.vertices),
            event.owner,
            `Add the block contribution to dp0[${event.owner}] and dp1[${event.owner}].`,
            { block: event.block, parent: event.owner },
        );
    }

    for (const root of solved.roots) {
        yield frame(
            6,
            new Set([root.root]),
            root.root,
            `Component rooted at ${root.root}: skip gives ${root.skip}, take gives ${root.take}.`,
            { root: root.root, skip: root.skip, take: root.take },
        );
    }

    yield frame(7, new Set(), -1, `Maximum independent set size is ${solved.answer}.`, {
        answer: solved.answer,
    }, solved.final);
}

const module: AlgorithmModule = {
    id: "cactus-maximum-independent-set-dp",
    name: "Maximum Independent Set on a Cactus",
    category: "dynamic-programming",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { vertices: 8, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "build the adjacency list and root the cactus at vertex 0",
        "find biconnected blocks and articulation vertices with a DFS",
        "for each block in postorder: solve its child vertices first",
        "  bridge: contribution is dp0[child] when the parent is taken, else max(dp0, dp1)",
        "  cycle: fix the parent state and run a linear DP around the ring",
        "combine child blocks: dp0[v] <- sum(contrib0), dp1[v] <- 1 + sum(contrib1)",
        "keep the better of skipping or selecting each component root",
        "report max(dp0[root], dp1[root]) as the maximum independent set size",
    ],
    education: {
        intuition:
            "A cactus is a tree of bridges and cycles, so a DP that works on trees extends to it once a cycle is handled with a small ring DP. For each vertex we keep the best total when it is skipped and when it is selected. A bridge passes those values upward with a simple max. A cycle needs more care because the first and last vertices are also adjacent, so we try both states of the parent and both states of the first vertex, run a path DP, and close the ring.",
        invariants: [
            "dp0[v] never includes v, while dp1[v] always includes v exactly once.",
            "When a block is solved, every child vertex already holds its final subtree values.",
            "Adjacent selected vertices are forbidden on every bridge and at both ends of every cycle.",
            "The block-cut graph is a tree or forest, so each block has one parent vertex.",
        ],
        correctness:
            "Induct on the block-cut tree from the leaves. For a bridge, the child subtree is independent of the rest and the only constraint is the edge, giving max(dp0, dp1) when the parent is free and dp0 when it is taken. For a cycle, fixing the parent state reduces the ring to a path whose endpoints are constrained by the parent; the linear DP tries both states of the first vertex and enforces the closing edge, so it returns the best valid assignment of the whole ring. Summing block contributions at a vertex is valid because distinct blocks share only that vertex, so their choices interact only through its state. Taking the best root state for each component and summing gives the global optimum.",
        complexityRationale:
            "Tarjan's DFS finds all blocks in O(V + E). Each cycle is scanned a constant number of times by the ring DP, and each bridge is processed once, so the total is O(V + E). The adjacency lists, block lists, and DP tables all use O(V + E) space.",
        uses: [
            "Network design where links form a cactus backbone",
            "Resource placement on tree-and-cycle infrastructure",
            "Teaching DP over a block-cut tree as a step beyond trees",
        ],
        references: [
            "Tarjan, Depth-First Search and Linear Graph Algorithms, 1972",
            "West, Introduction to Graph Theory, cactus graphs and block-cut trees",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, graph decomposition",
        ],
        workedExample:
            "For the default cactus the blocks are two triangles at vertex 0, a bridge 2-5, and a triangle 5-6-7. The triangle 5-6-7 gives vertex 5 the values dp0 = 1 and dp1 = 1. The bridge then gives vertex 2 dp0 = 1 and dp1 = 2. The first triangle contributes 2 when 0 is skipped and 1 when 0 is taken, while the other triangle contributes 1 when 0 is skipped and 0 when it is taken. The root values are 3 and 2, so the maximum independent set has size 3.",
    },
};

export default module;
