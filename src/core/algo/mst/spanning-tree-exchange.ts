/**
 * spanning-tree-exchange.ts – Basis Exchange Between Two Spanning Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The spanning trees of a graph are the bases of its graphic matroid, and the
 * basis exchange property says that for any two bases A and B and any edge
 * e in B \ A, there is an edge f in A \ B such that A - f + e is again a basis.
 * This module turns that property into a constructive transformation: add a
 * missing target edge (creating one cycle), then delete an edge of that cycle
 * that is not wanted by the target. Each exchange removes one disagreement, so
 * A becomes B after exactly |A \ B| exchanges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * E) per exchange for the cycle search
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges in both trees are GREEN (sorted).
 *   - Edges only in the current tree are BLUE (active).
 *   - Edges only in the target tree are YELLOW (comparing).
 *   - The cycle created by an insertion is CYAN (path); the removed edge is
 *     RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every intermediate edge set is a spanning tree.
 *   - The number of exchanges is exactly the size of the symmetric difference
 *     divided by two, which is optimal for this transformation.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            treeA?: number[];
            treeB?: number[];
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 3],
        ["D", "E", 4],
        ["A", "C", 5],
        ["B", "D", 6],
        ["C", "E", 7],
    ];
    const treeA = task.treeA ?? [0, 1, 2, 3];
    const treeB = task.treeB ?? [0, 3, 4, 5];
    const plainEdges: Array<[string, string]> = edgeList.map(([u, v]) => [u, v]);

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    const current = new Set(treeA);
    const target = new Set(treeB);
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
        edgeStates: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        for (const edge of edges) {
            edge.state = "idle";
        }
        for (const index of current) {
            const edge = edges[index];
            if (edge) {
                edge.state = target.has(index) ? "sorted" : "active";
            }
        }
        for (const index of target) {
            if (!current.has(index)) {
                const edge = edges[index];
                if (edge) {
                    edge.state = "comparing";
                }
            }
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
                exchanges: 0,
                current: [...current].sort((a, b) => a - b).join(","),
                target: [...target].sort((a, b) => a - b).join(","),
                ...extra,
            },
        };
    };

    yield frame(0, `Transforming spanning tree A {${[...current].join(", ")}} into B {${[...target].join(", ")}}.`);

    let exchanges = 0;
    while ([...target].some((index) => !current.has(index))) {
        const added = [...target].sort((a, b) => a - b).find((index) => !current.has(index));
        if (added === undefined) {
            break;
        }
        const addedEdge = plainEdges[added];
        if (!addedEdge) {
            break;
        }
        yield frame(1, `Picked target edge ${added} (${addedEdge[0]}–${addedEdge[1]}) missing from the current tree.`, {
            added,
        });

        current.add(added);

        // Walk the unique cycle from one endpoint back to the other inside the tree.
        const [from, to] = addedEdge;
        const adjacency = new Map<string, Array<{ vertex: string; edge: number }>>();
        for (const index of current) {
            if (index === added) {
                continue;
            }
            const edge = plainEdges[index];
            if (!edge) {
                continue;
            }
            const [u, v] = edge;
            const listU = adjacency.get(u) ?? [];
            listU.push({ vertex: v, edge: index });
            adjacency.set(u, listU);
            const listV = adjacency.get(v) ?? [];
            listV.push({ vertex: u, edge: index });
            adjacency.set(v, listV);
        }
        const parent = new Map<string, { vertex: string; edge: number }>();
        const stack = [from];
        parent.set(from, { vertex: from, edge: -1 });
        while (stack.length > 0) {
            const vertex = stack.pop() as string;
            if (vertex === to) {
                break;
            }
            for (const next of adjacency.get(vertex) ?? []) {
                if (!parent.has(next.vertex)) {
                    parent.set(next.vertex, { vertex, edge: next.edge });
                    stack.push(next.vertex);
                }
            }
        }
        const cycle: number[] = [added];
        let cursor = to;
        while (cursor !== from) {
            const link = parent.get(cursor);
            if (!link) {
                break;
            }
            if (link.edge >= 0) {
                cycle.push(link.edge);
            }
            cursor = link.vertex;
        }
        const cycleStates = new Map<number, EntityState>(
            cycle.map((index) => [index, index === added ? "active" : "path"]),
        );
        yield frame(
            2,
            `Added edge ${added}, forming one cycle of ${cycle.length - 1} tree edges.`,
            { cycle: cycle.join(",") },
            cycleStates,
        );

        const removed = cycle.find((index) => index !== added && !target.has(index));
        if (removed === undefined) {
            break;
        }
        yield frame(
            3,
            `Found edge ${removed} on the cycle that the target tree does not contain.`,
            { removed },
            new Map([[removed, "comparing"]]),
        );
        current.delete(removed);
        exchanges += 1;
        yield frame(
            4,
            `Removed edge ${removed}; the edge set is a spanning tree again.`,
            { exchanges },
            new Map([[removed, "swapped"]]),
        );
    }

    yield frame(5, `Done: A equals B after ${exchanges} exchange(s), the minimum possible.`, {
        exchanges,
    });
}

const module: AlgorithmModule = {
    id: "spanning-tree-exchange",
    name: "Spanning Tree Exchange",
    category: "mst",
    complexity: { time: "O(V·E) per exchange", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["D", "E", 4],
            ["A", "C", 5],
            ["B", "D", 6],
            ["C", "E", 7],
        ],
        treeA: [0, 1, 2, 3],
        treeB: [0, 3, 4, 5],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with spanning tree A and target spanning tree B",
        "while some edge of B is missing from A, pick one",
        "add it to A, which creates exactly one cycle",
        "find an edge on that cycle that is in A but not in B",
        "remove it, restoring a spanning tree",
        "done: A equals B after exactly |A minus B| exchanges",
    ],
    education: {
        intuition:
            "Any two spanning trees can be morphed into each other one edge at a time. Adding a wanted edge creates a single cycle; dropping an unwanted edge of that cycle keeps the structure a tree. Repeating this shrinks the disagreement between the two trees until none remains.",
        invariants: [
            "The current edge set always has V - 1 edges and connects every vertex.",
            "Each exchange adds one edge from the target and removes one edge outside the target.",
            "The removed edge lies on the unique cycle created by the insertion.",
        ],
        correctness:
            "Adding an edge to a tree creates exactly one cycle. Since the target is acyclic, that cycle cannot consist entirely of target edges, so some edge on it is outside the target and can be removed. The result has V - 1 edges and no cycle, hence is again a spanning tree. Each exchange reduces the symmetric difference with the target by two, so termination in |A \\ B| exchanges follows.",
        complexityRationale:
            "Finding the cycle costs a graph traversal over at most V - 1 tree edges, O(V). At most V - 1 exchanges occur, and rebuilding the adjacency each time costs O(V + E), giving O(V·E) overall. The trees and adjacency lists use linear space.",
        uses: [
            "Updating a network design when requirements change",
            "Warm-starting an MST after edge swaps",
            "Teaching basis exchange in matroids",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, matroid chapter",
            "Oxley, Matroid Theory, basis exchange axioms",
        ],
        workedExample:
            "Tree A is the path A-B-C-D-E and tree B is A-B, A-C, B-D, D-E. Adding A-C to A creates cycle A-B-C-A, and B-C is dropped. Adding B-D then creates B-A-C-D-B, and C-D is dropped. Two exchanges turn A into B.",
    },
};

export default module;
