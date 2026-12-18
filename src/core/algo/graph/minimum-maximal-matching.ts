/**
 * minimum-maximal-matching.ts – Minimum Maximal Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A maximal matching cannot be enlarged by adding another edge, because every
 * remaining edge touches a matched vertex. The smallest such matching is the
 * edge domination number, and finding it is NP-hard, so this module searches
 * exactly for small graphs.
 *
 * The search picks an undominated edge. Either it joins the matching, or it is
 * excluded and must later be dominated by an edge at one of its endpoints.
 * Branches that cannot beat the best answer are pruned.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * (V + E)) worst case over include/exclude decisions
 *   Space: O(V + E) for the graph, matching, and excluded set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matching edges are green and their endpoints are highlighted.
 *   - The edge under consideration is yellow; excluded edges fade to gray.
 *   - The final frame shows the smallest maximal matching found.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const graph: Adjacency = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E"],
        E: ["D", "A"],
    };
    const { vertices, adjacency } = normalizeGraph(graph);
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    // shortcut: the include/exclude search is exponential, so only the first 14 edges are
    // searched; lift this when the engine can stream unbounded frames.
    const allEdgePairs = undirectedEdges(vertices, adjacency);
    const edgePairs = allEdgePairs.slice(0, 14);
    const edges: VisualEdge[] = edgePairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const matching: number[] = [];
    const excluded = new Set<number>();
    let best = Number.POSITIVE_INFINITY;
    let bestMatching: number[] = [];
    let step = 0;

    const sharesEndpoint = (a: number, b: number): boolean => {
        const [u1, v1] = edgePairs[a] as [string, string];
        const [u2, v2] = edgePairs[b] as [string, string];
        return u1 === u2 || u1 === v2 || v1 === u2 || v1 === v2;
    };

    const edgeLabel = (index: number): string => {
        const [u, v] = edgePairs[index] as [string, string];
        return `${u}-${v}`;
    };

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

    const paint = (current: number, currentMatching: number[]): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        for (const index of currentMatching) {
            const [u, v] = edgePairs[index] as [string, string];
            const edge = edges.find((e) => e.id === `edge-${u}-${v}`);
            if (edge) edge.state = "sorted";
            for (const label of [u, v]) {
                const node = nodes.find((n) => n.id === `node-${label}`);
                if (node) node.state = "path";
            }
        }
        if (current >= 0) {
            const [u, v] = edgePairs[current] as [string, string];
            const edge = edges.find((e) => e.id === `edge-${u}-${v}`);
            if (edge) edge.state = "comparing";
            for (const label of [u, v]) {
                const node = nodes.find((n) => n.id === `node-${label}`);
                if (node) node.state = "comparing";
            }
        }
        for (const index of excluded) {
            const [u, v] = edgePairs[index] as [string, string];
            const edge = edges.find((e) => e.id === `edge-${u}-${v}`);
            if (edge && edge.state === "idle") edge.state = "unvisited";
        }
    };

    yield snap("Find the smallest maximal matching: every edge must touch a matched vertex.", 0, {
        bestSize: Number.isFinite(best) ? best : -1,
    });
    step += 1;
    if (allEdgePairs.length > edgePairs.length) {
        yield snap(
            `Input has ${allEdgePairs.length} edge(s); the exact search is capped at ${edgePairs.length}, so the minimum maximal matching size is undecided.`,
            5,
            { bestSize: "undecided", capped: true },
        );
        return;
    }

    function* search(): Generator<VisualFrame, void, unknown> {
        if (matching.length >= best) return;

        let chosen = -1;
        for (let index = 0; index < edgePairs.length; index += 1) {
            if (excluded.has(index)) continue;
            if (matching.some((other) => sharesEndpoint(index, other))) continue;
            chosen = index;
            break;
        }

        if (chosen < 0) {
            const allDominated = edgePairs.every((_edge, index) =>
                matching.some((other) => sharesEndpoint(index, other)),
            );
            paint(-1, matching);
            if (allDominated && matching.length < best) {
                best = matching.length;
                bestMatching = [...matching];
                yield snap(
                    `Maximal matching of size ${best}: [${matching.map(edgeLabel).join(", ")}].`,
                    2,
                    {
                        matching: matching.map(edgeLabel),
                        bestSize: best,
                        bestMatching: bestMatching.map(edgeLabel),
                    },
                );
            } else {
                yield snap(
                    "No undominated edge remains unexcluded, but some edge is uncovered.",
                    2,
                    {
                        matching: matching.map(edgeLabel),
                        bestSize: Number.isFinite(best) ? best : -1,
                    },
                );
            }
            step += 1;
            return;
        }

        paint(chosen, matching);
        yield snap(`Consider undominated edge ${edgeLabel(chosen)}.`, 1, {
            edge: edgeLabel(chosen),
            matching: matching.map(edgeLabel),
            bestSize: Number.isFinite(best) ? best : -1,
        });
        step += 1;

        matching.push(chosen);
        paint(-1, matching);
        yield snap(`Include ${edgeLabel(chosen)} in the matching.`, 3, {
            matching: matching.map(edgeLabel),
            bestSize: Number.isFinite(best) ? best : -1,
        });
        step += 1;
        yield* search();
        matching.pop();

        excluded.add(chosen);
        paint(-1, matching);
        yield snap(`Exclude ${edgeLabel(chosen)}; it must be dominated later.`, 4, {
            edge: edgeLabel(chosen),
            matching: matching.map(edgeLabel),
            excluded: [...excluded].map(edgeLabel),
            bestSize: Number.isFinite(best) ? best : -1,
        });
        step += 1;
        yield* search();
        excluded.delete(chosen);
    }

    if (edgePairs.length === 0) {
        yield snap("Empty graph: the empty matching is maximal with size 0.", 5, { bestSize: 0 });
        return;
    }

    yield* search();

    paint(-1, bestMatching);
    yield snap(
        `Done: minimum maximal matching has size ${best}: [${bestMatching.map(edgeLabel).join(", ")}].`,
        5,
        { bestSize: best, bestMatching: bestMatching.map(edgeLabel) },
    );
}

const module: AlgorithmModule = {
    id: "minimum-maximal-matching",
    name: "Minimum Maximal Matching",
    category: "graph",
    complexity: { time: "O(2^E * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["C", "E"],
            E: ["D", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best <- infinity; M <- empty; excluded <- empty",
        "e <- first edge that is undominated and not excluded",
        "if no such e: if every edge is dominated, best <- min(best, |M|); return",
        "include branch: add e to M; recurse; remove e",
        "exclude branch: mark e excluded; recurse; unmark",
        "done: report the minimum maximal matching",
    ],
    education: {
        intuition:
            "A maximal matching is a set of disjoint edges that already touches every edge of the graph. Among all maximal matchings we want the one with the fewest edges, which is the same as covering all edges with as few disjoint edges as possible.",
        invariants: [
            "M is always a matching: no two chosen edges share an endpoint.",
            "An edge is either in M, dominated by M, or currently excluded from M.",
            "The best size only decreases when a complete valid maximal matching is found.",
        ],
        correctness:
            "For the first undominated edge e, every maximal matching either contains e or does not. The two branches cover both cases: including e is always legal because e is undominated, and excluding e leaves it to be dominated later by an edge at one of its endpoints. When no unexcluded undominated edge remains, the branch is accepted only if every edge is dominated, which is exactly maximality. Thus all maximal matchings are enumerated and the minimum is exact.",
        complexityRationale:
            "Each edge is decided at most once along a branch, so there are at most 2^E leaves. Each step scans E edges and checks endpoints against the current matching, giving O(2^E * (V + E)) time. The matching, excluded set, and graph take O(V + E) space.",
        uses: [
            "Edge domination in network design",
            "Approximation baselines for matching problems",
            "Teaching branch-and-bound on an NP-hard matching variant",
        ],
        references: [
            "Yannakakis and Gavril, Edge dominating sets in graphs, SIAM Journal on Applied Mathematics, 1980",
            "Horton and Kilakos, Minimum edge dominating sets, SIAM Journal on Discrete Mathematics, 1993",
        ],
        workedExample:
            "On a 5-cycle, the two-edge matching {1-2, 3-4} is maximal because vertex 5 only touches 5-1 and 5-4, both dominated. One edge cannot be maximal on a 5-cycle, so the minimum maximal matching has size 2.",
    },
};

export default module;
