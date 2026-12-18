/**
 * linear-rank-width-exact.ts - Exact Linear Rank-Width
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fix a linear ordering of the vertices. Every gap splits the order into a
 * prefix S and a suffix V - S, and the cut matrix has a row per vertex of S and
 * a column per vertex of V - S, with a 1 exactly on edges crossing the cut. The
 * width of the ordering is the largest rank of these matrices over GF(2), and
 * the linear rank-width is the minimum width over all orderings.
 *
 * Because the cut matrix depends only on the set S, the problem becomes a
 * bottleneck path over subsets: dp[S] is the best width achievable by an
 * ordering of S, and dp[S] = min over v in S of max(dp[S - v], rank(cut(S))).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^2) for all subsets, ranks, and transitions
 *   Space: O(2^V) for the DP table and parent pointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current prefix S are BLUE (active).
 *   - Vertices outside S are gray (unvisited).
 *   - Crossing edges are GREEN (path).
 *   - The final ordering is GREEN (sorted) at the end.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const MAX_VERTICES = 12;

const DEFAULT_ADJACENCY: Adjacency = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function rankGF2(rows: number[]): number {
    const basis: number[] = [];
    let rank = 0;
    for (const row of rows) {
        let value = row;
        while (value !== 0) {
            const pivot = 31 - Math.clz32(value);
            if (basis[pivot]) {
                value ^= basis[pivot] as number;
            } else {
                basis[pivot] = value;
                rank += 1;
                break;
            }
        }
    }
    return rank;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.adjacency ?? DEFAULT_ADJACENCY;
    const labels = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map(() => 0);
    for (const [from, targets] of Object.entries(adjacency)) {
        const a = index.get(from);
        if (a === undefined) continue;
        for (const target of targets) {
            const b = index.get(String(target));
            if (b === undefined || a === b) continue;
            neighbors[a] = (neighbors[a] as number) | (1 << b);
            neighbors[b] = (neighbors[b] as number) | (1 << a);
        }
    }
    const nodes = makeGraphNodes(labels);
    const full = (1 << n) - 1;
    const size = 1 << n;

    const cutRows = (subset: number): number[] => {
        const rightBits = new Map<number, number>();
        let position = 0;
        for (let v = 0; v < n; v += 1) {
            if ((subset & (1 << v)) === 0) {
                rightBits.set(v, position);
                position += 1;
            }
        }
        const rows: number[] = [];
        for (let v = 0; v < n; v += 1) {
            if ((subset & (1 << v)) === 0) continue;
            let row = 0;
            const mask = neighbors[v] as number;
            for (const [right, bit] of rightBits) {
                if (mask & (1 << right)) row |= 1 << bit;
            }
            rows.push(row);
        }
        return rows;
    };

    const dp = new Array<number>(size).fill(Infinity);
    const parent = new Array<number>(size).fill(-1);
    dp[0] = 0;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        subset: number,
        rank: number,
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => {
            const inside = (subset & (1 << i)) !== 0;
            let state: EntityState = inside ? "active" : "unvisited";
            if (subset === full && inside) state = "sorted";
            return { ...node, label: inside ? `${node.label}*` : node.label, state };
        });
        const edges = labels.flatMap((a, i) =>
            labels
                .map((b, j) => ({ b, j }))
                .filter(({ j }) => j > i)
                .filter(({ j }) => ((neighbors[i] as number) & (1 << j)) !== 0)
                .map(({ b, j }) => {
                    const crosses = ((subset >> i) & 1) !== ((subset >> j) & 1);
                    return {
                        id: `edge-${a}-${b}`,
                        sourceId: `node-${a}`,
                        targetId: `node-${b}`,
                        label: "",
                        state: crosses ? ("path" as EntityState) : ("idle" as EntityState),
                        directed: false,
                    };
                }),
        );
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                subset: labels.filter((_, i) => (subset & (1 << i)) !== 0),
                rank,
                width: dp[full] === Infinity ? n : dp[full],
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snap("Start with an empty prefix and dp[empty] = 0.", 0, 0, 0);

    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact subset DP is capped at ${MAX_VERTICES}, so the linear rank-width is undecided.`,
            5,
            0,
            0,
            { width: "undecided", capped: true },
        );
        return;
    }

    for (let subset = 1; subset <= full; subset += 1) {
        const rank = subset === full ? 0 : rankGF2(cutRows(subset));
        const members = labels.filter((_, i) => (subset & (1 << i)) !== 0);
        yield snap(
            `Process the ${members.length}-vertex prefix {${members.join(", ")}}.`,
            1,
            subset,
            rank,
        );
        if (subset !== full) {
            yield snap(
                `Build the ${members.length} x ${n - members.length} cut matrix for this prefix.`,
                2,
                subset,
                rank,
            );
            yield snap(`Its rank over GF(2) is ${rank}.`, 3, subset, rank);
        }

        let best = Infinity;
        let bestVertex = -1;
        for (let v = 0; v < n; v += 1) {
            if ((subset & (1 << v)) === 0) continue;
            const candidate = Math.max(dp[subset ^ (1 << v)] as number, rank);
            if (candidate < best) {
                best = candidate;
                bestVertex = v;
            }
        }
        dp[subset] = best;
        parent[subset] = bestVertex;
        yield snap(
            `dp[{${members.join(", ")}}] = min over v of max(dp[S - v], ${rank}) = ${best}.`,
            4,
            subset,
            rank,
            { best },
        );
        yield snap(
            `The minimum is achieved by extending with ${labels[bestVertex]}.`,
            4,
            subset,
            rank,
            {
                bestVertex: labels[bestVertex],
            },
        );
    }

    const ordering: string[] = [];
    let subset = full;
    while (subset !== 0) {
        const vertex = parent[subset] as number;
        if (vertex < 0) break;
        ordering.push(labels[vertex] as string);
        subset ^= 1 << vertex;
    }
    ordering.reverse();
    const width = dp[full] as number;

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: "sorted" as EntityState })),
        edges: labels.flatMap((a, i) =>
            labels
                .map((b, j) => ({ b, j }))
                .filter(({ j }) => j > i)
                .filter(({ j }) => ((neighbors[i] as number) & (1 << j)) !== 0)
                .map(({ b }) => ({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state: "sorted" as EntityState,
                    directed: false,
                })),
        ),
        description: `Done: linear rank-width ${width} with ordering ${ordering.join(" -> ")}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { width, ordering },
    };
}

const module: AlgorithmModule = {
    id: "linear-rank-width-exact",
    name: "Linear Rank-Width (Exact)",
    category: "graph",
    complexity: { time: "O(2^V * V^2)", space: "O(2^V)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize dp[empty] = 0",
        "for each vertex subset S in increasing size",
        "form the cut matrix between S and its complement",
        "compute its rank over GF(2)",
        "dp[S] = min over v in S of max(dp[S - v], rank), remembering the vertex that achieved it",
        "done: reconstruct the ordering and report the minimum width",
    ],
    education: {
        intuition:
            "A linear ordering is a sequence of growing prefixes. Each prefix defines a cut matrix, and its GF(2) rank says how many independent connection patterns cross that cut. The width of the ordering is the worst cut, and we want the ordering whose worst cut is as small as possible. Since the rank depends only on the prefix set, the best ordering can be assembled subset by subset.",
        invariants: [
            "dp[S] is the minimum over orderings of S of the maximum cut rank over all prefixes of that ordering.",
            "Every transition extends a valid ordering by one vertex, so no ordering is skipped.",
            "The reconstructed ordering uses each vertex exactly once.",
        ],
        correctness:
            "Every linear ordering corresponds to a chain of subsets from empty to the full set, adding one vertex at a time. Conversely every such chain is a linear ordering. The recurrence takes the best predecessor for each subset, so by induction dp[S] equals the optimal bottleneck width for S. With rank 0 on the full set, dp[full] is exactly the linear rank-width.",
        complexityRationale:
            "There are 2^V subsets. Computing the cut rows and their GF(2) rank costs O(V^2) per subset in the worst case, and each transition scans the V members, for O(2^V * V^2) time. The dp table, parent pointers, and subset metadata use O(2^V) space.",
        uses: [
            "Parameterized algorithms that exploit linear structure",
            "Comparing path-like decompositions of graphs",
            "Teaching GF(2) rank as a width measure",
        ],
        references: [
            "Oum, Linear rank-width of distance-hereditary graphs I, Algorithmica 2017",
            "Ganian, Hlineny, and Obdrzalek, A unified approach to kernels for graph-theoretic problems, 2016",
        ],
        workedExample:
            "For a 5-cycle, every prefix of two adjacent vertices has a cut matrix of rank 2, and no ordering keeps all cuts below 2, so the linear rank-width is 2. A path needs only rank 1 cuts, matching its linear rank-width of 1.",
    },
};

export default module;
