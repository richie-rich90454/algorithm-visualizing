/**
 * tree-path-difference.ts – Tree Path Difference (Offline Path Updates)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many tree problems ask "how many given paths pass through each vertex?" or
 * need to add a value to every vertex on a path. Doing that path by path is
 * too slow, so the difference technique turns every path into four point
 * updates and one post-order sweep.
 *
 * For a path u–v with lowest common ancestor w:
 *
 *   diff[u] += 1,  diff[v] += 1
 *   diff[w] -= 1,  and if w has a parent, diff[parent(w)] -= 1
 *
 * Accumulating child values into their parent bottom-up then makes diff[x]
 * equal the number of paths that pass through x. The two endpoint additions
 * start a flow, the LCA subtraction cancels the double count above the path,
 * and the parent subtraction stops the flow from leaking past the LCA.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + q) · depth) for q paths with a naive LCA, O(n + q) with a
 *          linear-time LCA structure
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The endpoints of the current path are YELLOW (comparing).
 *   - The LCA is PURPLE (pivot) and the path vertices are BLUE (visited).
 *   - Vertices whose accumulated count is final are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A vertex's final value is exactly its path throughput.
 *   - Endpoints count too: a path passes through both of its ends.
 *   - The sweep is order-independent as long as children come before parents.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface PathTask {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    paths?: Array<[string, string]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PathTask | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
    const paths = task.paths ?? [
        ["D", "G"],
        ["H", "C"],
        ["E", "F"],
    ];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const parentOf = new Map<string, string | null>();
    for (const id of ids) {
        parentOf.set(id, parentMap.get(id) ?? null);
    }
    let root = ids[0] ?? "";
    for (const id of ids) {
        const p = parentOf.get(id) ?? null;
        if (p === null || !ids.includes(p)) {
            root = id;
        } else {
            children.get(p)?.push(id);
        }
    }

    // Breadth-first order from the root, then reversed for a post-order.
    const depth = new Map<string, number>([[root, 0]]);
    const bfs: string[] = [root];
    for (let i = 0; i < bfs.length; i += 1) {
        const u = bfs[i] as string;
        for (const v of children.get(u) ?? []) {
            if (depth.has(v)) continue;
            depth.set(v, (depth.get(u) ?? 0) + 1);
            bfs.push(v);
        }
    }
    const postorder = [...bfs].reverse();

    const diff = new Map<string, number>(ids.map((id) => [id, 0]));
    let highlight: string[] = [];
    let pivot = "";
    let step = 0;

    const labelOf = (id: string): string => {
        const value = diff.get(id) ?? 0;
        return value === 0 ? id : `${id} (${value})`;
    };

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        mode: "search" | "final" = "search",
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            const id = node.label.replace(/ \(\-?\d+\)$/, "");
            let state: VisualEntity["state"] = "unvisited";
            if (mode === "final") {
                state = "sorted";
            } else if (id === pivot) {
                state = "pivot";
            } else if (highlight.includes(id)) {
                state = "comparing";
            } else if ((diff.get(id) ?? 0) !== 0) {
                state = "visited";
            }
            return { ...node, label: labelOf(id), state };
        });
        const pathPairs = new Set<string>();
        for (let i = 0; i + 1 < highlight.length; i += 1) {
            const a = highlight[i] as string;
            const b = highlight[i + 1] as string;
            pathPairs.add(`${a}-${b}`);
            pathPairs.add(`${b}-${a}`);
        }
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => {
                const a = edge.sourceId.replace("node-", "");
                const b = edge.targetId.replace("node-", "");
                return { ...edge, state: pathPairs.has(`${a}-${b}`) ? "path" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { step, ...extra },
        };
    };

    const lca = (a: string, b: string): string => {
        const ancestors = new Set<string>();
        let x: string | null = a;
        while (x !== null && !ancestors.has(x)) {
            ancestors.add(x);
            x = parentOf.get(x) ?? null;
        }
        let y: string | null = b;
        while (y !== null && !ancestors.has(y)) {
            y = parentOf.get(y) ?? null;
        }
        return y ?? a;
    };

    const pathVertices = (a: string, b: string): string[] => {
        const w = lca(a, b);
        const up: string[] = [];
        let x = a;
        while (x !== w) {
            up.push(x);
            x = parentOf.get(x) ?? w;
        }
        up.push(w);
        const down: string[] = [];
        let y = b;
        while (y !== w) {
            down.push(y);
            y = parentOf.get(y) ?? w;
        }
        down.reverse();
        return [...up, ...down];
    };

    yield snap(`Tree path difference – ${ids.length} vertices and ${paths.length} path(s).`, 0);
    yield snap("Initialize diff[v] ← 0 for every vertex.", 1, { query: 0 });

    for (let q = 0; q < paths.length; q += 1) {
        const pair = paths[q] as [string, string];
        const [u, v] = pair;
        highlight = pathVertices(u, v);
        pivot = "";
        yield snap(`Path ${q + 1}: update the endpoints ${u} and ${v}.`, 2, { query: q + 1 });

        const w = lca(u, v);
        pivot = w;
        yield snap(`Their lowest common ancestor is ${w}.`, 3, { query: q + 1, lca: w });

        diff.set(u, (diff.get(u) ?? 0) + 1);
        diff.set(v, (diff.get(v) ?? 0) + 1);
        yield snap(`diff[${u}] += 1 and diff[${v}] += 1.`, 4, { query: q + 1 });

        diff.set(w, (diff.get(w) ?? 0) - 1);
        const pw = parentOf.get(w) ?? null;
        if (pw !== null) {
            diff.set(pw, (diff.get(pw) ?? 0) - 1);
        }
        yield snap(
            pw === null
                ? `diff[${w}] -= 1 (the LCA has no parent).`
                : `diff[${w}] -= 1 and diff[${pw}] -= 1.`,
            5,
            { query: q + 1 },
        );
    }

    highlight = [];
    pivot = "";
    for (const id of postorder) {
        for (const child of children.get(id) ?? []) {
            diff.set(id, (diff.get(id) ?? 0) + (diff.get(child) ?? 0));
        }
        highlight = [id];
        yield snap(`Accumulate children into ${id}: running count ${diff.get(id) ?? 0}.`, 6, {
            vertex: id,
            count: diff.get(id) ?? 0,
        });
    }

    highlight = [];
    const counts: Record<string, number> = {};
    for (const id of ids) {
        counts[id] = diff.get(id) ?? 0;
    }
    yield snap(
        `Done – path throughput {${ids.map((id) => `${id}:${diff.get(id) ?? 0}`).join(", ")}}.`,
        7,
        { counts },
        "final",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of walking every path, mark where it starts, where it ends, and where it turns: two +1 marks at the ends, a −1 at the LCA and a −1 just above it. Summing children into parents then lets each path's contribution flow up and stop exactly at the turn, so every vertex ends with the number of paths crossing it.",
        invariants: [
            "After processing a path, the sum of diff over any rooted subtree equals the number of path endpoints in it minus the number of paths whose LCA is just above it.",
            "During the post-order sweep, a vertex is accumulated only after all of its children.",
            "The final value at v equals the number of input paths containing v.",
        ],
        correctness:
            "Each path contributes +1 at its two endpoints and −1 at its LCA and the LCA's parent. Summing this indicator over all paths gives a function whose subtree sum at v equals the number of paths with exactly one endpoint below v (through v) plus twice the paths with both endpoints below and passing v, minus the paths that turn at v's parent. Telescoping along the sweep yields exactly the count of paths containing v, including the endpoints themselves.",
        complexityRationale:
            "Each path costs O(depth) for the naive climb to the LCA, and the sweep touches every vertex and edge once, O(n + q · depth) overall. With a linear-time LCA preprocess the paths cost O(1) each, giving O(n + q). The diff table, depth table and traversal order each hold n entries.",
        uses: [
            "Counting path coverage in tree networks",
            "Subtree and path sum queries offline",
            "Difference arrays for range updates on trees",
            "Frequency analysis of routes in logistics or phylogenetics",
        ],
        references: [
            "cp-algorithms.com, Lowest Common Ancestor and the tree difference technique",
            "Cormen, Leiserson, Rivest and Stein, Introduction to Algorithms, tree traversals",
            "H. N. Gabow, Data structures for weighted matching and nearest common ancestors, 1985 (context)",
        ],
        workedExample:
            "On a small tree with A as root, the path D–G with LCA E marks D+1, G+1, E−1 and B−1. Summing bottom-up: G contributes to E, E's own −1 cancels, and B's −1 stops the flow, leaving D, B and E at 1 – exactly the vertices on D–B–E–G.",
    },
    id: "tree-path-difference",
    name: "Tree Path Difference",
    category: "tree",
    complexity: { time: "O(n + q · depth)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        paths: [
            ["D", "G"],
            ["H", "C"],
            ["E", "F"],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and the list of paths",
        "diff[v] ← 0 for every vertex v",
        "for each path (u, v)",
        "  w ← lca(u, v)",
        "  diff[u] += 1; diff[v] += 1",
        "  diff[w] -= 1; if parent(w) exists: diff[parent(w)] -= 1",
        "process vertices in post-order: diff[v] += sum of diff[child]",
        "done: diff[v] is the number of paths through v",
    ],
};

export default module;
