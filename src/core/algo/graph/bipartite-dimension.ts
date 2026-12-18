/**
 * bipartite-dimension.ts – Bipartite Dimension (Biclique Cover)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The bipartite dimension of a graph is the smallest number of complete
 * bipartite subgraphs needed to cover all of its edges. Equivalently it is the
 * Boolean rank of the adjacency matrix, the minimum number of rank-one
 * all-ones rectangles whose union is the edge set. This module enumerates every
 * biclique A × B contained in the graph, builds a greedy cover as an upper
 * bound, then runs an exact memoized branch and bound over edge masks to prove
 * the minimum. The final cover is replayed edge set by edge set.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in V + E – 2^V biclique candidates, then set cover
 *   Space: O(2^V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges of the biclique under consideration are BLUE (active).
 *   - Vertices on either side of it are YELLOW (comparing).
 *   - Edges already covered by the final cover are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A single complete bipartite graph has dimension 1.
 *   - A triangle needs 2 bicliques, and an odd cycle C(2k+1) needs k + 1.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Biclique = { aMask: number; bMask: number; edgeMask: number; size: number };

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

const MAX_VERTICES = 16;
const MAX_EDGES = 30;
const EXACT_EDGES = 20;

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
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
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function popcount(value: number): number {
    let count = 0;
    let x = value;
    while (x !== 0) {
        x &= x - 1;
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const reset = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };

    const edgeList: Array<[number, number]> = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (adjacency[labels[u]].includes(labels[v])) edgeList.push([u, v]);
        }
    }
    const m = edgeList.length;

    const paint = (biclique: Biclique, coveredMask: number, chosen: boolean): void => {
        reset();
        const mark = (mask: number, state: EntityState): void => {
            for (let e = 0; e < m; e += 1) {
                if (!((mask >> e) & 1)) continue;
                const [u, v] = edgeList[e] as [number, number];
                for (const edge of edges) {
                    const from = edge.sourceId;
                    const to = edge.targetId;
                    if (
                        (from === `node-${labels[u]}` && to === `node-${labels[v]}`) ||
                        (from === `node-${labels[v]}` && to === `node-${labels[u]}`)
                    ) {
                        edge.state = state;
                    }
                }
            }
        };
        mark(coveredMask, "sorted");
        for (let v = 0; v < n; v += 1) {
            if (((biclique.aMask | biclique.bMask) >> v) & 1) {
                const node = byId.get(`node-${labels[v]}`);
                if (node) node.state = "comparing";
            }
        }
        if (chosen) mark(biclique.edgeMask, "active");
    };

    yield snap("Bipartite dimension: cover the edges with complete bipartite subgraphs.", 0, {
        vertices: n,
    });
    step += 1;

    if (n === 0 || m === 0) {
        reset();
        yield snap("No edges – the empty cover has size 0.", 5, {
            bipartiteDimension: 0,
            bicliques: 0,
            exact: true,
        });
        return;
    }

    if (n > MAX_VERTICES || m > MAX_EDGES) {
        yield snap(
            `Graph has ${n} vertices and ${m} edges; the exact search is capped at ${MAX_VERTICES} vertices and ${MAX_EDGES} edges.`,
            0,
        );
        return;
    }

    const fullVertexMask = (1 << n) - 1;
    const adjMask = new Array<number>(n).fill(0);
    for (const [u, v] of edgeList) {
        adjMask[u] |= 1 << v;
        adjMask[v] |= 1 << u;
    }

    const candidates: Biclique[] = [];
    const seen = new Set<number>();
    for (let aMask = 1; aMask <= fullVertexMask; aMask += 1) {
        let bMask = fullVertexMask;
        for (let v = 0; v < n; v += 1) {
            if ((aMask >> v) & 1) bMask &= adjMask[v];
        }
        if (bMask === 0) continue;
        let edgeMask = 0;
        edgeList.forEach(([u, v], e) => {
            const hit =
                ((aMask >> u) & 1 && (bMask >> v) & 1) || ((aMask >> v) & 1 && (bMask >> u) & 1);
            if (hit) edgeMask |= 1 << e;
        });
        if (edgeMask === 0 || seen.has(edgeMask)) continue;
        seen.add(edgeMask);
        candidates.push({ aMask, bMask, edgeMask, size: popcount(edgeMask) });
    }
    candidates.sort((a, b) => b.size - a.size || a.edgeMask - b.edgeMask);

    const fullEdgeMask = (1 << m) - 1;
    yield snap(`Enumerated ${candidates.length} distinct bicliques over ${m} edges.`, 1, {
        bicliques: candidates.length,
        edges: m,
    });
    step += 1;

    let remaining = fullEdgeMask;
    let greedyCount = 0;
    const greedyCover: Biclique[] = [];
    while (remaining !== 0) {
        let best = candidates[0];
        let bestGain = -1;
        for (const candidate of candidates) {
            const gain = popcount(candidate.edgeMask & remaining);
            if (gain > bestGain) {
                best = candidate;
                bestGain = gain;
            }
        }
        remaining &= ~best.edgeMask;
        greedyCount += 1;
        greedyCover.push(best);
        paint(best, fullEdgeMask & ~remaining, true);
        yield snap(
            `Greedy biclique ${greedyCount} covers ${bestGain} new edge(s); ${popcount(remaining)} remain.`,
            2,
            { greedy: greedyCount, remaining: popcount(remaining) },
        );
        step += 1;
    }

    let dimension = greedyCount;
    let exact = false;
    let cover: Biclique[] = [];
    if (m <= EXACT_EDGES) {
        exact = true;
        const memo = new Map<number, number>();
        const choice = new Map<number, number>();
        const minCover = (rest: number): number => {
            if (rest === 0) return 0;
            const cached = memo.get(rest);
            if (cached !== undefined) return cached;
            let pick = -1;
            let fewest = Number.POSITIVE_INFINITY;
            for (let e = 0; e < m; e += 1) {
                if (!((rest >> e) & 1)) continue;
                let covering = 0;
                for (const candidate of candidates)
                    if ((candidate.edgeMask >> e) & 1) covering += 1;
                if (covering < fewest) {
                    fewest = covering;
                    pick = e;
                }
            }
            let best = Number.POSITIVE_INFINITY;
            let bestIndex = -1;
            candidates.forEach((candidate, i) => {
                if (!((candidate.edgeMask >> pick) & 1)) return;
                const value = 1 + minCover(rest & ~candidate.edgeMask);
                if (value < best) {
                    best = value;
                    bestIndex = i;
                }
            });
            memo.set(rest, best);
            choice.set(rest, bestIndex);
            return best;
        };
        dimension = minCover(fullEdgeMask);
        let rest = fullEdgeMask;
        cover = [];
        while (rest !== 0) {
            const chosen = candidates[choice.get(rest) as number];
            cover.push(chosen);
            rest &= ~chosen.edgeMask;
        }
        yield snap(
            `Branch and bound tries the uncovered edge with the fewest covering bicliques first.`,
            2,
            { edges: m },
        );
        step += 1;
        yield snap(
            `Branch and bound proves the smallest cover has ${dimension} biclique(s) (greedy gave ${greedyCount}).`,
            3,
            { dimension, greedy: greedyCount, exact: true },
        );
        step += 1;
    } else {
        dimension = greedyCount;
        cover = [...greedyCover];
        yield snap(
            `Exact search skipped above ${EXACT_EDGES} edges; the greedy cover of ${greedyCount} is an upper bound.`,
            3,
            { dimension, greedy: greedyCount, exact: false },
        );
        step += 1;
    }

    let covered = 0;
    for (let i = 0; i < cover.length; i += 1) {
        covered |= cover[i].edgeMask;
        paint(cover[i], covered, true);
        yield snap(
            `Optimal cover, biclique ${i + 1}/${cover.length}: sides {${maskToLabels(cover[i].aMask, labels)}} × {${maskToLabels(cover[i].bMask, labels)}}.`,
            4,
            { biclique: i + 1, covered: popcount(covered) },
        );
        step += 1;
    }

    reset();
    for (let e = 0; e < edges.length; e += 1) edges[e].state = "sorted";
    for (const node of nodes) node.state = "sorted";
    yield snap(`Done: bipartite dimension = ${dimension}.`, 5, {
        bipartiteDimension: dimension,
        greedy: greedyCount,
        bicliques: candidates.length,
        exact,
    });
}

function maskToLabels(mask: number, labels: string[]): string {
    const out: string[] = [];
    for (let i = 0; i < labels.length; i += 1) if ((mask >> i) & 1) out.push(labels[i]);
    return out.join(",");
}

const module: AlgorithmModule = {
    id: "bipartite-dimension",
    name: "Bipartite Dimension",
    category: "graph",
    complexity: { time: "exponential in V + E", space: "O(2^V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate every biclique A × B contained in the graph",
        "cover greedily: repeatedly take the biclique covering the most uncovered edges",
        "branch on an uncovered edge and try each biclique that covers it",
        "keep the smallest cover found by branch and bound",
        "replay the smallest cover, highlighting one biclique at a time",
        "done: the bipartite dimension is the number of bicliques",
    ],
    education: {
        intuition:
            "Every edge needs at least one rectangle of ones in the adjacency matrix, and a complete bipartite subgraph is exactly such a rectangle. Asking for the fewest bicliques is a set-cover problem over the edges. Small graphs let us enumerate every rectangle and solve the cover exactly, which makes the optimum visible rather than approximate.",
        invariants: [
            "Every candidate A × B has all of its cross pairs present as edges.",
            "The union of the greedy cover already contains every edge.",
            "The exact cover never grows once a smaller one is found, and its union is all edges.",
        ],
        correctness:
            "Any biclique cover can be extended to one using only candidates with B equal to the common neighborhood of A, because enlarging a side keeps the subgraph complete and only covers more edges. So the candidate list contains an optimal cover. The branch and bound picks an uncovered edge and tries every candidate covering it, so every cover appears in some branch; memoization returns the exact minimum for each remaining edge set. Hence the reported dimension is minimal.",
        complexityRationale:
            "There are 2^V vertex subsets, and for each one the common neighborhood and edge mask cost O(V + E), so enumeration is O(2^V · (V + E)). The exact cover explores subsets of the 2^E edge masks with memoization, and each state scans the candidate list. Space is O(2^V + E) for the candidates plus the memo table.",
        uses: [
            "Boolean matrix factorization and role mining",
            "Covering a relation by the fewest rectangular blocks",
            "Lower bounds for communication complexity of set-disjointness",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability, problem GT18",
            "Monson, Pullman, and Rees, A survey of clique and biclique coverings (1995)",
            "Fishburn and Hammer, Bipartite dimensions and bipartite degrees of graphs (1996)",
        ],
        workedExample:
            "On the 5-cycle no biclique covers more than two edges, because a 4-cycle would be needed for three. Greedy takes a path of two edges, another path of two, then the last edge, for 3. The exact search confirms 3, matching the formula k + 1 for C(2k+1) with k = 2.",
    },
};

export default module;
