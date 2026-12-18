/**
 * rank-width-exact.ts – Exact Rank-Width by Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rank-width is a graph width measure tuned to dense graphs. For a cut
 * (A, V−A) look at the |A| × |V−A| block of the adjacency matrix and take its
 * rank over GF(2); that number is the cut-rank. A rank decomposition is a
 * binary tree whose leaves are the vertices, and the width of the tree is the
 * largest cut-rank over all of its internal splits. Rank-width is the smallest
 * width over every such tree.
 *
 * Because the cut-rank of a set A depends only on A (not on the tree around
 * it), the exact value is a perfect fit for dynamic programming over subsets:
 * rw(S) is the best width of any binary tree on S, and it can be assembled
 * from the best trees on the two sides of a split. That is an O(3^n) search,
 * exponential but exact and tiny for the small graphs shown here.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n · n^2 / 64) with bitset Gaussian elimination per cut
 *   Space: O(2^n) for the subset tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current subset are BLUE (visited).
 *   - The side A of the split under test is YELLOW (comparing).
 *   - The side B is ORANGE (active).
 *   - Edges crossing A | B are drawn as the PATH state.
 *   - The final decomposition tree is drawn with GREEN (sorted) leaves.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - cutrank(A) = cutrank(V − A), so splits are only tried once.
 *   - rw(S) never exceeds the number of vertices of S.
 *   - Complete graphs, stars, and matchings all have rank-width 1.
 *   - Cycles have rank-width 2.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

/** Input shape: an adjacency list, exactly like the other graph modules. */
interface RankWidthInput {
    graph?: Record<string, string[]>;
}

/** Extra metadata entries used by the frames of this module. */
type RankExtra = Record<string, number | string | boolean | number[] | string[]>;

const MAX_VERTICES = 12;

