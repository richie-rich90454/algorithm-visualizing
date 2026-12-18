/**
 * alt-landmark-routing.ts – ALT Landmark Routing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * ALT (A*, Landmarks, Triangle inequality) precomputes distances from a few
 * landmark vertices, then uses the triangle inequality to build an admissible
 * A* heuristic at query time: h(v) = max over landmarks L of
 * |d(L,v) - d(L,t)|. The demo uses landmarks A and D to guide the search
 * from A to D, expanding far fewer vertices than plain Dijkstra while still
 * returning the optimal cost of 4.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) per query after preprocessing
 *   Space: O(L x V + E) for the landmark distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The landmark being displayed is PINK (highlight).
 *   - The vertex being expanded is YELLOW (comparing).
 *   - The target is PINK (highlight) while the search runs.
 *   - The final shortest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The landmark heuristic is always admissible, so the result is optimal.
 *   - Better landmark placement gives tighter bounds and faster queries.
 *   - Preprocessing cost pays off when many queries run on one graph.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
            landmarks?: string[];
        } | null) ?? {};
    const wadj: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 2],
            ["C", 5],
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
        yield snap("Empty graph – nothing to route.", 0);
        return;
    }
    const start = task.start && wadj[task.start] !== undefined ? task.start : (labels[0] as string);
    const target = task.target ?? "D";
    const landmarks = (task.landmarks ?? ["A", "D"]).filter((l) => labels.includes(l));
    const dij = (adj: Record<string, Array<[string, number]>>, s: string): Map<string, number> => {
        const d = new Map(labels.map((v) => [v, Infinity]));
        d.set(s, 0);
        const done = new Set<string>();
        for (;;) {
            let u: string | null = null;
            let bd = Infinity;
            for (const v of labels)
                if (!done.has(v) && (d.get(v) as number) < bd) {
                    bd = d.get(v) as number;
                    u = v;
                }
            if (u === null) break;
            done.add(u);
            for (const [t, w] of adj[u] ?? [])
                if ((d.get(u) as number) + w < (d.get(t) as number))
                    d.set(t, (d.get(u) as number) + w);
        }
        return d;
    };
    // Reverse adjacency: distances *to* a landmark are needed on directed graphs.
    const revAdj: Record<string, Array<[string, number]>> = Object.fromEntries(
        labels.map((v) => [v, [] as Array<[string, number]>]),
    );
    for (const [u, pairs] of Object.entries(wadj)) {
        for (const [v, w] of pairs) revAdj[v]?.push([u, w]);
    }
    const fromL = new Map(landmarks.map((l) => [l, dij(wadj, l)]));
    const toL = new Map(landmarks.map((l) => [l, dij(revAdj, l)]));
    yield snap(`ALT preprocess: distances from landmark(s) ${landmarks.join(", ")}.`, 0, {
        landmarks: landmarks.length,
        settled: 0,
        visits: 0,
    });
    step += 1;
    for (const l of landmarks) {
        clr();
        setN(l, "highlight");
        yield snap(
            `Landmark ${l}: distances ${labels.map((v) => `${v}=${(fromL.get(l) as Map<string, number>).get(v)}`).join(", ")}.`,
            1,
            { settled: 0, visits: 0 },
        );
        step += 1;
    }
    // Admissible on directed graphs: use both d(L,v)-d(L,t) and d(v,L)-d(t,L).
    const h = (v: string): number => {
        let m = 0;
        for (const l of landmarks) {
            const forward = fromL.get(l) as Map<string, number>;
            const backward = toL.get(l) as Map<string, number>;
            const fv = forward.get(v) as number;
            const ft = forward.get(target) as number;
            if (Number.isFinite(fv) && Number.isFinite(ft)) m = Math.max(m, fv - ft);
            const bv = backward.get(v) as number;
            const bt = backward.get(target) as number;
            if (Number.isFinite(bv) && Number.isFinite(bt)) m = Math.max(m, bv - bt);
        }
        return m;
    };
    const g = new Map(labels.map((v) => [v, Infinity]));
    const prev = new Map<string, string | null>(labels.map((v) => [v, null]));
    g.set(start, 0);
    const open: Array<[number, string]> = [[h(start), start]];
    const done = new Set<string>();
    let expanded = 0;
    while (open.length > 0) {
        open.sort((a, b) => a[0] - b[0]);
        const [, u] = open.shift() as [number, string];
        if (done.has(u)) continue;
        done.add(u);
        expanded += 1;
        clr();
        setN(u, "comparing");
        setN(target, "highlight");
        if (u === target) {
            yield snap(
                `Goal ${target} expanded after ${expanded} expansions: distance g=${g.get(u)}.`,
                3,
                {
                    settled: expanded,
                    visits: expanded,
                },
            );
            step += 1;
            break;
        }
        for (const [t, w] of wadj[u] ?? []) {
            if ((g.get(u) as number) + w < (g.get(t) as number)) {
                g.set(t, (g.get(u) as number) + w);
                prev.set(t, u);
                open.push([(g.get(t) as number) + h(t), t]);
                setE(u, t, "active");
            }
        }
        yield snap(
            `Expand ${u}: settled with distance g=${g.get(u)}, heuristic h=${h(u)} from landmark bounds.`,
            2,
            { settled: expanded, visits: expanded },
        );
        step += 1;
    }
    const path: string[] = [];
    let cur: string | null = target;
    while (cur !== null) {
        path.unshift(cur);
        cur = prev.get(cur) as string | null;
    }
    clr();
    for (const v of path) setN(v, "path");
    yield snap(
        `ALT: shortest path ${start} to ${target} costs ${g.get(target)} via ${path.join(" → ")} in ${expanded} expansions.`,
        4,
        {
            distance: g.get(target) as number,
            path: path.join("→"),
            settled: expanded,
            visits: expanded,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "ALT speeds up A* on large road networks by precomputing distances from a few landmark vertices. The triangle inequality turns those distances into an admissible heuristic: the absolute difference between a landmark's distance to the current vertex and to the target never overestimates the remaining cost. Taking the maximum over landmarks makes the heuristic as strong as possible.",
        invariants: [
            "Precomputed landmark distances are exact shortest-path distances.",
            "The heuristic is admissible because a detour through a landmark obeys the triangle inequality.",
            "A* still returns the optimal path because the heuristic never overestimates.",
        ],
        correctness:
            "For any landmark L, the triangle inequality gives d(v,t) at least the absolute difference of d(L,v) and d(L,t), so that quantity is a lower bound on the true remaining cost and is admissible. Maximizing admissible bounds preserves admissibility, so A* with this heuristic remains optimal while expanding fewer vertices.",
        complexityRationale:
            "Preprocessing runs one Dijkstra per landmark, O(L E log V), stored in O(L V) space; each query is then an A* search bounded by O(E log V).",
        uses: [
            "Fast point-to-point routing in road networks",
            "Reducing search space in map and navigation services",
            "A practical admissible heuristic with offline preprocessing",
        ],
        references: [
            "Goldberg, Kaplan, and Werneck, Reachability and Distance Queries via 2-Hop Labels (2002)",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths (1968)",
        ],
        workedExample:
            "With landmarks A and D, precomputed distances give a heuristic at each vertex from |dist(L,v) - dist(L,t)|. Searching from A to D with these lower bounds expands far fewer vertices than Dijkstra yet still returns the optimal cost 4.",
    },
    id: "alt-landmark-routing",
    name: "ALT Landmark Routing",
    category: "shortest-path",
    complexity: { time: "O(E log V)", space: "O(L·V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 2],
                ["C", 5],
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
        landmarks: ["A", "D"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "precompute dist from each landmark L via Dijkstra",
        "h(v) ← max over L of |d(L,v) - d(L,t)|",
        "pop u with smallest f-score, settle u, relaxing its edges",
        "close u, repeat until target is expanded",
        "done: reconstruct path to t via predecessors",
    ],
};

export default module;
