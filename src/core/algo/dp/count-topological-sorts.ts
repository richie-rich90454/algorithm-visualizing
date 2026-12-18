/**
 * count-topological-sorts.ts – Counting Topological Orders
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts how many linear extensions a directed acyclic graph has. A subset
 * DP builds every valid prefix: dp[mask] is the number of orders of exactly
 * the vertices in mask that respect all edges. A vertex may be appended when
 * every predecessor already sits in the mask, so the final answer is
 * dp[full set].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 2^n) – every mask tries each vertex
 *   Space: O(2^n) – one count per subset
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already placed in the prefix are GREEN (visited).
 *   - The vertex being appended is YELLOW (comparing).
 *   - Vertices that are currently eligible are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A cyclic graph yields zero because no mask ever becomes full.
 *   - Counts are exact integers for the sizes shown.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = [number, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; edges?: Edge[] } | null) ?? {};
    // shortcut: subset DP is exponential, cap n so frame count stays bounded
    const n = Math.min(Math.max(Math.floor(Number(task.n ?? 5)) || 0, 0), 18);
    const rawEdges: Edge[] = task.edges ?? [
        [0, 2],
        [1, 2],
        [2, 3],
        [2, 4],
    ];
    const edges: Edge[] = [];
    const seenEdge = new Set<string>();
    for (const [u, v] of rawEdges) {
        if (u < 0 || v < 0 || u >= n || v >= n || u === v) continue;
        const key = `${u}-${v}`;
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);
        edges.push([u, v]);
    }

    const pred = new Array<number>(n).fill(0);
    for (const [u, v] of edges) {
        pred[v] = (pred[v] ?? 0) | (1 << u);
    }

    const level = new Array<number>(n).fill(0);
    for (let iter = 0; iter < n; iter += 1) {
        let changed = false;
        for (const [u, v] of edges) {
            const candidate = (level[u] ?? 0) + 1;
            if ((level[v] ?? 0) < candidate) {
                level[v] = candidate;
                changed = true;
            }
        }
        if (!changed) break;
    }
    const perLevel = new Map<number, number>();
    const position = new Array<number>(n).fill(0);
    for (let v = 0; v < n; v += 1) {
        const depth = level[v] ?? 0;
        const seen = perLevel.get(depth) ?? 0;
        position[v] = seen;
        perLevel.set(depth, seen + 1);
    }

    const nodeState = (
        v: number,
        mask: number,
        current: number,
        eligible: Set<number>,
    ): EntityState => {
        if (v === current) return "comparing";
        if ((mask & (1 << v)) !== 0) return "visited";
        if (eligible.has(v)) return "highlight";
        return "unvisited";
    };

    const makeNodes = (mask: number, current: number, eligible: Set<number>): VisualEntity[] =>
        Array.from({ length: n }, (_, v) => ({
            id: `v-${v}`,
            type: "node" as const,
            label: String(v),
            value: v,
            state: nodeState(v, mask, current, eligible),
            x: 80 + (level[v] ?? 0) * 110,
            y: 80 + (position[v] ?? 0) * 80,
            width: 0,
            height: 0,
            metadata: { vertex: v },
        }));

    const makeEdges = (mask: number, current: number): VisualEdge[] =>
        edges.map(([u, v]) => {
            const placed = (mask & (1 << u)) !== 0 && (mask & (1 << v)) !== 0;
            return {
                id: `e-${u}-${v}`,
                sourceId: `v-${u}`,
                targetId: `v-${v}`,
                label: "",
                state: v === current ? "active" : placed ? "path" : "idle",
                directed: true,
            };
        });

    let step = 0;
    const emit = (
        mask: number,
        current: number,
        eligible: Set<number>,
        description: string,
        codeLineNumber: number,
        ways: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(mask, current, eligible),
        edges: makeEdges(mask, current),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { mask, ways },
    });

    yield emit(0, -1, new Set(), `DAG with ${n} vertices and ${edges.length} edges.`, 0, 0);

    const size = 1 << n;
    const dp = new Array<number>(size).fill(0);
    dp[0] = 1;
    yield emit(0, -1, new Set(), "Empty prefix has one ordering.", 1, 1);

    for (let mask = 0; mask < size; mask += 1) {
        const ways = dp[mask] ?? 0;
        yield emit(
            mask,
            -1,
            new Set(),
            `Mask ${mask.toString(2).padStart(n, "0")}: ${ways} ordering(s) so far.`,
            2,
            ways,
        );
        if (ways === 0) continue;

        const eligible: number[] = [];
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) !== 0) continue;
            if (((pred[v] ?? 0) & mask) === (pred[v] ?? 0)) eligible.push(v);
        }
        const eligibleSet = new Set(eligible);
        yield emit(
            mask,
            -1,
            eligibleSet,
            eligible.length > 0
                ? `Eligible next vertices: ${eligible.join(", ")}.`
                : "No vertex can extend this prefix.",
            3,
            ways,
        );

        for (const v of eligible) {
            const next = mask | (1 << v);
            dp[next] = (dp[next] ?? 0) + ways;
            yield emit(
                mask,
                v,
                new Set(),
                `Append ${v}: dp[${next}] becomes ${dp[next]}.`,
                4,
                dp[next] ?? 0,
            );
        }

        yield emit(mask, -1, new Set(), `Mask ${mask} is complete.`, 5, ways);
    }

    const full = size - 1;
    yield emit(
        full,
        -1,
        new Set(),
        `Total topological orderings = ${dp[full] ?? 0}.`,
        6,
        dp[full] ?? 0,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A topological order lists vertices so every edge points forward. To count them, build orders one prefix at a time. A prefix is described only by its set of vertices, because the internal order already respects the edges and the next vertex only needs its predecessors present. That makes dp over subsets exact.",
        invariants: [
            "dp[mask] counts valid orderings of exactly the vertices in mask.",
            "A vertex can be appended only when all of its predecessors are in mask.",
            "dp[0] is one, the empty ordering.",
        ],
        correctness:
            "Every valid ordering has a unique sequence of prefixes, and the last vertex of each prefix is appended only if its predecessors came earlier. Conversely, every transition appends a legal vertex, so each counted sequence is a valid ordering. The recurrence therefore counts each ordering exactly once, and dp[full] is the total.",
        complexityRationale:
            "There are 2^n subsets, and each scans n vertices for eligibility and extensions, giving O(n 2^n) time. The dp table holds one integer per subset, so space is O(2^n).",
        uses: [
            "Counting valid build or dependency orders",
            "Measuring how much slack a schedule has",
            "A compact example of subset DP",
        ],
        references: [
            "Kahn, Topological sorting of large networks, CACM 1962",
            "Lawler, Combinatorial Optimization: Networks and Matroids",
        ],
        workedExample:
            "With vertices 0..4 and edges 0->2, 1->2, 2->3, 2->4, vertices 0 and 1 may come first in either order, then 2, then 3 and 4 in either order, for 2 * 2 = 4 orderings.",
    },
    id: "count-topological-sorts",
    name: "Counting Topological Orders",
    category: "dynamic-programming",
    complexity: { time: "O(n · 2^n)", space: "O(2^n)" },
    defaultInput: {
        n: 5,
        edges: [
            [0, 2],
            [1, 2],
            [2, 3],
            [2, 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start: read DAG with n vertices and directed edges u -> v",
        "dp[0] <- 1; every other dp[mask] <- 0",
        "for mask <- 0 to 2^n - 1:",
        "  for each vertex v not in mask whose predecessors all lie in mask:",
        "    dp[mask with v added] <- dp[mask with v added] + dp[mask]",
        "  record dp[mask] once all additions out of it are made",
        "answer <- dp[full set], the number of topological orders",
    ],
};

export default module;
