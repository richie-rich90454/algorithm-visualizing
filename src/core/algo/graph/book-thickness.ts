/**
 * book-thickness.ts – Book Thickness (Book Embedding)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A book embedding puts every vertex on a line (the spine) and draws each edge
 * as a semicircle in one of several half-planes (the pages). Edges sharing a
 * page may not cross, which means their endpoints must not alternate along the
 * spine. The book thickness, also called the page number, is the smallest
 * number of pages that works for some spine order.
 *
 * This module tries every vertex order, computes the minimum pages for that
 * order by exact backtracking, and keeps the best embedding.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V! * E * k^E) worst case over orders and page assignments
 *   Space: O(V + E) for the order, page stacks, and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices on the spine are drawn as nodes; metadata records their slot.
 *   - Every edge is labeled with its page, and each page gets its own color.
 *   - The final frame shows the best spine order and page assignment.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const PAGE_STATES: EntityState[] = ["active", "visited", "path", "comparing", "pivot", "highlight"];

const MAX_VERTICES = 8;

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

function allPermutations<T>(items: T[]): T[][] {
    if (items.length <= 1) return [items.slice()];
    const result: T[][] = [];
    for (let i = 0; i < items.length; i += 1) {
        const head = items[i] as T;
        const rest = [...items.slice(0, i), ...items.slice(i + 1)];
        for (const tail of allPermutations(rest)) result.push([head, ...tail]);
    }
    return result;
}

/**
 * Exact minimum number of pages for a fixed spine order.
 *
 * Edges are placed one at a time; an edge may join an existing page only when
 * it crosses no edge already there, otherwise it opens a new page. The
 * backtracking explores both choices and keeps the smallest page count.
 */
