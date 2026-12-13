/**
 * sliding-window-mst.ts – Minimum spanning forest over a sliding window
 *
 * Edges stream in and expire in arrival order, so the active set is always the
 * last W edges. The forest is maintained instead of rebuilt: an arriving edge
 * replaces the heaviest edge on the tree path it closes, and an expired tree
 * edge splits the forest, after which the lightest window edge crossing the
 * split reconnects it.
 *
 * Time:  O(m·(V + W)) for m edges and window W
 * Space: O(V + W)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualEdge, VisualFrame } from "@/types";

interface Edge {
    id: number;
    u: number;
    v: number;
    w: number;
}

interface Task {
    vertexCount?: number;
    window?: number;
    edges?: Array<[number, number, number]>;
}

function unionFind(size: number): {
    find: (x: number) => number;
    union: (a: number, b: number) => boolean;
} {
    const parent = Array.from({ length: size }, (_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent[ra] = rb;
        return true;
    };
    return { find, union };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertexCount = Math.max(1, Math.floor(task.vertexCount ?? 5));
    const window = Math.max(1, Math.floor(task.window ?? 4));
    const edgeSpec: Array<[number, number, number]> = task.edges ?? [
        [0, 1, 1],
        [1, 2, 2],
        [2, 3, 3],
        [3, 4, 4],
        [0, 2, 5],
        [0, 3, 6],
        [1, 4, 7],
        [2, 4, 8],
    ];
    const edges: Edge[] = edgeSpec.map(([u, v, w], id) => ({
        id,
        u: Math.max(0, Math.min(vertexCount - 1, u)),
        v: Math.max(0, Math.min(vertexCount - 1, v)),
        w,
    }));

    const active: Edge[] = [];
    const tree: Edge[] = [];
    let step = 0;

    const nodes = (): VisualEntity[] =>
        Array.from({ length: vertexCount }, (_, index) => ({
            id: `node-${index}`,
            type: "node" as const,
            label: String(index),
            value: index,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));

    const edgesOf = (
        display: Edge[],
        highlight: number | null,
        errorId: number | null,
    ): VisualEdge[] => {
        const treeIds = new Set(tree.map((edge) => edge.id));
        return display.map((edge) => ({
            id: `edge-${edge.id}`,
            sourceId: `node-${edge.u}`,
            targetId: `node-${edge.v}`,
            label: String(edge.w),
            state: (edge.id === errorId
                ? "error"
                : edge.id === highlight
                  ? "active"
                  : treeIds.has(edge.id)
                    ? "path"
                    : "idle") as EntityState,
            directed: false,
        }));
    };

    const weightOf = (): number => tree.reduce((sum, edge) => sum + edge.w, 0);

    const snap = (
        description: string,
        line: number,
        event: number,
        display: Edge[] = active,
        highlight: number | null = null,
        errorId: number | null = null,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes(),
            edges: edgesOf(display, highlight, errorId),
            description,
            codeLineNumber: line,
            layout: "graph" as const,
            meta: {
                event,
                active: active.length,
                treeEdges: tree.map((edge) => edge.id).join(","),
                mstWeight: weightOf(),
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Sliding window of ${window} edges over ${vertexCount} vertices: keep a minimum spanning forest of the active edges.`,
        0,
        -1,
        [],
    );

    /** Heaviest edge on the tree path between a and b, or null if disconnected. */
    const heaviestOnPath = (a: number, b: number): Edge | null => {
        const adjacency = new Map<number, Edge[]>();
        for (const edge of tree) {
            adjacency.set(edge.u, [...(adjacency.get(edge.u) ?? []), edge]);
            adjacency.set(edge.v, [...(adjacency.get(edge.v) ?? []), edge]);
        }
        const previous = new Map<number, { from: number; edge: Edge }>();
        const seen = new Set<number>([a]);
        const queue: number[] = [a];
        while (queue.length > 0) {
            const current = queue.shift() as number;
            if (current === b) break;
            for (const edge of adjacency.get(current) ?? []) {
                const next = edge.u === current ? edge.v : edge.u;
                if (seen.has(next)) continue;
                seen.add(next);
                previous.set(next, { from: current, edge });
                queue.push(next);
            }
        }
        if (!seen.has(b)) return null;
        let heaviest: Edge | null = null;
        let cursor = b;
        while (cursor !== a) {
            const parent = previous.get(cursor);
            if (!parent) break;
            if (!heaviest || parent.edge.w > heaviest.w) heaviest = parent.edge;
            cursor = parent.from;
        }
        return heaviest;
    };

    for (let i = 0; i < edges.length; i += 1) {
        const edge = edges[i] as Edge;
        active.push(edge);
        yield snap(
            `Edge ${edge.u}-${edge.v} (weight ${edge.w}) enters the window.`,
            1,
            i,
            active,
            edge.id,
        );

        const heaviest = heaviestOnPath(edge.u, edge.v);
        yield snap(
            heaviest === null
                ? `No tree path between ${edge.u} and ${edge.v}: they lie in different components.`
                : `Heaviest edge on the tree path ${edge.u}..${edge.v} is ${heaviest.w}.`,
            2,
            i,
            active,
            edge.id,
        );

        if (heaviest === null) {
            if (edge.u !== edge.v) {
                tree.push(edge);
                yield snap(
                    `Add ${edge.u}-${edge.v} to merge the two components.`,
                    3,
                    i,
                    active,
                    edge.id,
                );
            } else {
                yield snap(`Self-loop ${edge.u}-${edge.v} adds nothing: keep the forest.`, 3, i, active, edge.id);
            }
        } else if (heaviest.w > edge.w) {
            tree.splice(tree.indexOf(heaviest), 1);
            tree.push(edge);
            yield snap(
                `New edge ${edge.w} is lighter than ${heaviest.w}: swap it into the forest.`,
                3,
                i,
                active,
                edge.id,
            );
        } else {
            yield snap(
                `New edge ${edge.w} is not lighter than ${heaviest.w}: keep the forest unchanged.`,
                3,
                i,
                active,
                edge.id,
            );
        }

        if (active.length <= window) continue;

        const expired = active.shift() as Edge;
        const display = [...active, expired];
        yield snap(
            `Edge ${expired.u}-${expired.v} (weight ${expired.w}) expires and leaves the window.`,
            4,
            i,
            display,
            null,
            expired.id,
        );

        const at = tree.findIndex((entry) => entry.id === expired.id);
        if (at < 0) continue;

        tree.splice(at, 1);
        yield snap(
            `The expired edge was in the forest: removing it splits the forest into two components.`,
            5,
            i,
            active,
        );

        const dsu = unionFind(vertexCount);
        for (const entry of tree) dsu.union(entry.u, entry.v);
        let replacement: Edge | null = null;
        for (const candidate of active) {
            if (dsu.find(candidate.u) === dsu.find(candidate.v)) continue;
            if (
                replacement === null ||
                candidate.w < replacement.w ||
                (candidate.w === replacement.w && candidate.id < replacement.id)
            ) {
                replacement = candidate;
            }
        }
        if (replacement !== null) {
            tree.push(replacement);
            yield snap(
                `Lightest window edge reconnecting the components is ${replacement.u}-${replacement.v} (weight ${replacement.w}).`,
                6,
                i,
                active,
                replacement.id,
            );
        }
    }

    yield snap(
        `Done: the maintained forest weighs ${weightOf()} over the final window.`,
        7,
        edges.length,
    );
}

