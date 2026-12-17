/**
 * functional-graph-decomposition.ts - Functional Graph Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A functional graph gives every vertex exactly one outgoing edge, so every
 * connected piece is a single directed cycle with in-trees hanging off it.
 * Peeling vertices of in-degree zero strips the trees away; whatever remains
 * must lie on a cycle. Walking the remaining vertices labels each cycle, and a
 * reverse breadth-first search measures how deep each in-tree is.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) - each vertex and edge is processed a constant number of times
 *   Space: O(V) for in-degrees, queues, and depth labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices waiting to be peeled are YELLOW (comparing).
 *   - Cycle vertices are GREEN (sorted) with cycle edges CYAN (path).
 *   - In-tree vertices are ORANGE (visited) once the cycles are known.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each weak component contains exactly one directed cycle.
 *   - The number of cycles equals the number of weak components.
 *   - The algorithm is the skeleton of cycle detection in successor graphs.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type NextMap = Record<string, string>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { next?: NextMap } | null) ?? {};
    const next: NextMap = task.next ?? {
        A: "B",
        B: "C",
        C: "A",
        D: "B",
        E: "D",
        F: "G",
        G: "F",
        H: "H",
    };

    const vertices = [...new Set([...Object.keys(next), ...Object.values(next)])].sort();
    const nodes = makeGraphNodes(vertices);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const succ = new Map<string, string>();
    for (const v of vertices) {
        succ.set(v, next[v] ?? v);
    }
    const edges = vertices.map((v) => ({
        id: `edge-${v}-${succ.get(v)}`,
        sourceId: `node-${v}`,
        targetId: `node-${succ.get(v)}`,
        label: "",
        state: "idle" as EntityState,
        directed: true,
    }));

    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    if (vertices.length === 0) {
        yield snap("Empty functional graph - there are no cycles.", 0);
        return;
    }

    yield snap(
        `Successor graph on ${vertices.length} vertices; every vertex has out-degree one.`,
        0,
        { vertices: vertices.length },
    );
    step += 1;

    const indegree = new Map<string, number>(vertices.map((v) => [v, 0]));
    for (const v of vertices) {
        const w = succ.get(v) as string;
        indegree.set(w, (indegree.get(w) ?? 0) + 1);
    }
    const queue = vertices.filter((v) => (indegree.get(v) ?? 0) === 0);
    for (const v of queue) {
        setN(v, "comparing");
    }
    yield snap(
        `Queue the ${queue.length} source vertices with in-degree zero: [${queue.join(", ")}].`,
        1,
        { queued: queue.length },
    );
    step += 1;

    const removed = new Set<string>();
    let head = 0;
    while (head < queue.length) {
        const u = queue[head] as string;
        head += 1;
        removed.add(u);
        setN(u, "unvisited");
        const w = succ.get(u) as string;
        indegree.set(w, (indegree.get(w) ?? 0) - 1);
        yield snap(`Remove ${u}; in-degree of ${w} drops to ${indegree.get(w) ?? 0}.`, 2, {
            removed: removed.size,
            remaining: vertices.length - removed.size,
        });
        step += 1;
        if ((indegree.get(w) ?? 0) === 0) {
            queue.push(w);
        }
    }

    const cycleNodes = vertices.filter((v) => !removed.has(v));
    for (const v of cycleNodes) {
        setN(v, "comparing");
    }
    yield snap(
        `Peeling is stuck: all ${cycleNodes.length} remaining vertices have in-degree one.`,
        3,
        { remaining: cycleNodes.length },
    );
    step += 1;

    yield snap(
        "Every remaining vertex lies on a directed cycle; each component has exactly one.",
        4,
        { remaining: cycleNodes.length },
    );
    step += 1;

    const cycleOf = new Map<string, number>();
    const cycles: string[][] = [];
    for (const start of cycleNodes) {
        if (cycleOf.has(start)) {
            continue;
        }
        const path: string[] = [];
        let cur = start;
        while (!path.includes(cur)) {
            path.push(cur);
            cur = succ.get(cur) as string;
        }
        const cycle = path.slice(path.indexOf(cur));
        const cid = cycles.length;
        cycles.push(cycle);
        for (const v of cycle) {
            cycleOf.set(v, cid);
            setN(v, "sorted");
            const e = edges.find(
                (x) => x.sourceId === `node-${v}` && x.targetId === `node-${succ.get(v)}`,
            );
            if (e) e.state = "path";
        }
        yield snap(
            `Cycle ${cid + 1} of length ${cycle.length}: ${cycle.join(" -> ")} -> ${cycle[0]}.`,
            5,
            { cycle: cycle.join(","), length: cycle.length },
        );
        step += 1;
    }

    const preds = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const v of vertices) {
        preds.get(succ.get(v) as string)?.push(v);
    }
    const depth = new Map<string, number>();
    const bfs: string[] = [];
    for (const v of cycleNodes) {
        depth.set(v, 0);
        bfs.push(v);
    }
    let bi = 0;
    while (bi < bfs.length) {
        const u = bfs[bi] as string;
        bi += 1;
        for (const p of preds.get(u) ?? []) {
            if (!depth.has(p)) {
                depth.set(p, (depth.get(u) ?? 0) + 1);
                bfs.push(p);
            }
        }
    }
    let maxTail = 0;
    for (const [v, d] of depth) {
        if (!cycleOf.has(v)) {
            maxTail = Math.max(maxTail, d);
            setN(v, "visited");
        }
    }
    yield snap(
        `In-trees hang off the cycles; the deepest tail is ${maxTail} edge(s) from a cycle.`,
        6,
        { maxTailDepth: maxTail },
    );
    step += 1;

    const cycleLengths = cycles.map((c) => c.length);
    yield snap(
        `Decomposition complete: ${cycles.length} cycle(s) of lengths [${cycleLengths.join(", ")}], max tail depth ${maxTail}.`,
        7,
        {
            cycles: cycles.length,
            cycleLengths: cycleLengths.join(","),
            components: cycles.length,
            maxTailDepth: maxTail,
            cycleNodes: [...cycleNodes].sort().join(","),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every vertex points to exactly one successor, so following arrows can never branch forward: each connected piece is one directed cycle with trees feeding into it. Stripping vertices that nothing points to leaves only the cycles, and the stripped vertices are the in-trees.",
        invariants: [
            "A vertex is peeled only when its in-degree has fallen to zero.",
            "Peeled vertices cannot lie on a cycle.",
            "Every unpeeled vertex has exactly one unpeeled successor, so it is on a cycle.",
        ],
        correctness:
            "Repeatedly removing in-degree-zero vertices is exactly the standard topological peeling: a vertex removed this way has a path into the remaining graph, so it cannot be part of a cycle, and every vertex not removed has in-degree at least one inside the remainder. In a finite functional graph that forces the remainder to be a disjoint union of directed cycles. Reverse breadth-first search from the cycles then assigns every removed vertex its exact distance to its cycle.",
        complexityRationale:
            "Each vertex enters the peeling queue once and each successor edge is relaxed once, so peeling is linear. The cycle walk and the reverse breadth-first search also touch each vertex once, giving O(V + E) time and O(V) space.",
        uses: [
            "Analyzing pointer structures and linked-list cycle detection",
            "Finding cycles in cryptographic hash chains and random mappings",
            "Modeling state machines where every state has one successor",
        ],
        references: [
            "Karp, Enumeration of the Elementary Circuits of a Directed Graph, 1973",
            "Knuth, The Art of Computer Programming, Volume 2 (random mappings)",
        ],
        workedExample:
            "With A->B, B->C, C->A, D->B, E->D, peeling removes E then D, leaving A, B, C on the cycle A->B->C->A. The tail E->D->B has depth two, so the component has a cycle of length three and maximum tail depth two.",
    },
    id: "functional-graph-decomposition",
    name: "Functional Graph Decomposition",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    defaultInput: {
        next: { A: "B", B: "C", C: "A", D: "B", E: "D", F: "G", G: "F", H: "H" },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the successor map and count in-degrees",
        "queue every vertex with in-degree zero",
        "remove a queued vertex and decrement its successor's in-degree",
        "repeat until no vertex with in-degree zero remains",
        "the remaining vertices lie on directed cycles",
        "walk each remaining cycle and label its component",
        "measure in-tree depth by reverse distance from the cycle",
        "report cycles, component count, and maximum tail depth",
    ],
};

export default module;
