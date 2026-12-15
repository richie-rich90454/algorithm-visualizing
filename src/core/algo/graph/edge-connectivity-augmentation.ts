/**
 * edge-connectivity-augmentation.ts – Make a Graph 2-Edge-Connected
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bridge is an edge whose removal disconnects the graph. The classic
 * augmentation problem asks for the fewest new edges that make a connected
 * graph bridgeless (2-edge-connected). Contract every 2-edge-connected
 * component: the bridges become a tree. A tree with L leaves needs exactly
 * ceil(L / 2) edges, and pairing leaf i with leaf i + ceil(L / 2) in a DFS
 * order achieves it, because every tree edge then lies on a cycle. This
 * module runs the low-link bridge DFS, builds the tree, and adds the edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for the bridge search and the tree work
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bridges are RED (error).
 *   - Vertices of leaf components are PURPLE (pivot).
 *   - Newly added edges are YELLOW (active), then GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D", "G", "J"],
    B: ["A", "C"],
    C: ["A", "B"],
    D: ["A", "E", "F"],
    E: ["D", "F"],
    F: ["D", "E"],
    G: ["A", "H", "I"],
    H: ["G", "I"],
    I: ["G", "H"],
    J: ["A", "K", "L"],
    K: ["J", "L"],
    L: ["J", "K"],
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

const keyOf = (u: string, v: string) => [u, v].sort().join("|");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const pairs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) if (u < v) pairs.push([u, v]);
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
    const visualEdges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const edgeStates = new Map<string, EntityState>(visualEdges.map((edge) => [edge.id, "idle"]));

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        nodeStates: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: nodeStates.get(node.label) ?? "idle" })),
        edges: visualEdges.map((edge) => ({ ...edge, state: edgeStates.get(edge.id) ?? "idle" })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snapshot("Find every bridge with a low-link depth-first search.", 0, new Map(), {
        vertices: labels.length,
        edges: pairs.length,
    });
    step += 1;

    // Low-link bridge search.
    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const bridges = new Set<string>();
    let timer = 0;
    const dfs = (u: string, parent: string | null): void => {
        disc.set(u, timer);
        low.set(u, timer);
        timer += 1;
        for (const v of adjacency[u] ?? []) {
            if (v === parent) continue;
            if (!disc.has(v)) {
                dfs(v, u);
                low.set(u, Math.min(low.get(u) ?? 0, low.get(v) ?? 0));
                if ((low.get(v) ?? 0) > (disc.get(u) ?? 0)) bridges.add(keyOf(u, v));
            } else {
                low.set(u, Math.min(low.get(u) ?? 0, disc.get(v) ?? 0));
            }
        }
    };
    for (const label of labels) if (!disc.has(label)) dfs(label, null);

    for (const bridge of bridges) {
        const [u, v] = bridge.split("|") as [string, string];
        edgeStates.set(`edge-${u}-${v}`, "error");
    }
    const bridgeStates = new Map<string, EntityState>(labels.map((label) => [label, "visited"]));
    yield snapshot(`${bridges.size} bridge(s) found: ${[...bridges].sort().join(", ") || "none"}.`, 0, bridgeStates, {
        bridges: [...bridges].sort().join(","),
        vertices: labels.length,
    });
    step += 1;

    // Components after deleting the bridges.
    const component = new Map<string, number>();
    let componentCount = 0;
    for (const label of labels) {
        if (component.has(label)) continue;
        const queue = [label];
        component.set(label, componentCount);
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency[u] ?? []) {
                if (bridges.has(keyOf(u, v)) || component.has(v)) continue;
                component.set(v, componentCount);
                queue.push(v);
            }
        }
        componentCount += 1;
    }
    for (const edge of visualEdges) edgeStates.set(edge.id, "idle");
    const componentStates = new Map<string, EntityState>(labels.map((label) => [label, "visited"]));
    yield snapshot(`Contract into ${componentCount} two-edge-connected component(s).`, 1, componentStates, {
        components: componentCount,
        componentOf: labels.map((label) => `${label}:${component.get(label)}`).join(","),
    });
    step += 1;

    // Bridge tree.
    const treeAdjacency = new Map<number, Set<number>>();
    for (let i = 0; i < componentCount; i += 1) treeAdjacency.set(i, new Set());
    for (const bridge of bridges) {
        const [u, v] = bridge.split("|") as [string, string];
        const cu = component.get(u) as number;
        const cv = component.get(v) as number;
        treeAdjacency.get(cu)?.add(cv);
        treeAdjacency.get(cv)?.add(cu);
    }

    // Tree components and leaves in DFS order.
    const treeSeen = new Set<number>();
    const leafGroups: number[][] = [];
    for (let root = 0; root < componentCount; root += 1) {
        if (treeSeen.has(root)) continue;
        const members: number[] = [];
        const order: number[] = [];
        const stack = [root];
        treeSeen.add(root);
        while (stack.length > 0) {
            const u = stack.pop() as number;
            members.push(u);
            order.push(u);
            const neighbors = [...(treeAdjacency.get(u) ?? [])].sort((a, b) => b - a);
            for (const v of neighbors) {
                if (!treeSeen.has(v)) {
                    treeSeen.add(v);
                    stack.push(v);
                }
            }
        }
        if (members.length > 1) {
            const group = order.filter((node) => (treeAdjacency.get(node)?.size ?? 0) === 1);
            leafGroups.push(group);
        }
    }
    const leaves = leafGroups.flat();

    const representative = (id: number): string =>
        [...component.entries()]
            .filter(([, value]) => value === id)
            .map(([label]) => label)
            .sort()[0] ?? "";

    const leafStates = new Map<string, EntityState>(labels.map((label) => [label, "visited"]));
    for (const leaf of leaves) leafStates.set(representative(leaf), "pivot");
    yield snapshot(`The bridge tree has ${leaves.length} leaf component(s).`, 2, leafStates, {
        leaves: leaves.length,
        leafNodes: leaves.join(","),
    });
    step += 1;

    const needed = leaves.length <= 1 ? 0 : leafGroups.reduce((sum, group) => sum + (group.length > 1 ? Math.ceil(group.length / 2) : 0), 0);
    yield snapshot(
        leaves.length <= 1
            ? "At most one leaf, so the graph is already 2-edge-connected."
            : `At least two leaves, so ${needed} new edge(s) are necessary and sufficient.`,
        3,
        leafStates,
        { leaves: leaves.length, needed },
    );
    step += 1;

    const added: Array<[string, string]> = [];
    for (const group of leafGroups) {
        if (group.length <= 1) continue;
        const half = Math.ceil(group.length / 2);
        for (let i = 0; i < half; i += 1) {
            const from = group[i] as number;
            const to = group[(i + half) % group.length] as number;
            added.push([representative(from), representative(to)]);
        }
    }
    for (const [u, v] of added) {
        visualEdges.push({
            id: `added-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "new",
            state: "idle",
            directed: false,
        });
        edgeStates.set(`added-${u}-${v}`, "idle");
    }
    yield snapshot(
        added.length > 0
            ? `Pair leaves in DFS order: ${added.map(([u, v]) => `${u}-${v}`).join(", ")}.`
            : "No pairing needed.",
        4,
        leafStates,
        { pairs: added.map(([u, v]) => `${u}-${v}`).join(","), added: added.length },
    );
    step += 1;

    for (let i = 0; i < added.length; i += 1) {
        const [u, v] = added[i] as [string, string];
        for (const [id, state] of edgeStates) {
            if (id.startsWith("added-") && state === "active") edgeStates.set(id, "sorted");
        }
        edgeStates.set(`added-${u}-${v}`, "active");
        const states = new Map<string, EntityState>([
            [u, "comparing"],
            [v, "comparing"],
        ]);
        yield snapshot(`Add edge ${u}-${v}: it closes a cycle through the tree path.`, 5, states, {
            addedEdge: `${u}-${v}`,
            added: i + 1,
        });
        step += 1;
    }

    for (const id of edgeStates.keys()) edgeStates.set(id, "sorted");
    const finalStates = new Map<string, EntityState>(labels.map((label) => [label, "sorted"]));
    yield snapshot(
        `Done: ${added.length} edge(s) added; the augmented graph is 2-edge-connected.`,
        6,
        finalStates,
        { added: added.length, addedEdges: added.map(([u, v]) => `${u}-${v}`).join(",") },
    );
}

const module: AlgorithmModule = {
    id: "edge-connectivity-augmentation",
    name: "Edge-Connectivity Augmentation",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "find every bridge of the graph with a low-link DFS",
        "contract the 2-edge-connected components into a bridge tree",
        "let L be the number of leaves of that tree",
        "if L is at most 1 the graph is already 2-edge-connected",
        "otherwise add ceil(L / 2) edges pairing leaf i with leaf i + ceil(L / 2)",
        "each added edge closes a cycle through a whole path of the tree",
        "done: the augmented graph has no bridges",
    ],
    education: {
        intuition:
            "Bridges are the fragile edges: everything on one side must cross them to reach the other side. Squeeze each bridge-free region into a single node and the graph becomes a tree whose edges are exactly the bridges. A tree edge stops being a bridge as soon as some added edge creates a cycle containing it, so the task is to cover all tree edges with as few cycles as possible. Pairing leaves in a cyclic DFS order does exactly that, and a tree with L leaves cannot be covered with fewer than ceil(L / 2) edges because each new edge can cover at most two leaves.",
        invariants: [
            "Two vertices are in the same component exactly when some path between them uses no bridge.",
            "The bridge tree is a forest whose edges are the original bridges.",
            "Every added edge joins two leaves, so it creates a cycle along the unique tree path between them.",
        ],
        correctness:
            "After adding the pair edges, every edge on the path between a paired leaf and its partner lies on a cycle formed by that path plus the new edge, so none of them is a bridge. The pairing with offset ceil(L / 2) makes the paths cover every tree edge of a tree component, so the augmented graph has no bridges left. The lower bound is the standard leaf argument: each added edge can remove at most two leaves, hence at least ceil(L / 2) edges are necessary, and the construction meets it.",
        complexityRationale:
            "The bridge DFS visits every vertex and edge once, O(V + E). Component labeling, building the tree, the leaf traversal, and adding the edges are all linear as well. The storage for adjacency, low-link arrays, and the tree is O(V + E).",
        uses: [
            "Designing fault-tolerant communication and power networks",
            "Hardening road or rail networks against single-link failures",
            "Preprocessing for reliable routing and network design",
        ],
        references: [
            "Watanabe and Nakamura, Edge-Connectivity Augmentation Problems, 1987",
            "Eswaran and Tarjan, Augmentation Problems, 1976",
            "Nagamochi and Ibaraki, Graph Connectivity and Its Augmentation: A Survey, 2008",
        ],
        workedExample:
            "Three triangles joined to a central triangle by three bridges form a bridge tree that is a star with three leaves. Pairing leaf 0 with leaf 2 and leaf 1 with leaf 0 adds two edges. The center-to-leaf-2 bridge now lies on the cycle leaf-2 center leaf-0 leaf-2, and the center-to-leaf-1 bridge lies on leaf-1 center leaf-0 leaf-1, so every bridge is covered.",
    },
};

export default module;
