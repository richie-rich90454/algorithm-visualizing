/**
 * multicut.ts - Minimum Multicut by Path Branching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a graph and pairs of terminals, a multicut is an edge set whose
 * removal separates every terminal pair. The problem is NP-hard, so this
 * module uses the classic exact branching rule: take a pair that is still
 * connected, find a path between them, and observe that every valid multicut
 * must contain at least one edge of that path. Branch on each path edge,
 * keeping the smallest cut found and pruning branches that cannot improve it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * (V + E)) in the worst case, much less with pruning
 *   Space: O(V + E) for the graph plus O(E) recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Terminal endpoints are YELLOW (comparing).
 *   - The path being branched on is BLUE (active).
 *   - Cut edges are RED (error); the best cut is CYAN (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A multicut always exists: cutting every edge separates everything.
 *   - The branching is exhaustive, so the reported cut is optimal.
 *   - The lower bound is the number of edges cut so far.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;
type Pair = [string, string];

const MAX_EDGES = 20;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adj; terminals?: Pair[] } | null) ?? {};
    const adjacency: Adj = task.adjacency ?? {
        A: ["B", "D"],
        B: ["A", "C", "E"],
        C: ["B", "F"],
        D: ["A", "E"],
        E: ["B", "D", "F"],
        F: ["C", "E"],
    };
    const terminals: Pair[] = task.terminals ?? [
        ["A", "C"],
        ["D", "F"],
    ];
    const vertices = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency).flat(),
            ...terminals.flat(),
        ]),
    ].sort();
    const nodes = makeGraphNodes(vertices);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const seen = new Set<string>();
    const edges: Array<{ a: string; b: string; id: string }> = [];
    for (const a of vertices) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!vertices.includes(b) || a === b) continue;
            const key = [a, b].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({ a, b, id: `edge-${key.replace("|", "-")}` });
        }
    }
    const adjacencyList = new Map<string, Array<{ to: string; id: string }>>(
        vertices.map((v) => [v, []]),
    );
    for (const e of edges) {
        adjacencyList.get(e.a)?.push({ to: e.b, id: e.id });
        adjacencyList.get(e.b)?.push({ to: e.a, id: e.id });
    }

    const findPath = (s: string, t: string, cut: Set<string>): string[] => {
        if (s === t) return [];
        const prev = new Map<string, { v: string; edge: string } | null>([[s, null]]);
        const queue = [s];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            if (u === t) break;
            for (const { to, id } of adjacencyList.get(u) ?? []) {
                if (cut.has(id) || prev.has(to)) continue;
                prev.set(to, { v: u, edge: id });
                queue.push(to);
            }
        }
        if (!prev.has(t)) return [];
        const path: string[] = [];
        let cur = t;
        while (cur !== s) {
            const p = prev.get(cur);
            if (!p) break;
            path.push(p.edge);
            cur = p.v;
        }
        return path.reverse();
    };

    let step = 0;
    let best = Number.POSITIVE_INFINITY;
    let bestEdges: string[] = [];

    const snap = (
        description: string,
        line: number,
        cut: Set<string>,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) node.state = "unvisited";
        for (const [s, t] of terminals) {
            const ns = byId.get(`node-${s}`);
            const nt = byId.get(`node-${t}`);
            if (ns) ns.state = "comparing";
            if (nt) nt.state = "comparing";
        }
        const visualEdges: VisualEdge[] = edges.map((e) => ({
            id: e.id,
            sourceId: `node-${e.a}`,
            targetId: `node-${e.b}`,
            label: "",
            state: cut.has(e.id) ? ("error" as EntityState) : ("idle" as EntityState),
            directed: false,
        }));
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                cutSize: cut.size,
                best: Number.isFinite(best) ? best : -1,
                cutEdges: [...cut].sort().join(","),
                ...meta,
            },
        };
    };

    const initial = new Set<string>();
    yield snap("Start with an empty cut; the best cut is still unknown.", 0, initial);
    step += 1;

    if (edges.length > MAX_EDGES) {
        yield snap(
            `Input has ${edges.length} edge(s); the exact branching is capped at ${MAX_EDGES}, so the minimum multicut is undecided.`,
            5,
            initial,
            { minCut: "undecided", capped: true },
        );
        return;
    }

    function* search(cut: Set<string>): Generator<VisualFrame, void, unknown> {
        let open: { s: string; t: string; path: string[] } | null = null;
        for (const [s, t] of terminals) {
            if (s === t) continue;
            const path = findPath(s, t, cut);
            if (path.length > 0) {
                open = { s, t, path };
                break;
            }
        }
        if (open === null) {
            if (cut.size < best) {
                best = cut.size;
                bestEdges = [...cut].sort();
                yield snap(
                    `All terminal pairs are separated by ${cut.size} edge(s); new best.`,
                    2,
                    cut,
                );
                step += 1;
            }
            return;
        }
        yield snap(
            `Pair ${open.s}-${open.t} is still connected, so this cut is not valid yet.`,
            1,
            cut,
            { openPair: `${open.s}-${open.t}` },
        );
        step += 1;
        if (cut.size >= best) {
            yield snap(
                `Prune: ${cut.size} edge(s) already cannot beat the best of ${best}.`,
                4,
                cut,
            );
            step += 1;
            return;
        }
        yield snap(`Focus on the first connected pair ${open.s}-${open.t}.`, 3, cut, {
            openPair: `${open.s}-${open.t}`,
        });
        step += 1;
        yield snap(
            `A path avoiding the cut is ${open.s} -> ... -> ${open.t} using ${open.path.join(", ")}.`,
            3,
            cut,
            { openPair: `${open.s}-${open.t}`, pathLength: open.path.length },
        );
        step += 1;
        yield snap("Any valid multicut must contain at least one edge of this path.", 4, cut);
        step += 1;
        for (const edge of open.path) {
            if (cut.has(edge)) continue;
            cut.add(edge);
            yield snap(`Branch: add ${edge} to the cut.`, 4, cut, { branchEdge: edge });
            step += 1;
            yield* search(cut);
            cut.delete(edge);
        }
    }

    yield* search(initial);

    const finalCut = new Set(bestEdges);
    for (const node of nodes) node.state = "unvisited";
    const finalEdges: VisualEdge[] = edges.map((e) => ({
        id: e.id,
        sourceId: `node-${e.a}`,
        targetId: `node-${e.b}`,
        label: "",
        state: finalCut.has(e.id) ? ("path" as EntityState) : ("idle" as EntityState),
        directed: false,
    }));
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: finalEdges,
        description: `Optimal multicut uses ${bestEdges.length} edge(s): ${bestEdges.join(", ")}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            minCut: bestEdges.length,
            cutEdges: bestEdges.join(","),
            terminalPairs: terminals.length,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If two terminals are still joined, any solution must cut that connection somewhere. Find one path between them and try cutting each of its edges in turn; every solution appears in exactly one of those branches. Keep the smallest cut and abandon a branch once it has already used too many edges.",
        invariants: [
            "The current cut is a subset of some optimal solution being explored.",
            "Every branch cuts at least one edge of the chosen connecting path.",
            "The best recorded cut always separates all terminal pairs.",
        ],
        correctness:
            "For a connected terminal pair, every valid multicut intersects any path between them, so branching on all path edges covers all solutions. The recursion is finite because each branch adds a distinct edge, and the pruning rule only discards branches whose cut is already at least as large as a known valid cut. Therefore the minimum recorded cut is optimal.",
        complexityRationale:
            "Each node of the search tree fixes one more cut edge, for depth at most E, and each node runs a breadth-first path search in O(V + E). The worst-case tree has exponentially many branches, giving O(2^E * (V + E)), while the cut sets and recursion use O(V + E) space.",
        uses: [
            "Separating correlated demands in network design",
            "Partitioning circuits and communication graphs",
            "A reference optimum for multicut heuristics",
        ],
        references: [
            "Garg, Vazirani and Yannakakis, Approximate Max-Flow Min-(Multi)Cut, 1996",
            "Cygan et al., Parameterized Algorithms, multicut branching rules",
        ],
        workedExample:
            "On a four-cycle A-B-C-D-A with pairs (A,C) and (B,D), one path A-B-C branches on AB and BC. Cutting AB leaves B-D still connected, so D-A or B-D must follow, and the optimum turns out to be two edges, matching the fact that the two pairs cross.",
    },
    id: "multicut",
    name: "Minimum Multicut",
    category: "graph",
    complexity: { time: "O(2^E * (V + E))", space: "O(V + E)" },
    defaultInput: {
        adjacency: {
            A: ["B", "D"],
            B: ["A", "C", "E"],
            C: ["B", "F"],
            D: ["A", "E"],
            E: ["B", "D", "F"],
            F: ["C", "E"],
        },
        terminals: [
            ["A", "C"],
            ["D", "F"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an empty cut and infinite best",
        "check whether every terminal pair is already disconnected",
        "if so, record the cut size as a new best and stop this branch",
        "otherwise pick the first pair still connected and find a path avoiding the current cut",
        "any valid solution must cut at least one edge of that path: branch by adding each path edge, pruning a branch when its cut is already no better than the best",
        "report the smallest cut separating all pairs",
    ],
};

export default module;
