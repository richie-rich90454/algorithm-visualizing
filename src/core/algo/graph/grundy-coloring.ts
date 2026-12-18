/**
 * grundy-coloring.ts – Grundy Coloring (Grundy Number)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Grundy coloring is the coloring a first-fit greedy rule produces from a
 * particular vertex ordering: each vertex receives the smallest positive color
 * not already used by an earlier neighbor. Different orderings can force very
 * different numbers of colors, and the Grundy number Gamma(G) is the largest
 * count any ordering can force. It is therefore an upper bound on the chromatic
 * number and a measure of how badly a greedy coloring can behave.
 *
 * This module searches every ordering depth-first, colors one vertex at a time,
 * and remembers the ordering that used the most colors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V! * (V + E)) worst case over all orderings
 *   Space: O(V + E) for the ordering, colors, and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already placed in the ordering take a color from the palette.
 *   - The newest vertex is highlighted, and backtracking returns it to gray.
 *   - The final frame marks the best ordering in green.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const MAX_VERTICES = 7;

const COLOR_STATES: EntityState[] = [
    "visited",
    "active",
    "comparing",
    "pivot",
    "highlight",
    "sorted",
    "path",
];

/**
 * Symmetrize and deduplicate an adjacency list so the search sees a simple
 * undirected graph with sorted vertex labels.
 */
function normalizeGraph(graph: Adjacency): {
    vertices: string[];
    adjacency: Map<string, Set<string>>;
} {
    const adjacency = new Map<string, Set<string>>();
    const ensure = (v: string): Set<string> => {
        let set = adjacency.get(v);
        if (!set) {
            set = new Set<string>();
            adjacency.set(v, set);
        }
        return set;
    };
    for (const [u, neighbors] of Object.entries(graph)) {
        ensure(u);
        for (const v of neighbors) {
            if (u === v) continue;
            ensure(u).add(v);
            ensure(v).add(u);
        }
    }
    return { vertices: [...adjacency.keys()].sort(), adjacency };
}

