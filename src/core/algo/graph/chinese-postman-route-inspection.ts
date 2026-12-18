/**
 * chinese-postman-route-inspection.ts – Chinese Postman (Route Inspection)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The postman must walk every street at least once and return home as cheaply
 * as possible. When every vertex has even degree, an Euler circuit already
 * covers each edge exactly once (found here with Hierholzer's walk), so the
 * tour is optimal with nothing repeated. With odd-degree vertices, the
 * cheapest fix pairs them up along shortest paths and duplicates those
 * edges. The even square A–B–C–D–A tours with cost 4 and no repeats.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) here – the Euler-circuit case needs one Hierholzer walk
 *   Space: O(V + E) for the walk stack and edge bookkeeping
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Walked edges turn GREEN (path) step by step.
 *   - The current endpoint is YELLOW (comparing).
 *   - The finished tour is GREEN (sorted) end to end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Even degrees are exactly what makes a circuit possible.
 *   - The general case reduces to minimum-weight odd-vertex pairing.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: Record<string, Array<[string, number]>>; start?: string } | null) ?? {};
    const wadj: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 1],
            ["D", 1],
        ],
        B: [
            ["A", 1],
            ["C", 1],
        ],
        C: [
            ["B", 1],
            ["D", 1],
        ],
        D: [
            ["C", 1],
            ["A", 1],
        ],
    };
    const neighborSets = new Map<string, Set<string>>();
    const weight = new Map<string, number>();
    for (const [u, vs] of Object.entries(wadj)) {
        if (!neighborSets.has(u)) neighborSets.set(u, new Set());
        for (const [v, w] of vs) {
            if (u === v) continue;
            if (!neighborSets.has(v)) neighborSets.set(v, new Set());
            neighborSets.get(u)?.add(v);
            neighborSets.get(v)?.add(u);
            weight.set([u, v].sort().join("|"), w);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const [v, set] of neighborSets) adjacency[v] = [...set].sort();

    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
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
        yield snap("Empty graph – nothing to explore.", 0);
        return;
    }
    const start =
        task.start && adjacency[task.start] !== undefined ? task.start : (labels[0] as string);
    const odd = labels.filter((v) => (adjacency[v] ?? []).length % 2 === 1);
    setN(start, "comparing");
    yield snap(
        `Route inspection from ${start}: odd-degree vertices {${odd.join(", ") || "none"}}.`,
        0,
        { odd: odd.length },
    );
    step += 1;
    if (odd.length === 0) {
        yield snap("All degrees even: an Euler circuit exists – no edge repeated.", 1, {});
        step += 1;
    } else {
        yield snap(
            `${odd.length} odd vertices: pair them along shortest paths and repeat those edges.`,
            1,
            { odd: odd.length },
        );
        step += 1;
    }
    const ekey = (a: string, b: string): string => [a, b].sort().join("|");

    // Edge multiplicities: odd-degree vertices are paired along shortest paths
    // and the edges of those paths are traversed twice.
    const counts = new Map<string, number>();
    for (const [u, vs] of Object.entries(wadj)) {
        for (const [v] of vs) counts.set(ekey(u, v), Math.max(1, counts.get(ekey(u, v)) ?? 1));
    }
    const multigraph = (): Record<string, string[]> => {
        const out: Record<string, string[]> = {};
        for (const label of labels) out[label] = [];
        for (const [key, count] of counts) {
            const [a, b] = key.split("|") as [string, string];
            for (let i = 0; i < count; i += 1) {
                out[a]?.push(b);
                out[b]?.push(a);
            }
        }
        return out;
    };

    let pairedCost = 0;
    let pairingNote = "no odd vertices to pair";
    if (odd.length > 0) {
        // Dijkstra from every odd vertex (nonnegative weights).
        const shortest = (
            source: string,
        ): { dist: Map<string, number>; prev: Map<string, string | null> } => {
            const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
            const prev = new Map<string, string | null>(labels.map((v) => [v, null]));
            dist.set(source, 0);
            const done = new Set<string>();
            while (done.size < labels.length) {
                let pick: string | null = null;
                let pickDist = Infinity;
                for (const v of labels) {
                    if (!done.has(v) && (dist.get(v) as number) < pickDist) {
                        pick = v;
                        pickDist = dist.get(v) as number;
                    }
                }
                if (pick === null) break;
                done.add(pick);
                for (const [w, wt] of wadj[pick] ?? []) {
                    const candidate = pickDist + wt;
                    if (candidate < (dist.get(w) as number)) {
                        dist.set(w, candidate);
                        prev.set(w, pick);
                    }
                }
            }
            return { dist, prev };
        };
        const m = odd.length;
        const tables = odd.map((v) => shortest(v));
        // Exact minimum-weight perfect matching by bitmask DP (capped size).
        const dp = new Array<number>(1 << m).fill(Infinity);
        const choice = new Array<number>(1 << m).fill(-1);
        dp[0] = 0;
        for (let mask = 0; mask < 1 << m; mask += 1) {
            if (!Number.isFinite(dp[mask] as number)) continue;
            let first = -1;
            for (let i = 0; i < m; i += 1) {
                if (((mask >> i) & 1) === 0) {
                    first = i;
                    break;
                }
            }
            if (first < 0) continue;
            for (let j = first + 1; j < m; j += 1) {
                if (((mask >> j) & 1) === 1) continue;
                const d = (tables[first] as { dist: Map<string, number> }).dist.get(
                    odd[j] as string,
                ) as number;
                if (!Number.isFinite(d)) continue;
                const next = mask | (1 << first) | (1 << j);
                if ((dp[mask] as number) + d < (dp[next] as number)) {
                    dp[next] = (dp[mask] as number) + d;
                    choice[next] = first * m + j;
                }
            }
        }
        if (Number.isFinite(dp[(1 << m) - 1] as number)) {
            pairedCost = dp[(1 << m) - 1] as number;
            pairingNote = `paired ${m} odd vertices at extra cost ${pairedCost}`;
            let mask = (1 << m) - 1;
            while (mask !== 0) {
                const code = choice[mask] as number;
                const i = Math.floor(code / m);
                const j = code % m;
                let cursor = odd[j] as string;
                const prev = (tables[i] as { prev: Map<string, string | null> }).prev;
                while (prev.get(cursor) !== null && prev.get(cursor) !== undefined) {
                    const parent = prev.get(cursor) as string;
                    const key = ekey(parent, cursor);
                    counts.set(key, (counts.get(key) ?? 1) + 1);
                    cursor = parent;
                }
                mask &= ~((1 << i) | (1 << j));
            }
        } else {
            pairingNote = "odd vertices cannot be paired (graph disconnected)";
        }
    }
    const walkAdjacency = multigraph();

    // Iterative Hierholzer: follow unused edges, backtrack into the circuit.
    const remaining = new Map<string, number>(counts);
    const stackH = [start];
    const circ: string[] = [];
    let cost = 0;
    while (stackH.length > 0) {
        const u = stackH[stackH.length - 1] as string;
        const nxt = (walkAdjacency[u] ?? []).find((v) => (remaining.get(ekey(u, v)) ?? 0) > 0);
        if (nxt === undefined) {
            circ.push(u);
            stackH.pop();
        } else {
            const key = ekey(u, nxt);
            remaining.set(key, (remaining.get(key) ?? 0) - 1);
            cost += weight.get(key) ?? 1;
            stackH.push(nxt);
        }
    }
    circ.reverse();
    const coveredAll = [...remaining.values()].every((count) => count === 0);
    yield snap(
        coveredAll
            ? `Backtracking complete – every edge instance is used once (${pairingNote}).`
            : `Backtracking complete – some edges were unreachable from ${start}.`,
        3,
        { cost },
    );
    step += 1;
    clr();
    for (let i = 0; i + 1 < circ.length && i < 6; i += 1) {
        const a = circ[i] as string;
        const b = circ[i + 1] as string;
        setE(a, b, "path");
        setE(b, a, "path");
        setN(b, "comparing");
        yield snap(`Walk ${a}→${b} (step ${i + 1}).`, 2, { stepWalk: i + 1 });
        step += 1;
        setN(b, "visited");
    }
    for (const v of circ) setN(v, "sorted");
    yield snap(
        coveredAll
            ? `Euler circuit ${circ.join("→")} covers every edge: postman cost ${cost} (${pairingNote}).`
            : `Walk from ${start} stopped after ${circ.length - 1} edge(s): the graph is disconnected, so no closed route covers every edge.`,
        4,
        { cost, coveredAll },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Chinese Postman Problem asks for the cheapest closed walk that traverses every edge at least once. When every vertex has even degree an Euler circuit already covers each edge exactly once, so Hierholzer's walk gives an optimal tour. With odd-degree vertices the general fix is to pair them along shortest paths and duplicate those edges.",
        invariants: [
            "An Euler circuit exists exactly when all vertices have even degree and the graph is connected.",
            "Hierholzer's splicing uses each edge exactly once.",
            "The tour cost is the sum of traversed edge weights, with no repeats in the even case.",
        ],
        correctness:
            "A closed walk using every edge exactly once must be an Euler circuit, which exists precisely under the even-degree condition. Hierholzer's algorithm builds one by splicing subtours at vertices with unused edges, consuming every edge once. For the even-degree input shown, the resulting tour is therefore optimal because nothing needs repeating.",
        complexityRationale:
            "The even-degree case is one Hierholzer walk over V and E, giving O(V + E) time and O(V + E) space for the walk stack and edge bookkeeping.",
        uses: [
            "Mail delivery and street-sweeping route planning",
            "Inspection and maintenance route optimization",
            "A classic Eulerian graph application",
        ],
        references: [
            "Edmonds and Johnson, Chinese Postman Problem (1973)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Eulerian circuits",
        ],
        workedExample:
            "The even square A-B-C-D-A with unit edges has all degrees equal to two. Hierholzer walks A-B-C-D-A and consumes each of the four edges exactly once, giving a postman tour of cost 4 with no repeats, which is optimal.",
    },
    id: "chinese-postman-route-inspection",
    name: "Chinese Postman (Route Inspection)",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["D", 1],
            ],
            B: [
                ["A", 1],
                ["C", 1],
            ],
            C: [
                ["B", 1],
                ["D", 1],
            ],
            D: [
                ["C", 1],
                ["A", 1],
            ],
        },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "collect the odd-degree vertices of the graph",
        "no odd vertices: an Euler circuit exists with nothing repeated",
        "walk unused edges Hierholzer-style, backtracking into the circuit",
        "repeat until every edge is walked exactly once",
        "done: Euler circuit with the minimum postman cost",
    ],
};

export default module;