/**
 * The rank-width generator.
 *
 * @param input `{ graph }` – an adjacency list; labels come from the keys and
 *        the neighbor lists, in first-seen order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RankWidthInput | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D", "E"],
        D: ["B", "C", "E"],
        E: ["C", "D"],
    };

    // ---- Parse the adjacency list into labels, bitmasks, and edge pairs. ----
    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj: number[] = Array.from({ length: n }, () => 0);
    const pairs: Array<[number, number]> = [];
    const seen = new Set<string>();
    for (const [u, neighbors] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) {
            continue;
        }
        for (const v of neighbors) {
            const iv = index.get(v);
            if (iv === undefined || iv === iu) {
                continue;
            }
            adj[iu] = (adj[iu] ?? 0) | (1 << iv);
            adj[iv] = (adj[iv] ?? 0) | (1 << iu);
            const key = iu < iv ? `${iu}-${iv}` : `${iv}-${iu}`;
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push([Math.min(iu, iv), Math.max(iu, iv)]);
            }
        }
    }

    const fullMask = n === 0 ? 0 : (1 << n) - 1;
    const nodes = makeGraphNodes(labels);
    const baseEdges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${labels[u]}-${labels[v]}`,
        sourceId: `node-${labels[u]}`,
        targetId: `node-${labels[v]}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const popcount = (x: number): number => {
        let count = 0;
        let value = x;
        while (value !== 0) {
            value &= value - 1;
            count += 1;
        }
        return count;
    };

    const membersOf = (mask: number): string[] => labels.filter((_, i) => (mask & (1 << i)) !== 0);

    // ---- cutrank(S): GF(2) rank of the adjacency block S × (V − S). ----
    const cutrankCache = new Map<number, number>();
    const cutrank = (mask: number): number => {
        const cached = cutrankCache.get(mask);
        if (cached !== undefined) {
            return cached;
        }
        const columns = fullMask ^ mask;
        const basis = new Map<number, number>();
        for (let u = 0; u < n; u += 1) {
            if ((mask & (1 << u)) === 0) {
                continue;
            }
            let row = (adj[u] ?? 0) & columns;
            while (row !== 0) {
                const pivot = 31 - Math.clz32(row);
                const existing = basis.get(pivot);
                if (existing === undefined) {
                    basis.set(pivot, row);
                    break;
                }
                row ^= existing;
            }
        }
        const rank = basis.size;
        cutrankCache.set(mask, rank);
        return rank;
    };

    let step = 0;

    /** Graph-layout frame: the input graph with the current mask highlighted. */
    const snapGraph = (
        description: string,
        line: number,
        mask: number,
        side: number,
        extra: RankExtra = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, i) => {
            const inMask = (mask & (1 << i)) !== 0;
            const inSide = (side & (1 << i)) !== 0;
            return {
                ...node,
                state: !inMask ? "unvisited" : inSide ? "comparing" : "active",
            };
        });
        const frameEdges: VisualEdge[] = baseEdges.map((edge, k) => {
            const pair = pairs[k];
            if (!pair) {
                return { ...edge };
            }
            const [u, v] = pair;
            const uSide = (side & (1 << u)) !== 0;
            const vSide = (side & (1 << v)) !== 0;
            const uOther = (mask & (1 << u)) !== 0 && !uSide;
            const vOther = (mask & (1 << v)) !== 0 && !vSide;
            const crosses = (uSide && vOther) || (vSide && uOther);
            return { ...edge, state: crosses ? ("path" as const) : ("idle" as const) };
        });
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                subsetSize: popcount(mask),
                ...extra,
            },
        };
    };

    // ---- Frame 0: the untouched graph. ----
    yield snapGraph(`Rank-width of a ${n}-vertex graph – cut-rank is GF(2) matrix rank.`, 0, 0, 0);
    if (n === 0) {
        yield snapGraph("Empty graph – rank-width is 0.", 8, 0, 0, { rankWidth: 0 });
        return;
    }
    if (n > MAX_VERTICES) {
        yield snapGraph(
            `Input has ${n} vertices; the exact subset DP is capped at ${MAX_VERTICES}, so the rank-width is undecided.`,
            8,
            0,
            0,
            { rankWidth: "undecided", capped: true },
        );
        return;
    }

    // ---- Line 1: cut ranks for every subset. ----
    const subsetCount = 1 << n;
    let largestCutrank = 0;
    for (let mask = 0; mask < subsetCount; mask += 1) {
        const rank = cutrank(mask);
        largestCutrank = Math.max(largestCutrank, rank);
        yield snapGraph(
            `cutrank({${membersOf(mask).join(",")}}) = ${rank} over GF(2).`,
            1,
            mask,
            mask,
            { cutrank: rank, largestCutrank },
        );
    }

    // ---- Line 2: the base cases. ----
    yield snapGraph("Every empty or one-vertex subset has rank-width 0.", 2, 0, 0, {
        baseCases: n + 1,
    });

    // ---- Lines 3-7: the subset DP. ----
    const rw = new Array<number>(subsetCount).fill(0);
    const bestSplit = new Int32Array(subsetCount).fill(-1);

    for (let mask = 1; mask < subsetCount; mask += 1) {
        const size = popcount(mask);
        if (size <= 1) {
            continue;
        }
        const first = mask & -mask;
        yield snapGraph(
            `Process S = {${membersOf(mask).join(",")}}; fix r = ${labels[31 - Math.clz32(first)]}.`,
            3,
            mask,
            0,
            { subset: mask },
        );

        yield snapGraph(`Try every split of S that keeps r on the A side.`, 4, mask, 0, {
            subset: mask,
        });

        let best = Number.POSITIVE_INFINITY;
        let bestA = -1;
        const rest = mask ^ first;
        for (let sub = rest; ; sub = (sub - 1) & rest) {
            const a = first | sub;
            if (a !== mask) {
                const b = mask ^ a;
                if (b !== 0) {
                    const cand = Math.max(cutrank(a), cutrank(b), rw[a] ?? 0, rw[b] ?? 0);
                    if (cand < best) {
                        best = cand;
                        bestA = a;
                    }
                }
            }
            if (sub === 0) {
                break;
            }
        }

        yield snapGraph(
            `Smallest candidate for S is ${best} with A = {${membersOf(bestA).join(",")}} | B = {${membersOf(mask ^ bestA).join(",")}}.`,
            5,
            mask,
            bestA,
            { candidate: best },
        );
        yield snapGraph(
            `Keep that split: rw(S) = max(cutrank(A), rw(A), rw(B)) = ${best}.`,
            6,
            mask,
            bestA,
            { candidate: best },
        );
        rw[mask] = best;
        bestSplit[mask] = bestA;
        yield snapGraph(`Store rw(S) = ${best} and the split that achieved it.`, 6, mask, bestA, {
            candidate: best,
        });
    }

    // ---- Line 8: reconstruct the optimal decomposition tree. ----
    const treeNodes: VisualEntity[] = [];
    const treeEdges: VisualEdge[] = [];
    const decomposition: string[] = [];
    const build = (mask: number, parent: number | null): void => {
        const members = membersOf(mask);
        const id = `node-${mask}`;
        treeNodes.push({
            id,
            type: "node",
            label: members.length <= 3 ? members.join("") : `${members.length}v`,
            value: mask,
            state: parent === null ? "comparing" : members.length === 1 ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent === null ? "root" : `node-${parent}` },
        });
        if (parent !== null) {
            treeEdges.push({
                id: `edge-${parent}-${mask}`,
                sourceId: `node-${parent}`,
                targetId: id,
                label: "",
                state: "idle",
                directed: false,
            });
            decomposition.push(`node-${parent}>node-${mask}`);
        }
        const a = bestSplit[mask] ?? -1;
        if (a > 0 && popcount(mask) > 1) {
            build(a, mask);
            build(mask ^ a, mask);
        }
    };
    build(fullMask, null);

    const answer = rw[fullMask] ?? 0;
    for (let i = 0; i < treeNodes.length; i += 16) {
        const sliceNodes = treeNodes.slice(0, Math.min(treeNodes.length, i + 16));
        const visible = new Set(sliceNodes.map((node) => node.id));
        const sliceEdges = treeEdges.filter(
            (edge) => visible.has(edge.sourceId) && visible.has(edge.targetId),
        );
        yield {
            stepNumber: step++,
            entities: sliceNodes.map((node) => ({ ...node })),
            edges: sliceEdges.map((edge) => ({ ...edge })),
            description: `Rebuild the split tree – ${Math.min(treeNodes.length, i + 16)} of ${treeNodes.length} nodes placed.`,
            codeLineNumber: 7,
            layout: "tree",
            meta: { rankWidth: answer, treeNodes: treeNodes.length },
        };
    }

    // ---- Line 9: the answer. ----
    yield {
        stepNumber: step++,
        entities: treeNodes.map((node) => ({ ...node })),
        edges: treeEdges.map((edge) => ({ ...edge })),
        description: `Done – exact rank-width ${answer}: every split in the tree has cut-rank at most ${answer}.`,
        codeLineNumber: 8,
        layout: "tree",
        meta: {
            rankWidth: answer,
            decomposition,
            subsets: subsetCount,
            largestCutrank,
        },
    };
}

