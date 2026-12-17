/**
 * mo-on-tree.ts – Mo's Algorithm on Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mo's algorithm answers many offline path queries by sliding a window over an
 * Euler tour instead of recomputing each path from scratch. A vertex appears
 * twice in the tour (on entry and on exit), so toggling every position of a
 * carefully chosen interval leaves exactly the vertices of a path active: the
 * vertices strictly inside the path appear once, off-path vertices appear
 * twice, and the lowest common ancestor is handled separately. Queries are
 * sorted by left block with alternating right endpoints so the window moves a
 * total of O((n + q) sqrt(n)) positions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + q) sqrt(n)) window moves, each O(1)
 *   Space: O(n + q) for the tour, queries, and active set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices currently inside the window's active set are ORANGE (path).
 *   - The vertex being toggled is YELLOW (comparing).
 *   - Tree edges whose two endpoints are both active are BLUE (active).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Pair = [string, string];

interface Task {
    edges?: Pair[];
    root?: string;
    values?: Record<string, number>;
    queries?: Pair[];
}

const DEFAULT_EDGES: Pair[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["B", "E"],
    ["C", "F"],
    ["C", "G"],
];
const DEFAULT_VALUES: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7 };
const DEFAULT_QUERIES: Pair[] = [
    ["D", "E"],
    ["D", "G"],
    ["A", "F"],
    ["E", "E"],
    ["B", "C"],
];

interface PreparedQuery {
    index: number;
    u: string;
    v: string;
    lca: string;
    left: number;
    right: number;
    extra: string | null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const edges: Pair[] = [];
    for (const item of rawEdges) {
        if (Array.isArray(item) && typeof item[0] === "string" && typeof item[1] === "string") {
            edges.push([item[0], item[1]]);
        }
    }
    const adjacency = new Map<string, string[]>();
    const addEdge = (a: string, b: string): void => {
        const list = adjacency.get(a) ?? [];
        if (!list.includes(b)) {
            list.push(b);
        }
        adjacency.set(a, list);
    };
    for (const [a, b] of edges.length > 0 ? edges : DEFAULT_EDGES) {
        addEdge(a, b);
        addEdge(b, a);
    }
    const ids = [...adjacency.keys()];
    const values = new Map<string, number>();
    const rawValues = task.values ?? DEFAULT_VALUES;
    for (const id of ids) {
        const value = rawValues[id];
        values.set(id, typeof value === "number" && Number.isFinite(value) ? value : 1);
    }

    const root =
        typeof task.root === "string" && adjacency.has(task.root) ? task.root : (ids[0] ?? "");
    const parentMap = new Map<string, string | null>(ids.map((id) => [id, null]));
    const depth = new Map<string, number>();
    const entry = new Map<string, number>();
    const exit = new Map<string, number>();
    const euler: string[] = [];

    if (root.length > 0) {
        depth.set(root, 0);
        entry.set(root, 0);
        euler.push(root);
        const stack: Array<{ vertex: string; parent: string | null; next: number }> = [
            { vertex: root, parent: null, next: 0 },
        ];
        while (stack.length > 0) {
            const top = stack[stack.length - 1] as {
                vertex: string;
                parent: string | null;
                next: number;
            };
            const children = (adjacency.get(top.vertex) ?? []).filter(
                (child) => child !== top.parent,
            );
            if (top.next < children.length) {
                const child = children[top.next] as string;
                top.next += 1;
                // Guard against cycles in a non-tree edge list.
                if (entry.has(child)) continue;
                parentMap.set(child, top.vertex);
                depth.set(child, (depth.get(top.vertex) ?? 0) + 1);
                entry.set(child, euler.length);
                euler.push(child);
                stack.push({ vertex: child, parent: top.vertex, next: 0 });
            } else {
                exit.set(top.vertex, euler.length);
                euler.push(top.vertex);
                stack.pop();
            }
        }
    }

    const lca = (a: string, b: string): string => {
        let x = a;
        let y = b;
        while ((depth.get(x) ?? 0) > (depth.get(y) ?? 0)) {
            x = parentMap.get(x) ?? x;
        }
        while ((depth.get(y) ?? 0) > (depth.get(x) ?? 0)) {
            y = parentMap.get(y) ?? y;
        }
        while (x !== y) {
            x = parentMap.get(x) ?? x;
            y = parentMap.get(y) ?? y;
        }
        return x;
    };
    const isAncestor = (a: string, b: string): boolean =>
        (entry.get(a) ?? 0) <= (entry.get(b) ?? 0) && (exit.get(b) ?? 0) <= (exit.get(a) ?? 0);

    const rawQueries = Array.isArray(task.queries) ? task.queries : DEFAULT_QUERIES;
    const queries: Pair[] = [];
    for (const item of rawQueries) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            entry.has(item[0]) &&
            entry.has(item[1])
        ) {
            queries.push([item[0], item[1]]);
        }
    }

    const active = new Set<string>();
    let windowLeft = 0;
    let windowRight = -1;
    let windowTotal = 0;
    let focus = "";
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = makeTreeNodes(parentMap, ids).map((node) => {
            let state: EntityState = "unvisited";
            if (active.has(node.label)) {
                state = "path";
            }
            if (node.label === focus) {
                state = "comparing";
            }
            return {
                ...node,
                label: `${node.label}:${values.get(node.label) ?? 0}`,
                state,
                metadata: { ...node.metadata, value: values.get(node.label) ?? 0 },
            };
        });
        const treeEdges = makeTreeEdges(parentMap, ids).map((edge) => {
            const a = edge.sourceId.slice(5);
            const b = edge.targetId.slice(5);
            return {
                ...edge,
                state: (active.has(a) && active.has(b) ? "active" : "idle") as EntityState,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: treeEdges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                window: `[${windowLeft}, ${windowRight}]`,
                total: windowTotal,
                active: [...active],
                ...meta,
            },
        };
    };

    yield snap("Read the tree, the vertex values, and the path queries.", 0, {
        vertices: ids.length,
        queries: queries.length,
    });

    yield snap(`Euler tour of length ${euler.length}: ${euler.join(" ")}.`, 1, {
        euler: euler.join(" "),
    });

    const prepared: PreparedQuery[] = [];
    for (let index = 0; index < queries.length; index += 1) {
        const [a, b] = queries[index] as Pair;
        const common = lca(a, b);
        yield snap(`lca(${a}, ${b}) = ${common}.`, 2, { query: index, lca: common });
        const aFirst = (entry.get(a) ?? 0) <= (entry.get(b) ?? 0);
        const u = aFirst ? a : b;
        const v = aFirst ? b : a;
        yield snap(`Order query ${index} as (${u}, ${v}) by entry time.`, 3, { query: index });
        let left = 0;
        let right = 0;
        let extra: string | null = null;
        if (isAncestor(u, v)) {
            left = entry.get(u) ?? 0;
            right = entry.get(v) ?? 0;
            yield snap(`${u} is an ancestor of ${v}: interval [${left}, ${right}].`, 4, {
                query: index,
            });
        } else {
            left = exit.get(u) ?? 0;
            right = entry.get(v) ?? 0;
            extra = common;
            yield snap(
                `${u} is not an ancestor of ${v}: interval [${left}, ${right}] plus ${common}.`,
                5,
                { query: index, extra: common },
            );
        }
        prepared.push({ index, u, v, lca: common, left, right, extra });
    }

    const block = Math.max(1, Math.floor(Math.sqrt(euler.length)));
    prepared.sort((a, b) => {
        const blockA = Math.floor(a.left / block);
        const blockB = Math.floor(b.left / block);
        if (blockA !== blockB) {
            return blockA - blockB;
        }
        return blockA % 2 === 0 ? a.right - b.right : b.right - a.right;
    });
    yield snap(
        `Sorted ${prepared.length} queries in blocks of ${block} (alternating right endpoint).`,
        6,
        { block, order: prepared.map((query) => query.index).join(",") },
    );

    const answers: Array<number | null> = prepared.map(() => null);
    for (const query of prepared) {
        yield snap(
            `Slide the window to [${query.left}, ${query.right}] for query ${query.index}.`,
            7,
            {
                query: query.index,
            },
        );
        const toggle = function* (position: number): Generator<VisualFrame, void, unknown> {
            const vertex = euler[position] as string;
            focus = vertex;
            if (active.has(vertex)) {
                active.delete(vertex);
                windowTotal -= values.get(vertex) ?? 0;
            } else {
                active.add(vertex);
                windowTotal += values.get(vertex) ?? 0;
            }
            yield snap(
                `${active.has(vertex) ? "Enter" : "Leave"} ${vertex} at tour position ${position}: total ${windowTotal}.`,
                8,
                { query: query.index, position, vertex },
            );
            focus = "";
        };
        while (windowLeft > query.left) {
            windowLeft -= 1;
            yield* toggle(windowLeft);
        }
        while (windowRight < query.right) {
            windowRight += 1;
            yield* toggle(windowRight);
        }
        while (windowLeft < query.left) {
            yield* toggle(windowLeft);
            windowLeft += 1;
        }
        while (windowRight > query.right) {
            yield* toggle(windowRight);
            windowRight -= 1;
        }
        const extraValue = query.extra ? (values.get(query.extra) ?? 0) : 0;
        answers[query.index] = windowTotal + extraValue;
        yield snap(
            `Query ${query.index} (${query.u}, ${query.v}) answers ${answers[query.index]}${query.extra ? ` including ${query.extra}` : ""}.`,
            9,
            { query: query.index, answer: answers[query.index] ?? 0 },
        );
    }

    yield snap(
        `All path queries answered: ${answers.map((value, index) => `${index}=${value}`).join(", ")}.`,
        10,
        { answers: answers.map((value) => value ?? 0) },
    );
}

const module: AlgorithmModule = {
    id: "mo-on-tree",
    name: "Mo's Algorithm on Trees",
    category: "tree",
    complexity: { time: "O((n + q) sqrt n)", space: "O(n + q)" },
    defaultInput: {
        edges: DEFAULT_EDGES,
        root: "A",
        values: DEFAULT_VALUES,
        queries: DEFAULT_QUERIES,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree, the vertex values, and the path queries",
        "build an Euler tour where each vertex appears on entry and on exit",
        "compute depth and the LCA of every query",
        "order each query by entry time: let u be the earlier endpoint",
        "if u is an ancestor of v: interval = [entry(u), entry(v)]",
        "else: interval = [exit(u), entry(v)] plus lca(u, v)",
        "sort queries by left block, alternating the right endpoint",
        "slide the window to each query interval",
        "toggle every vertex that enters or leaves: add its value on entry, remove it on exit",
        "answer the query with the window total, adding the extra LCA when present",
        "done: every path answer is printed",
    ],
    education: {
        intuition:
            "Answering each path query separately costs O(path length), and many queries on one tree repeat almost the same work. Mo's algorithm reorders the queries so consecutive ones ask for similar paths, then maintains one window and updates it incrementally. The trick that makes it work on trees is the Euler tour: because every vertex is written twice, toggling a whole interval cancels the off-path vertices and leaves exactly the path, with the LCA patched in when the interval is the second case.",
        invariants: [
            "After the window reaches [left, right], the active set is exactly the path's vertices except possibly the LCA.",
            "A vertex appears once in an effective interval exactly when it lies on the path; off-path vertices appear twice and cancel.",
            "Answers are recorded per query index, independent of the sorted order.",
        ],
        correctness:
            "For an ancestor case, the interval [entry(u), entry(v)] contains u once, v once, path vertices once, and off-path vertices either zero or twice, so toggling yields the path. For the non-ancestor case, [exit(u), entry(v)] leaves exactly the path minus lca(u,v), which is added explicitly. The window update is order-independent because toggling is its own inverse and commutes, so the final active set depends only on the interval, not on the route taken to it. Sorting only changes the cost, not the answers.",
        complexityRationale:
            "With block size about sqrt(n), the left endpoint moves O(b) within a block and the right endpoint sweeps O(n) per block, so the total movement over q queries is O((n + q) sqrt n), each move O(1). The Euler tour, query list, and active set each use O(n + q) space.",
        uses: [
            "Offline path aggregate queries on trees",
            "Counting distinct colors on tree paths",
            "The canonical example of sqrt-decomposition on a tree",
        ],
        references: [
            "Mo, Xu, and Wu, A simple and fast algorithm for range queries, 2009 (popularized as Mo's algorithm)",
            "Bender and Farach-Colton, The LCA problem revisited, LATIN 2000",
            "Halim, Halim, and Effendy, Competitive Programming 3, on offline tree queries",
        ],
        workedExample:
            "On the path A-B-C with values 1, 2, 3, query (A, C): A is an ancestor of C, so the interval is [entry(A), entry(C)] = [0, 2] on the tour A B C ... The window toggles A, B, C on and the total is 6. Querying (B, C) instead uses [exit(B), entry(C)] plus lca = A: toggling B on its exit and C on its entry leaves {B, C}, and adding A gives 2 + 3 + 1 = 6.",
    },
};

export default module;