function undirectedEdges(
    vertices: string[],
    adjacency: Map<string, Set<string>>,
): Array<[string, string]> {
    const edges: Array<[string, string]> = [];
    for (const u of vertices) {
        for (const v of adjacency.get(u) ?? []) {
            if (u < v) edges.push([u, v]);
        }
    }
    return edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

function buildVisualEdges(edges: Array<[string, string]>): VisualEdge[] {
    return edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const graph: Adjacency = task.graph ?? {
        A: ["B"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C"],
    };
    const { vertices, adjacency } = normalizeGraph(graph);
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges = buildVisualEdges(undirectedEdges(vertices, adjacency));
    const color = new Map<string, number>();
    const order: string[] = [];
    let best = 0;
    let bestOrder: string[] = [];
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const nodeFor = (v: string): (typeof nodes)[number] | undefined =>
        nodes.find((n) => n.id === `node-${v}`);

    const greedyColor = (v: string): number => {
        const used = new Set<number>();
        for (const u of adjacency.get(v) ?? []) {
            const c = color.get(u);
            if (c !== undefined) used.add(c);
        }
        let c = 1;
        while (used.has(c)) c += 1;
        return c;
    };

    yield snap("Grundy coloring searches vertex orderings to maximize greedy colors.", 0, {
        bestGrundy: best,
        colorsUsed: 0,
    });
    step += 1;

    function* search(): Generator<VisualFrame, void, unknown> {
        yield snap(`Branch from the partial ordering [${order.join(", ")}].`, 2, {
            order: [...order],
            colorsUsed: Math.max(0, ...color.values()),
        });
        step += 1;

        if (order.length === vertices.length) {
            const used = Math.max(...color.values());
            yield snap(`Complete ordering [${order.join(", ")}] forces ${used} color(s).`, 1, {
                order: [...order],
                colorsUsed: used,
            });
            step += 1;
            if (used > best) {
                best = used;
                bestOrder = [...order];
                yield snap(`New best Grundy coloring: ${best} color(s).`, 1, {
                    order: [...order],
                    bestGrundy: best,
                });
                step += 1;
            }
            return;
        }

        for (const v of vertices) {
            if (color.has(v)) continue;
            order.push(v);
            const c = greedyColor(v);
            color.set(v, c);
            const node = nodeFor(v);
            if (node) node.state = COLOR_STATES[(c - 1) % COLOR_STATES.length] as EntityState;
            yield snap(`Place ${v} next: first-fit assigns color ${c}.`, 3, {
                vertex: v,
                color: c,
                order: [...order],
                colorsUsed: Math.max(...color.values()),
            });
            step += 1;

            yield* search();

            color.delete(v);
            order.pop();
            if (node) node.state = "unvisited";
            yield snap(`Backtrack: remove ${v} from the ordering.`, 4, {
                order: [...order],
                colorsUsed: Math.max(0, ...color.values()),
            });
            step += 1;
        }
    }

    if (vertices.length === 0) {
        yield snap("Empty graph: the Grundy number is 0.", 5, { bestGrundy: 0, bestOrder: [] });
        return;
    }

    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the exact search over orderings is capped at ${MAX_VERTICES}.`,
            0,
            { bestGrundy: "undecided", capped: true },
        );
        return;
    }

    yield* search();

    // Replay the winning ordering to report the actual greedy colors.
    const replay = new Map<string, number>();
    const bestColoring: string[] = [];
    for (const v of bestOrder) {
        const used = new Set<number>();
        for (const u of adjacency.get(v) ?? []) {
            const c = replay.get(u);
            if (c !== undefined) used.add(c);
        }
        let c = 1;
        while (used.has(c)) c += 1;
        replay.set(v, c);
        bestColoring.push(`${v}:${c}`);
    }

    for (const node of nodes) node.state = "unvisited";
    for (const node of nodes) {
        if (bestOrder.includes(String(node.value))) node.state = "sorted";
    }
    for (const edge of edges) {
        const u = edge.sourceId.replace("node-", "");
        const v = edge.targetId.replace("node-", "");
        if (bestOrder.includes(u) && bestOrder.includes(v)) edge.state = "active";
    }

    yield snap(`Done: Gamma(G) = ${best}, achieved by [${bestOrder.join(", ")}].`, 5, {
        bestGrundy: best,
        bestOrder: [...bestOrder],
        bestColoring,
    });
}

const module: AlgorithmModule = {
    id: "grundy-coloring",
    name: "Grundy Coloring",
    category: "graph",
    complexity: { time: "O(V! * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best <- 0; ordering <- empty",
        "if ordering covers every vertex: best <- max(best, colors used); record ordering; return",
        "for each vertex v not yet ordered:",
        "  append v; color v with the smallest color absent from earlier neighbors",
        "  search deeper, then remove v (backtrack)",
        "done: report Gamma(G) = best and the ordering achieving it",
    ],
    education: {
        intuition:
            "Greedy coloring depends on vertex order. Some orders waste colors: a vertex can be surrounded by neighbors wearing every small color and be forced to open a new one. The Grundy number is the worst case, the maximum over all orders.",
        invariants: [
            "Every assigned color is proper: no two adjacent vertices share a color.",
            "A vertex receives color c only when colors 1 through c-1 all appear on earlier neighbors.",
            "The recorded best ordering always achieves the recorded best color count.",
        ],
        correctness:
            "The depth-first search enumerates every permutation of the vertices exactly once. For each permutation it applies the deterministic first-fit rule. Taking the maximum over the enumerated leaves therefore equals the definition of the Grundy number, and the stored witness is the ordering that attains it.",
        complexityRationale:
            "There are V! orderings, and coloring one ordering costs O(V + E) with the adjacency sets, giving O(V! (V + E)) time. The current ordering, color map, and adjacency structure need O(V + E) space, and recursion depth is at most V.",
        uses: [
            "Bounding the worst-case performance of greedy graph coloring",
            "Studying the gap between the chromatic number and greedy heuristics",
            "Benchmarking exact coloring solvers on tiny hard instances",
        ],
        references: [
            "Christen and Selkow, Some perfect coloring properties of graphs, Journal of Combinatorial Theory B, 1979",
            "Zaker, Results on the Grundy chromatic number of graphs, Discrete Mathematics, 2006",
            "West, Introduction to Graph Theory, coloring chapters",
        ],
        workedExample:
            "On the path A-B-C-D, the ordering A, B, D, C assigns A color 1, B color 2, D color 1, and C sees neighbors colored 1 and 2, so C takes color 3. The Grundy number is 3 while the chromatic number is only 2.",
    },
};

export default module;