/** The exact rank-width module, registered with the engine. */
const module: AlgorithmModule = {
    id: "rank-width-exact",
    name: "Exact Rank-Width",
    category: "graph",
    complexity: { time: "O(3^n · n^2 / 64)", space: "O(2^n)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D", "E"],
            D: ["B", "C", "E"],
            E: ["C", "D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read graph G = (V, E)",
        "cutrank(S) ← GF(2) rank of the adjacency block S × (V − S)",
        "rw(S) ← 0 for every S with |S| ≤ 1",
        "for each subset S by increasing size, fix the smallest vertex r in S",
        "for each split S = A ∪ B with r ∈ A and both sides nonempty",
        "candidate ← max(cutrank(A), cutrank(B), rw(A), rw(B))",
        "keep the smallest candidate, remember its split A, and set rw(S) to it",
        "rebuild the split tree from the remembered splits",
        "done: rw(V) is the exact rank-width",
    ],
    education: {
        intuition:
            "Rank-width measures how hard it is to separate a graph with a binary tree. Each edge of the tree cuts the vertices into two sides, and the cost of that cut is the GF(2) rank of the adjacency matrix between the sides. A dense but simple block, like a complete bipartite graph, has rank 1 even though it has many edges, so rank-width stays small where treewidth would explode. The best tree is found by trying every split of every subset, from the smallest subsets upward.",
        invariants: [
            "The cut-rank of a set equals the cut-rank of its complement, so only one side of each split needs testing.",
            "rw(S) is nondecreasing as S grows, because a tree on S restricts to a tree on any subset.",
            "rw(S) is at most the number of vertices in S, since every cut-rank is bounded by the smaller side.",
            "The remembered split for S always partitions S into two strictly smaller nonempty sets.",
        ],
        correctness:
            "Any binary tree on S has a root split S = A ∪ B, and its width is the maximum of cutrank(A) and the widths of the two subtrees. Conversely, gluing optimal trees for A and B under that root gives a valid tree on S. The recurrence therefore considers every tree exactly once (the fixed vertex r removes mirror duplicates) and returns the true minimum. Following the remembered splits reconstructs a tree that attains it.",
        complexityRationale:
            "There are 2^n subsets and, for a subset of size k, about 2^(k−1) splits containing a fixed vertex, so the total work is the sum over k of C(n,k)·2^(k−1) = O(3^n). Each cut-rank costs one bitset Gaussian elimination of O(n^2 / 64) word operations and is cached. The subset tables need O(2^n) space.",
        uses: [
            "Parameterized algorithms on dense graphs where treewidth is too pessimistic",
            "FPT algorithms driven by rank-width decompositions",
            "Comparing graph structure through vertex-minors",
            "Measuring the complexity of clique-width bounded classes",
        ],
        references: [
            "S. Oum and P. Seymour, Approximating clique-width and branch-width, Journal of Combinatorial Theory B, 2006",
            "S. Oum, Rank-width and vertex-minors, Journal of Combinatorial Theory B, 2005",
            "B. Courcelle and S. Olariu, Upper bounds to the clique width of graphs, Discrete Applied Mathematics, 2000",
        ],
        workedExample:
            "On a 5-cycle every cut has at most two edges crossing, and a 2×2 or 2×3 incidence block over GF(2) has rank at most 2. Splitting the cycle into two adjacent pairs plus a vertex gives candidate width 2, and no tree does better because some cut must separate an odd cycle. For a complete graph every cut block is an all-ones matrix of rank 1, so its rank-width is 1.",
    },
};

export default module;
