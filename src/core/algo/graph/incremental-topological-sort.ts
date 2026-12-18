/**
 * incremental-topological-sort.ts – Dynamic Topological Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Keeps a topological order of a DAG while edges arrive one at a time. When a
 * new edge (u, v) already points forward in the order, nothing changes. When it
 * points backward, only the window between v and u can be affected: a forward
 * search from v and a backward search from u collect the vertices that must
 * swap sides. The forward search also detects a cycle, because a path from v
 * to u plus the new edge closes one.
 *
 * The reordering pools the positions held by both searched sets, sorts them,
 * and hands them out with the backward set first and the forward set second.
 * Every edge between the sets then points from the backward side to the
 * forward side, and vertices outside the window keep their positions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K log K) per insertion, where K is the searched window size
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex labels show their current position as name@position.
 *   - Forward-search vertices are YELLOW (comparing).
 *   - Backward-search vertices are BLUE (active).
 *   - A rejected edge turns RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The maintained order is a bijection from vertices to positions.
 *   - Every accepted edge u -> v satisfies position(u) < position(v).
 *   - A rejected edge would have created a directed cycle.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Pair = [string, string];

interface Task {
    vertices?: string[];
    edges?: Pair[];
    insertions?: Pair[];
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Pair[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
];
const DEFAULT_INSERTIONS: Pair[] = [
    ["C", "B"],
    ["B", "E"],
    ["E", "A"],
];

const MAX_VERTICES = 16;
const MAX_INSERTIONS = 40;

function cleanPairs(value: unknown): Pair[] {
    if (!Array.isArray(value)) return [];
    const out: Pair[] = [];
    for (const item of value) {
        if (!Array.isArray(item) || item.length !== 2) continue;
        const [a, b] = item;
        if (
            typeof a === "string" &&
            typeof b === "string" &&
            a.length > 0 &&
            b.length > 0 &&
            a !== b
        ) {
            out.push([a, b]);
        }
    }
    return out;
}

function normalize(input: unknown): { vertices: string[]; edges: Pair[]; insertions: Pair[] } {
    const task = (input as Task | null) ?? {};
    const rawVertices = Array.isArray(task.vertices)
        ? task.vertices.filter((v) => typeof v === "string" && v.length > 0)
        : [];
    const edges = cleanPairs(task.edges);
    const insertions = cleanPairs(task.insertions);
    const known = new Set<string>(rawVertices.length > 0 ? rawVertices : DEFAULT_VERTICES);
    for (const [a, b] of [...edges, ...insertions]) {
        known.add(a);
        known.add(b);
    }
    return {
        vertices: [...known].sort(),
        edges: edges.length > 0 ? edges : DEFAULT_EDGES,
        insertions: insertions.length > 0 ? insertions : DEFAULT_INSERTIONS,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { vertices, edges, insertions } = normalize(input);
    const n = vertices.length;
    const out = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    const incoming = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    const position = new Map<string, number>();
    const accepted: Pair[] = [];
    const rejected: Pair[] = [];
    let step = 0;

    const addEdge = (u: string, v: string): void => {
        out.get(u)?.add(v);
        incoming.get(v)?.add(u);
        accepted.push([u, v]);
    };

    // Initial order by Kahn's algorithm, with labels as the tie break.
    const indegree = new Map<string, number>(vertices.map((v) => [v, 0]));
    for (const [u, v] of edges) {
        if (out.has(u) && incoming.has(v)) {
            out.get(u)?.add(v);
            incoming.get(v)?.add(u);
            indegree.set(v, (indegree.get(v) ?? 0) + 1);
            accepted.push([u, v]);
        }
    }
    const initialQueue = vertices.filter((v) => (indegree.get(v) ?? 0) === 0).sort();
    const initialOrder: string[] = [];
    while (initialQueue.length > 0) {
        const v = initialQueue.shift() as string;
        initialOrder.push(v);
        for (const w of [...(out.get(v) ?? [])].sort()) {
            const next = (indegree.get(w) ?? 0) - 1;
            indegree.set(w, next);
            if (next === 0) {
                initialQueue.push(w);
                initialQueue.sort();
            }
        }
    }
    for (const v of vertices) if (!initialOrder.includes(v)) initialOrder.push(v);
    initialOrder.forEach((v, i) => position.set(v, i));

    const nodes = makeGraphNodes(vertices);

    const snap = (
        description: string,
        codeLineNumber: number,
        options: {
            forward?: Set<string>;
            backward?: Set<string>;
            cycle?: boolean;
            tentative?: Pair | null;
            status?: string;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const forward = options.forward ?? new Set<string>();
        const backward = options.backward ?? new Set<string>();
        const shown = options.tentative ? [...accepted, options.tentative] : accepted;
        const adjacency: Record<string, string[]> = {};
        for (const v of vertices) adjacency[v] = [];
        for (const [u, v] of shown) {
            if (adjacency[u] && adjacency[v]) adjacency[u].push(v);
        }
        for (const v of vertices) adjacency[v].sort();
        const edgesOut = makeGraphEdges(adjacency).map((edge) => {
            const u = String(edge.sourceId).replace("node-", "");
            const v = String(edge.targetId).replace("node-", "");
            const tentative =
                options.tentative !== null &&
                options.tentative !== undefined &&
                options.tentative[0] === u &&
                options.tentative[1] === v;
            const state: EntityState = tentative ? (options.cycle ? "error" : "comparing") : "idle";
            return { ...edge, state };
        });
        const stateOf = (label: string): EntityState => {
            if (
                options.cycle &&
                (label === options.tentative?.[0] || label === options.tentative?.[1])
            ) {
                return "error";
            }
            if (backward.has(label)) return "active";
            if (forward.has(label)) return "comparing";
            return "unvisited";
        };
        const order = [...vertices].sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                label: `${node.label}@${position.get(node.label) ?? 0}`,
                metadata: { ...node.metadata },
                state: stateOf(node.label),
            })),
            edges: edgesOut,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                order,
                accepted: accepted.map(([a, b]) => `${a}->${b}`),
                rejected: rejected.map(([a, b]) => `${a}->${b}`),
                forward: [...forward].sort(),
                backward: [...backward].sort(),
                status: options.status ?? "running",
                ...options.meta,
            },
        };
    };

    yield snap(
        "Start from a DAG and its current topological order; positions are shown after each name.",
        0,
        { meta: { insertions: insertions.length } },
    );

    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the incremental demo is capped at ${MAX_VERTICES}.`,
            8,
            { status: "undecided", meta: { capped: true } },
        );
        return;
    }

    for (const [u, v] of insertions.slice(0, MAX_INSERTIONS)) {
        if (position.get(u) === undefined || position.get(v) === undefined) continue;

        // Line 1: the insertion being processed.
        yield snap(`Insert edge ${u} -> ${v}.`, 1, {
            tentative: [u, v],
            meta: { inserted: `${u}->${v}` },
        });

        // Line 2: already forward.
        if ((position.get(u) as number) < (position.get(v) as number)) {
            addEdge(u, v);
            yield snap(`${u} already precedes ${v}; keep the order and accept the edge.`, 2, {
                status: "accepted",
                meta: { inserted: `${u}->${v}` },
            });
            continue;
        }

        const lb = position.get(v) as number;
        const ub = position.get(u) as number;

        // Line 3: forward search from v.
        const forward = new Set<string>();
        let cycle = false;
        const forwardStack = [v];
        while (forwardStack.length > 0) {
            const x = forwardStack.pop() as string;
            if (forward.has(x)) continue;
            forward.add(x);
            for (const y of [...(out.get(x) ?? [])].sort()) {
                const py = position.get(y) as number;
                if (py > ub) continue;
                if (y === u) cycle = true;
                else if (!forward.has(y)) forwardStack.push(y);
            }
        }
        yield snap(
            `Forward search from ${v} stays at or before ${u} and collects [${[...forward].sort().join(", ")}].`,
            3,
            { forward, tentative: [u, v], meta: { inserted: `${u}->${v}` } },
        );

        // Line 4: cycle.
        if (cycle) {
            rejected.push([u, v]);
            yield snap(
                `${u} is reachable from ${v}; the edge ${u} -> ${v} closes a cycle and is rejected.`,
                4,
                {
                    forward,
                    cycle: true,
                    tentative: [u, v],
                    status: "rejected",
                    meta: { inserted: `${u}->${v}` },
                },
            );
            continue;
        }

        // Line 5: backward search from u.
        const backward = new Set<string>();
        const backwardStack = [u];
        while (backwardStack.length > 0) {
            const x = backwardStack.pop() as string;
            if (backward.has(x)) continue;
            backward.add(x);
            for (const y of [...(incoming.get(x) ?? [])].sort()) {
                const py = position.get(y) as number;
                if (py >= lb && !backward.has(y)) backwardStack.push(y);
            }
        }
        yield snap(
            `Backward search from ${u} stays at or after ${v} and collects [${[...backward].sort().join(", ")}].`,
            5,
            { forward, backward, tentative: [u, v], meta: { inserted: `${u}->${v}` } },
        );

        // Line 6: pooled positions.
        const pooled = [...backward, ...forward]
            .map((x) => position.get(x) as number)
            .sort((a, b) => a - b);
        yield snap(
            `Pool the ${pooled.length} positions [${pooled.join(", ")}] held by both sets.`,
            6,
            {
                forward,
                backward,
                tentative: [u, v],
                meta: { inserted: `${u}->${v}`, pooled },
            },
        );

        // Line 7: refill, backward set first.
        const backwardSorted = [...backward].sort(
            (a, b) => (position.get(a) as number) - (position.get(b) as number),
        );
        const forwardSorted = [...forward].sort(
            (a, b) => (position.get(a) as number) - (position.get(b) as number),
        );
        const refill = [...backwardSorted, ...forwardSorted];
        refill.forEach((x, i) => position.set(x, pooled[i]));
        addEdge(u, v);
        yield snap(
            `Refill: backward set [${backwardSorted.join(", ")}] then forward set [${forwardSorted.join(", ")}].`,
            7,
            {
                forward,
                backward,
                status: "reordered",
                meta: {
                    inserted: `${u}->${v}`,
                    order: [...vertices].sort(
                        (a, b) => (position.get(a) as number) - (position.get(b) as number),
                    ),
                },
            },
        );
    }

    const finalOrder = [...vertices].sort(
        (a, b) => (position.get(a) as number) - (position.get(b) as number),
    );
    yield snap(`Done: the order is [${finalOrder.join(", ")}], valid for every accepted edge.`, 8, {
        status: "done",
        meta: { order: finalOrder, capped: insertions.length > MAX_INSERTIONS },
    });
}

const module: AlgorithmModule = {
    id: "incremental-topological-sort",
    name: "Incremental Topological Sort",
    category: "graph",
    complexity: { time: "O(K log K) per insertion", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        insertions: DEFAULT_INSERTIONS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a topological order of the DAG",
        "for each inserted edge (u, v)",
        "if u already precedes v, keep the order",
        "otherwise search forward from v within the position window",
        "if the search reaches u, the edge closes a cycle: reject it",
        "search backward from u within the same window",
        "pool the positions of both searched sets and sort them",
        "refill them with the backward set first, then the forward set",
        "done: the order respects every accepted edge",
    ],
    education: {
        intuition:
            "A topological order is a total order that agrees with every edge. Adding an edge can only violate it when the edge points backward. Even then, only vertices between the two endpoints can be affected: everything before the window already precedes both endpoints and everything after it already follows them. The forward search from the target finds vertices that must end up later, the backward search from the source finds vertices that must end up earlier, and swapping their pooled positions repairs the order without touching anything outside the window.",
        invariants: [
            "Positions form a bijection from vertices to the integers 0 through V-1.",
            "Every accepted edge u -> v satisfies position(u) < position(v).",
            "The forward and backward searched sets are disjoint when no cycle exists.",
            "Vertices outside the window keep their positions during reassignment.",
        ],
        correctness:
            "When position(u) < position(v), the new edge respects the order and nothing changes. Otherwise let F be the vertices reachable from v with position at most position(u) and B the vertices that reach u with position at least position(v). A path from v to u would be a cycle, so the algorithm rejects exactly when the forward search reaches u. If it does not, every edge leaving F stays inside F or goes past the window, and every edge entering B comes from inside B or from before the window. Reassigning the pooled positions so that all of B precedes all of F keeps the relative order inside each set and therefore preserves every edge inside B, inside F, and between them. Vertices outside the window are untouched, so the result is again a topological order.",
        complexityRationale:
            "Both searches visit each vertex of the affected window at most once and scan its incident edges, so discovery costs O(K + edges inside the window). Sorting the pooled positions costs O(K log K), which dominates. The position map, adjacency sets, and accepted-edge list each use O(V + E) space.",
        uses: [
            "Incremental compilation and build systems",
            "Dependency resolution and pointer analysis",
            "Cycle detection in lock-order graphs",
        ],
        references: [
            "Pearce and Kelly, A dynamic topological sort algorithm for directed acyclic graphs, ACM JEA 11 (2006)",
            "Haeupler, Kavitha, Mathew, Sen, and Tarjan, Incremental cycle detection, topological ordering, and strong component maintenance (2012)",
            "Katriel and Bodlaender, Online topological ordering (2006)",
        ],
        workedExample:
            "Start with A -> B, A -> C, B -> D, C -> D, D -> E and order A, B, C, D, E. Inserting C -> B is backward. The forward search from B finds only B because D lies past C. The backward search from C finds only C because A lies before B. The pooled positions are 1 and 2, so C takes 1 and B takes 2, giving A, C, B, D, E. Inserting E -> A later reaches E from A and is rejected as a cycle.",
    },
};

export default module;
