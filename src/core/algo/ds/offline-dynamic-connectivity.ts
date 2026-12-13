/**
 * offline-dynamic-connectivity.ts - Offline Dynamic Connectivity
 *
 * Edges come and go over a timeline, and connectivity queries are asked
 * between those changes. Instead of recomputing a search per query, each edge
 * is turned into an interval of time where it is present. Those intervals are
 * placed on a segment tree over time, and a depth-first walk of that tree keeps
 * one rollback union-find alive. At a leaf the union-find contains exactly the
 * edges active at that moment, so a query is one find operation. Undoing the
 * unions on the way back up restores the previous state without recomputation.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Op = ["add" | "remove" | "query", string, string];

interface Task {
    vertices?: string[];
    timeline?: Op[];
}

const keyOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function makeNodes(
    vertices: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
}

function makeEdges(
    edgeKeys: string[],
    active: Set<string>,
    states: Map<string, EntityState> = new Map(),
): VisualEdge[] {
    return edgeKeys.map((key) => {
        const [a, b] = key.split("|") as [string, string];
        return {
            id: `edge-${key}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: `${a}–${b}`,
            state: states.get(key) ?? (active.has(key) ? "sorted" : "idle"),
            directed: false,
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const timeline: Op[] = task.timeline ?? [
        ["add", "A", "B"],
        ["add", "B", "C"],
        ["query", "A", "C"],
        ["remove", "A", "B"],
        ["query", "A", "C"],
        ["add", "C", "D"],
        ["query", "A", "D"],
        ["remove", "B", "C"],
        ["query", "B", "C"],
    ];
    const total = timeline.length;

    const edgeKeys = [...new Set(timeline.filter((op) => op[0] !== "query").map((op) => keyOf(op[1], op[2])))].sort();
    const answers: string[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        edgeStates: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(vertices, states),
        edges: makeEdges(edgeKeys, new Set(edgeStates.keys()), edgeStates),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { answers: answers.join(","), queries: answers.length, ...meta },
    });

    yield frame(
        `Timeline of ${total} events over vertices ${vertices.join(", ")} – first find each edge's active intervals.`,
        0,
    );
    step += 1;

    if (total === 0) {
        yield frame("Empty timeline – nothing to replay.", 5);
        return;
    }

    // ---------------------------------------------------------------
    // Phase 1: scan the timeline and turn add/remove pairs into intervals.
    // ---------------------------------------------------------------
    const open = new Map<string, number>();
    const intervals: Array<{ key: string; lo: number; hi: number }> = [];
    timeline.forEach((op, time) => {
        if (op[0] === "query") {
            return;
        }
        const key = keyOf(op[1], op[2]);
        if (op[0] === "add") {
            open.set(key, time);
        } else {
            const start = open.get(key);
            if (start !== undefined) {
                intervals.push({ key, lo: start, hi: time - 1 });
                open.delete(key);
            }
        }
    });
    for (const [key, start] of [...open.entries()].sort()) {
        intervals.push({ key, lo: start, hi: total - 1 });
    }
    intervals.sort((a, b) => a.lo - b.lo || a.hi - b.hi || a.key.localeCompare(b.key));

    // ---------------------------------------------------------------
    // Phase 2: place intervals on a segment tree over time.
    // ---------------------------------------------------------------
    const buckets = new Map<number, string[]>();
    const place = (node: number, lo: number, hi: number, ql: number, qr: number, key: string): void => {
        if (qr < lo || hi < ql) {
            return;
        }
        if (ql <= lo && hi <= qr) {
            const list = buckets.get(node) ?? [];
            list.push(key);
            buckets.set(node, list);
            return;
        }
        const mid = Math.floor((lo + hi) / 2);
        place(node * 2 + 1, lo, mid, ql, qr, key);
        place(node * 2 + 2, mid + 1, hi, ql, qr, key);
    };
    for (const interval of intervals) {
        place(0, 0, total - 1, interval.lo, interval.hi, interval.key);
        yield frame(
            `${interval.key.replace("|", "–")} is active from t=${interval.lo} to t=${interval.hi} – stored on the covering time nodes.`,
            1,
            new Map(),
            new Map([[interval.key, "highlight"]]),
        );
        step += 1;
    }

    // ---------------------------------------------------------------
    // Phase 3: DFS over time with a rollback union-find.
    // ---------------------------------------------------------------
    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const size = new Map<string, number>(vertices.map((v) => [v, 1]));
    const history: Array<[string, string]> = [];
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };

    const inStack = new Set<string>();
    const dfs = function* (node: number, lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        const mark = history.length;
        const here = buckets.get(node) ?? [];
        for (const key of here) {
            const [a, b] = key.split("|") as [string, string];
            const ra = find(a);
            const rb = find(b);
            inStack.add(key);
            if (ra !== rb) {
                const [child, root] = (size.get(ra) as number) <= (size.get(rb) as number) ? [ra, rb] : [rb, ra];
                parent.set(child, root);
                size.set(root, (size.get(root) as number) + (size.get(child) as number));
                history.push([child, root]);
                yield frame(
                    `t-node [${lo}, ${hi}]: union ${a}–${b} – ${root} absorbs ${child}.`,
                    2,
                    new Map([
                        [a, "active"],
                        [b, "active"],
                    ]),
                    new Map([[key, "sorted"]]),
                    { unions: history.length },
                );
            } else {
                yield frame(
                    `t-node [${lo}, ${hi}]: ${a} and ${b} are already connected – skip the edge.`,
                    2,
                    new Map([
                        [a, "comparing"],
                        [b, "comparing"],
                    ]),
                    new Map([[key, "comparing"]]),
                    { unions: history.length },
                );
            }
            step += 1;
        }

        if (lo === hi) {
            const op = timeline[lo];
            if (op && op[0] === "query") {
                const connected = find(op[1]) === find(op[2]);
                answers.push(`${lo}:${connected ? "yes" : "no"}`);
                yield frame(
                    `At t=${lo}: is ${op[1]} connected to ${op[2]}? ${connected ? "Yes" : "No"}.`,
                    3,
                    new Map([
                        [op[1], connected ? "sorted" : "swapped"],
                        [op[2], connected ? "sorted" : "swapped"],
                    ]),
                    new Map(),
                    { connected },
                );
                step += 1;
            }
        } else {
            const mid = Math.floor((lo + hi) / 2);
            yield* dfs(node * 2 + 1, lo, mid);
            yield* dfs(node * 2 + 2, mid + 1, hi);
        }

        const undone = history.length - mark;
        while (history.length > mark) {
            const [child, root] = history.pop() as [string, string];
            size.set(root, (size.get(root) as number) - (size.get(child) as number));
            parent.set(child, child);
        }
        for (const key of here) {
            inStack.delete(key);
        }
        yield frame(
            `Leave t-node [${lo}, ${hi}] – undo ${undone} union(s), back to ${mark} active edge(s).`,
            4,
            new Map(),
            new Map([...inStack].map((key) => [key, "sorted"] as [string, EntityState])),
        );
        step += 1;
    };

    yield* dfs(0, 0, total - 1);

    yield frame(
        `Done: ${answers.length} query answer(s) – ${answers.join(", ") || "none"}.`,
        5,
        new Map(),
        new Map(),
        { answers: answers.join(","), queries: answers.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Edges appear and disappear over time, and we need connectivity at many moments. Rather than rebuild a search after every change, give each edge the time interval where it exists, store those intervals on a segment tree over time, and walk the tree once with a union-find that can undo its last unions. Every leaf then sees exactly the edges alive at that instant.",
        invariants: [
            "When the walk enters a time node, the union-find holds exactly the edges whose interval covers that node's whole time range.",
            "The history stack contains one entry per successful union, in the order they were made.",
            "Rolling back to a saved mark restores the union-find to its earlier state exactly.",
        ],
        correctness:
            "An edge active on an interval is stored on the O(log T) canonical nodes that partition it, so it is present on every root-to-leaf path for times inside the interval and absent outside. At a leaf the union-find therefore represents precisely the graph at that time. Rollback is the inverse of each union, so the structure after leaving a node equals the structure before entering it. Every query is answered by a correct find comparison.",
        complexityRationale:
            "Each edge interval is placed on O(log T) segment-tree nodes, and each placement causes one union and one rollback. With union by size and no path compression, a find costs O(log V) and rollback is O(1) per union. Time is O((E log T) log V) and space is O(V + E log T).",
        uses: [
            "Batch processing of connectivity queries in dynamic networks",
            "Offline analysis of social or communication networks over time",
            "A building block for dynamic graph algorithms and incremental plan checks",
        ],
        references: [
            "J. Holm, K. de Lichtenberg, and M. Thorup, Poly-logarithmic Deterministic Fully-Dynamic Connectivity, JACM 2001",
            "cp-algorithms.com, 'Dynamic Connectivity Offline'",
        ],
        workedExample:
            "With edges A-B at t=0, B-C at t=1, a query A-C at t=2 returns yes. Removing A-B at t=3 makes the same query at t=4 return no. The segment tree stores A-B on [0,2] and B-C on [1,6]; the leaf at t=2 holds both edges, while the leaf at t=4 holds only B-C.",
    },
    id: "offline-dynamic-connectivity",
    name: "Offline Dynamic Connectivity",
    category: "data-structures",
    complexity: { time: "O(E log T log V)", space: "O(V + E log T)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        timeline: [
            ["add", "A", "B"],
            ["add", "B", "C"],
            ["query", "A", "C"],
            ["remove", "A", "B"],
            ["query", "A", "C"],
            ["add", "C", "D"],
            ["query", "A", "D"],
            ["remove", "B", "C"],
            ["query", "B", "C"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "record each edge's active interval while scanning the timeline",
        "place every interval on a segment tree over time",
        "depth-first search a time node, unioning the edges stored there",
        "at a time leaf, answer the connectivity query and record it",
        "roll back the unions when leaving the time node",
        "done: report the answer for every query",
    ],
};

export default module;
