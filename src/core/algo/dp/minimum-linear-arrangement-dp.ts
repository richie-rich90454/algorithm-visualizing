/**
 * minimum-linear-arrangement-dp.ts - Minimum Linear Arrangement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linear arrangement places the vertices in a line; its cost is the sum of
 * |position(u) - position(v)| over all edges. For an edge, that distance is
 * exactly the number of cuts between the two endpoints that it crosses. So if
 * a prefix P holds the first |P| vertices,
 *
 *   cost = sum over prefixes P of cut(P),
 *
 * where cut(P) counts edges with one endpoint in P. This turns the problem
 * into a subset DP:
 *
 *   dp[P] = min over v in P of dp[P - v] + cut(P - v).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E))
 *   Space: O(2^V) for the table and parent pointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already placed in the prefix are active.
 *   - The candidate last vertex is comparing.
 *   - Edges crossing the current cut are highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The optimum is at most the cost of any heuristic ordering.
 *   - Reversing an arrangement does not change its cost.
 *   - A path has an optimal arrangement equal to its natural order.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.adjacency ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "D", "E"],
        D: ["B", "C"],
        E: ["C"],
    };

    const vertices = Object.keys(adjacency).sort().slice(0, 15);
    const known = new Set(vertices);
    const nodes = makeGraphNodes(vertices);
    const indexOf = new Map(vertices.map((vertex, index) => [vertex, index] as const));

    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!known.has(b) || a === b) {
                continue;
            }
            const key = [a, b].sort().join("|");
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            pairs.push([a, b]);
        }
    }
    const edgeMasks = pairs.map(
        ([a, b]) => (1 << (indexOf.get(a) ?? 0)) | (1 << (indexOf.get(b) ?? 0)),
    );
    const visualEdges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const n = vertices.length;
    const full = (1 << n) - 1;
    const cut = new Array<number>(full + 1).fill(0);
    for (let mask = 0; mask <= full; mask += 1) {
        let count = 0;
        for (const edgeMask of edgeMasks) {
            const touches = (mask & edgeMask) !== 0;
            const contains = (mask & edgeMask) === edgeMask;
            if (touches && !contains) {
                count += 1;
            }
        }
        cut[mask] = count;
    }

    const dp = new Array<number>(full + 1).fill(Number.POSITIVE_INFINITY);
    const parent = new Array<number>(full + 1).fill(-1);
    dp[0] = 0;

    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        mask: number,
        chosen: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const bit = 1 << (indexOf.get(String(node.value)) ?? 0);
            if (chosen >= 0 && (bit & (1 << chosen)) !== 0) {
                node.state = "comparing";
            } else if ((mask & bit) !== 0) {
                node.state = "active";
            } else {
                node.state = "unvisited";
            }
        }
        for (const edge of visualEdges) {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            const inA = (mask & (1 << (indexOf.get(a) ?? 0))) !== 0;
            const inB = (mask & (1 << (indexOf.get(b) ?? 0))) !== 0;
            edge.state = inA !== inB ? "comparing" : inA && inB ? "active" : "idle";
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                subset: vertices.filter((_v, index) => (mask & (1 << index)) !== 0),
                cut: cut[mask] ?? 0,
                dp: Number.isFinite(dp[mask] ?? Number.POSITIVE_INFINITY) ? dp[mask] : null,
                ...meta,
            },
        };
    };

    yield snapshot(0, `Minimum linear arrangement on ${n} vertices.`, 0, -1);
    yield snapshot(
        1,
        `Precomputed cut sizes for all ${full + 1} subsets (full cut ${cut[full] ?? 0}).`,
        0,
        -1,
    );
    yield snapshot(2, "Base case dp[0] = 0.", 0, -1);

    for (let mask = 1; mask <= full; mask += 1) {
        yield snapshot(3, `Fill dp for subset ${mask.toString(2).padStart(n, "0")}.`, mask, -1);
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) === 0) {
                continue;
            }
            yield snapshot(4, `Try ${vertices[v]} as the last vertex of the prefix.`, mask, v);
            const previous = mask ^ (1 << v);
            const candidate = (dp[previous] ?? Number.POSITIVE_INFINITY) + (cut[previous] ?? 0);
            yield snapshot(
                5,
                `Candidate dp[${previous}] + cut[${previous}] = ${candidate}.`,
                mask,
                v,
                {
                    candidate,
                },
            );
            if (candidate < (dp[mask] ?? Number.POSITIVE_INFINITY)) {
                dp[mask] = candidate;
                parent[mask] = v;
                yield snapshot(6, `Improved dp[${mask}] to ${candidate}.`, mask, v, {
                    candidate,
                });
            }
        }
    }

    const order: string[] = [];
    let mask = full;
    while (mask > 0) {
        const v = parent[mask] ?? -1;
        if (v < 0) {
            break;
        }
        order.unshift(vertices[v]!);
        mask ^= 1 << v;
        yield snapshot(7, `Reconstruct: ${order.join(" < ")}.`, mask, -1, {
            order,
        });
    }

    // Mark the final order on the vertices.
    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snapshot(8, `Optimal order ${order.join(" < ")} with cost ${dp[full]}.`, full, -1, {
        order,
        cost: dp[full],
    });
}

const module: AlgorithmModule = {
    id: "minimum-linear-arrangement-dp",
    name: "Minimum Linear Arrangement (Subset DP)",
    category: "dynamic-programming",
    complexity: { time: "O(2^V * (V + E))", space: "O(2^V)" },
    defaultInput: {
        adjacency: {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "D", "E"],
            D: ["B", "C"],
            E: ["C"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the vertex list and the undirected edge masks",
        "cut[P] <- number of edges with exactly one endpoint in P",
        "set dp[0] <- 0 and every other dp <- infinity",
        "for each nonempty subset P in increasing order",
        "  for each vertex v in P",
        "    candidate <- dp[P - v] + cut[P - v]",
        "    if candidate < dp[P]: dp[P] <- candidate and parent[P] <- v",
        "reconstruct the order by following parent pointers from the full set",
        "report the order and its cost dp[full]",
    ],
    education: {
        intuition:
            "Every edge pays one unit for each boundary it crosses, so the total cost is the sum of the cut sizes of the successive prefixes. Choosing an order is the same as choosing a chain of subsets, one vertex at a time, which is exactly what the subset DP explores.",
        invariants: [
            "dp[P] is the minimum prefix cost for arranging exactly the vertices of P first.",
            "The recurrence only removes one vertex, so P - v is a smaller subset already solved.",
            "The final answer is the cost of the full prefix chain, which counts each cut once per crossed edge.",
        ],
        correctness:
            "For any ordering of P, look at its last vertex v. The prefixes before v are an ordering of P - v, and the new term is cut(P - v). Taking the minimum over v covers every ordering, so dp[P] is optimal by induction on |P|.",
        complexityRationale:
            "Cut sizes are computed by scanning all edges for each of the 2^V subsets, and the DP tries at most V vertices per subset. Parent pointers and the table each take 2^V entries, and the graph takes O(V + E).",
        uses: [
            "VLSI placement and graph drawing",
            "Seriation of sparse matrices before factorization",
            "Evaluating the quality of bandwidth or profile heuristics",
        ],
        references: [
            "Diaz, Petit and Serna, A survey of graph layout problems, ACM Computing Surveys 2002",
            "Garey and Johnson, Computers and Intractability, problem GT42",
        ],
        workedExample:
            "On a path A-B-C-D the order A,B,C,D has cuts 1, 2, 1 for a total 4, which equals the edge lengths 1+1+1. Reversing it gives the same total, and no order does better because each of the three edges has distance at least 1.",
    },
};

export default module;
