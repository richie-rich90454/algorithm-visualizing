/**
 * mst-uniqueness.ts – Is the Minimum Spanning Tree Unique?
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Build one minimum spanning tree T with Kruskal's algorithm. A different MST
 * exists exactly when some edge e outside T can replace a tree edge without
 * changing the total weight: adding e creates a cycle, and if the heaviest
 * tree edge on that cycle weighs the same as e, swapping them yields another
 * MST. If no outside edge ties the heaviest edge on its path, T is the unique
 * minimum spanning tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E + E·V) with a path walk per outside edge
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Kruskal tree edges are GREEN (sorted).
 *   - The outside edge under test is YELLOW (comparing).
 *   - The tree path between its endpoints is CYAN (path).
 *   - A tied tree edge that can be swapped out is RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal-weight edges are the only source of non-uniqueness.
 *   - The exchange argument also produces a concrete second MST.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 1],
        ["C", "D", 1],
        ["D", "A", 1],
        ["A", "C", 2],
    ];

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const rank = new Map<string, number>(vertices.map((v) => [v, 0]));
    const find = (x: string): string => {
        let root = x;
        while ((parent.get(root) ?? root) !== root) {
            root = parent.get(root) ?? root;
        }
        while ((parent.get(x) ?? x) !== root) {
            const next = parent.get(x) ?? root;
            parent.set(x, root);
            x = next;
        }
        return root;
    };
    const union = (a: string, b: string): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) {
            return false;
        }
        const rankA = rank.get(ra) ?? 0;
        const rankB = rank.get(rb) ?? 0;
        if (rankA < rankB) {
            parent.set(ra, rb);
        } else if (rankA > rankB) {
            parent.set(rb, ra);
        } else {
            parent.set(rb, ra);
            rank.set(ra, rankA + 1);
        }
        return true;
    };

    let step = 0;
    const tree = new Set<number>();
    let mstWeight = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
        edgeStates: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        for (const [index, edge] of edges.entries()) {
            edge.state = tree.has(index) ? "sorted" : "idle";
        }
        for (const [index, state] of edgeStates) {
            const edge = edges[index];
            if (edge) {
                edge.state = state;
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                mstWeight,
                tree: [...tree].sort((a, b) => a - b).join(","),
                unique: true,
                ...extra,
            },
        };
    };

    yield frame(0, `Graph with ${vertices.length} vertices and ${edgeList.length} edges.`);

    const order = edgeList.map((_, index) => index).sort((a, b) => {
        const wa = edgeList[a]?.[2] ?? 0;
        const wb = edgeList[b]?.[2] ?? 0;
        return wa - wb || a - b;
    });

    for (const index of order) {
        const edge = edgeList[index];
        if (!edge) {
            continue;
        }
        const [u, v, weight] = edge;
        const accepted = union(u, v);
        if (accepted) {
            tree.add(index);
            mstWeight += weight;
            yield frame(1, `Accepted ${u}–${v} (weight ${weight}); the forest grows.`, {}, new Map([[index, "active"]]));
        }
        if (tree.size === vertices.length - 1) {
            break;
        }
    }

    const adjacency = new Map<string, Array<{ vertex: string; edge: number }>>();
    if (tree.size !== vertices.length - 1) {
        yield frame(5, "Graph is disconnected, so no spanning tree exists.", { unique: false });
        return;
    }
    for (const index of tree) {
        const edge = edgeList[index];
        if (!edge) {
            continue;
        }
        const [u, v] = edge;
        adjacency.set(u, [...(adjacency.get(u) ?? []), { vertex: v, edge: index }]);
        adjacency.set(v, [...(adjacency.get(v) ?? []), { vertex: u, edge: index }]);
    }

    let witness = "";
    let unique = true;
    for (let index = 0; index < edgeList.length; index += 1) {
        if (tree.has(index)) {
            continue;
        }
        const edge = edgeList[index];
        if (!edge) {
            continue;
        }
        const [u, v, weight] = edge;

        const previous = new Map<string, { from: string; edge: number }>();
        previous.set(u, { from: u, edge: -1 });
        const queue = [u];
        while (queue.length > 0 && !previous.has(v)) {
            const vertex = queue.shift() as string;
            for (const next of adjacency.get(vertex) ?? []) {
                if (!previous.has(next.vertex)) {
                    previous.set(next.vertex, { from: vertex, edge: next.edge });
                    queue.push(next.vertex);
                }
            }
        }

        const path: number[] = [];
        let cursor = v;
        while (cursor !== u) {
            const link = previous.get(cursor);
            if (!link) {
                break;
            }
            if (link.edge >= 0) {
                path.push(link.edge);
            }
            cursor = link.from;
        }

        yield frame(
            2,
            `Outside edge ${u}–${v} (weight ${weight}); its tree path has ${path.length} edge(s).`,
            { outside: index },
            new Map([[index, "comparing"], ...path.map((pathEdge) => [pathEdge, "path"] as [number, EntityState])]),
        );

        let heaviest = -1;
        let heaviestEdge = -1;
        for (const pathEdge of path) {
            const candidate = edgeList[pathEdge]?.[2] ?? -1;
            if (candidate > heaviest) {
                heaviest = candidate;
                heaviestEdge = pathEdge;
            }
        }
        yield frame(
            3,
            `Heaviest tree edge on the path weighs ${heaviest}.`,
            { heaviest },
            new Map([[index, "comparing"], [heaviestEdge, "path"]]),
        );

        if (heaviest === weight) {
            unique = false;
            witness = `edge ${index} (${u}–${v}, ${weight}) swaps with tree edge ${heaviestEdge}`;
            yield frame(
                4,
                `Tie found: ${witness}, so another MST exists.`,
                { unique, witness },
                new Map([[index, "comparing"], [heaviestEdge, "swapped"]]),
            );
            break;
        }
    }

    yield frame(
        5,
        unique ? `MST is unique with weight ${mstWeight}.` : `MST is not unique; ${witness}.`,
        { unique, witness },
    );
}

const module: AlgorithmModule = {
    id: "mst-uniqueness",
    name: "MST Uniqueness Test",
    category: "mst",
    complexity: { time: "O(E log E + E·V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 1],
            ["C", "D", 1],
            ["D", "A", 1],
            ["A", "C", 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort the edges by weight and start with an empty forest",
        "add edges with Kruskal until the tree spans every vertex",
        "for each edge outside the tree, find the tree path between its endpoints",
        "take the largest tree-edge weight on that path",
        "if it equals the outside edge weight, a second MST exists",
        "done: report whether the MST is unique",
    ],
    education: {
        intuition:
            "Kruskal makes irrevocable choices only among edges of different weights. When an outside edge ties the heaviest edge on its tree path, exchanging the two keeps the total weight the same, so the MST cannot be unique. If no such tie exists, every choice was forced and the MST is unique.",
        invariants: [
            "The accepted edges form a forest of minimum total weight for the processed edges.",
            "The tree path is the unique path between the outside edge's endpoints inside T.",
            "A tie between an outside edge and the path maximum yields another spanning tree of equal weight.",
        ],
        correctness:
            "If an outside edge e ties the maximum tree edge f on its path, then T - f + e is a spanning tree with the same weight as T, so T is not unique. Conversely, if another MST T' exists, consider an edge e in T' \\ T. Adding e to T creates a cycle; some edge f on that cycle lies outside T'. By the cycle property f weighs at least as much as e, and by the cut property it weighs at most as much, so they tie. Hence a tie exists exactly when the MST is not unique.",
        complexityRationale:
            "Sorting takes O(E log E). Each outside edge walks a tree path of at most V - 1 edges, so the tie search costs O(E·V). The union-find forest and adjacency lists use O(V + E) space.",
        uses: [
            "Detecting ambiguity in network design costs",
            "Deciding when tie-breaking rules affect an MST",
            "Producing alternative spanning trees for robustness checks",
        ],
        references: [
            "Kruskal, On the Shortest Spanning Subtree of a Graph, 1956",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 23",
        ],
        workedExample:
            "On the square A-B-C-D-A with all four cycle edges of weight 1 and diagonal A-C of weight 2, Kruskal picks three unit edges. The remaining unit edge ties the heaviest edge on its path, so four different MSTs exist, each of weight 3.",
    },
};

export default module;
