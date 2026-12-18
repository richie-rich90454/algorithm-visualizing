/**
 * goldberg-radzik-shortest-path.ts – Goldberg-Radzik Shortest Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Goldberg-Radzik finds single-source shortest paths with negative edges but
 * no negative cycles. Each round runs a depth-first search over reachable
 * vertices to get a topological-like order, then relaxes edges in that
 * order so distances propagate quickly. A round with no change certifies
 * optimality. The demo handles edge B to C of weight -1, settling A at 0,
 * B at 2, C at 1, D at 3.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V x E) worst case, fast in practice
 *   Space: O(V + E) for distances and the DFS stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source stays PINK (highlight) during each round.
 *   - Newly reached vertices are ORANGE (visited).
 *   - Relaxed edges flash BLUE (active).
 *   - Final distances are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Handles negative weights without full Bellman-Ford rounds.
 *   - A no-change round is the optimality certificate to teach.
 *   - A final improving edge proves a negative cycle exists.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: Record<string, Array<[string, number]>>; start?: string } | null) ?? {};
    const wadj: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 2],
            ["C", 4],
        ],
        B: [["C", -1]],
        C: [["D", 2]],
        D: [],
    };

    const labels = [
        ...new Set([
            ...Object.keys(wadj),
            ...Object.values(wadj).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeWeightedEdges(wadj);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setE = (a: string, b: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
    };
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    if (labels.length === 0) {
        yield snap("Empty graph – nothing to route.", 0);
        return;
    }
    const start = task.start && wadj[task.start] !== undefined ? task.start : (labels[0] as string);
    const dist = new Map(labels.map((v) => [v, Infinity]));
    const prev = new Map<string, string | null>(labels.map((v) => [v, null]));
    dist.set(start, 0);
    yield snap(
        `Goldberg-Radzik from ${start}: distances set with ${start}=0, relaxing in DFS topological order (negative edges allowed).`,
        0,
        { settled: 0, visits: 0 },
    );
    step += 1;
    for (let round = 1; round <= labels.length; round += 1) {
        const seen = new Set<string>();
        const order: string[] = [];
        const dfs = (u: string): void => {
            seen.add(u);
            for (const [v] of wadj[u] ?? [])
                if (!seen.has(v) && (dist.get(v) as number) < Infinity) dfs(v);
            order.push(u);
        };
        for (const v of labels) if (!seen.has(v) && (dist.get(v) as number) < Infinity) dfs(v);
        yield snap(
            `Round ${round}: DFS order ${[...order].reverse().join(" → ")} over reachable vertices.`,
            1,
            { round, settled: 0, visits: round },
        );
        step += 1;
        let changed = false;
        for (let i = order.length - 1; i >= 0; i -= 1) {
            const u = order[i] as string;
            for (const [v, w] of wadj[u] ?? []) {
                if ((dist.get(u) as number) + w < (dist.get(v) as number)) {
                    dist.set(v, (dist.get(u) as number) + w);
                    prev.set(v, u);
                    changed = true;
                    setE(u, v, "active");
                }
            }
        }
        clr();
        setN(start, "highlight");
        for (const v of labels)
            if ((dist.get(v) as number) < Infinity && v !== start) setN(v, "visited");
        yield snap(
            `Round ${round}: DFS order ${[...order].reverse().join(" → ")} with distances ${labels.map((v) => `${v}=${dist.get(v)}`).join(", ")}${changed ? "" : " with no change, so distances are optimal"}.`,
            2,
            {
                round,
                settled: labels.filter((v) => (dist.get(v) as number) < Infinity).length,
                visits: round,
            },
        );
        step += 1;
        if (!changed) break;
    }
    let negCycle = false;
    for (const u of labels)
        for (const [v, w] of wadj[u] ?? []) {
            if ((dist.get(u) as number) + w < (dist.get(v) as number)) negCycle = true;
        }
    for (const v of labels) if ((dist.get(v) as number) < Infinity) setN(v, "sorted");
    if (!negCycle) {
        yield snap(
            "Post-check over every edge: no edge can still be relaxed, so no negative cycle exists.",
            3,
            { round: labels.length, settled: labels.length, visits: labels.length },
        );
        step += 1;
    }
    yield snap(
        negCycle
            ? "Negative cycle detected through a still-relaxable edge: distances are unbounded."
            : `Final distances from ${start}: ${labels.map((v) => `${v}=${dist.get(v)}`).join(", ")}.`,
        negCycle ? 3 : 4,
        {
            negativeCycle: negCycle,
            settled: labels.length,
            visits: labels.length,
            distance: dist.get(labels[labels.length - 1] as string) as number,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Goldberg-Radzik finds single-source shortest paths when edges may be negative as long as no negative cycle exists. Each round runs a depth-first search over reachable vertices to get an order, then relaxes edges in that order so improvements propagate quickly. A round with no change certifies that all distances are optimal.",
        invariants: [
            "Distances only decrease over successive rounds.",
            "A round with no relaxation means the distance labels satisfy every edge inequality.",
            "If a change persists after enough rounds in a reachable region, a negative cycle exists.",
        ],
        correctness:
            "When no edge can relax a distance, the labels satisfy d[v] at most d[u] plus w for every edge, which is the certificate of shortest paths in the absence of negative cycles, so the distances are optimal. The DFS ordering accelerates propagation but the repeated relaxation still converges to that fixed point.",
        complexityRationale:
            "Each of up to V rounds scans E edges, giving O(V E) worst case, with O(V + E) space for distances and the DFS stack.",
        uses: [
            "Shortest paths with negative edges but no negative cycles",
            "A practical alternative to Bellman-Ford",
            "Difference-constraint systems and scheduling models",
        ],
        references: [
            "Goldberg and Radzik, A Heuristic Improvement of the Bellman-Ford Algorithm (1993)",
            "Bellman, On a Routing Problem (1958)",
        ],
        workedExample:
            "For edges A-B 2, B-C -1, and C-D 2, the DFS order lets one round propagate A 0, B 2, C 1, D 3. A following round changes nothing, certifying optimality; a negative cycle would keep producing decreases.",
    },
    id: "goldberg-radzik-shortest-path",
    name: "Goldberg–Radzik Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(V·E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 2],
                ["C", 4],
            ],
            B: [["C", -1]],
            C: [["D", 2]],
            D: [],
        },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dist[s] ← 0, dist[v] ← infinite for v not equal to s",
        "DFS over reachable vertices for topological order",
        "relax edges in that order, repeating rounds until one changes nothing",
        "one more check: an improvement now means a negative cycle",
        "done: report final distances from source s",
    ],
};

export default module;