const module: AlgorithmModule = {
    id: "sliding-window-mst",
    name: "Sliding-Window Minimum Spanning Forest",
    category: "mst",
    complexity: { time: "O(m·(V + W))", space: "O(V + W)" },
    defaultInput: {
        vertexCount: 5,
        window: 4,
        edges: [
            [0, 1, 1],
            [1, 2, 2],
            [2, 3, 3],
            [3, 4, 4],
            [0, 2, 5],
            [0, 3, 6],
            [1, 4, 7],
            [2, 4, 8],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty window and an empty spanning forest",
        "accept the next edge into the window",
        "on insertion, find the heaviest edge on the tree path between its endpoints",
        "if the new edge is lighter, swap it into the spanning forest",
        "on expiry, drop the oldest edge from the window",
        "if the expired edge was in the forest, split the forest into two components",
        "scan the window for the lightest edge that reconnects the components",
        "done: after every window the forest is minimum for the active edges",
    ],
    education: {
        intuition:
            "A sliding window forgets edges in the order they arrived, so the graph changes one edge at a time. Rather than recompute the minimum spanning forest from scratch, keep it and repair it locally: a new light edge can only improve the forest by replacing the heaviest edge on the cycle it creates, and a deleted tree edge can only be repaired by the lightest remaining edge across the split it creates.",
        invariants: [
            "The forest is always a minimum spanning forest of the active window.",
            "The forest is acyclic and spans exactly the connected components of the window.",
            "Every exchange replaces an edge by a strictly lighter one when it changes the forest.",
        ],
        correctness:
            "Insertion: adding an edge to a forest creates at most one cycle; by the cycle property, if the new edge is lighter than the heaviest edge on that cycle, swapping them lowers the weight and keeps a spanning forest, and otherwise the forest was already minimum. Deletion: removing a tree edge splits a component; any spanning forest of the new window must reconnect it, and by the cut property the lightest crossing edge belongs to some minimum spanning forest, so adding it restores optimality. Both repairs preserve the invariant, and the initial empty forest trivially satisfies it.",
        complexityRationale:
            "Each arrival does one path search in the forest, O(V), and each expiry scans at most W window edges after a union-find pass, O(W). Over m events this is O(m (V + W)) time. The window, forest, and union-find structure use O(V + W) space; the frame list is left out of the algorithmic bound.",
        uses: [
            "Streaming network monitoring where old links age out",
            "Clustering data points in a moving window",
            "Teaching the cycle and cut properties on a changing graph",
        ],
        references: [
            "Kruskal, On the Shortest Spanning Subtree of a Graph, Proceedings of the AMS (1956)",
            "Eppstein, Dynamic Minimum Spanning Trees, Encyclopedia of Algorithms (2016)",
            "Henzinger and King, Fully Dynamic Biconnectivity and Transitive Closure (FOCS 1995)",
        ],
        workedExample:
            "Window 4 over the default edges: 0-1 (1), 1-2 (2), 2-3 (3), 3-4 (4) form a path of weight 10. Edge 0-2 (5) arrives but is heavier than the 2 on the tree path, so it waits. Then 0-1 (1) expires, splitting {0} from {1,2,3,4}, and 0-2 (5) is the lightest reconnecting edge, so the forest swaps to weight 14 and is again minimum for the four active edges.",
    },
};

export default module;
