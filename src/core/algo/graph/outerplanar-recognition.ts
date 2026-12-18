/**
 * outerplanar-recognition.ts – Outerplanar Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is outerplanar when it can be drawn in the plane with every vertex
 * on the outer face and no edge crossings. Equivalently, it admits a one-page
 * book embedding: put the vertices on a line (the spine) and draw every edge
 * in the same half-plane without crossings. This module searches for such a
 * vertex order by backtracking. Two edges (a, b) and (c, d) with
 * a < c < b < d cross, so an order is accepted exactly when no pair of edges
 * interleaves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V! * E) in the worst case – permutations times crossing checks
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already fixed in the order are GREEN (sorted).
 *   - The vertex being placed is YELLOW (comparing).
 *   - Crossing edges flash RED (error) before the order is abandoned.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Outerplanar graphs exclude K4 and K2,3 minors.
 *   - Every maximal outerplanar graph is a triangulated polygon, so a
 *     crossing-free spine order always exists for it.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D", "E"],
        B: ["A", "C"],
        C: ["B", "D", "A"],
        D: ["C", "E", "A"],
        E: ["D", "A"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const vertices = labels.length > 0 ? labels : ["A"];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const adjacent = new Set<string>();
    for (const [u, list] of Object.entries(adjacency)) {
        for (const v of list) {
            if (u !== v) adjacent.add(u < v ? `${u}|${v}` : `${v}|${u}`);
        }
    }
    const isAdjacent = (u: string, v: string): boolean =>
        adjacent.has(u < v ? `${u}|${v}` : `${v}|${u}`);

    const position = new Map<string, number>();
    const order: string[] = [];
    const placed = new Set<string>();

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta: {
            order: order.join(""),
            depth: order.length,
            ...extra,
        },
    });

    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const clearEdges = (): void => {
        for (const e of edges) e.state = "idle";
    };
    const markPair = (u: string, v: string, s: EntityState): void => {
        for (const e of edges) {
            if (
                (e.sourceId === `node-${u}` && e.targetId === `node-${v}`) ||
                (e.sourceId === `node-${v}` && e.targetId === `node-${u}`)
            ) {
                e.state = s;
            }
        }
    };

    // The search budget below can visit many placements; keep the frame stream bounded.
    const MAX_FRAMES = 2000;
    let emitted = 0;
    function* emit(
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): Generator<VisualFrame, void, unknown> {
        if (emitted >= MAX_FRAMES) return;
        emitted += 1;
        yield snap(description, codeLineNumber, extra);
        step += 1;
    }

    for (const v of vertices) setN(v, "unvisited");
    yield snap("Start with an empty spine order.", 0);
    step += 1;

    let budget = 200000;
    let found = false;
    let finalOrder = "";

    function* place(v: string, depth: number): Generator<VisualFrame, boolean, unknown> {
        if (budget <= 0) return false;
        budget -= 1;
        order[depth] = v;
        position.set(v, depth);
        placed.add(v);
        setN(v, "comparing");
        for (const u of placed) {
            if (u !== v && isAdjacent(u, v)) markPair(u, v, "active");
        }
        yield* emit(`Place ${v} at position ${depth + 1}.`, 1);

        const earlier = [...placed].filter((u) => u !== v && isAdjacent(u, v));
        yield* emit(`Test ${earlier.length} edge(s) from ${v} to earlier vertices.`, 2);

        let crossing: [string, string, string, string] | null = null;
        for (const u of earlier) {
            const q = position.get(u) as number;
            for (const a of placed) {
                for (const b of placed) {
                    if (a >= b) continue;
                    if (a === v || b === v) continue;
                    if (!isAdjacent(a, b)) continue;
                    const pa = position.get(a) as number;
                    const pb = position.get(b) as number;
                    const lo = Math.min(pa, pb);
                    const hi = Math.max(pa, pb);
                    if (lo < q && q < hi) {
                        crossing = [u, v, a, b];
                    }
                }
            }
        }

        if (crossing) {
            const [u, v2, a, b] = crossing;
            markPair(u, v2, "swapped");
            markPair(a, b, "swapped");
            yield* emit(`Edge ${u}-${v2} crosses edge ${a}-${b}; reject this order.`, 3, {
                crossing: `${u}${v2}/${a}${b}`,
            });
            // Undo the placement before returning to the caller.
            setN(v, "unvisited");
            placed.delete(v);
            position.delete(v);
            order.length = depth;
            clearEdges();
            return false;
        }

        yield* emit("No crossing among the placed edges.", 3);

        if (depth + 1 === vertices.length) {
            found = true;
            finalOrder = order.join("");
            for (const x of placed) setN(x, "sorted");
            yield* emit(`Crossing-free spine order found: ${finalOrder}.`, 4, {
                outerplanar: true,
            });
            return true;
        }

        for (const w of vertices) {
            if (!placed.has(w)) {
                if (yield* place(w, depth + 1)) return true;
            }
        }

        setN(v, "unvisited");
        placed.delete(v);
        position.delete(v);
        order.length = depth;
        clearEdges();
        return false;
    }

    if (vertices.length === 0) {
        found = true;
    } else {
        for (const v of vertices) {
            if (yield* place(v, 0)) break;
            if (budget <= 0) break;
        }
    }

    for (const v of vertices) {
        if (byId.get(`node-${v}`)?.state !== "sorted") setN(v, "unvisited");
    }
    yield snap(
        found
            ? `Outerplanar: the one-page embedding is ${finalOrder}.`
            : "No crossing-free spine order exists within the search budget.",
        5,
        { outerplanar: found ? true : budget <= 0 ? "undecided" : false, exhausted: budget <= 0 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An outerplanar drawing puts every vertex on the outside face. Cut the outer face open and lay the vertices on a line: the edges can then be drawn above the line without crossings. So recognizing outerplanar graphs reduces to finding a vertex order in which no two edges interleave.",
        invariants: [
            "Every vertex appears in the order at most once.",
            "All edges drawn so far have both endpoints among the placed vertices.",
            "A prefix is kept only if no two of its edges cross.",
        ],
        correctness:
            "If a complete order has no crossing pair, drawing each edge as a semicircle above the spine gives a one-page embedding, which is an outerplanar drawing. Conversely, any outerplanar drawing can be cut open at the outer face and its vertices projected onto a line, producing a crossing-free order. The backtracking search enumerates every order, so it finds one exactly when the graph is outerplanar.",
        complexityRationale:
            "There are V! vertex orders. For each placement the search compares the new edges with the edges already placed, which is O(E) work, giving O(V! * E) time. The order, position map, and adjacency use O(V + E) space.",
        uses: [
            "Recognizing graphs that fit on a single page or a single outer track",
            "Testing whether a network can be drawn on the boundary of a disk",
            "A subroutine in planarity and graph drawing pipelines",
        ],
        references: [
            "Bernhart and Kainen, On the book thickness of a graph, Journal of Combinatorial Theory B, 1979",
            "Sysło, Outerplanar graphs: a survey, Discrete Mathematics, 1979",
        ],
        workedExample:
            "For the fan on A-B-C-D-E with chords A-C and A-D, the order A, C, B, D, E draws every edge without interleaving: A-C and B-C are adjacent, A-D nests around B-C, and A-E nests around everything. K2,3 has no such order because every placement forces two edges to interleave.",
    },
    id: "outerplanar-recognition",
    name: "Outerplanar Recognition",
    category: "graph",
    complexity: { time: "O(V! * E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D", "E"],
            B: ["A", "C"],
            C: ["B", "D", "A"],
            D: ["C", "E", "A"],
            E: ["D", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an empty vertex order",
        "place the next vertex at the end of the order",
        "test every edge from the new vertex to an earlier vertex",
        "reject the order if a new edge crosses an existing edge",
        "a complete order with no crossing proves outerplanarity",
        "done: report the embedding order or that none exists",
    ],
};

export default module;
