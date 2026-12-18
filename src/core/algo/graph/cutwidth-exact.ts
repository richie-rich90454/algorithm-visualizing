/**
 * cutwidth-exact.ts - Exact Cutwidth by Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linear layout places the vertices in a line. For every prefix of that
 * line, count the edges with exactly one endpoint inside the prefix. The
 * cutwidth of the layout is the largest such count, and the cutwidth of the
 * graph is the minimum over all layouts. This module computes it exactly for
 * small graphs with a subset dynamic program: dp[S] is the best achievable
 * maximum prefix cut among all orderings of the vertex set S.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * n) subset states, each trying n last vertices
 *   Space: O(2^n) for the dp table and the recorded choices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already in the prefix set are ORANGE (visited).
 *   - The vertex chosen as the last one of the prefix is YELLOW (comparing).
 *   - The final optimal ordering is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Task = { adjacency?: Record<string, string[]> };

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["B", "C", "E"],
    E: ["D", "F", "G"],
    F: ["E"],
    G: ["E"],
};

interface Normalized {
    vertices: string[];
    adjacency: Record<string, string[]>;
    pairs: Array<[string, string]>;
}

/** Read an undirected graph, dropping self-loops and duplicate edges. */
function normalize(raw: unknown): Normalized {
    const source =
        raw && typeof raw === "object" ? (raw as Record<string, string[]>) : DEFAULT_ADJACENCY;
    const neighbors = new Map<string, Set<string>>();
    for (const [a, list] of Object.entries(source)) {
        if (!neighbors.has(a)) neighbors.set(a, new Set());
        for (const rawNeighbor of list ?? []) {
            const b = String(rawNeighbor);
            if (a === b) continue;
            if (!neighbors.has(b)) neighbors.set(b, new Set());
            neighbors.get(a)?.add(b);
            neighbors.get(b)?.add(a);
        }
    }
    const vertices = [...neighbors.keys()].sort();
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = [...(neighbors.get(vertex) ?? [])].sort();
    }
    const pairs: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const b of adjacency[a] ?? []) {
            if (a < b) pairs.push([a, b]);
        }
    }
    return { vertices, adjacency, pairs };
}

/** Number of set bits in a 32-bit mask. */
function popcount(mask: number): number {
    let value = mask;
    let count = 0;
    while (value !== 0) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const { vertices, adjacency, pairs } = normalize(task.adjacency);
    const n = vertices.length;
    const indexOf = new Map(vertices.map((vertex, index) => [vertex, index]));
    const nodes = makeGraphNodes(vertices);

    const displayAdjacency: Record<string, string[]> = {};
    for (const vertex of vertices) displayAdjacency[vertex] = [];
    for (const [a, b] of pairs) displayAdjacency[a]?.push(b);
    const edges: VisualEdge[] = makeGraphEdges(displayAdjacency);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | string[]>,
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = states.get(node.id) ?? "unvisited";
        }
        for (const edge of edges) edge.state = "idle";
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield snapshot(
        new Map(),
        `Exact cutwidth on ${n} vertices via subset dynamic programming.`,
        0,
        {
            vertexCount: n,
            edgeCount: pairs.length,
        },
    );
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "The empty graph has cutwidth 0.",
            codeLineNumber: 5,
            layout: "graph",
            meta: { cutwidth: 0, order: [], maxCrossing: 0 },
        };
        return;
    }

    const MAX_VERTICES = 16;
    if (n > MAX_VERTICES) {
        yield snapshot(
            new Map(),
            `Input has ${n} vertices; the exact 2^n subset dynamic program is capped at ${MAX_VERTICES}, so the cutwidth is undecided.`,
            5,
            { cutwidth: "undecided", order: [], capped: true },
        );
        return;
    }

    const neighborMask = new Array<number>(n).fill(0);
    for (const [a, b] of pairs) {
        const ia = indexOf.get(a) ?? 0;
        const ib = indexOf.get(b) ?? 0;
        neighborMask[ia] = (neighborMask[ia] ?? 0) | (1 << ib);
        neighborMask[ib] = (neighborMask[ib] ?? 0) | (1 << ia);
    }

    const size = 1 << n;
    const crossing = new Array<number>(size).fill(0);
    for (let mask = 1; mask < size; mask += 1) {
        const bit = mask & -mask;
        const vertex = 31 - Math.clz32(bit);
        const previous = mask ^ bit;
        const incident = neighborMask[vertex] ?? 0;
        const inside = popcount(incident & previous);
        crossing[mask] = (crossing[previous] ?? 0) + popcount(incident) - 2 * inside;
    }

    yield snapshot(new Map(), "Prefix cut counts are ready for every subset.", 1, {
        subsets: size,
        fullCut: crossing[size - 1],
    });
    step += 1;

    yield snapshot(
        new Map(),
        "dp[S] will hold the smallest possible worst prefix cut over orderings of S.",
        2,
        { states: size },
    );
    step += 1;

    const dp = new Array<number>(size).fill(Number.POSITIVE_INFINITY);
    const choice = new Array<number>(size).fill(-1);
    dp[0] = 0;

    for (let mask = 1; mask < size; mask += 1) {
        let best = Number.POSITIVE_INFINITY;
        let bestVertex = -1;
        for (let vertex = 0; vertex < n; vertex += 1) {
            const bit = 1 << vertex;
            if ((mask & bit) === 0) continue;
            const candidate = Math.max(
                dp[mask ^ bit] ?? Number.POSITIVE_INFINITY,
                crossing[mask] ?? 0,
            );
            if (candidate < best) {
                best = candidate;
                bestVertex = vertex;
            }
        }
        dp[mask] = best;
        choice[mask] = bestVertex;

        const states = new Map<string, EntityState>();
        for (let vertex = 0; vertex < n; vertex += 1) {
            if ((mask & (1 << vertex)) !== 0) {
                states.set(
                    `node-${vertices[vertex] ?? ""}`,
                    vertex === bestVertex ? "comparing" : "visited",
                );
            }
        }
        yield snapshot(
            states,
            `Prefix {${maskList(mask, vertices)}}: crossing = ${crossing[mask] ?? 0}, best worst case = ${best}.`,
            3,
            {
                prefix: maskList(mask, vertices),
                crossing: crossing[mask] ?? 0,
                best,
            },
        );
        step += 1;
    }

    const order: string[] = [];
    let mask = size - 1;
    while (mask !== 0) {
        const vertex = choice[mask] ?? 0;
        order.unshift(vertices[vertex] ?? "");
        const states = new Map<string, EntityState>();
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                states.set(`node-${vertices[i] ?? ""}`, i === vertex ? "comparing" : "visited");
            }
        }
        yield snapshot(
            states,
            `Rebuild: ${vertices[vertex] ?? ""} was the last vertex of this prefix.`,
            4,
            { appended: vertices[vertex] ?? "", remaining: popcount(mask) - 1 },
        );
        step += 1;
        mask ^= 1 << vertex;
    }

    const finalStates = new Map<string, EntityState>();
    for (const vertex of vertices) finalStates.set(`node-${vertex}`, "sorted");
    yield snapshot(
        finalStates,
        `Optimal ordering ${order.join(" - ")} has cutwidth ${dp[size - 1] ?? 0}.`,
        5,
        {
            cutwidth: dp[size - 1] ?? 0,
            order,
            maxCrossing: dp[size - 1] ?? 0,
        },
    );

    // Keep the adjacency referenced so the normalized graph stays in the frame data.
    void adjacency;
}

