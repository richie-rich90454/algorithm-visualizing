/**
 * greedy-spanner.ts – Greedy t-Spanner
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Builds a sparse subgraph that preserves every pairwise distance within a
 * factor t. Edges are considered from lightest to heaviest; an edge is kept
 * only when the current subgraph has no path between its endpoints that is
 * already short enough (distance ≤ t·weight). Otherwise the edge is redundant
 * for the stretch guarantee and is discarded. The result is a t-spanner of
 * the original graph: far fewer edges, yet no distance inflates by more than t.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m · (m log n)) – one shortest-path run per candidate edge
 *   Space: O(n + m) for the graph, spanner, and distance maps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under test is YELLOW (comparing).
 *   - Edges already accepted into the spanner are CYAN (path).
 *   - Rejected edges are GREY (visited); untouched edges are IDLE.
 *   - The final frame shows the whole spanner in CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The spanner is a subgraph of the input: no new edges are invented.
 *   - Stretch is at most t, verified by an all-pairs check.
 *   - A smaller t keeps more edges; t = 1 keeps a shortest-path subgraph.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

export interface SpannerEdge {
    u: string;
    v: string;
    w: number;
}

interface TraceStep {
    u: string;
    v: string;
    w: number;
    distance: number;
    added: boolean;
}

type Adj = Map<string, Array<[string, number]>>;

function emptyAdj(nodes: string[]): Adj {
    return new Map(nodes.map((n) => [n, []]));
}

function dijkstra(adj: Adj, source: string): Map<string, number> {
    const dist = new Map<string, number>([...adj.keys()].map((n) => [n, Infinity]));
    const done = new Set<string>();
    if (!dist.has(source)) return dist;
    dist.set(source, 0);
    while (done.size < adj.size) {
        let u: string | null = null;
        let best = Infinity;
        for (const [n, d] of dist) {
            if (!done.has(n) && d < best) {
                best = d;
                u = n;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [v, w] of adj.get(u) ?? []) {
            if ((dist.get(u) as number) + w < (dist.get(v) as number)) {
                dist.set(v, (dist.get(u) as number) + w);
            }
        }
    }
    return dist;
}

function buildSpanner(
    nodes: string[],
    edges: Array<[string, string, number]>,
    t: number,
): { spanner: SpannerEdge[]; trace: TraceStep[] } {
    const sorted = [...edges].sort(
        (a, b) => a[2] - b[2] || a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]),
    );
    const adj = emptyAdj(nodes);
    const spanner: SpannerEdge[] = [];
    const trace: TraceStep[] = [];
    for (const [u, v, w] of sorted) {
        if (u === v) continue;
        const distance = dijkstra(adj, u).get(v) ?? Infinity;
        const added = distance > t * w + 1e-9;
        trace.push({ u, v, w, distance, added });
        if (added) {
            spanner.push({ u, v, w });
            adj.get(u)?.push([v, w]);
            adj.get(v)?.push([u, w]);
        }
    }
    return { spanner, trace };
}

export interface SpannerResult {
    spanner: SpannerEdge[];
    verified: boolean;
}

/** Pure greedy t-spanner with an all-pairs stretch verification. */
export function greedySpanner(
    nodes: string[],
    edges: Array<[string, string, number]>,
    t: number,
): SpannerResult {
    const stretch = Math.max(1, t);
    const { spanner } = buildSpanner(nodes, edges, stretch);
    const original = emptyAdj(nodes);
    for (const [u, v, w] of edges) {
        original.get(u)?.push([v, w]);
        original.get(v)?.push([u, w]);
    }
    const sparse = emptyAdj(nodes);
    for (const { u, v, w } of spanner) {
        sparse.get(u)?.push([v, w]);
        sparse.get(v)?.push([u, w]);
    }
    let verified = true;
    for (const s of nodes) {
        const od = dijkstra(original, s);
        const sd = dijkstra(sparse, s);
        for (const [v, d] of od) {
            if (d === Infinity) continue;
            if ((sd.get(v) ?? Infinity) > stretch * d + 1e-9) verified = false;
        }
    }
    return { spanner, verified };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            t?: number;
            nodes?: string[];
            edges?: Array<[string, string, number]>;
        } | null) ?? {};
    const edges: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["C", "D", 1],
        ["B", "C", 2],
        ["D", "E", 2],
        ["A", "C", 4],
        ["B", "D", 5],
        ["A", "D", 5],
        ["B", "E", 6],
        ["A", "E", 6],
        ["C", "E", 5],
    ];
    const nodes = task.nodes ?? [...new Set(edges.flatMap(([u, v]) => [u, v]))].sort();
    const t = Math.max(1, task.t ?? 2);

    const baseNodes = makeGraphNodes(nodes);
    const baseEdges: VisualEdge[] = edges.map(([u, v, w]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        candidate: string | null,
        spannerKeys: Set<string>,
        checkedKeys: Set<string>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const endpoints = candidate ? new Set(candidate.split("|")) : new Set<string>();
        const spannerNodes = new Set<string>();
        for (const k of spannerKeys) for (const part of k.split("-")) spannerNodes.add(part);
        return {
            stepNumber: step,
            entities: baseNodes.map((n) => {
                const label = String(n.value);
                const state: EntityState = endpoints.has(label)
                    ? "comparing"
                    : spannerNodes.has(label)
                      ? "path"
                      : "idle";
                return { ...n, state };
            }),
            edges: baseEdges.map((e) => {
                const key = `${e.sourceId.replace("node-", "")}-${e.targetId.replace("node-", "")}`;
                const state: EntityState = spannerKeys.has(key)
                    ? "path"
                    : key === candidate
                      ? "comparing"
                      : checkedKeys.has(key)
                        ? "visited"
                        : "idle";
                return { ...e, state };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield frame(
        `Greedy ${t}-spanner: consider edges lightest first and keep only those the current subgraph cannot already shortcut within stretch ${t}.`,
        0,
        null,
        new Set(),
        new Set(),
        { checked: 0, added: 0 },
    );
    step += 1;

    const { spanner, trace } = buildSpanner(nodes, edges, t);
    const spannerKeys = new Set<string>();
    const checkedKeys = new Set<string>();
    for (let i = 0; i < trace.length; i += 1) {
        const s = trace[i] as TraceStep;
        const key = `${s.u}-${s.v}`;
        if (s.added) spannerKeys.add(key);
        checkedKeys.add(key);
        yield frame(
            `${s.u}–${s.v}: shortest distance inside the spanner is ${s.distance === Infinity ? "∞" : s.distance}.`,
            1,
            key,
            new Set(spannerKeys),
            new Set(checkedKeys),
            {
                checked: i + 1,
                added: spannerKeys.size,
                weight: s.w,
                distance: s.distance === Infinity ? -1 : s.distance,
                threshold: t * s.w,
            },
        );
        step += 1;
        yield frame(
            `${s.u}–${s.v} (weight ${s.w}): current distance ${s.distance === Infinity ? "∞" : s.distance} versus stretch limit ${t * s.w} – ${s.added ? "keep it" : "discard it"}.`,
            s.added ? 2 : 3,
            key,
            new Set(spannerKeys),
            new Set(checkedKeys),
            {
                checked: i + 1,
                added: spannerKeys.size,
                weight: s.w,
                distance: s.distance === Infinity ? -1 : s.distance,
                threshold: t * s.w,
            },
        );
        step += 1;
    }

    const verified = greedySpanner(nodes, edges, t).verified;
    yield frame(
        `Spanner has ${spanner.length} of ${edges.length} edges; all-pairs stretch ≤ ${t} is ${verified ? "verified" : "violated"}.`,
        4,
        null,
        new Set(spannerKeys),
        new Set(checkedKeys),
        { added: spanner.length, total: edges.length, verified, answer: spanner.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A dense graph wastes work if most edges are nearly redundant. Process edges by weight and keep one only when the edges kept so far cannot already connect its endpoints almost as cheaply. Light edges survive, heavy detours disappear, and every original distance is approximated within a guaranteed factor.",
        invariants: [
            "The spanner is always a subgraph of the input.",
            "Every discarded edge already had a spanner path of cost at most t times its weight.",
            "The stretch factor never increases as edges are added.",
        ],
        correctness:
            "Consider any original edge (u,v,w) in increasing weight order. If it was kept, its endpoints are adjacent in the spanner. If it was discarded, at that moment the spanner already contained a u–v path of cost at most t·w; later additions only shorten paths. Any original path can therefore be replaced edge by edge by spanner walks, each at most t times as long, giving an overall factor t. The all-pairs verification confirms this directly on the final graph.",
        complexityRationale:
            "Each of the m candidate edges runs one Dijkstra, O(m log n) with a heap or O(m + n log n) for this array implementation, so the construction is O(m·(m log n)) overall. The final verification runs Dijkstra from every vertex. Storage is O(n + m).",
        uses: [
            "Sparse backbones for road and communication networks",
            "Motion-planning roadmaps that keep distances meaningful",
            "Graph sketching and network design with stretch guarantees",
        ],
        references: [
            "Althöfer, Das, Dobkin, Joseph, and Soares, On Sparse Spanners of Weighted Graphs, Discrete and Computational Geometry, 1993",
            "Narasimhan and Smid, Geometric Spanner Networks, Cambridge University Press, 2007",
        ],
        workedExample:
            "On five vertices with edges AB=1, CD=1, BC=2, DE=2 and heavier shortcuts, the greedy keeps the four light edges. A heavy edge such as A–E=6 is discarded because the spanner already routes A–B–C–D–E for 6 ≤ 2·6, and the all-pairs check confirms every distance stays within a factor two.",
    },
    id: "greedy-spanner",
    name: "Greedy t-Spanner",
    category: "shortest-path",
    complexity: { time: "O(m^2 log n)", space: "O(n + m)" },
    defaultInput: {
        t: 2,
        edges: [
            ["A", "B", 1],
            ["C", "D", 1],
            ["B", "C", 2],
            ["D", "E", 2],
            ["A", "C", 4],
            ["B", "D", 5],
            ["A", "D", 5],
            ["B", "E", 6],
            ["A", "E", 6],
            ["C", "E", 5],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort all edges by nondecreasing weight",
        "for each edge (u,v,w): compute the shortest u–v distance inside the spanner",
        "if that distance > t·w or v is unreachable, add the edge",
        "otherwise discard it: the stretch guarantee is already met",
        "done: verify every pair against the original distances and return the spanner",
    ],
};

export default module;
