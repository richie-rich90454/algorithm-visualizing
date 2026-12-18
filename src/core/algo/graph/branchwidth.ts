/**
 * branchwidth.ts – Branchwidth by Edge-Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A branch decomposition of a graph is a tree whose leaves are the edges and
 * whose internal nodes have three incident branches. Each internal node splits
 * the edge set into two parts; its *middle set* is the vertices incident to
 * edges on both sides. The width of the decomposition is the largest middle
 * set, and the branchwidth is the minimum width over all decompositions.
 *
 * For an edge subset M, dp[M] is the best width of a decomposition of just
 * those edges, not counting the boundary that M shares with the rest. Splitting
 * M into A and B costs the larger of dp[A], dp[B], and the middle set
 * |boundary(A) ∩ boundary(B)|. Enumerating every subset and every split gives
 * the exact answer in O(3^m) for m edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^m) for m edges
 *   Space: O(2^m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges of the first part are YELLOW (comparing); the second part is BLUE
 *     (visited).
 *   - Middle-set vertices are RED (swapped).
 *   - Edges outside the current subset stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A tree has branchwidth 1.
 *   - A cycle has branchwidth 2.
 *   - Branchwidth and treewidth differ by at most a constant factor.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "D"],
    B: ["A", "C"],
    C: ["A", "B", "D"],
    D: ["A", "C"],
};

const MAX_VERTICES = 16;
const MAX_EDGES = 20;
const MAX_FRAMES = 700;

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
    let x = value;
    let count = 0;
    while (x !== 0) {
        x &= x - 1;
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const vertices = Object.keys(adjacency);
    const index = new Map(vertices.map((v, i) => [v, i]));
    const edgePairs: Array<[string, string]> = [];
    for (const u of vertices) {
        for (const v of adjacency[u]) if (u < v) edgePairs.push([u, v]);
    }
    edgePairs.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
    const m = edgePairs.length;
    const edgeMasks = edgePairs.map(
        ([u, v]) => (1 << (index.get(u) as number)) | (1 << (index.get(v) as number)),
    );

    const nodes = makeGraphNodes(vertices);
    const baseEdges = makeGraphEdges(adjacency);
    let step = 0;

    // shortcut: boundary masks use one bit per vertex and the DP is 3^m.
    if (m > MAX_EDGES || vertices.length > MAX_VERTICES) {
        yield {
            stepNumber: 0,
            entities: nodes.map((node) => ({ ...node, metadata: { ...node.metadata } })),
            edges: baseEdges.map((edge) => ({ ...edge })),
            description: `Input has ${vertices.length} vertices and ${m} edges; the exact DP is capped at ${MAX_VERTICES} vertices and ${MAX_EDGES} edges, so the branchwidth is undecided.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: { branchwidth: "undecided", capped: true },
        };
        return;
    }

    const full = m === 0 ? 0 : (1 << m) - 1;
    const boundary = new Array<number>(1 << m).fill(0);
    for (let mask = 1; mask <= full; mask += 1) {
        const low = mask & -mask;
        const bit = 31 - Math.clz32(low);
        boundary[mask] = boundary[mask ^ low] | (edgeMasks[bit] ?? 0);
    }
    const dp = new Array<number>(1 << m).fill(Infinity);

    const vertexNames = (mask: number): string[] =>
        vertices.filter((_, i) => ((mask >> i) & 1) === 1);
    const edgeNames = (mask: number): string[] =>
        edgePairs.filter((_, i) => ((mask >> i) & 1) === 1).map(([u, v]) => `${u}-${v}`);

    const snap = (
        description: string,
        codeLineNumber: number,
        options: {
            subset?: number;
            split?: number;
            middle?: number;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const subset = options.subset ?? 0;
        const split = options.split ?? 0;
        const other = subset ^ split;
        const middleMask = options.middle ?? 0;
        const stateOf = (label: string): EntityState => {
            const bit = 1 << (index.get(label) as number);
            if ((middleMask & bit) !== 0) return "swapped";
            if ((boundary[subset] & bit) !== 0) return "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                metadata: { ...node.metadata },
                state: stateOf(node.label),
            })),
            edges: baseEdges.map((edge) => {
                const u = String(edge.sourceId).replace("node-", "");
                const v = String(edge.targetId).replace("node-", "");
                const key = u < v ? `${u}-${v}` : `${v}-${u}`;
                const i = edgePairs.findIndex(([a, b]) => `${a}-${b}` === key);
                let state: EntityState = "idle";
                if (i >= 0 && ((subset >> i) & 1) === 1) {
                    state = ((split >> i) & 1) === 1 ? "comparing" : "visited";
                }
                return { ...edge, state };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                subset: edgeNames(subset),
                split: [edgeNames(split), edgeNames(other)],
                middle: vertexNames(middleMask),
                ...options.meta,
            },
        };
    };

    yield snap(`Index ${m} edge(s): [${edgeNames(full).join(", ")}].`, 0, {
        subset: full,
        meta: { edges: edgeNames(full), vertices: vertices.length },
    });

    for (let mask = 1; mask <= full && step < MAX_FRAMES; mask += 1) {
        yield snap(
            `Boundary of {${edgeNames(mask).join(", ")}} is [${vertexNames(boundary[mask]).join(", ")}].`,
            1,
            {
                subset: mask,
            },
        );

        if (popcount(mask) <= 1) {
            dp[mask] = 0;
            yield snap(`A single edge has no internal split, so its width is 0.`, 2, {
                subset: mask,
                meta: { dp: 0 },
            });
            continue;
        }

        yield snap(`Try every split of {${edgeNames(mask).join(", ")}}.`, 3, { subset: mask });

        const low = mask & -mask;
        let bestCost = Infinity;
        let bestSplit = 0;
        let bestMiddle = 0;
        let firstShown = false;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            if ((sub & low) === 0) continue;
            const other = mask ^ sub;
            const middle = boundary[sub] & boundary[other];
            const cost = Math.max(dp[sub], dp[other], popcount(middle));
            if (!firstShown) {
                firstShown = true;
                yield snap(
                    `Split {${edgeNames(sub).join(", ")}} | {${edgeNames(other).join(", ")}} shares middle [${vertexNames(middle).join(", ")}].`,
                    4,
                    { subset: mask, split: sub, middle },
                );
            }
            if (cost < bestCost) {
                bestCost = cost;
                bestSplit = sub;
                bestMiddle = middle;
            }
        }
        dp[mask] = bestCost;
        yield snap(
            `Best split {${edgeNames(bestSplit).join(", ")}} | {${edgeNames(mask ^ bestSplit).join(", ")}} costs max(widths, ${popcount(bestMiddle)}) = ${bestCost}.`,
            4,
            { subset: mask, split: bestSplit, middle: bestMiddle, meta: { cost: bestCost } },
        );
        yield snap(`dp[{${edgeNames(mask).join(", ")}}] = ${bestCost}.`, 4, {
            subset: mask,
            split: bestSplit,
            middle: bestMiddle,
            meta: { dp: bestCost },
        });
    }

    const raw = m === 0 ? 0 : dp[full];
    const computed = m === 0 || Number.isFinite(raw);
    const branchwidth = computed ? (m === 0 ? 0 : Math.max(1, raw)) : "undecided";
    yield snap(
        computed
            ? `Done: the branchwidth is ${branchwidth}.`
            : `Frame budget of ${MAX_FRAMES} reached before the full edge set; the branchwidth is undecided.`,
        5,
        {
            subset: full,
            meta: { branchwidth, capped: !computed },
        },
    );
}

const module: AlgorithmModule = {
    id: "branchwidth",
    name: "Branchwidth",
    category: "graph",
    complexity: { time: "O(3^m)", space: "O(2^m)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "index the edges of the graph",
        "for every edge subset, compute its boundary vertices",
        "a subset with at most one edge has width 0",
        "for a larger subset, try every split into two parts",
        "the middle set at a split is the shared boundary; the split costs the largest of the two widths and the middle size, so keep the smallest cost",
        "done: the full edge set's cost is the branchwidth",
    ],
    education: {
        intuition:
            "Branchwidth measures how well the edges of a graph can be organized into a ternary tree so that few vertices are cut by every split. A vertex that appears on both sides of a split must be remembered when the two halves are combined, so the middle set is the real cost of that split. Optimizing over all edge subsets avoids re-solving the same half twice.",
        invariants: [
            "dp[M] is the minimum width of a branch decomposition of the edges in M.",
            "The boundary of M is exactly the set of endpoints of edges in M.",
            "Every split is considered once because the lowest edge of M is fixed on one side.",
            "The middle set of a split is boundary(A) intersect boundary(B).",
        ],
        correctness:
            "Every branch decomposition of M has a top split into two edge sets A and B, and its width is the maximum of the two sub-widths and the middle set. The recurrence takes the minimum of exactly that expression over all splits, so by induction on |M| it returns the minimum over all decompositions. Fixing the lowest edge in A enumerates each unordered split once without losing any. The final call on the full edge set is the definition of branchwidth, with the convention that a nonempty graph has width at least 1.",
        complexityRationale:
            "There are 2^m subsets, and summing the number of submasks over all subsets is 3^m. Boundary computation is O(2^m) using the lowest-bit recurrence. The dp and boundary arrays each use 2^m entries.",
        uses: [
            "Parameterized algorithms that prefer branch decompositions",
            "Planar graph algorithms where branchwidth is small",
            "Teaching the treewidth-branchwidth connection",
        ],
        references: [
            "Robertson and Seymour, Graph minors X: Obstructions to tree-decomposition (1991)",
            "Bodlaender and Thilikos, Treewidth and branchwidth of graphs (1997)",
            "Hicks, Branchwidth and its applications (2002)",
        ],
        workedExample:
            "On a 4-cycle with edges e1, e2, e3, e4, split {e1, e2} from {e3, e4}. Each half is a path and has width 0, while the middle set is the two vertices where the halves meet, so the split costs 2. A different split such as {e1, e3} against {e2, e4} has middle size 4, so the best decomposition has width 2, matching the branchwidth of a cycle.",
    },
};

export default module;