/** Render a subset mask as a sorted list of vertex labels. */
function maskList(mask: number, vertices: string[]): string[] {
    const result: string[] = [];
    for (let index = 0; index < vertices.length; index += 1) {
        if ((mask & (1 << index)) !== 0) result.push(vertices[index] ?? "");
    }
    return result;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sweep a vertical line across a fixed left-to-right ordering of the vertices. At any moment the line crosses some edges, and the cutwidth of that ordering is the largest number it ever crosses. The graph's cutwidth is the smallest such maximum over every ordering, and a subset dynamic program finds it by remembering the best worst case for each prefix set.",
        invariants: [
            "crossing(S) depends only on the set S, not on the order used to reach it.",
            "dp[S] is the minimum over orderings of S of the maximum crossing of their prefixes.",
            "Adding a vertex v to a prefix changes the crossing count by deg(v) minus twice the number of neighbors already inside.",
        ],
        correctness:
            "Every ordering of S ends in some vertex v, so its prefix before v is an ordering of S minus v. The worst cut of the full ordering is the larger of the worst cut before v and crossing(S). Minimizing over v therefore considers every ordering exactly once, and induction on the subset size gives the exact optimum.",
        complexityRationale:
            "There are 2^n subsets, and each transition tries at most n last vertices, so the running time is O(2^n n). The crossing table, dp table, and choice table each hold 2^n entries, giving O(2^n) space.",
        uses: [
            "VLSI and circuit layout where wire density across a column matters",
            "Graph drawing and data placement that minimize communication across cuts",
            "Parameterized algorithms that exploit small cutwidth",
        ],
        references: [
            "Diaz, Petit, and Serna, A survey of graph layout problems, ACM Computing Surveys, 2002",
            "Bodlaender, The complexity of finding uniform emulations on fixed graphs, 1993",
        ],
        workedExample:
            "On a triangle A-B-C the ordering A, B, C has prefix cuts 2, 2, 0, so its cutwidth is 2. Any ordering of a triangle behaves the same way, so the exact cutwidth is 2.",
    },
    id: "cutwidth-exact",
    name: "Cutwidth (Exact)",
    category: "graph",
    complexity: { time: "O(2^n * n)", space: "O(2^n)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "fix an ordering of the vertices and read the undirected edges",
        "for every prefix set S count the edges with exactly one endpoint in S",
        "let dp[S] be the smallest possible maximum prefix cut over all orderings of S",
        "try each vertex v as the last of S: dp[S] = min over v of max(dp[S minus v], crossing(S))",
        "rebuild an ordering by following the recorded last vertex for each set",
        "done: report the ordering and its maximum prefix cut as the cutwidth",
    ],
};

export default module;
