/**
 * latest-departure-path.ts – Latest Departure with Time-Window Edges
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each directed edge u → v can be entered only inside a window [open, close],
 * takes travel time w, and waiting at a vertex is allowed. Given a source s, a
 * target t, and a deadline T, the question is: what is the latest time you can
 * leave s and still reach t by T?
 *
 * The answer is computed backward. Let latest[v] be the latest time you may be
 * at v and still finish on time, with latest[t] = T. For an edge u → v the
 * latest useful departure from u is
 *
 *     min(close, latest[v] − w)
 *
 * provided that value is at least open. Taking the maximum over all edges and
 * processing vertices in decreasing latest order (a max-Dijkstra) solves the
 * whole network, because earlier arrival at v can always wait for the optimal
 * continuation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + E) log V) with a heap, O(V² + E) with a linear scan
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Settled vertices are GREEN; the vertex being processed is YELLOW.
 *   - The edge being relaxed is BLUE (active) and the final route is CYAN.
 *   - Vertices that cannot reach the target in time stay UNVISITED.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type WindowEdge = [string, string, number, number, number];

const DEFAULT_VERTICES = ["S", "A", "B", "T"];

const DEFAULT_EDGES: WindowEdge[] = [
    ["S", "A", 2, 0, 10],
    ["A", "B", 2, 0, 10],
    ["B", "T", 1, 0, 10],
    ["S", "B", 5, 0, 10],
    ["A", "T", 4, 3, 9],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: WindowEdge[];
            start?: string;
            target?: string;
            deadline?: number;
        } | null) ?? {};
    const edgeList = task.edges ?? DEFAULT_EDGES;
    const vertices =
        task.vertices && task.vertices.length > 0
            ? task.vertices
            : [...new Set(edgeList.flatMap(([u, v]) => [u, v]))];
    const start = task.start ?? "S";
    const target = task.target ?? "T";
    const deadline = Number.isFinite(task.deadline) ? (task.deadline as number) : 12;

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, w, open, close], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `${w} [${open},${close}]`,
        state: "idle",
        directed: true,
    }));

    const latest = new Map<string, number>(vertices.map((v) => [v, -Infinity]));
    const next = new Map<string, string | null>(vertices.map((v) => [v, null]));
    const settled = new Set<string>();
    latest.set(target, deadline);
    const heap: Array<[number, string]> = [[deadline, target]];

    const states = new Map<string, EntityState>();

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: 0,
            entities: nodes.map((node) => {
                const label = node.id.replace("node-", "");
                const value = latest.get(label) ?? -Infinity;
                return {
                    ...node,
                    label: Number.isFinite(value) ? `${label} ${value}` : label,
                    state: states.get(label) ?? (settled.has(label) ? "sorted" : "unvisited"),
                    metadata: {
                        ...node.metadata,
                        latest: Number.isFinite(value) ? value : -1,
                    },
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        return frame;
    };

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame = snap(description, codeLineNumber, meta);
        frame.stepNumber = step;
        step += 1;
        return frame;
    };

    if (vertices.length === 0) {
        yield emit("Empty network – nothing to schedule.", 0, { latestStart: -1 });
        return;
    }

    yield emit(
        `Backward setup: latest[${target}] = ${deadline}, every other latest is −∞.`,
        0,
        { deadline, latestStart: -1 },
    );

    while (heap.length > 0) {
        let best = 0;
        for (let i = 1; i < heap.length; i += 1) {
            if ((heap[i]?.[0] ?? -Infinity) > (heap[best]?.[0] ?? -Infinity)) {
                best = i;
            }
        }
        const [time, v] = heap.splice(best, 1)[0] as [number, string];
        if (time < (latest.get(v) ?? -Infinity)) {
            continue;
        }
        settled.add(v);
        states.set(v, "comparing");
        yield emit(
            `Extract ${v} with latest time ${time} – it can still reach ${target} by ${deadline}.`,
            1,
            { settled: settled.size, latestStart: -1 },
        );
        states.set(v, "sorted");

        const incoming = edgeList
            .map((edge, index) => ({ edge, index }))
            .filter(({ edge }) => edge[1] === v);
        for (const { edge, index } of incoming) {
            const [u, , w, open, close] = edge;
            const visual = edges[index];
            if (visual) {
                visual.state = "active";
            }
            states.set(u, "visited");
            const departure = Math.min(close, time - w);
            yield emit(
                `Edge ${u} → ${v}: travel ${w}, window [${open},${close}] – latest departure ${departure}.`,
                2,
                { edge: `${u}-${v}`, latestStart: -1 },
            );
            yield emit(
                `Departure on ${u} → ${v} is min(${close}, ${time} − ${w}) = ${departure}.`,
                3,
                { edge: `${u}-${v}`, latestStart: -1 },
            );
            if (departure >= open && departure > (latest.get(u) ?? -Infinity)) {
                latest.set(u, departure);
                next.set(u, v);
                heap.push([departure, u]);
                if (visual) {
                    visual.state = "path";
                }
                states.set(u, "active");
                yield emit(
                    `Depart ${u} at ${departure}: it reaches ${v} by ${departure + w} ≤ latest[${v}] = ${time}.`,
                    4,
                    { edge: `${u}-${v}`, latestStart: -1 },
                );
            }
        }
    }

    yield emit(`Every reachable vertex has been extracted – the backward search is exhausted.`, 5, {
        latestStart: latest.get(start) ?? -1,
    });

    const startLatest = latest.get(start) ?? -Infinity;
    const route: string[] = [];
    if (Number.isFinite(startLatest)) {
        let cursor: string | null = start;
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor)) {
            seen.add(cursor);
            route.push(cursor);
            if (cursor === target) {
                break;
            }
            cursor = next.get(cursor) ?? null;
        }
        if (route[route.length - 1] !== target) {
            route.length = 0;
        }
        for (const vertex of route) {
            states.set(vertex, "path");
        }
    }

    yield emit(
        Number.isFinite(startLatest)
            ? `Done – leave ${start} no later than ${startLatest} to arrive at ${target} by ${deadline}: ${route.join(" → ")}.`
            : `Done – ${target} cannot be reached from ${start} by ${deadline}.`,
        6,
        {
            deadline,
            latestStart: Number.isFinite(startLatest) ? startLatest : -1,
            route: route.join("→"),
        },
    );
}

const module: AlgorithmModule = {
    id: "latest-departure-path",
    name: "Latest Departure Path",
    category: "shortest-path",
    complexity: { time: "O((V + E) log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        start: "S",
        target: "T",
        deadline: 12,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: latest[t] ← deadline and latest[v] ← −∞ for all other v",
        "extract the vertex v with the largest tentative latest time",
        "for each edge u → v with travel w and window [open, close]",
        "departure ← min(close, latest[v] − w)",
        "if departure ≥ open and departure > latest[u]: update latest[u]",
        "repeat until every vertex has been extracted",
        "done: latest[s] is the latest start that still meets the deadline",
    ],
    education: {
        intuition:
            "Instead of pushing time forward from the start, ask how late you could be at each vertex and still finish. The target can be reached at the deadline itself. An edge into a vertex v lets you leave u w time units before your latest time at v, capped by the edge's closing time, and only if its window has opened. Processing vertices from the largest latest time downward is Dijkstra's algorithm run backward.",
        invariants: [
            "latest[v] is the largest departure time from v that has been shown to reach the target by the deadline.",
            "A settled vertex has its final latest time; no edge can improve it.",
            "Every stored time is at most the deadline and respects each used edge window.",
        ],
        correctness:
            "The relaxation computes the largest departure θ from u with θ in [open, close] and θ + w ≤ latest[v]. Because waiting is allowed, any arrival at v no later than latest[v] can follow the same continuation, so only the latest time matters. This is exactly Dijkstra's algorithm on the reversed network with edge 'length' defined by the window, and all lengths are nonnegative, so settling in decreasing order is valid. When the heap empties, every vertex holds the true latest departure.",
        complexityRationale:
            "Each vertex is extracted once and each incoming edge is relaxed once. The linear-scan heap costs O(V² + E); a binary heap gives O((V + E) log V). Distances, successors, and edge lists use O(V + E) space.",
        uses: [
            "Freight and transit planning with time-dependent availability",
            "Deadline-constrained routing with appointment windows",
            "The backward counterpart of earliest-arrival shortest paths",
        ],
        references: [
            "S. Pallottino and M. G. Scutellà, Shortest Path Algorithms in Transportation Models, 1998",
            "Dean, Time-Dependent Networks, in Handbook of Algorithms, 2004",
        ],
        workedExample:
            "With deadline 12, latest[T] = 12. Since B → T takes 1, latest[B] = 10. Since A → B takes 2, latest[A] = 8, and A → T gives min(9, 12 − 4) = 8 as well. S → A then yields min(10, 8 − 2) = 6, while S → B yields 5, so the answer is 6: leave S at 6, follow S → A → B → T, and arrive at 11.",
    },
};

export default module;
