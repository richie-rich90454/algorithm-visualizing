/**
 * edge-clique-cover.ts - Minimum Edge Clique Cover
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An edge clique cover is a family of cliques such that every edge of the
 * graph lies inside at least one clique of the family. The cover number is the
 * smallest size of such a family, and it equals the minimum number of cliques
 * needed to cover all edges.
 *
 * The search has two stages. Bron-Kerbosch with a pivot enumerates the maximal
 * cliques, since every clique sits inside a maximal one and replacing a clique
 * by a maximal superclique never loses covered edges. Then an exact set-cover
 * branch and bound picks an uncovered edge with the fewest covering cliques,
 * tries each clique containing it, and prunes a branch as soon as it cannot
 * beat the best cover found so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^(V/3)) maximal cliques, then exponential set cover in the worst case
 *   Space: O(2^V) for the clique list and recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A discovered maximal clique is GREEN (sorted) for its vertices.
 *   - Edges already covered by the chosen cliques are ORANGE (path).
 *   - The edge being branched on is YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
];

function readEdges(raw: unknown): Array<[string, string]> {
    const task = (raw as { edges?: unknown } | null) ?? {};
    if (!Array.isArray(task.edges)) return DEFAULT_EDGES;
    const edges: Array<[string, string]> = [];
    for (const item of task.edges) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            edges.push([item[0], item[1]]);
        }
    }
    return edges.length > 0 ? edges : DEFAULT_EDGES;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const pairs = readEdges(input);
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adjacency: Array<Set<number>> = labels.map(() => new Set<number>());
    const adjacencyList: Record<string, string[]> = {};
    for (const label of labels) adjacencyList[label] = [];
    const edgeKey = (a: number, b: number): string => {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        return `${labels[lo]}|${labels[hi]}`;
    };
    const universe = new Set<string>();
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        if (i === j) continue;
        adjacency[i]?.add(j);
        adjacency[j]?.add(i);
        universe.add(edgeKey(i, j));
        adjacencyList[a]?.push(b);
        adjacencyList[b]?.push(a);
    }
    for (const label of labels) adjacencyList[label] = [...new Set(adjacencyList[label])].sort();

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacencyList);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    let frameBudget = 600;
    const snapshot = (
        nodeStates: Map<string, EntityState>,
        edgeStates: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[] | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeStates.get(node.id.replace("node-", "")) ?? "unvisited",
        })),
        edges: edges.map((edge) => ({ ...edge, state: edgeStates.get(edge.id) ?? "idle" })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            labels: [...labels],
            ...extra,
        },
    });

    // Stage 1: enumerate maximal cliques with Bron-Kerbosch and a pivot.
    const maximal: number[][] = [];
    const bronKerbosch = (
        current: number[],
        candidates: Set<number>,
        excluded: Set<number>,
    ): void => {
        if (candidates.size === 0 && excluded.size === 0) {
            if (current.length >= 2) maximal.push([...current].sort((a, b) => a - b));
            return;
        }
        const union = [...candidates, ...excluded];
        let pivot = union[0] ?? 0;
        let bestCount = -1;
        for (const u of union) {
            let count = 0;
            for (const w of candidates) if (adjacency[u]?.has(w)) count += 1;
            if (count > bestCount) {
                bestCount = count;
                pivot = u;
            }
        }
        const options = [...candidates]
            .filter((v) => !adjacency[pivot]?.has(v))
            .sort((a, b) => a - b);
        for (const v of options) {
            const nextCandidates = new Set([...candidates].filter((w) => adjacency[v]?.has(w)));
            const nextExcluded = new Set([...excluded].filter((w) => adjacency[v]?.has(w)));
            bronKerbosch([...current, v], nextCandidates, nextExcluded);
            candidates.delete(v);
            excluded.add(v);
        }
    };
    const MAX_VERTICES = 18;
    if (n > MAX_VERTICES) {
        yield snapshot(
            new Map(),
            new Map(),
            `Input has ${n} vertices; the exact clique-cover search is capped at ${MAX_VERTICES}.`,
            0,
            { capped: true },
        );
        return;
    }

    bronKerbosch([], new Set(labels.map((_, i) => i)), new Set());

    const cliques: Array<{ vertices: number[]; edges: string[] }> = maximal.map((vertices) => {
        const covered: string[] = [];
        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = i + 1; j < vertices.length; j += 1) {
                covered.push(edgeKey(vertices[i] ?? 0, vertices[j] ?? 0));
            }
        }
        return { vertices, edges: covered };
    });
    for (const clique of cliques) {
        for (const key of clique.edges) universe.add(key);
    }

    const setup = snapshot(
        new Map(),
        new Map(),
        "Edge clique cover: every edge must lie inside one chosen clique.",
        0,
    );
    yield setup;
    step += 1;

    for (const clique of cliques) {
        const states = new Map<string, EntityState>();
        for (const v of clique.vertices) states.set(labels[v] ?? "", "sorted");
        const edgeStates = new Map<string, EntityState>();
        for (const key of clique.edges) {
            const [a, b] = key.split("|");
            edgeStates.set(`edge-${a}-${b}`, "active");
        }
        if (frameBudget > 0) {
            frameBudget -= 1;
            const frame = snapshot(
                states,
                edgeStates,
                `Maximal clique {${clique.vertices.map((v) => labels[v]).join(", ")}} covers ${clique.edges.length} edge(s).`,
                0,
                {
                    clique: clique.vertices.map((v) => labels[v]).join(","),
                    cliqueCount: cliques.length,
                },
            );
            yield frame;
            step += 1;
        }
    }
    if (cliques.length === 0) {
        const frame = snapshot(
            new Map(),
            new Map(),
            "No clique has more than one vertex, so no edge can be covered.",
            0,
        );
        yield frame;
        step += 1;
    }

    const allEdges = [...universe].sort();
    const covering = new Map<string, number[]>();
    for (const key of allEdges) covering.set(key, []);
    cliques.forEach((clique, c) => {
        for (const key of clique.edges) covering.get(key)?.push(c);
    });
    const coverageFrame = snapshot(
        new Map(),
        new Map(
            allEdges.map((key) => {
                const [a, b] = key.split("|");
                return [`edge-${a}-${b}`, "idle"] as [string, EntityState];
            }),
        ),
        `${allEdges.length} edge(s) must be covered using ${cliques.length} maximal clique(s).`,
        1,
        { edgeCount: allEdges.length },
    );
    yield coverageFrame;
    step += 1;

    let best = Number.POSITIVE_INFINITY;
    let bestCover: number[] = [];
    const initialUncovered = new Set(allEdges);
    const initialFrame = snapshot(new Map(), new Map(), `Uncovered edges: ${allEdges.length}.`, 2, {
        uncovered: allEdges.length,
    });
    yield initialFrame;
    step += 1;

    const search = function* (
        chosen: number[],
        uncovered: Set<string>,
    ): Generator<VisualFrame, void, unknown> {
        if (uncovered.size === 0) {
            if (chosen.length < best) {
                best = chosen.length;
                bestCover = [...chosen];
                if (frameBudget > 0) {
                    frameBudget -= 1;
                    const states = new Map<string, EntityState>();
                    for (const c of chosen)
                        for (const v of cliques[c]?.vertices ?? [])
                            states.set(labels[v] ?? "", "sorted");
                    yield snapshot(
                        states,
                        new Map(),
                        `All edges covered with ${chosen.length} clique(s): new best.`,
                        3,
                        {
                            coverSize: chosen.length,
                            bestCover: chosen.map((c) =>
                                (cliques[c]?.vertices ?? []).map((v) => labels[v]).join(","),
                            ),
                        },
                    );
                    step += 1;
                }
            }
            return;
        }
        if (chosen.length + 1 >= best) {
            if (frameBudget > 0) {
                frameBudget -= 1;
                yield snapshot(
                    new Map(),
                    new Map(),
                    `Prune: ${chosen.length + 1} clique(s) cannot beat the best of ${best}.`,
                    6,
                    {
                        coverSize: chosen.length,
                        bestSize: best,
                        pruned: true,
                    },
                );
                step += 1;
            }
            return;
        }
        if (frameBudget > 0) {
            frameBudget -= 1;
            yield snapshot(
                new Map(),
                new Map(),
                `Bound check: ${chosen.length + 1} clique(s) may still beat ${Number.isFinite(best) ? best : "infinity"}.`,
                6,
                {
                    coverSize: chosen.length,
                    bestSize: Number.isFinite(best) ? best : -1,
                    pruned: false,
                },
            );
            step += 1;
        }
        let target = "";
        let options = Number.POSITIVE_INFINITY;
        for (const key of uncovered) {
            const count = covering.get(key)?.length ?? 0;
            if (count < options) {
                options = count;
                target = key;
            }
        }
        const [ta, tb] = target.split("|");
        const targetStates = new Map<string, EntityState>([
            [ta ?? "", "comparing"],
            [tb ?? "", "comparing"],
        ]);
        if (frameBudget > 0) {
            frameBudget -= 1;
            yield snapshot(
                targetStates,
                new Map([[`edge-${ta}-${tb}`, "comparing"]]),
                `Branch on uncovered edge ${ta}–${tb}, which ${options} clique(s) can cover.`,
                4,
                { uncovered: uncovered.size, edge: target },
            );
            step += 1;
        }
        for (const c of covering.get(target) ?? []) {
            const clique = cliques[c];
            if (!clique) continue;
            if (frameBudget > 0) {
                frameBudget -= 1;
                const states = new Map<string, EntityState>();
                for (const v of clique.vertices) states.set(labels[v] ?? "", "active");
                const edgeStates = new Map<string, EntityState>();
                for (const key of clique.edges) {
                    const [a, b] = key.split("|");
                    edgeStates.set(`edge-${a}-${b}`, uncovered.has(key) ? "path" : "active");
                }
                yield snapshot(
                    states,
                    edgeStates,
                    `Try clique {${clique.vertices.map((v) => labels[v]).join(", ")}}.`,
                    5,
                    {
                        coverSize: chosen.length + 1,
                        trying: clique.vertices.map((v) => labels[v]).join(","),
                    },
                );
                step += 1;
            }
            const next = new Set(uncovered);
            for (const key of clique.edges) next.delete(key);
            yield* search([...chosen, c], next);
        }
    };
    yield* search([], initialUncovered);

    if (best === Number.POSITIVE_INFINITY) {
        const noClique = snapshot(
            new Map(),
            new Map(),
            "No clique covers any edge, so no cover exists.",
            5,
        );
        yield noClique;
        step += 1;
        const noPrune = snapshot(new Map(), new Map(), "Nothing to prune: the search is empty.", 6);
        yield noPrune;
        step += 1;
    }

    const finalStates = new Map<string, EntityState>();
    for (const c of bestCover)
        for (const v of cliques[c]?.vertices ?? []) finalStates.set(labels[v] ?? "", "sorted");
    const finalEdgeStates = new Map<string, EntityState>();
    for (const c of bestCover) {
        for (const key of cliques[c]?.edges ?? []) {
            const [a, b] = key.split("|");
            finalEdgeStates.set(`edge-${a}-${b}`, "path");
        }
    }
    const finalFrame = snapshot(
        finalStates,
        finalEdgeStates,
        `Minimum edge clique cover uses ${bestCover.length} clique(s).`,
        7,
        {
            coverSize: bestCover.length,
            bestCover: bestCover.map((c) =>
                (cliques[c]?.vertices ?? []).map((v) => labels[v]).join(","),
            ),
        },
    );
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "edge-clique-cover",
    name: "Minimum Edge Clique Cover",
    category: "graph",
    complexity: { time: "O(3^(V/3) + exponential set cover)", space: "O(2^V)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate all maximal cliques of the graph",
        "represent each clique by the set of edges it contains",
        "let U be the set of all edges still uncovered",
        "if U is empty, record the current cover if it is the smallest",
        "pick an uncovered edge e with the fewest covering cliques",
        "for each clique C that contains e, add C and recurse",
        "prune a branch when its size reaches the best cover found",
        "return the smallest collection of cliques that covers every edge",
    ],
    education: {
        intuition:
            "Covering edges with cliques is easier than covering them one at a time because a single clique covers every edge among its vertices. Only maximal cliques matter, because any clique can be grown without losing coverage. What remains is a set-cover problem where the elements are edges and the sets are maximal cliques, and a branch on the scarcest uncovered edge keeps the search small.",
        invariants: [
            "Every maximal clique listed is complete and cannot be extended by another vertex.",
            "The chosen cliques always cover exactly the edges removed from the uncovered set.",
            "The best cover is never larger than any completed branch, and pruning only removes branches that cannot improve it.",
        ],
        correctness:
            "Any edge clique cover can be transformed into one made of maximal cliques by replacing each clique with a maximal clique containing it, which never uncovers an edge and never increases the number of sets. The branch and bound therefore searches all relevant covers. At each node it picks an uncovered edge, and any valid completion must include some clique covering that edge, so branching over exactly those cliques is exhaustive. Pruning is safe because adding more cliques only increases the size, and a branch that already matches the best cannot produce a strictly smaller cover.",
        complexityRationale:
            "A graph on V vertices has at most 3^(V/3) maximal cliques by the Moon-Moser bound, and Bron-Kerbosch with a pivot lists them with polynomial overhead per clique. The set-cover phase is exponential in the number of cliques in the worst case, though the scarcest-edge heuristic and the upper bound prune heavily. Storing the cliques and their edge lists needs O(2^V) space in the worst case.",
        uses: [
            "Intersection representations and line-graph reconstruction",
            "Register allocation and compiler interference graph decomposition",
            "Bioinformatics, where edges are co-occurrences covered by dense groups",
        ],
        references: [
            "Moon and Moser, On Cliques in Graphs, 1965",
            "Kellerman, Determination of Keyword Conflict, 1973",
            "Bron and Kerbosch, Algorithm 457: Finding All Cliques of an Undirected Graph, 1973",
        ],
        workedExample:
            "For the graph with edges AB, BC, AC, BD, CD, DE, the maximal cliques are {A, B, C}, {B, C, D}, and {D, E}. The edge DE forces the last clique, and the edges BD and CD together force {B, C, D}; the remaining triangle needs {A, B, C}. Three cliques are necessary and sufficient, so the cover number is 3.",
    },
};

export default module;