function minimumPagesForOrder(
    order: string[],
    edgePairs: Array<[string, string]>,
): { pages: number; assignment: number[] } {
    const position = new Map(order.map((v, index) => [v, index]));
    const m = edgePairs.length;
    if (m === 0) return { pages: 0, assignment: [] };

    const crosses = (i: number, j: number): boolean => {
        const [a, b] = edgePairs[i] as [string, string];
        const [c, d] = edgePairs[j] as [string, string];
        if (a === c || a === d || b === c || b === d) return false;
        const pa = position.get(a) as number;
        const pb = position.get(b) as number;
        const pc = position.get(c) as number;
        const pd = position.get(d) as number;
        return (pa - pc) * (pa - pd) < 0 !== (pb - pc) * (pb - pd) < 0;
    };

    const pageEdges: number[][] = [];
    const assignment = new Array<number>(m).fill(-1);
    let best = m + 1;
    let bestAssignment: number[] = [];

    const search = (edgeIndex: number): void => {
        if (pageEdges.length >= best) return;
        if (edgeIndex === m) {
            best = pageEdges.length;
            bestAssignment = [...assignment];
            return;
        }
        for (let page = 0; page < pageEdges.length; page += 1) {
            const pageList = pageEdges[page] as number[];
            if (pageList.every((other) => !crosses(edgeIndex, other))) {
                pageList.push(edgeIndex);
                assignment[edgeIndex] = page;
                search(edgeIndex + 1);
                pageList.pop();
            }
        }
        pageEdges.push([edgeIndex]);
        assignment[edgeIndex] = pageEdges.length - 1;
        search(edgeIndex + 1);
        pageEdges.pop();
    };

    search(0);
    return { pages: best, assignment: bestAssignment };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const graph: Adjacency = task.graph ?? {
        A: ["B", "C", "D", "E"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["A", "B", "C"],
        E: ["A"],
    };
    const { vertices, adjacency } = normalizeGraph(graph);
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edgePairs = undirectedEdges(vertices, adjacency);
    const edges: VisualEdge[] = edgePairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let best = Number.POSITIVE_INFINITY;
    let bestOrder: string[] = [];
    let bestAssignment: number[] = [];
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

    const applyEmbedding = (order: string[], assignment: number[]): void => {
        order.forEach((v, index) => {
            const node = nodes.find((n) => n.id === `node-${v}`);
            if (node) {
                node.metadata = { ...node.metadata, spine: index };
                node.state = "path";
            }
        });
        edgePairs.forEach(([u, v], index) => {
            const edge = edges.find((e) => e.id === `edge-${u}-${v}`);
            const page = assignment[index] ?? 0;
            if (edge) {
                edge.label = `p${page + 1}`;
                edge.state = PAGE_STATES[page % PAGE_STATES.length] as EntityState;
            }
        });
    };

    yield snap("Book embedding: place vertices on a spine and edges into non-crossing pages.", 0, {
        bookThickness: "-",
    });
    step += 1;

    // shortcut: every spine order is tried, so the search is V! orders.
    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the exact spine search is capped at ${MAX_VERTICES}, so the book thickness is undecided.`,
            0,
            { bookThickness: "undecided", capped: true },
        );
        return;
    }

    const orders = allPermutations(vertices);
    if (vertices.length === 0 || edgePairs.length === 0) {
        yield snap("No edges to embed: book thickness is 0.", 6, { bookThickness: 0 });
        return;
    }

    yield snap(`Try all ${orders.length} spine orderings of the vertices.`, 1, {
        orderCount: orders.length,
    });
    step += 1;

    let announcedCrossing = false;
    for (const order of orders) {
        if (!announcedCrossing) {
            yield snap("Edges whose endpoints alternate along the spine cannot share a page.", 2, {
                order,
            });
            step += 1;
            announcedCrossing = true;
        }

        const { pages, assignment } = minimumPagesForOrder(order, edgePairs);
        applyEmbedding(order, assignment);
        yield snap(`Spine [${order.join(" -> ")}] needs ${pages} page(s).`, 3, {
            order,
            pages,
            pagesOfEdges: edgePairs.map(
                ([u, v], index) => `${u}-${v}:p${(assignment[index] ?? 0) + 1}`,
            ),
            bookThickness: Number.isFinite(best) ? best : pages,
        });
        step += 1;

        if (pages < best) {
            best = pages;
            bestOrder = [...order];
            bestAssignment = [...assignment];
            yield snap(
                `New best embedding: ${best} page(s) with spine [${order.join(" -> ")}].`,
                4,
                { order, bookThickness: best },
            );
            step += 1;
        }
    }

    yield snap("Every spine order has been evaluated.", 5, { bookThickness: best });
    step += 1;

    applyEmbedding(bestOrder, bestAssignment);
    yield snap(`Done: book thickness is ${best} for spine [${bestOrder.join(" -> ")}].`, 6, {
        bookThickness: best,
        bestOrder,
        bestPages: edgePairs.map(
            ([u, v], index) => `${u}-${v}:p${(bestAssignment[index] ?? 0) + 1}`,
        ),
    });
}

const module: AlgorithmModule = {
    id: "book-thickness",
    name: "Book Thickness",
    category: "graph",
    complexity: { time: "O(V! * E * k^E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D", "E"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
            E: ["A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best <- infinity; bestEmbedding <- empty",
        "for each ordering pi of the vertices on the spine:",
        "  two edges conflict when their endpoints alternate around pi",
        "  k <- fewest pages for pi by assigning conflicting edges to different pages",
        "  if k < best: best <- k; bestEmbedding <- (pi, pages)",
        "end for (try the next page order)",
        "done: report book thickness best with its spine order and page assignment",
    ],
    education: {
        intuition:
            "Think of the vertices pinned along the spine of a book and each edge drawn as an arc on one page. Two arcs on the same page cross exactly when their endpoints interleave along the spine, so the problem is to order the vertices and color the edges so that crossing edges get different pages.",
        invariants: [
            "Every page is crossing-free for the chosen spine order.",
            "The page count of an embedding is never smaller than the book thickness found so far.",
            "The stored best embedding always realizes the stored best page count.",
        ],
        correctness:
            "The outer enumeration covers every spine order. For one order, the backtracking tries every way of placing edges into pages, pruning only when a page would receive a crossing pair, so it returns the exact minimum pages for that order. Taking the minimum over all orders is exactly the book thickness, and the stored assignment witnesses it.",
        complexityRationale:
            "There are V! orders. For each order the backtracking may explore up to k^E page assignments in the worst case, each checked against E edges, giving the stated bound. Storing the order, page stacks, and graph uses O(V + E) space.",
        uses: [
            "VLSI and printed-circuit-board wiring where edges share a bus",
            "Graph drawing with vertices on a line",
            "Teaching the connection between planarity, pathwidth, and page number",
        ],
        references: [
            "Bernhart and Kainen, On the book thickness of a graph, Journal of Combinatorial Theory B, 1979",
            "Yannakakis, Embedding planar graphs in four pages, Journal of Computer and System Sciences, 1989",
            "Dujmovic and Wood, On linear layouts of graphs, Discrete Mathematics and Theoretical Computer Science, 2004",
        ],
        workedExample:
            "For K4 with vertices in the order A, B, C, D, edges A-C and B-D cross, as do A-D and B-C, so those pairs need different pages. Two pages suffice: put A-B, B-C, C-D, A-C on page 1 and A-D, B-D on page 2.",
    },
};

export default module;
