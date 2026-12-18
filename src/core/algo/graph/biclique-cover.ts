/**
 * biclique-cover.ts - Minimum Biclique Cover (Boolean Rank)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A biclique cover writes the edge set of a graph as a union of complete
 * bipartite subgraphs. Its minimum size is the biclique cover number, which
 * for the adjacency matrix equals the Boolean rank: the fewest rank-one
 * Boolean matrices whose OR is the adjacency matrix. This module enumerates
 * every complete bipartite subgraph, keeps only the maximal ones, and solves
 * the resulting set cover exactly by branching on the lowest uncovered edge,
 * with a greedy completion as the upper bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^V + 2^E * B) in the worst case (exact set cover)
 *   Space: O(2^E + B) for the cover table and the biclique list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The lowest uncovered edge being branched on is YELLOW (active).
 *   - Edges of the chosen biclique are ORANGE (highlight).
 *   - Edges already covered are BLUE (visited).
 *   - The final cover turns every edge GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    }
    return adjacency;
}

interface Biclique {
    key: string;
    left: string[];
    right: string[];
    mask: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const hasEdge = (u: string, v: string): boolean => (adjacency[u] ?? []).includes(v);

    const pairs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u < v) pairs.push([u, v]);
        }
    }
    const edgeIndex = new Map(pairs.map(([u, v], index) => [`${u}-${v}`, index]));
    const full = (1 << pairs.length) - 1;

    // shortcut: the split enumeration is 3^V and the cover is 2^E.
    if (labels.length > 12) {
        yield {
            stepNumber: 0,
            entities: labels.map((label) => ({
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state: "unvisited" as const,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label },
            })),
            edges: [],
            description: `Input has ${labels.length} vertices; the exact search is capped at 12, so no biclique cover is computed.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { bicliqueCover: "undecided", capped: true },
        };
        return;
    }

    // Enumerate every complete bipartite subgraph: each vertex is on the left,
    // on the right, or absent.
    const seen = new Map<number, Biclique>();
    const total = 3 ** labels.length;
    for (let code = 0; code < total; code += 1) {
        let value = code;
        const left: string[] = [];
        const right: string[] = [];
        for (const label of labels) {
            const slot = value % 3;
            value = Math.floor(value / 3);
            if (slot === 1) left.push(label);
            else if (slot === 2) right.push(label);
        }
        if (left.length === 0 || right.length === 0) continue;
        let complete = true;
        for (const u of left) {
            for (const v of right) {
                if (!hasEdge(u, v)) {
                    complete = false;
                    break;
                }
            }
            if (!complete) break;
        }
        if (!complete) continue;
        let mask = 0;
        for (const u of left) {
            for (const v of right) {
                const index = edgeIndex.get(u < v ? `${u}-${v}` : `${v}-${u}`);
                if (index !== undefined) mask |= 1 << index;
            }
        }
        if (mask === 0) continue;
        const key = `${left.join("")}-${right.join("")}`;
        const existing = seen.get(mask);
        if (!existing || key < existing.key) seen.set(mask, { key, left, right, mask });
    }
    const all = [...seen.values()];
    const maximal = all.filter(
        (candidate) =>
            !all.some(
                (other) =>
                    other.mask !== candidate.mask &&
                    (other.mask & candidate.mask) === candidate.mask,
            ),
    );
    maximal.sort((a, b) => {
        const sizeA = popcount(a.mask);
        const sizeB = popcount(b.mask);
        if (sizeA !== sizeB) return sizeB - sizeA;
        return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });

    function popcount(mask: number): number {
        let count = 0;
        let value = mask;
        while (value > 0) {
            count += value & 1;
            value >>= 1;
        }
        return count;
    }

    const containsEdge = (biclique: Biclique, edge: number): boolean =>
        (biclique.mask & (1 << edge)) !== 0;

    let greedyCount = 0;
    {
        let covered = 0;
        while (covered !== full) {
            let pick: Biclique | null = null;
            for (const candidate of maximal) {
                if ((candidate.mask & ~covered) === 0) continue;
                if (!pick || popcount(candidate.mask & ~covered) > popcount(pick.mask & ~covered)) {
                    pick = candidate;
                }
            }
            if (!pick) break;
            covered |= pick.mask;
            greedyCount += 1;
        }
    }

    const chosen: Biclique[] = [];
    let best: Biclique[] = [];
    let bestCount = Number.POSITIVE_INFINITY;
    const maxGain = Math.max(1, ...maximal.map((biclique) => popcount(biclique.mask)));
    let branchEdge = -1;
    let active: Biclique | null = null;
    let step = 0;
    let nodesVisited = 0;

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const coverText = (cover: Biclique[]): string =>
        cover.map((biclique) => biclique.key).join(";");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        covered: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const activeVertices = new Set<string>(active ? [...active.left, ...active.right] : []);
        const coveredVertices = new Set<string>();
        pairs.forEach(([u, v], index) => {
            if ((covered & (1 << index)) !== 0) {
                coveredVertices.add(u);
                coveredVertices.add(v);
            }
        });
        const coveredEdges = new Set<number>();
        chosen.forEach((biclique) => {
            pairs.forEach((_, index) => {
                if ((biclique.mask & (1 << index)) !== 0) coveredEdges.add(index);
            });
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: (activeVertices.has(node.label)
                    ? "comparing"
                    : coveredVertices.has(node.label)
                      ? "visited"
                      : "unvisited") as EntityState,
            })),
            edges: edges.map((edge, index) => ({
                ...edge,
                state: (active && (active.mask & (1 << index)) !== 0
                    ? "highlight"
                    : index === branchEdge
                      ? "active"
                      : coveredEdges.has(index)
                        ? "visited"
                        : "idle") as EntityState,
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                candidates: maximal.length,
                coverCount: bestCount === Number.POSITIVE_INFINITY ? 0 : bestCount,
                cover: coverText(best),
                currentCover: coverText(chosen),
                coveredEdges: popcount(covered),
                totalEdges: pairs.length,
                nodesVisited,
                ...extra,
            },
        };
    };

    yield snapshot("Read the graph and list its edges.", 0, 0, { edges: pairs.length });
    yield snapshot(
        `Enumerated ${3 ** labels.length} vertex splits and kept ${maximal.length} maximal biclique(s).`,
        1,
        0,
    );
    yield snapshot("Search the biclique cover tree, starting with the greedy upper bound.", 2, 0, {
        greedy: greedyCount,
    });

    function* search(covered: number): Generator<VisualFrame, void, unknown> {
        nodesVisited += 1;
        if (covered === full) {
            if (chosen.length < bestCount) {
                bestCount = chosen.length;
                best = chosen.slice();
                yield snapshot(`Improved the cover to ${bestCount} biclique(s).`, 5, covered, {
                    improved: true,
                });
            }
            return;
        }
        let remaining = full & ~covered;
        let edgesLeft = popcount(remaining);
        const lowerBound = Math.ceil(edgesLeft / maxGain);
        if (chosen.length + lowerBound >= bestCount) {
            yield snapshot(
                `Prune this branch: ${chosen.length} chosen plus at least ${lowerBound} cannot beat ${bestCount}.`,
                5,
                covered,
            );
            return;
        }
        if (remaining === 0) {
            if (chosen.length < bestCount) {
                bestCount = chosen.length;
                best = chosen.slice();
                yield snapshot(`Improved the cover to ${bestCount} biclique(s).`, 5, covered, {
                    improved: true,
                });
            }
            return;
        }
        let edge = 0;
        while (edge < pairs.length && (covered & (1 << edge)) !== 0) edge += 1;
        branchEdge = edge;
        const [u, v] = pairs[edge] as [string, string];
        yield snapshot(
            `Lowest uncovered edge is ${u}-${v}; branch on a biclique covering it.`,
            3,
            covered,
        );
        for (const candidate of maximal) {
            if (!containsEdge(candidate, edge)) continue;
            if ((candidate.mask & ~covered) === 0) continue;
            active = candidate;
            chosen.push(candidate);
            yield snapshot(
                `Choose biclique ${candidate.key}, covering ${popcount(candidate.mask & ~covered)} new edge(s).`,
                4,
                covered,
            );
            yield* search(covered | candidate.mask);
            chosen.pop();
            active = null;
        }
        branchEdge = -1;
    }

    yield* search(0);

    active = null;
    branchEdge = -1;
    yield snapshot(
        `Done: minimum biclique cover with ${bestCount} biclique(s): ${coverText(best)}.`,
        6,
        full,
        { optimal: true },
    );
}

const module: AlgorithmModule = {
    id: "biclique-cover",
    name: "Biclique Cover",
    category: "graph",
    complexity: { time: "O(3^V + 2^E · B)", space: "O(2^E + B)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and list its edges",
        "enumerate complete bipartite subgraphs and keep the maximal ones",
        "search for a cover of all edges",
        "pick the lowest uncovered edge",
        "branch on a biclique that covers it",
        "keep the cover with the fewest bicliques and prune longer ones",
        "done: a minimum biclique cover",
    ],
    education: {
        intuition:
            "Covering edges with complete bipartite subgraphs is the graph version of factoring a 0/1 matrix into the OR of rank-one Boolean matrices. Any edge can be covered by a single pair, so a cover always exists; the interesting question is how few bicliques suffice. Because a biclique that contains another can only help, only maximal bicliques matter, and the problem becomes set cover over the edges. Branching on the lowest uncovered edge keeps the search deterministic and small.",
        invariants: [
            "Every chosen biclique is complete: all cross pairs are edges of G.",
            "The covered mask is exactly the union of the masks of the chosen bicliques.",
            "bestCount is the size of a real cover, so a branch that cannot beat it is safely pruned.",
        ],
        correctness:
            "The enumeration visits every split of the vertices, so every complete bipartite subgraph is considered, and discarding non-maximal ones cannot lose an optimum because a superset covers at least as much at the same cost. The search covers the lowest uncovered edge by some biclique in every solution, so branching over those bicliques is exhaustive. Pruning uses an upper bound of the remaining cover size, so it never removes a branch that could improve the best cover.",
        complexityRationale:
            "There are 3^V ways to place each vertex on the left, right, or nowhere, so the enumeration is O(3^V) with an O(V^2) completeness check. The exact set cover can visit up to 2^E covered masks and try B bicliques at each, giving O(2^E · B) after the enumeration. Storing the cover table and the biclique list takes O(2^E + B) space.",
        uses: [
            "Boolean matrix factorization and role mining",
            "Covering communication links with broadcast groups",
            "Teaching the equivalence between biclique cover and Boolean rank",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability, W. H. Freeman, 1979",
            "Monson, Pullman, and Rees, A survey of clique and biclique coverings, Bulletin of the Australian Mathematical Society, 1995",
            "de Caen, Gregory, and Pullman, The Boolean rank of zero-one matrices, Congressus Numerantium, 1981",
        ],
        workedExample:
            "In a 5-cycle every maximal biclique is a two-edge star, because any two edges that form a complete bipartite subgraph must share a vertex. Two edges per biclique and five edges force at least three bicliques, and three stars cover the cycle, so the biclique cover number is 3.",
    },
};

export default module;
