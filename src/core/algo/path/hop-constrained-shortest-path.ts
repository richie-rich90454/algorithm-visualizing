/**
 * hop-constrained-shortest-path.ts – Shortest Path with a Hop Limit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the cheapest route from s to t that uses at most K edges. A layered
 * dynamic program stores dist[h][v], the least cost of reaching v with
 * exactly h edges. Each layer relaxes every edge from the previous layer,
 * and the answer is the best value seen at t across all layers up to K.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K · E) – one full edge scan per hop layer
 *   Space: O(K · V) for the distance and predecessor layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices relaxed in the current layer are YELLOW (comparing).
 *   - Edges that improve a value are BLUE (active).
 *   - The winning route is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The hop limit makes this different from plain Dijkstra: the cheapest
 *     path may be disqualified because it is too long in edges.
 *   - Negative edge weights are allowed as long as no negative cycle is
 *     reachable within K hops, because layers bound the number of edges.
 *   - With K = V − 1 the answer matches Bellman-Ford on a graph without
 *     negative cycles.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
            maxEdges?: number;
        } | null) ?? {};
    const wadj: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 2],
            ["C", 6],
        ],
        B: [
            ["C", 1],
            ["D", 4],
        ],
        C: [["D", 1]],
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
        yield snap("Empty graph – no route to search for.", 0);
        return;
    }

    const start = task.start && wadj[task.start] !== undefined ? task.start : (labels[0] as string);
    const target = task.target ?? labels[labels.length - 1] ?? start;
    const K = Math.max(0, Math.min(8, Math.floor(task.maxEdges ?? 2)));

    const dist = new Map<string, number[]>(
        labels.map((v) => [v, new Array<number>(K + 1).fill(Infinity)]),
    );
    const parent = new Map<string, Array<string | null>>(
        labels.map((v) => [v, new Array<string | null>(K + 1).fill(null)]),
    );
    (dist.get(start) as number[])[0] = 0;

    yield snap(
        `Hop-constrained shortest path from ${start} to ${target} using at most ${K} edges.`,
        0,
        { maxEdges: K, hops: 0, distance: -1, relaxations: 0 },
    );
    step += 1;

    let relaxations = 0;
    for (let h = 1; h <= K; h += 1) {
        clr();
        yield snap(`Building hop layer ${h} of ${K}.`, 1, {
            maxEdges: K,
            hops: h,
            distance: -1,
            relaxations,
        });
        step += 1;

        let improved = 0;
        for (const u of labels) {
            const base = (dist.get(u) as number[])[h - 1] as number;
            if (base === Infinity) continue;
            for (const [v, w] of wadj[u] ?? []) {
                const candidate = base + w;
                if (candidate < ((dist.get(v) as number[])[h] as number)) {
                    (dist.get(v) as number[])[h] = candidate;
                    (parent.get(v) as Array<string | null>)[h] = u;
                    setE(u, v, "active");
                    improved += 1;
                    relaxations += 1;
                }
            }
        }

        yield snap(
            improved > 0
                ? `Scanning edges into layer ${h}: ${improved} transition(s) improved.`
                : `Scanning edges into layer ${h}: no transition improved.`,
            2,
            { maxEdges: K, hops: h, distance: -1, relaxations },
        );
        step += 1;

        if (improved > 0) {
            yield snap(`Layer ${h} recorded ${improved} improved cost(s).`, 3, {
                maxEdges: K,
                hops: h,
                distance: (dist.get(target) as number[])[h] ?? -1,
                relaxations,
            });
            step += 1;
        }

        const reachable = (dist.get(target) as number[])[h] as number;
        if (reachable < Infinity) {
            setN(target, "comparing");
            yield snap(
                `${target} is reachable in exactly ${h} edge(s) at cost ${reachable}.`,
                4,
                { maxEdges: K, hops: h, distance: reachable, relaxations },
            );
            step += 1;
        }

        if (h === K) {
            yield snap(`All ${K} hop layers are built.`, 5, {
                maxEdges: K,
                hops: K,
                distance: -1,
                relaxations,
            });
            step += 1;
        }
    }

    let bestHop = 0;
    let best = Infinity;
    for (let h = 0; h <= K; h += 1) {
        const d = (dist.get(target) as number[])[h] as number;
        if (d < best) {
            best = d;
            bestHop = h;
        }
    }

    clr();
    if (best < Infinity) {
        let cursor: string | null = target;
        let hop = bestHop;
        const route: string[] = [];
        while (cursor !== null && hop >= 0) {
            route.unshift(cursor);
            const prev: string | null = (parent.get(cursor) as Array<string | null>)[hop] ?? null;
            if (prev !== null) setE(prev, cursor, "sorted");
            cursor = prev;
            hop -= 1;
        }
        for (const v of route) setN(v, "path");
        yield snap(
            `Best route within ${K} hops: ${route.join(" → ")} costs ${best} using ${bestHop} edge(s).`,
            6,
            { maxEdges: K, hops: bestHop, distance: best, relaxations },
        );
    } else {
        yield snap(`No route from ${start} to ${target} fits within ${K} hops.`, 6, {
            maxEdges: K,
            hops: 0,
            distance: -1,
            relaxations,
        });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep one distance table per hop count. Layer h is filled only from layer h − 1, so every value describes a route with exactly h edges. Taking the best value at the target over all layers gives the cheapest route that respects the hop limit.",
        invariants: [
            "dist[h][v] is the minimum cost of a walk from s to v with exactly h edges.",
            "Layer h is finalized before layer h + 1 is relaxed.",
            "Every stored predecessor chain has exactly h edges.",
        ],
        correctness:
            "Any walk with h edges ends with some last edge u → v, and its cost is the cost of an (h − 1)-edge walk to u plus that edge. The layer relaxation takes the minimum over exactly these possibilities, so by induction each layer is correct. The answer is the minimum over all allowed hop counts, which is precisely the best hop-constrained route.",
        complexityRationale:
            "There are K layers and each scans every edge once, so the running time is O(K · E). Storing K + 1 distance and predecessor values per vertex gives O(K · V) space.",
        uses: [
            "Routing with a limit on the number of transfers or legs",
            "Detecting negative cycles within a bounded number of edges",
            "Layered network design where each hop is a decision stage",
        ],
        references: [
            "Bellman, On a Routing Problem (1958)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 24",
        ],
        workedExample:
            "The default graph has edges A→B (2), A→C (6), B→C (1), B→D (4), C→D (1). With K = 2 the route A→B→D costs 6 and A→C→D costs 7, while the three-edge route A→B→C→D costs 4 but is disqualified. The answer is 6.",
    },
    id: "hop-constrained-shortest-path",
    name: "Hop-Constrained Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(K·E)", space: "O(K·V)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 2],
                ["C", 6],
            ],
            B: [
                ["C", 1],
                ["D", 4],
            ],
            C: [["D", 1]],
            D: [],
        },
        start: "A",
        target: "D",
        maxEdges: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dist[s][0] ← 0, every other state ← infinite",
        "for hop h ← 1 to maxEdges",
        "for each edge u→v with weight w",
        "if dist[u][h-1] + w < dist[v][h]: relax edge",
        "record v as reached on exactly h edges",
        "repeat until every hop layer is built",
        "done: min over h ≤ maxEdges of dist[t][h]",
    ],
};

export default module;
