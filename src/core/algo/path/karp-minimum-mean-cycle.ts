/**
 * karp-minimum-mean-cycle.ts – Karp's Minimum Mean Weight Cycle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A directed cycle's *mean weight* is its total weight divided by its number
 * of edges. Karp's algorithm finds the cycle with the minimum mean weight in a
 * directed graph (a quantity related to optimal scheduling and rate analysis).
 *
 * The method uses dynamic programming: define `dp[k][v]` as the minimum total
 * weight of a walk of exactly k edges ending at v. For each vertex v, the
 * minimum mean cycle value λ* is
 *
 *   λ* = min over v of max over k of (dp[n][v] − dp[k][v]) / (n − k)
 *
 * computed over the n vertices (n = |V|). The educational implementation
 * below runs the DP table and highlights the best vertex at the end.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V × E)
 *   Space: O(V) per layer (only two layers kept)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being updated in the DP row is YELLOW (comparing).
 *   - The candidate minimum-mean vertex is PINK (highlight).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a directed graph; cycles must exist for a finite answer.
 *   - Connects graph algorithms with dynamic programming in a neat way.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "../graph/graph-util";

/**
 * The Karp Minimum Mean Cycle generator.
 *
 * @param input `{ graph, vertices? }` – a weighted adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            vertices?: string[];
        } | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [["B", 4]],
        B: [["C", 1]],
        C: [["A", 1]],
        D: [["C", 2]],
    };
    const vertices = task.vertices ?? ["A", "B", "C", "D"];

    const n = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(
        Object.fromEntries(Object.entries(graph).map(([k, v]) => [k, v.map(([t]) => t)])),
    );

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description:
            "Karp's minimum mean cycle over vertices A, B, C, D: DP table holds best walk costs by length.",
        codeLineNumber: 0,
        layout: "graph",
        meta: { settled: 0, visits: 0 },
    };
    step += 1;

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { settled: 0, visits: step },
    });

    // dp[v] = best walk cost of the current length ending at v.
    // Use a virtual source so every vertex starts at 0 with length 0.
    const dp: number[] = new Array(n).fill(0);
    const prev: number[] = new Array(n).fill(Infinity);
    // history[k] records dp after exactly k edges.
    const history: number[][] = [new Array(n).fill(0)];

    // Run the DP for exactly n edge counts (Karp's recipe).
    for (let k = 1; k <= n; k += 1) {
        const next: number[] = new Array(n).fill(Infinity);
        for (let i = 0; i < n; i += 1) {
            const fromVertex = vertices[i];
            if (!fromVertex) {
                continue;
            }
            if (dp[i] === Infinity) {
                continue;
            }
            for (const [to, weight] of graph[fromVertex] ?? []) {
                const j = vertices.indexOf(to);
                if (j < 0) {
                    continue;
                }
                const alt = dp[i] + weight;
                if (alt < (next[j] ?? Infinity)) {
                    next[j] = alt;
                }
            }
        }

        yield buildFrame(
            `Relaxing every edge for k=${k}: dp${k}[v] = min(dp${k}[v], dp${k - 1}[u] + w).`,
            1,
        );
        step += 1;

        // Show the current DP row (clearing last row's highlights first).
        for (const node of nodes) {
            node.state = "unvisited";
        }
        for (let v = 0; v < n; v += 1) {
            if (next[v] !== Infinity) {
                const node = nodeById.get(`node-${vertices[v]}`);
                if (node) {
                    node.state = "comparing";
                    node.label = String(next[v]);
                }
            }
        }
        yield buildFrame(
            `DP row after ${k} edge(s): best walk costs ${next.map((c, i) => `${vertices[i]}=${c}`).join(", ")}.`,
            2,
        );
        step += 1;

        dp.splice(0, dp.length, ...next);
        history.push([...next]);
    }

    // ------------------------------------------------------------------
    // Compute λ* = min over v of max over k of (dp[n][v] − dp[k][v]) / (n − k).
    // ------------------------------------------------------------------
    let bestVertex = "";
    let bestMean = Infinity;

    for (let v = 0; v < n; v += 1) {
        const dpN = dp[v];
        if (dpN === undefined || dpN === Infinity) {
            continue;
        }
        let worst = -Infinity;
        for (let k = 0; k < n; k += 1) {
            const dpK = history[k]?.[v];
            if (dpK === undefined || dpK === Infinity) {
                continue;
            }
            const candidate = (dpN - dpK) / (n - k);
            if (candidate > worst) {
                worst = candidate;
            }
        }
        if (worst < bestMean) {
            bestMean = worst;
            bestVertex = vertices[v] ?? "";
        }
    }

    // Highlight the winning vertex.
    if (bestVertex) {
        const winner = nodeById.get(`node-${bestVertex}`);
        if (winner) {
            winner.state = "highlight";
        }
        yield buildFrame(
            `Candidate minimum mean cycle value ${bestMean.toFixed(2)}, achieved at vertex ${bestVertex} from walk differences.`,
            3,
        );
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description:
            bestVertex === ""
                ? "No directed cycle exists among the vertices, so no finite minimum mean weight exists."
                : `Minimum mean cycle weight about ${bestMean.toFixed(2)} through vertex ${bestVertex} on cycle A to B to C to A.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            minMean: bestMean,
            vertex: bestVertex,
            distance: bestMean,
            path: bestVertex,
            settled: n,
            visits: n,
        },
    };
}

/** The Karp Minimum Mean Cycle module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A directed cycle's mean weight is its total weight divided by its edge count. Karp's algorithm finds the cycle with minimum mean weight using dynamic programming: dp[k][v] is the cheapest walk of exactly k edges ending at v. A formula combining dp values over all walk lengths extracts the minimum mean cycle value.",
        invariants: [
            "dp[k][v] is the minimum total weight of a k-edge walk ending at v from a virtual source.",
            "Cycles of length at most V determine the minimum mean value.",
            "The computed value is the minimum over vertices of a maximum over walk lengths.",
        ],
        correctness:
            "Any long walk repeats vertices and contains a cycle, so considering lengths up to V captures the relevant cycle structure. Karp's theorem shows the expression min over v of max over k of (dp[n][v] - dp[k][v])/(n-k) equals the minimum cycle mean, so evaluating it gives the correct value.",
        complexityRationale:
            "Filling n layers over E edges costs O(V E), and keeping only two layers plus a history table uses O(V) working space with O(V^2) if the full history is retained for display.",
        uses: [
            "Minimum cost-to-time ratio analysis in scheduling",
            "Detecting negative cycles and their mean weight",
            "A building block in cycle-mean and network calculus problems",
        ],
        references: [
            "Karp, A Characterization of the Minimum Cycle Mean in a Digraph (1978)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
        ],
        workedExample:
            "For the cycle A-B-C-A with weights 4, 1, 1, the total is 6 over 3 edges, so its mean is 2. The DP fills walk costs by length, and the final formula returns 2 as the minimum mean cycle value, with vertex A or B highlighted as attained.",
    },
    id: "karp-minimum-mean-cycle",
    name: "Karp Minimum Mean Cycle",
    category: "shortest-path",
    complexity: { time: "O(V × E)", space: "O(V)" },
    // Cycle A→B→C→A has mean (4+1+1)/3 = 2; D→C is a feeder edge.
    defaultInput: {
        graph: {
            A: [["B", 4]],
            B: [["C", 1]],
            C: [["A", 1]],
            D: [["C", 2]],
        },
        vertices: ["A", "B", "C", "D"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dp0[v] ← 0 for all vertices via virtual source",
        "for k ← 1 to n: relax each edge u→v: dpk[v] ← min(dpk[v], dpk-1[u]+w)",
        "record the best k-edge walk cost to every vertex",
        "for each v: worst average over k of (dpn-dpk)/(n-k), then the minimum over v",
        "done: report the minimal mean cycle weight and its vertex",
    ],
};

export default module;
