/**
 * second-shortest-path.ts – Second Shortest Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the runner-up route: the cheapest path that differs from the
 * shortest one. The detour lemma says the runner-up must deviate from the
 * shortest path exactly once, so the algorithm forbids each shortest-path
 * edge in turn, reruns Dijkstra, and keeps the best spur. On the demo the
 * shortest path costs 4 and the second shortest costs 6.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) with smart reuse, naive O(V x E log V)
 *   Space: O(V + E) for distances and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The shortest path is CYAN (path).
 *   - The forbidden edge flashes ORANGE (swapped).
 *   - Each spur candidate is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The runner-up may share most edges with the winner.
 *   - A missing spur means the edge is unavoidable for this query.
 *   - The same deviate-once idea generalizes to K shortest paths.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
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
    const dij = (ban: string | null): { path: string[]; cost: number } | null => {
        const d = new Map(labels.map((v) => [v, Infinity]));
        const pr = new Map<string, string | null>(labels.map((v) => [v, null]));
        d.set(start, 0);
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
            if (u === target) break;
            for (const [t, w] of wadj[u] ?? []) {
                if (ban === `${u}|${t}`) continue;
                if ((d.get(u) as number) + w < (d.get(t) as number)) {
                    d.set(t, (d.get(u) as number) + w);
                    pr.set(t, u);
                }
            }
        }
        if ((d.get(target) as number) === Infinity) return null;
        const p: string[] = [];
        let cur: string | null = target;
        while (cur !== null) {
            p.unshift(cur);
            cur = pr.get(cur) as string | null;
        }
        return { path: p, cost: d.get(target) as number };
    };
    const first = dij(null);
    if (!first) {
        yield snap(`${target} unreachable from ${start}.`, 0, {});
        return;
    }
    for (const v of first.path) setN(v, "path");
    yield snap(
        `Shortest P1 = ${first.path.join("→")} (cost ${first.cost}). Deviate once per edge.`,
        0,
        { best: first.cost },
    );
    step += 1;
    let runner: { path: string[]; cost: number } | null = null;
    for (let i = 0; i + 1 < first.path.length; i += 1) {
        const a = first.path[i] as string;
        const b = first.path[i + 1] as string;
        yield snap(`Forbid ${a}→${b} and rerun Dijkstra from ${start} for a spur path.`, 1, {
            best: first.cost,
        });
        step += 1;
        const alt = dij(`${a}|${b}`);
        clr();
        setE(a, b, "swapped");
        if (alt && alt.path.join(",") !== first.path.join(",")) {
            for (const v of alt.path) setN(v, "comparing");
            if (!runner || alt.cost < runner.cost) runner = alt;
            yield snap(`Spur avoiding ${a}→${b}: ${alt.path.join("→")} costs ${alt.cost}.`, 2, {
                candidate: alt.cost,
            });
        } else {
            yield snap(`Spur avoiding ${a}→${b}: no valid deviation.`, 2, { candidate: -1 });
        }
        step += 1;
    }
    yield snap(
        "Every edge of P1 restored; the cheapest surviving spur is the second shortest path.",
        3,
        {
            second: runner ? runner.cost : -1,
        },
    );
    step += 1;
    yield snap(
        runner
            ? `Second shortest = ${runner.path.join("→")} (cost ${runner.cost}).`
            : "No second path exists.",
        4,
        { second: runner ? runner.cost : -1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The second shortest path is the cheapest route that differs from the shortest one. The detour lemma says it can deviate from the shortest path exactly once: follow the shortest path to some spur node, take a different route, then rejoin. Testing each spur by forbidding one shortest-path edge and rerunning Dijkstra finds the best such detour.",
        invariants: [
            "The first path found is a true shortest path.",
            "Forbidding each path edge forces a deviation at that spur.",
            "The best valid detour gives the runner-up path.",
        ],
        correctness:
            "By the detour lemma the second shortest path shares a prefix and suffix with the shortest path and differs over a single segment, so forbidding the corresponding edge and rerunning Dijkstra discovers that segment. Taking the cheapest over all spurs yields the true second shortest path.",
        complexityRationale:
            "A naive run per path edge costs up to O(V E log V), while smart spur reuse reaches O(E log V); distances and predecessors use O(V + E) space.",
        uses: [
            "Providing an alternate route when the best is unavailable",
            "K shortest path algorithms as their first iteration",
            "Network resilience and route diversity analysis",
        ],
        references: [
            "Yen, Finding the K Shortest Loopless Paths in a Network (1971)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
        ],
        workedExample:
            "The shortest path A-B-C-D costs 4. Forbidding each of its edges in turn and rerunning Dijkstra yields a best detour of cost 6, so the second shortest path costs 6.",
    },
    id: "second-shortest-path",
    name: "Second Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(E log V)", space: "O(V + E)" },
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
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute shortest path P1 from s to t via Dijkstra",
        "for each edge e on P1 in order: forbid it and run Dijkstra for a spur path",
        "keep the spur when it differs from P1 in one detour",
        "restore e; the cheapest surviving spur is P2",
        "done: P1 shortest and P2 second shortest paths",
    ],
};

export default module;
