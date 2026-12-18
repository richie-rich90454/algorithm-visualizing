/**
 * yen-k-shortest-paths.ts – Yen's K Shortest Paths
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Lists the K best loopless paths in increasing cost order. It takes the
 * current best path, then for each spur node forbids the used edge and any
 * root vertices to force a fresh deviation, rerunning Dijkstra for every
 * spur candidate and keeping the cheapest survivor. With k=3 the demo finds
 * costs 4, 6, and 6.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k x V x (E log V)) for k rounds of spur searches
 *   Space: O(k x V + E) for accepted paths and candidates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first shortest path is CYAN (path).
 *   - Each new accepted path is YELLOW (comparing).
 *   - Forbidden root edges are skipped during spur search.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every path is loopless and results arrive in sorted cost order.
 *   - Duplicate candidates are filtered so each path appears once.
 *   - Powers backup routing and alternative-itinerary features.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
            k?: number;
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
    const k = task.k ?? 3;
    const cost = (p: string[]): number => {
        let s = 0;
        for (let i = 0; i + 1 < p.length; i += 1)
            s += (wadj[p[i] as string] ?? []).find(([v]) => v === p[i + 1])?.[1] ?? Infinity;
        return s;
    };
    const dijkstra = (
        banN: Set<string>,
        banE: Set<string>,
        from: string = start,
    ): string[] | null => {
        const d = new Map(labels.map((v) => [v, Infinity]));
        const pr = new Map<string, string | null>(labels.map((v) => [v, null]));
        d.set(from, 0);
        const done = new Set<string>();
        for (;;) {
            let u: string | null = null;
            let bd = Infinity;
            for (const v of labels)
                if (!done.has(v) && !banN.has(v) && (d.get(v) as number) < bd) {
                    bd = d.get(v) as number;
                    u = v;
                }
            if (u === null) break;
            done.add(u);
            if (u === target) break;
            for (const [v, w] of wadj[u] ?? []) {
                if (banN.has(v) || banE.has(`${u}|${v}`)) continue;
                if ((d.get(u) as number) + w < (d.get(v) as number)) {
                    d.set(v, (d.get(u) as number) + w);
                    pr.set(v, u);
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
        return p[0] === from ? p : null;
    };
    yield snap(
        `Yen's setup: finding ${k} shortest loopless paths from ${start} to ${target} in cost order.`,
        0,
        { k, settled: 0, visits: 0 },
    );
    step += 1;
    const first = dijkstra(new Set(), new Set());
    if (!first) {
        yield snap(`${target} unreachable from ${start}.`, 1, {});
        return;
    }
    const A: string[][] = [first];
    clr();
    for (const v of first) setN(v, "path");
    yield snap(
        `First shortest path P1 from ${start} to ${target}: ${first.join(" → ")} with cost ${cost(first)}.`,
        0,
        { paths: 1, settled: 1, visits: 1 },
    );
    step += 1;
    const seenP = new Set([first.join(",")]);
    const cands: Array<{ p: string[]; c: number }> = [];
    for (let ki = 1; ki < k; ki += 1) {
        const prev = A[A.length - 1] as string[];
        yield snap(`Round ${ki + 1}: spur from each node of ${prev.join(" → ")}.`, 1, {
            paths: A.length,
            settled: A.length,
            visits: A.length,
        });
        step += 1;
        for (let i = 0; i + 1 < prev.length; i += 1) {
            const root = prev.slice(0, i + 1);
            const banE = new Set<string>();
            const banN = new Set<string>(root.slice(0, -1));
            for (const p of A) {
                if (p.length > i + 1 && root.join(",") === p.slice(0, i + 1).join(","))
                    banE.add(`${p[i]}|${p[i + 1]}`);
            }
            const spur = dijkstra(banN, banE, root[root.length - 1] as string);
            yield snap(
                `Spur from ${root[root.length - 1]} with ${banE.size} banned edge(s): ${spur ? `found a route of cost ${cost(spur)}` : "none"}.`,
                2,
                { paths: A.length, settled: A.length, visits: A.length },
            );
            step += 1;
            if (spur && spur[0] === root[root.length - 1]) {
                const full = [...root.slice(0, -1), ...spur];
                const key = full.join(",");
                if (!seenP.has(key)) {
                    seenP.add(key);
                    cands.push({ p: full, c: cost(full) });
                }
            }
        }
        if (cands.length === 0) break;
        cands.sort((x, y) => x.c - y.c);
        const next = cands.shift() as { p: string[]; c: number };
        A.push(next.p);
        clr();
        for (const v of next.p) setN(v, "comparing");
        yield snap(
            `Path P${ki + 1} from ${start} to ${target}: ${next.p.join(" → ")} with cost ${next.c} as the best surviving spur candidate.`,
            3,
            { paths: A.length, settled: A.length, visits: A.length },
        );
        step += 1;
    }
    yield snap(
        `${A.length} shortest paths from ${start} to ${target}: ${A.map((p) => `${p.join(" → ")} with cost ${cost(p)}`).join("; ")}.`,
        4,
        {
            paths: A.length,
            settled: A.length,
            visits: A.length,
            distance: cost(A[0] as string[]),
            path: (A[0] as string[]).join("→"),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Yen's algorithm lists the K best loopless paths in increasing cost order. Starting from the shortest path, it treats each vertex on the previous path as a spur node, forbids the edge used to reach it and any root vertices that would create a loop, and runs Dijkstra for the spur. The cheapest new candidate becomes the next path.",
        invariants: [
            "Accepted paths are loopless and in nondecreasing cost order.",
            "Each spur search finds the best path deviating at that node.",
            "Candidates that duplicate an accepted path are discarded.",
        ],
        correctness:
            "The k-shortest path lemma says the next best path after an accepted path differs at exactly one spur, so enumerating spurs and forbidding earlier root vertices covers all candidates. Taking the cheapest valid new one each round therefore produces the correct ordered list of K shortest loopless paths.",
        complexityRationale:
            "K rounds with up to V spur Dijkstra runs cost O(K V (E log V)), with O(K V + E) space for stored paths and candidates.",
        uses: [
            "Offering alternative routes in navigation services",
            "K shortest path routing with diversity",
            "A building block for constrained path optimization",
        ],
        references: [
            "Yen, Finding the K Shortest Loopless Paths in a Network (1971)",
            "Eppstein, Finding the k Shortest Paths (1998)",
        ],
        workedExample:
            "With k=3 the algorithm first finds the shortest path of cost 4. Spur searches then produce candidates, and after discarding duplicates the next two accepted paths both cost 6, giving the ordered list 4, 6, 6.",
    },
    id: "yen-k-shortest-paths",
    name: "Yen's K Shortest Paths",
    category: "shortest-path",
    complexity: { time: "O(k·V·(E log V))", space: "O(k·V + E)" },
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
        k: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute P1 shortest path from s to t via Dijkstra",
        "for k ← 2 to K: for each spur node on the previous path Pk-1",
        "forbid used edges plus root vertices, run spur Dijkstra",
        "join root plus spur into a loopless candidate",
        "done: take the cheapest new candidate as Pk; K paths in increasing cost order",
    ],
};

export default module;
