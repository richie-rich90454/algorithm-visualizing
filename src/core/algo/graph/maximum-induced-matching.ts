/**
 * maximum-induced-matching.ts - Maximum Induced Matching by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An induced matching is a set of edges that are pairwise vertex-disjoint and
 * have no extra edge between any two matched edges. Equivalently, the matched
 * edges are exactly the edges induced by their endpoints. Finding a largest
 * one is NP-hard, so this module runs an exact branch and bound: take the
 * first free vertex, either leave it unmatched or match it to a free neighbor,
 * and block both closed neighborhoods before recursing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) worst case with pruning
 *   Space: O(V + E) plus recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges in the current induced matching are CYAN (path).
 *   - The candidate edge is YELLOW (active endpoints, comparing).
 *   - Blocked neighbors are ORANGE (visited).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Task = { adjacency?: Record<string, string[]> };

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

/** Read an undirected simple graph. */
const MAX_VERTICES = 14;

function normalize(raw: unknown): {
    all: number;
    vertices: string[];
    adjacency: Record<string, string[]>;
} {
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
    const capped = vertices.slice(0, MAX_VERTICES);
    const allowed = new Set(capped);
    const adjacency: Record<string, string[]> = {};
    for (const vertex of capped) {
        adjacency[vertex] = [...(neighbors.get(vertex) ?? [])].filter((v) => allowed.has(v)).sort();
    }
    return { all: vertices.length, vertices: capped, adjacency };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const { all, vertices, adjacency } = normalize(task.adjacency);
    const nodes = makeGraphNodes(vertices);

    const displayAdjacency: Record<string, string[]> = {};
    for (const vertex of vertices) displayAdjacency[vertex] = [];
    const seen = new Set<string>();
    for (const a of vertices) {
        for (const b of adjacency[a] ?? []) {
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            displayAdjacency[a]?.push(b);
        }
    }
    const edges: VisualEdge[] = makeGraphEdges(displayAdjacency);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    let best: Array<[string, string]> = [];
    const current: Array<[string, string]> = [];

    const snapshot = (
        remaining: string[],
        candidate: [string, string] | null,
        blocked: Set<string>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const currentSet = new Set(current.flat());
        const candidateSet = new Set(candidate ?? []);
        const remainingSet = new Set(remaining);
        for (const node of nodes) {
            const label = node.id.slice("node-".length);
            if (candidateSet.has(label)) node.state = "comparing";
            else if (currentSet.has(label)) node.state = "path";
            else if (blocked.has(label)) node.state = "visited";
            else if (remainingSet.has(label)) node.state = "unvisited";
            else node.state = "idle";
        }
        const currentKeys = new Set(current.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)));
        const candidateKey = candidate
            ? candidate[0] < candidate[1]
                ? `${candidate[0]}|${candidate[1]}`
                : `${candidate[1]}|${candidate[0]}`
            : "";
        for (const edge of edges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            edge.state = key === candidateKey ? "active" : currentKeys.has(key) ? "path" : "idle";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                currentSize: current.length,
                bestSize: best.length,
                remaining: remaining.length,
                ...extra,
            },
        };
    };

    yield snapshot(vertices, null, new Set(), "Maximum induced matching by branch and bound.", 0);
    step += 1;

    if (all > vertices.length) {
        yield snapshot(
            vertices,
            null,
            new Set(),
            `Input has ${all} vertices; the exact search is capped at ${MAX_VERTICES}, so the maximum induced matching is undecided.`,
            7,
            { size: "undecided", capped: true },
        );
        return;
    }

    yield snapshot(vertices, null, new Set(), "Best matching starts empty.", 1, {
        best: [],
    });
    step += 1;

    function* search(remaining: string[]): Generator<VisualFrame, void, unknown> {
        if (current.length + Math.floor(remaining.length / 2) <= best.length) {
            yield snapshot(
                remaining,
                null,
                new Set(),
                `Prune: ${current.length} matched plus at most ${Math.floor(remaining.length / 2)} more cannot beat ${best.length}.`,
                6,
            );
            step += 1;
            return;
        }

        if (remaining.length === 0) {
            if (current.length > best.length) {
                best = current.map(([a, b]) => [a, b] as [string, string]);
                yield snapshot(
                    remaining,
                    null,
                    new Set(),
                    `New best induced matching of size ${best.length}.`,
                    1,
                    {
                        best: best.map(([a, b]) => `${a}-${b}`),
                    },
                );
                step += 1;
            }
            return;
        }

        const vertex = remaining[0] ?? "";
        yield snapshot(remaining, null, new Set(), `Pick free vertex ${vertex}.`, 2, { vertex });
        step += 1;

        // Option 1: leave this vertex unmatched.
        yield* search(remaining.slice(1));

        // Option 2: match it with every free neighbor.
        const freeNeighbors = (adjacency[vertex] ?? []).filter((neighbor) =>
            remaining.includes(neighbor),
        );
        for (const neighbor of freeNeighbors) {
            const blocked = new Set<string>([
                vertex,
                neighbor,
                ...(adjacency[vertex] ?? []),
                ...(adjacency[neighbor] ?? []),
            ]);
            const next = remaining.filter((candidate) => !blocked.has(candidate));
            current.push([vertex, neighbor]);
            yield snapshot(
                remaining,
                [vertex, neighbor],
                blocked,
                `Try edge ${vertex}-${neighbor}.`,
                3,
                { edge: `${vertex}-${neighbor}` },
            );
            step += 1;

            yield snapshot(
                next,
                [vertex, neighbor],
                blocked,
                `Block the closed neighborhoods of ${vertex} and ${neighbor}.`,
                4,
                { blocked: blocked.size },
            );
            step += 1;

            if (current.length > best.length) {
                best = current.map(([a, b]) => [a, b] as [string, string]);
                yield snapshot(
                    next,
                    [vertex, neighbor],
                    blocked,
                    `New best induced matching of size ${best.length}.`,
                    1,
                    { best: best.map(([a, b]) => `${a}-${b}`) },
                );
                step += 1;
            }

            yield snapshot(next, null, blocked, `Recurse with ${next.length} free vertex(es).`, 5, {
                free: next.length,
            });
            step += 1;

            yield* search(next);
            current.pop();
        }
    }

    yield* search(vertices);

    const finalStates = new Map<string, EntityState>();
    for (const endpoint of best.flat()) finalStates.set(`node-${endpoint}`, "sorted");
    for (const node of nodes) node.state = finalStates.get(node.id) ?? "unvisited";
    for (const edge of edges) edge.state = "idle";
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Done: maximum induced matching [${best.map(([a, b]) => `${a}-${b}`).join(", ")}] has size ${best.length}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            matching: best.map(([a, b]) => `${a}-${b}`),
            size: best.length,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Induced matching is stricter than ordinary matching: matched edges may not be connected to each other at all. Once an edge is chosen, both endpoints and all their neighbors are unavailable. Branching on the first free vertex explores every choice exactly once.",
        invariants: [
            "No edge of the current matching touches a blocked vertex.",
            "The current set is always an induced matching.",
            "The bound current plus half the free vertices is an upper bound on any extension.",
        ],
        correctness:
            "Every induced matching either leaves the first free vertex unmatched or uses exactly one edge incident to it. The two branches cover both cases, and blocking the closed neighborhoods enforces the induced condition for all later choices. Induction on the number of free vertices shows the search finds a maximum.",
        complexityRationale:
            "Each vertex is either skipped or paired with a neighbor whose neighborhood is removed, so the recursion has at most 2^n leaves in the worst case. Storing the adjacency and the current matching uses O(V + E) space.",
        uses: [
            "Strong matching in wireless and network interference models",
            "Structural graph theory and parameterized complexity",
            "Finding sparse independent edge sets in cheminformatics",
        ],
        references: [
            "Stockmeyer and Vazirani, NP-completeness of some generalizations of the maximum matching problem, 1982",
            "Golumbic and Lewenstein, New results on induced matchings, 2000",
        ],
        workedExample:
            "On a path A-B-C-D, edges A-B and C-D are induced because no edge joins them, so the size is 2. Matching B-C alone leaves both endpoints adjacent to the rest and gives a smaller answer.",
    },
    id: "maximum-induced-matching",
    name: "Maximum Induced Matching",
    category: "graph",
    complexity: { time: "O(2^n) worst case", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "build the undirected adjacency",
        "keep the best induced matching found so far",
        "pick the first vertex that is still free",
        "try every edge from it to a free neighbor",
        "block the closed neighborhoods of both endpoints",
        "recurse on the remaining free vertices",
        "prune when the current size plus free vertices cannot beat the best",
        "done: return the largest induced matching",
    ],
};

export default module;
