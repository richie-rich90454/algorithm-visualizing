/**
 * echo-algorithm.ts - Echo Algorithm (wave with feedback)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The echo algorithm floods a graph with a wave started by one initiator.
 * Every node that first receives the wave adopts the sender as its parent and
 * forwards the wave to its other neighbors. Once the wave has reached
 * everything, echoes travel back along the parent edges from the leaves toward
 * the initiator, which stops when all of its neighbors have echoed. The parent
 * edges form a spanning tree of the reached component, and the initiator learns
 * that the whole component was covered.
 *
 * This simulation separates the wave phase from the echo phase so that the
 * frames are fully deterministic; real deployments interleave the two.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for the wave plus O(V) for the echoes
 *   Space: O(V + E) for the graph, parent array, and message queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes sit on a circle; the initiator is marked and the tree is green.
 *   - The edge carrying the current wave or echo is highlighted.
 *   - The final frame shows the completed spanning tree and message totals.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface EchoInput {
    nodes?: number;
    edges?: number[][];
    root?: number;
}

const DEFAULT_EDGES: number[][] = [
    [0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 5],
];

function makeNodes(count: number, root: number, parent: number[], echoed: Set<number>, active: number): VisualEntity[] {
    return Array.from({ length: count }, (_, index) => {
        const angle = (2 * Math.PI * index) / count - Math.PI / 2;
        let state: EntityState = "idle";
        if (index === root) state = "pivot";
        if (parent[index] !== undefined && parent[index] !== -1) state = "visited";
        if (echoed.has(index)) state = "sorted";
        if (index === active) state = "comparing";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: `N${index}`,
            value: index,
            state,
            x: 300 + 190 * Math.cos(angle),
            y: 300 + 190 * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index, root: index === root, parent: parent[index] ?? -1, echoed: echoed.has(index) },
        };
    });
}

function makeEdges(edges: number[][], treeEdges: Set<string>, active: [number, number] | null): VisualEdge[] {
    return edges.map(([u, v]) => {
        const a = Math.min(u ?? 0, v ?? 0);
        const b = Math.max(u ?? 0, v ?? 0);
        const key = `${a}-${b}`;
        const isActive = active !== null && ((active[0] === a && active[1] === b) || (active[0] === b && active[1] === a));
        return {
            id: `edge-${a}-${b}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "",
            state: isActive ? "comparing" : treeEdges.has(key) ? "path" : "idle",
            directed: false,
        };
    });
}

/** The echo algorithm generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EchoInput | null) ?? {};
    const count = Math.max(2, Math.min(10, Math.floor(Number(task.nodes) || 6)));
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : DEFAULT_EDGES;
    const seen = new Set<string>();
    const edges: number[][] = [];
    for (const pair of rawEdges) {
        const u = Math.floor(Number(pair?.[0]));
        const v = Math.floor(Number(pair?.[1]));
        if (!Number.isFinite(u) || !Number.isFinite(v) || u === v || u < 0 || v < 0 || u >= count || v >= count) continue;
        const key = `${Math.min(u, v)}-${Math.max(u, v)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([Math.min(u, v), Math.max(u, v)]);
    }
    const adjacency: number[][] = Array.from({ length: count }, () => []);
    for (const [u, v] of edges) {
        adjacency[u ?? 0]?.push(v ?? 0);
        adjacency[v ?? 0]?.push(u ?? 0);
    }
    adjacency.forEach((list) => list.sort((a, b) => a - b));
    const root = Math.max(0, Math.min(count - 1, Math.floor(Number(task.root) || 0)));

    const parent = new Array<number>(count).fill(-1);
    parent[root] = root;
    const order: number[] = [root];
    const queue: number[] = [root];
    while (queue.length > 0) {
        const node = queue.shift() as number;
        for (const next of adjacency[node] ?? []) {
            if (parent[next] !== -1) continue;
            parent[next] = node;
            queue.push(next);
            order.push(next);
        }
    }
    const treeEdges = new Set<string>();
    let waveMessages = adjacency[root]?.length ?? 0;
    let step = 0;

    const metaFor = (
        phase: string,
        echoed: Set<number>,
        extra: Record<string, number | string | boolean | number[][]> = {},
    ) => ({
        phase,
        nodes: count,
        edges: edges.length,
        root,
        parent: parent.map((value) => value),
        treeEdges: [...treeEdges].map((key) => key.split("-").map(Number)),
        reached: order.length,
        waveMessages,
        echoMessages: echoed.size,
        totalMessages: waveMessages + echoed.size,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, new Set(), -1),
        edges: makeEdges(edges, treeEdges, null),
        description: `Echo algorithm on ${count} node(s) and ${edges.length} edge(s), initiated by node ${root}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: metaFor("init", new Set()),
    };
    step += 1;

    const firstNeighbors = adjacency[root] ?? [];
    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, new Set(), root),
        edges: makeEdges(edges, treeEdges, firstNeighbors.length > 0 ? [root, firstNeighbors[0] ?? root] : null),
        description: `Node ${root} sends a wave to ${firstNeighbors.length} neighbor(s).`,
        codeLineNumber: 1,
        layout: "point",
        meta: metaFor("wave-start", new Set()),
    };
    step += 1;

    for (let i = 1; i < order.length; i += 1) {
        const node = order[i] ?? 0;
        const from = parent[node] ?? root;
        treeEdges.add(`${Math.min(from, node)}-${Math.max(from, node)}`);
        waveMessages += Math.max(0, (adjacency[node]?.length ?? 0) - 1);
        yield {
            stepNumber: step,
            entities: makeNodes(count, root, parent, new Set(), node),
            edges: makeEdges(edges, treeEdges, [from, node]),
            description: `Node ${node} receives the wave from ${from}, sets its parent, and forwards to ${Math.max(0, (adjacency[node]?.length ?? 0) - 1)} other neighbor(s).`,
            codeLineNumber: 2,
            layout: "point",
            meta: metaFor("wave", new Set(), { from, to: node }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, new Set(), -1),
        edges: makeEdges(edges, treeEdges, null),
        description: `Wave phase complete: ${order.length} node(s) reached and each has a parent except the initiator.`,
        codeLineNumber: 3,
        layout: "point",
        meta: metaFor("wave-done", new Set()),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, new Set(), -1),
        edges: makeEdges(edges, treeEdges, null),
        description: "Echo phase begins from the leaves of the spanning tree.",
        codeLineNumber: 4,
        layout: "point",
        meta: metaFor("echo-start", new Set()),
    };
    step += 1;

    const children: number[][] = Array.from({ length: count }, () => []);
    for (let node = 0; node < count; node += 1) {
        const p = parent[node];
        if (p !== -1 && p !== node) children[p]?.push(node);
    }
    const echoed = new Set<number>();
    for (let i = order.length - 1; i >= 1; i -= 1) {
        const node = order[i] ?? 0;
        echoed.add(node);
        const childCount = children[node]?.length ?? 0;
        yield {
            stepNumber: step,
            entities: makeNodes(count, root, parent, echoed, node),
            edges: makeEdges(edges, treeEdges, [parent[node] ?? root, node]),
            description:
                childCount === 0
                    ? `Leaf ${node} echoes to its parent ${parent[node]}.`
                    : `Node ${node} has received echoes from all ${childCount} child(ren) and echoes to ${parent[node]}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: metaFor("echo", echoed, { from: node, to: parent[node] ?? root, children: childCount }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, echoed, root),
        edges: makeEdges(edges, treeEdges, null),
        description: `The initiator ${root} has received an echo from every neighbor and stops.`,
        codeLineNumber: 6,
        layout: "point",
        meta: metaFor("root-done", echoed),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, echoed, -1),
        edges: makeEdges(edges, treeEdges, null),
        description: `Parent edges form a spanning tree of ${order.length} node(s) rooted at ${root}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: metaFor("tree", echoed),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(count, root, parent, echoed, -1),
        edges: makeEdges(edges, treeEdges, null),
        description: `Done: ${waveMessages} wave message(s) and ${echoed.size} echo message(s) covered the component.`,
        codeLineNumber: 8,
        layout: "point",
        meta: metaFor("done", echoed),
    };
}

/** The echo algorithm module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Flood the graph from one source. Each node that hears the wave for the first time remembers who told it and passes the news along. Once the flood is over, every node knows its parent, and the leaves start a return wave of acknowledgments. The source is finished exactly when every branch has acknowledged, which is the same as saying the whole connected component was visited.",
        invariants: [
            "Every reached node except the initiator has exactly one parent, set on its first wave.",
            "Parent edges never create a cycle because a parent is always reached earlier.",
            "A node echoes only after the wave phase and all of its children have echoed.",
        ],
        correctness:
            "The wave is a breadth-first traversal: a node is reached at most once because its parent is assigned on first arrival, and every neighbor of a reached node is enqueued if it was not reached before. Hence the parent edges connect every reached node to the root without cycles. In the echo phase nodes are processed in reverse arrival order, so every child is echoed before its parent, and each echo certifies that its entire subtree has finished. When the root has echoed from all neighbors, every reached subtree is complete, so the tree spans exactly the reached component.",
        complexityRationale:
            "Each node enters the wave queue once and each edge is examined from both endpoints, so the wave is O(V + E). The echo phase visits each reached node once, adding O(V). Storage is the adjacency structure plus the parent and children arrays.",
        uses: [
            "Termination detection in distributed computations",
            "Spanning-tree construction in message-passing networks",
            "Leader election and wave-based coordination on arbitrary topologies",
        ],
        references: [
            "Chang, Echo Algorithms: Depth Parallel Operations on General Graphs, 1982",
            "Segall, Distributed Network Protocols, 1983",
            "Tel, Introduction to Distributed Algorithms, Chapter 6",
        ],
        workedExample:
            "On a triangle of nodes 0, 1, 2 with root 0, node 0 waves to 1 and 2. Node 1 adopts 0, forwards to 2, and node 2 adopts 1. The tree edges are 0-1 and 1-2. Echoes start at leaf 2, then 1, then the root stops after its neighbor 1 echoes; the wave reached all three nodes with two tree edges.",
    },
    id: "echo-algorithm",
    name: "Echo Algorithm",
    category: "parallel-distributed",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { nodes: 6, edges: DEFAULT_EDGES, root: 0 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the graph, the initiator, and an unknown parent for every node",
        "the initiator sends a wave to every neighbor",
        "on the first wave a node records its parent and forwards the wave to its other neighbors",
        "after the wave phase every reached node has a parent except the initiator",
        "echoes return from the leaves toward the root in reverse wave order",
        "a node echoes only after all of its children have echoed",
        "when every neighbor of the initiator has echoed the initiator stops",
        "the parent edges form a spanning tree rooted at the initiator",
        "done: report the tree and the message totals",
    ],
};

export default module;
