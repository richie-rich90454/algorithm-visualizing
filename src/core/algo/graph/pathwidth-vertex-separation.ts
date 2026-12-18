/**
 * pathwidth-vertex-separation.ts – Exact Pathwidth by Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The pathwidth of a graph measures how close it is to a path-shaped
 * decomposition. A equivalent formulation is the vertex separation number:
 * arrange the vertices in a line v1, …, vn and, for each prefix, count the
 * vertices in the prefix that still have a neighbor in the suffix. The
 * maximum of that count over all prefixes is the separation of the ordering,
 * and pathwidth is the minimum over all orderings.
 *
 * Because the cost of a prefix depends only on the set of vertices in it, we
 * can compute the optimum over all 2^n subsets:
 *
 *   dp[∅] = 0
 *   dp[S] = min over v in S of max(dp[S − v], boundary(S))
 *
 * where boundary(S) counts vertices of S with a neighbor outside S. The last
 * vertex v of an optimal ordering of S is the one attaining the minimum, which
 * also lets us reconstruct the ordering.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n)
 *   Space: O(2^n) for the dp and choice tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current prefix are ORANGE (visited).
 *   - Prefix vertices on the boundary are YELLOW (comparing).
 *   - Edges crossing the cut are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Paths have pathwidth 1, cycles have pathwidth 2.
 *   - Complete graphs have pathwidth n − 1.
 *   - Pathwidth is at least the treewidth and at most O(log n) times it.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "F", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E", "A"],
        E: ["D", "F"],
        F: ["E", "A"],
    };
    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const n = labels.length;
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacency);
    const index = new Map(labels.map((label, i) => [label, i]));

    // shortcut: the exact DP is 2^n, so refuse inputs above 16 vertices.
    if (n > 16) {
        yield {
            stepNumber: 0,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `Exact subset DP needs 2^${n} states; the input cap is 16 vertices, so no pathwidth is computed.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { pathwidth: "undecided", capped: true, vertices: n },
        };
        return;
    }

    const masks = labels.map((label) => {
        let mask = 0;
        for (const neighbor of adjacency[label] ?? []) {
            const j = index.get(neighbor);
            if (j !== undefined) {
                mask |= 1 << j;
            }
        }
        return mask;
    });
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if ((masks[i] as number) & (1 << j)) {
                masks[j] = (masks[j] as number) | (1 << i);
            }
        }
    }

    const boundary = (subset: number): number => {
        let count = 0;
        for (let v = 0; v < n; v += 1) {
            if ((subset >> v) & 1 && (masks[v] as number) & ~subset) {
                count += 1;
            }
        }
        return count;
    };

    const subsetLabels = (subset: number): string[] => labels.filter((_, i) => (subset >> i) & 1);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        subset: number,
        extra: Record<string, number | string | boolean> = {},
        focus = -1,
    ): VisualFrame => {
        const boundaryMask = (() => {
            let mask = 0;
            for (let v = 0; v < n; v += 1) {
                if ((subset >> v) & 1 && (masks[v] as number) & ~subset) {
                    mask |= 1 << v;
                }
            }
            return mask;
        })();
        const entities = nodes.map((node, i) => {
            let state = node.state;
            if (i === focus) {
                state = "active";
            } else if ((boundaryMask >> i) & 1) {
                state = "comparing";
            } else if ((subset >> i) & 1) {
                state = "visited";
            } else {
                state = "unvisited";
            }
            return { ...node, state };
        });
        const visualEdges = edges.map((edge) => {
            const source = index.get(edge.sourceId.replace("node-", "")) ?? -1;
            const target = index.get(edge.targetId.replace("node-", "")) ?? -1;
            const crosses =
                source >= 0 && target >= 0 && ((subset >> source) & 1) !== ((subset >> target) & 1);
            return { ...edge, state: crosses ? ("active" as const) : ("idle" as const) };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                subset: subsetLabels(subset).join(""),
                boundary: boundary(subset),
                size: subsetLabels(subset).length,
                ...extra,
            },
        };
    };

    if (n === 0) {
        yield {
            stepNumber: step++,
            entities: [],
            edges: [],
            description: "Empty graph – the pathwidth is 0.",
            codeLineNumber: 6,
            layout: "graph",
            meta: { pathwidth: 0 },
        };
        return;
    }

    yield snap("Read the graph and number the vertices in the given order.", 0, 0);

    const full = (1 << n) - 1;
    const dp = new Array<number>(1 << n).fill(Number.POSITIVE_INFINITY);
    const choice = new Array<number>(1 << n).fill(-1);
    dp[0] = 0;

    yield snap("The empty prefix has boundary 0, so dp[∅] = 0.", 2, 0, { dp: 0 });
    yield snap("Boundary(S) counts prefix vertices that still touch the suffix.", 1, 0);

    for (let subset = 1; subset <= full; subset += 1) {
        const cut = boundary(subset);
        yield snap(`Examine ${subsetLabels(subset).join("")} with boundary ${cut}.`, 3, subset, {
            cut,
        });
        let best = Number.POSITIVE_INFINITY;
        let bestVertex = -1;
        for (let v = 0; v < n; v += 1) {
            if (((subset >> v) & 1) === 0) {
                continue;
            }
            const previous = dp[subset ^ (1 << v)] as number;
            const cost = Math.max(previous, cut);
            if (cost < best) {
                best = cost;
                bestVertex = v;
            }
        }
        dp[subset] = best;
        choice[subset] = bestVertex;
        yield snap(
            `Best last vertex is ${labels[bestVertex] ?? "?"}: dp = ${best}.`,
            4,
            subset,
            { dp: best, last: labels[bestVertex] ?? "" },
            bestVertex,
        );
    }

    const order: string[] = [];
    let subset = full;
    while (subset !== 0) {
        const v = choice[subset] as number;
        if (v < 0) {
            break;
        }
        order.push(labels[v] as string);
        yield snap(`Recover ${labels[v] ?? "?"} as the last vertex of this prefix.`, 5, subset, {
            last: labels[v] ?? "",
        });
        subset ^= 1 << v;
    }
    order.reverse();

    const pathwidth = dp[full] as number;
    yield snap(`Done – the pathwidth is ${pathwidth}.`, 6, full, {
        pathwidth,
        order: order.join(" → "),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sweep a cut from left to right across a vertex ordering. Some vertices already placed still have neighbors not yet placed, and those open vertices must be remembered by any path decomposition. The largest number of open vertices is the vertex separation of the ordering, and pathwidth is the best achievable over all orderings. A subset DP can try all prefixes at once because the future depends only on which vertices are already placed.",
        invariants: [
            "dp[S] is the minimum separation over all orderings whose prefix set is exactly S.",
            "boundary(S) depends only on S, not on the order inside S.",
            "The last vertex of an optimal ordering of S is recorded in choice[S].",
        ],
        correctness:
            "For any ordering of S, look at its last vertex v. The prefixes before v form an ordering of S − v with separation at least dp[S − v], and the final prefix S contributes boundary(S). Hence the ordering costs at least max(dp[S − v], boundary(S)), and choosing the minimizing v attains it by appending v to an optimal ordering of S − v. Induction over |S| proves the recurrence, and the empty prefix is the base. Following choice reconstructs an ordering whose separation is dp[V], which is the vertex separation number and therefore the pathwidth.",
        complexityRationale:
            "There are 2^n subsets, and each examines at most n candidate last vertices, plus O(n) work to compute the boundary, so the time is O(2^n · n). The dp and choice tables each hold 2^n entries.",
        uses: [
            "Exact solutions for small graphs and kernelization benchmarks",
            "Parameterized algorithms that are FPT in pathwidth",
            "Register allocation and VLSI layout heuristics",
            "Comparing against pathwidth heuristics and lower bounds",
        ],
        references: [
            "N. Robertson and P. D. Seymour, Graph minors I, 1983 (pathwidth)",
            "N. G. Kinnersley, The vertex separation number of a graph equals its path-width, 1992",
            "H. L. Bodlaender, A partial k-arboretum of graphs with bounded treewidth, 1998",
        ],
        workedExample:
            "On a path A-B-C-D the ordering itself has separation 1: every prefix has exactly one vertex with an edge to the suffix. No ordering can do better unless the graph has no edges, so the pathwidth is 1. On a 4-cycle, any prefix can open at most two vertices, and the ordering A, B, C, D attains 2.",
    },
    id: "pathwidth-vertex-separation",
    name: "Pathwidth (Vertex Separation)",
    category: "graph",
    complexity: { time: "O(2^n · n)", space: "O(2^n)" },
    defaultInput: {
        graph: {
            A: ["B", "F", "D"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E", "A"],
            E: ["D", "F"],
            F: ["E", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "order the vertices v1 … vn and track a growing prefix",
        "let boundary(S) be vertices in S with a neighbor outside S",
        "dp[empty] ← 0",
        "for each nonempty subset S of vertices",
        "  dp[S] ← min over v in S of max(dp[S − v], boundary(S))",
        "recover the ordering by following the chosen last vertex",
        "done: the pathwidth equals dp[all vertices]",
    ],
};

export default module;
