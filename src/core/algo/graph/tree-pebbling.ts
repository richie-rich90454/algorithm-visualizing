/**
 * tree-pebbling.ts – Exact Pebbling on a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pebbling models moving "pebbles" on a graph: two pebbles on a vertex can be
 * traded for one pebble on an adjacent vertex. The goal is to place one pebble
 * on a target root. On a tree the optimal strategy is bottom-up: every subtree
 * should send as many pebbles toward the root as it can, because moving away
 * from the root only increases distance. Processing vertices in postorder and
 * forwarding floor(available / 2) pebbles to the parent decides reachability
 * exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex currently forwarding pebbles is ORANGE (comparing).
 *   - Its parent is PINK (highlight).
 *   - The tree edge used for the transfer is BLUE (path).
 *   - The root turns GREEN (sorted) when it holds a pebble.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each transfer removes two pebbles and creates one, so total pebbles fall.
 *   - The root is reachable exactly when the accumulated count is at least 1.
 *   - On a path of length d, 2^d pebbles at the far end always suffice.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C"],
};

const DEFAULT_PEBBLES: Record<string, number> = { D: 8 };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            root?: string;
            pebbles?: Record<string, number>;
        } | null) ?? {};
    const adjacencyInput = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const nodes: VisualEntity[] = makeGraphNodes(n > 0 ? labels : ["A"]);
    const index = new Map(labels.map((label, i) => [label, i]));

    const adjacency: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [source, neighbors] of Object.entries(adjacencyInput)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            adjacency[u].add(v);
            adjacency[v].add(u);
        }
    }

    const rootLabel = task.root ?? "A";
    const root = index.get(rootLabel) ?? 0;
    const pebbleInput = task.pebbles ?? DEFAULT_PEBBLES;
    const avail = labels.map((label) => pebbleInput[label] ?? 0);

    const parent = new Array<number>(n).fill(-1);
    const order: number[] = [];
    if (n > 0) {
        const seen = new Array<boolean>(n).fill(false);
        seen[root] = true;
        const queue = [root];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            order.push(u);
            for (const v of adjacency[u]) {
                if (seen[v]) continue;
                seen[v] = true;
                parent[v] = u;
                queue.push(v);
            }
        }
    }
    const postorder = [...order].reverse().filter((vertex) => vertex !== root);

    const edgeList: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (const j of adjacency[i]) if (j > i) edgeList.push([i, j]);
    }
    edgeList.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        current = -1,
        activeEdge: string | null = null,
        rootReachable = false,
    ): VisualFrame => {
        const edges: VisualEdge[] = edgeList.map(([u, v]) => ({
            id: `edge-${labels[u]}-${labels[v]}`,
            sourceId: `node-${labels[u]}`,
            targetId: `node-${labels[v]}`,
            label: "",
            state:
                `${Math.min(u, v)}-${Math.max(u, v)}` === activeEdge
                    ? "path"
                    : parent[u] === v || parent[v] === u
                      ? "active"
                      : "idle",
            directed: false,
        }));
        const entities = nodes.map((node, i) => ({
            ...node,
            label: `${labels[i]} (${avail[i]})`,
            state:
                i === current
                    ? ("comparing" as const)
                    : i === parent[current]
                      ? ("highlight" as const)
                      : i === root && rootReachable
                        ? ("path" as const)
                        : avail[i] > 0
                          ? ("visited" as const)
                          : ("unvisited" as const),
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    if (n === 0) {
        yield snap("Empty graph – the root is trivially unreachable.", 6, { rootReachable: false });
        return;
    }

    yield snap(`Root the tree at ${labels[root]}.`, 0, { root: labels[root] });
    step += 1;
    yield snap("Initialize avail[v] with the pebbles on v.", 1, { avail: [...avail] });
    step += 1;

    for (const vertex of postorder) {
        yield snap(
            `Process ${labels[vertex]} from the leaves upward.`,
            2,
            {
                vertex: labels[vertex],
                avail: [...avail],
            },
            vertex,
        );
        step += 1;

        const send = Math.floor(avail[vertex] / 2);
        yield snap(
            `${labels[vertex]} can forward floor(${avail[vertex]} / 2) = ${send} pebble(s).`,
            3,
            { vertex: labels[vertex], send },
            vertex,
        );
        step += 1;

        avail[parent[vertex]] += send;
        avail[vertex] -= 2 * send;
        const edgeKey = `${Math.min(vertex, parent[vertex])}-${Math.max(vertex, parent[vertex])}`;
        yield snap(
            send > 0
                ? `Move ${send} pebble(s) from ${labels[vertex]} to ${labels[parent[vertex]]}.`
                : `${labels[vertex]} has fewer than two pebbles, so it sends nothing.`,
            4,
            { vertex: labels[vertex], parent: labels[parent[vertex]], send, avail: [...avail] },
            vertex,
            edgeKey,
        );
        step += 1;
    }

    const rootReachable = avail[root] >= 1;
    yield snap(
        rootReachable
            ? `${labels[root]} holds ${avail[root]} pebble(s), so the root is reachable.`
            : `${labels[root]} holds ${avail[root]} pebble(s), so the root is not reachable.`,
        5,
        { root: labels[root], rootPebbles: avail[root], rootReachable },
        root,
        null,
        rootReachable,
    );
    step += 1;

    yield snap(
        `Done – pebbling the root is ${rootReachable ? "" : "not "}possible.`,
        6,
        {
            rootReachable,
            rootPebbles: avail[root],
            avail: [...avail],
        },
        root,
        null,
        rootReachable,
    );
}

const module: AlgorithmModule = {
    id: "tree-pebbling",
    name: "Tree Pebbling",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    defaultInput: { graph: DEFAULT_GRAPH, root: "A", pebbles: DEFAULT_PEBBLES },
    visualType: "graph",
    run,
    pseudocode: [
        "root the tree at the target vertex r",
        "avail[v] ← pebbles[v] for every vertex",
        "process vertices from the leaves upward",
        "for v ≠ r: send ← ⌊avail[v] / 2⌋",
        "avail[parent(v)] ← avail[parent(v)] + send; avail[v] ← avail[v] − 2·send",
        "r is reachable exactly when avail[r] ≥ 1",
        "done: report reachability and the pebbles gathered at r",
    ],
    education: {
        intuition:
            "Two pebbles on a vertex buy one pebble one step closer to the root. On a tree every pebble has a unique path to the root, so the only sensible direction is upward. Handling the deepest vertices first lets each subtree pool its pebbles before its parent decides how many to forward.",
        invariants: [
            "Before a vertex is processed, its avail count already includes every pebble its subtree can send.",
            "After a vertex is processed, it keeps at most one pebble, and that remainder can never help the root.",
            "Total pebbles never increase: each transfer removes two and adds one.",
        ],
        correctness:
            "Consider a subtree rooted at v. Any pebble that leaves it must cross the edge to parent(v), and each crossing consumes two pebbles inside the subtree. Sending as early and as often as possible maximizes the number of crossings, because keeping two pebbles at v can never produce more than the one pebble they would become at the parent, which is closer to the root. Induction from the leaves shows avail[v] is the maximum pebbles the subtree can deliver, so avail[r] ≥ 1 is exactly reachability.",
        complexityRationale:
            "The BFS rooting and the postorder each touch every vertex and edge once, and each transfer is constant work, giving O(V + E) time. The parent, order, and avail arrays are O(V) space.",
        uses: [
            "Modeling resource movement in networks and register allocation",
            "Computing pebbling numbers of trees",
            "Teaching proof techniques for combinatorial games",
        ],
        references: [
            "Chung, Pebbling in hypercubes (1989)",
            "Hurlbert, A survey of graph pebbling (1999)",
            "Milans and Clark, The complexity of graph pebbling (2006)",
        ],
        workedExample:
            "Take the path A–B–C–D rooted at A with eight pebbles on D. Processing D first: it sends 4 to C and keeps 0. C now has 4, sends 2 to B. B has 2, sends 1 to A. The root ends with one pebble, so the configuration is solvable; halving along a path of length three turned 8 into 1.",
    },
};

export default module;
