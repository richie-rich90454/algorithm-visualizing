/**
 * quickest-path.ts – The Quickest Path Problem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sends a fixed-size message of S units from s to t. Every edge has a length
 * (the delay before the transfer starts) and a capacity (units per time). A
 * path carries the message in length(P) + S / bottleneck(P), where the
 * bottleneck is the smallest capacity along the path.
 *
 * The key observation is that the bottleneck can only be one of the edge
 * capacities. For each distinct capacity c, keep only edges with capacity at
 * least c, find the shortest path by length, and evaluate length + S / c. The
 * best value over all thresholds is the exact quickest path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C · E log V) – one Dijkstra per distinct capacity
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges kept at the current capacity threshold are BLUE (active).
 *   - Settled vertices are GREEN (visited).
 *   - The shortest path under the threshold is CYAN (path).
 *   - The overall best route is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly optimal: every simple path appears at its own bottleneck.
 *   - Shorter length and larger bottleneck trade off against each other.
 *   - The same scheme solves the quickest transshipment variant.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number, number]>>;
            start?: string;
            target?: string;
            message?: number;
        } | null) ?? {};
    const wadj: Record<string, Array<[string, number, number]>> = task.graph ?? {
        A: [
            ["B", 2, 4],
            ["C", 3, 2],
        ],
        B: [["D", 2, 3]],
        C: [["D", 1, 4]],
        D: [],
    };

    const labels = [
        ...new Set([
            ...Object.keys(wadj),
            ...Object.values(wadj).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = Object.entries(wadj).flatMap(([u, vs]) =>
        vs.map(([v, len, cap]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: `${len}/${cap}`,
            state: "idle" as EntityState,
            directed: true,
        })),
    );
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
        yield snap("Empty graph – no route can carry the message.", 0);
        return;
    }

    const start = task.start && wadj[task.start] !== undefined ? task.start : (labels[0] as string);
    const target = task.target ?? labels[labels.length - 1] ?? start;
    const message = Math.max(0, task.message ?? 8);

    if (start === target) {
        yield snap(`Start equals target: the quickest route is trivially 0.`, 6, {
            distance: 0,
            path: start,
        });
        return;
    }

    const capacities = [
        ...new Set(Object.values(wadj).flatMap((vs) => vs.map(([, , cap]) => cap))),
    ].sort((a, b) => b - a);

    yield snap(
        `Quickest path from ${start} to ${target} for a message of size ${message}: try each bottleneck capacity.`,
        0,
        { capacities: capacities.length, best: -1, threshold: capacities[0] ?? 0 },
    );
    step += 1;

    let best = Infinity;
    let bestCapacity = 0;
    let bestPath: string[] = [];

    for (const c of capacities) {
        clr();
        yield snap(`Capacity threshold c = ${c}.`, 1, {
            capacities: capacities.length,
            best: best === Infinity ? -1 : best,
            threshold: c,
        });
        step += 1;

        for (const [u, vs] of Object.entries(wadj)) {
            for (const [v, , cap] of vs) {
                if (cap >= c) setE(u, v, "active");
            }
        }
        yield snap(`Keeping only edges with capacity at least ${c}.`, 2, {
            capacities: capacities.length,
            best: best === Infinity ? -1 : best,
            threshold: c,
        });
        step += 1;

        const dist = new Map(labels.map((v) => [v, Infinity]));
        const parent = new Map<string, string | null>(labels.map((v) => [v, null]));
        const done = new Set<string>();
        dist.set(start, 0);
        for (;;) {
            let u: string | null = null;
            let bd = Infinity;
            for (const v of labels) {
                if (!done.has(v) && (dist.get(v) as number) < bd) {
                    bd = dist.get(v) as number;
                    u = v;
                }
            }
            if (u === null) break;
            done.add(u);
            setN(u, "visited");
            if (u === target) break;
            for (const [v, len, cap] of wadj[u] ?? []) {
                if (cap < c || done.has(v)) continue;
                if ((dist.get(u) as number) + len < (dist.get(v) as number)) {
                    dist.set(v, (dist.get(u) as number) + len);
                    parent.set(v, u);
                }
            }
        }

        const length = dist.get(target) as number;
        const path: string[] = [];
        if (length < Infinity) {
            let cursor: string | null = target;
            while (cursor !== null) {
                path.unshift(cursor);
                cursor = parent.get(cursor) ?? null;
            }
            for (let i = 0; i + 1 < path.length; i += 1) {
                setE(path[i] as string, path[i + 1] as string, "path");
            }
        }

        yield snap(
            length < Infinity
                ? `Shortest length at threshold ${c} is ${length} along ${path.join(" → ")}.`
                : `No route from ${start} to ${target} uses only edges of capacity at least ${c}.`,
            3,
            {
                capacities: capacities.length,
                best: best === Infinity ? -1 : best,
                threshold: c,
                length: length < Infinity ? length : -1,
            },
        );
        step += 1;

        if (length < Infinity) {
            const time = length + message / c;
            yield snap(`Candidate time is ${length} + ${message}/${c} = ${time.toFixed(3)}.`, 4, {
                capacities: capacities.length,
                best: best === Infinity ? -1 : best,
                threshold: c,
                candidate: time,
            });
            step += 1;

            if (time < best) {
                best = time;
                bestCapacity = c;
                bestPath = path;
                yield snap(`New best: ${time.toFixed(3)} with bottleneck ${c}.`, 5, {
                    capacities: capacities.length,
                    best,
                    threshold: c,
                    candidate: time,
                });
                step += 1;
            }
        }
    }

    clr();
    if (best < Infinity) {
        for (const v of bestPath) setN(v, "pivot");
        for (let i = 0; i + 1 < bestPath.length; i += 1) {
            setE(bestPath[i] as string, bestPath[i + 1] as string, "sorted");
        }
        yield snap(
            `Quickest route ${bestPath.join(" → ")} takes ${best.toFixed(3)} time with bottleneck ${bestCapacity}.`,
            6,
            { distance: best, capacity: bestCapacity, path: bestPath.join("→") },
        );
    } else {
        yield snap(`${target} is unreachable from ${start}.`, 6, { distance: -1 });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A route's transfer time is its total delay plus the message size divided by its narrowest edge. Since that narrowest edge is one of the edge capacities, try every capacity as the bottleneck, keep only edges at least that wide, and take the shortest delay route. The best candidate over all thresholds is optimal.",
        invariants: [
            "Every kept edge at threshold c has capacity at least c.",
            "The Dijkstra distance is the minimum total length under that threshold.",
            "The reported best is the minimum candidate time seen so far.",
        ],
        correctness:
            "For any path P with bottleneck b, threshold b keeps all of P, so the shortest length at that threshold is at most length(P) and its candidate is at most time(P). Conversely, every candidate comes from a real path whose bottleneck is at least c, so its true time is at most the candidate. The minimum candidate therefore equals the minimum path time.",
        complexityRationale:
            "There are at most E distinct capacities. Each threshold runs one Dijkstra in O(E log V), giving O(C · E log V) time, with O(V + E) space for the graph and distance arrays.",
        uses: [
            "Transferring a file over a network with bandwidth-limited links",
            "Emergency routing where both travel time and road capacity matter",
            "Data migration planning across storage tiers",
        ],
        references: [
            "Chen and Chin, On the Quickest Path Problem (1990)",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications",
        ],
        workedExample:
            "With message 8, route A→B→D has length 4 and bottleneck 3, taking 4 + 8/3 ≈ 6.667. Route A→C→D has length 4 and bottleneck 2, taking 8. The quickest route is A→B→D.",
    },
    id: "quickest-path",
    name: "Quickest Path",
    category: "shortest-path",
    complexity: { time: "O(C·E log V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 2, 4],
                ["C", 3, 2],
            ],
            B: [["D", 2, 3]],
            C: [["D", 1, 4]],
            D: [],
        },
        start: "A",
        target: "D",
        message: 8,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "list distinct edge capacities in decreasing order",
        "for each capacity threshold c",
        "keep only edges whose capacity ≥ c",
        "run Dijkstra from s on kept edges by length",
        "if t reached: time ← dist[t] + message / c",
        "if time < best: best ← time, remember c",
        "done: quickest path time for the message",
    ],
};

export default module;
