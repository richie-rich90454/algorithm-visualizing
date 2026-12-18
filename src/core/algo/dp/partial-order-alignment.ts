/**
 * partial-order-alignment.ts - Aligning a Sequence to a DAG.
 *
 * A partial order alignment graph stores an existing multiple alignment: each
 * node is one column with a base, and every source-to-sink path is a sequence
 * already in the alignment. Aligning a new query means filling dp[node][j],
 * the best score for a path ending at node with the first j query characters
 * consumed. A cell can match, delete a graph base, or insert a query base.
 *
 * Time O(V * m * indegree), space O(V * m).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Dag {
    nodes?: string[];
    bases?: string[];
    edges?: Array<[string, string]>;
}

interface Task {
    dag?: Dag;
    query?: string;
    match?: number;
    mismatch?: number;
    gap?: number;
}

interface Graph {
    order: string[];
    base: Map<string, string>;
    predecessors: Map<string, string[]>;
    successors: Map<string, string[]>;
}

function topological(nodes: string[], edges: Array<[string, string]>): string[] | null {
    const indegree = new Map<string, number>();
    const successors = new Map<string, string[]>();
    for (const node of nodes) {
        indegree.set(node, 0);
        successors.set(node, []);
    }
    for (const [from, to] of edges) {
        if (!indegree.has(from) || !indegree.has(to)) continue;
        (successors.get(from) as string[]).push(to);
        indegree.set(to, (indegree.get(to) ?? 0) + 1);
    }
    const queue = nodes.filter((node) => (indegree.get(node) ?? 0) === 0);
    const order: string[] = [];
    while (queue.length > 0) {
        const node = queue.shift() as string;
        order.push(node);
        for (const next of successors.get(node) ?? []) {
            const left = (indegree.get(next) ?? 0) - 1;
            indegree.set(next, left);
            if (left === 0) queue.push(next);
        }
    }
    return order.length === nodes.length ? order : null;
}

function buildGraph(dag: Dag): Graph {
    const nodes = (dag.nodes ?? ["s", "A1", "C1", "A2", "T1", "e"]).slice(0, 20);
    const bases = dag.bases ?? ["", "A", "C", "A", "T", ""];
    const edges = (
        dag.edges ?? [
            ["s", "A1"],
            ["s", "C1"],
            ["A1", "A2"],
            ["C1", "A2"],
            ["A2", "T1"],
            ["T1", "e"],
        ]
    )
        .filter((e): e is [string, string] => Array.isArray(e) && e.length >= 2)
        .slice(0, 60);
    const order = topological(nodes, edges) ?? nodes;
    const base = new Map<string, string>();
    nodes.forEach((node, i) => base.set(node, (bases[i] ?? "").slice(0, 1).toUpperCase()));
    const predecessors = new Map<string, string[]>(nodes.map((node) => [node, []]));
    const successors = new Map<string, string[]>(nodes.map((node) => [node, []]));
    const rank = new Map(order.map((node, i) => [node, i]));
    for (const [from, to] of edges) {
        if (!predecessors.has(from) || !predecessors.has(to)) continue;
        if ((rank.get(from) ?? 0) >= (rank.get(to) ?? 0)) continue;
        (predecessors.get(to) as string[]).push(from);
        (successors.get(from) as string[]).push(to);
    }
    return { order, base, predecessors, successors };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const graph = buildGraph(task.dag ?? {});
    const query = String(task.query ?? "ACG")
        .toUpperCase()
        .slice(0, 20);
    const match = Number.isFinite(task.match) ? Number(task.match) : 2;
    const mismatch = Number.isFinite(task.mismatch) ? Number(task.mismatch) : -1;
    const gap = Number.isFinite(task.gap) ? Number(task.gap) : -2;

    const order = graph.order;
    const rows = order.length;
    const cols = query.length + 1;
    if (rows === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Empty DAG: nothing to align.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { query, rows, cols },
        };
        return;
    }
    const source = order[0] as string;
    const sink = order[order.length - 1] as string;
    const dp: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(-Infinity),
    );
    const known: boolean[][] = Array.from({ length: rows }, () =>
        new Array<boolean>(cols).fill(false),
    );
    const rowOf = new Map(order.map((node, i) => [node, i]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const value = dp[row]?.[col] ?? -Infinity;
                const isKnown = known[row]?.[col] ?? false;
                const isActive = active !== null && active[0] === row && active[1] === col;
                const state: EntityState = isActive ? "comparing" : isKnown ? "sorted" : "idle";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: isKnown && Number.isFinite(value) ? value.toFixed(0) : "-",
                    value: isKnown && Number.isFinite(value) ? value : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        node: order[row] ?? "",
                        base: graph.base.get(order[row] ?? "") ?? "",
                        known: isKnown,
                    },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                query,
                match,
                mismatch,
                gap,
                rows,
                cols,
                nodes: [...order],
                bases: order.map((node) => graph.base.get(node) ?? ""),
                finalScore: Number.isFinite(dp[rowOf.get(sink) ?? rows - 1]?.[query.length] ?? NaN)
                    ? (dp[rowOf.get(sink) ?? rows - 1]?.[query.length] ?? 0)
                    : 0,
                ...extra,
            },
        };
    };

    yield snap(
        `Topological order: ${order.join(" -> ")}; align query "${query}" to this DAG.`,
        0,
        null,
    );
    step += 1;

    const sourceRow = rowOf.get(source) ?? 0;
    (dp[sourceRow] as number[])[0] = 0;
    (known[sourceRow] as boolean[])[0] = true;
    yield snap(`Source ${source}: zero query characters cost zero.`, 1, [sourceRow, 0]);
    step += 1;

    for (let j = 1; j <= query.length; j += 1) {
        (dp[sourceRow] as number[])[j] = ((dp[sourceRow]?.[j - 1] ?? 0) as number) + gap;
        (known[sourceRow] as boolean[])[j] = true;
        yield snap(
            `Source row, ${j} query character(s): ${((dp[sourceRow]?.[j - 1] ?? 0) as number).toFixed(0)} + (${gap}) = ${(dp[sourceRow]?.[j] ?? 0).toFixed(0)}.`,
            2,
            [sourceRow, j],
        );
        step += 1;
    }

    for (let row = 1; row < rows; row += 1) {
        const node = order[row] as string;
        const base = graph.base.get(node) ?? "";
        const isSink = row === rows - 1;
        yield snap(`Process node ${node} (base "${base}").`, 3, [row, 0]);
        step += 1;
        for (let j = 0; j <= query.length; j += 1) {
            yield snap(`Node ${node}, query prefix of length ${j}.`, 4, [row, j]);
            step += 1;
            let best = -Infinity;
            if (isSink) {
                for (const predecessor of graph.predecessors.get(node) ?? []) {
                    best = Math.max(best, dp[rowOf.get(predecessor) ?? 0]?.[j] ?? -Infinity);
                }
            } else {
                for (const predecessor of graph.predecessors.get(node) ?? []) {
                    const predRow = rowOf.get(predecessor) ?? 0;
                    if (j > 0 && base.length > 0) {
                        const letter = query[j - 1] ?? "";
                        const substitution = base === letter ? match : mismatch;
                        const candidate = (dp[predRow]?.[j - 1] ?? -Infinity) + substitution;
                        if (candidate > best) best = candidate;
                    }
                    if (base.length > 0) {
                        best = Math.max(best, (dp[predRow]?.[j] ?? -Infinity) + gap);
                    } else {
                        best = Math.max(best, dp[predRow]?.[j] ?? -Infinity);
                    }
                }
                if (j > 0) best = Math.max(best, (dp[row]?.[j - 1] ?? -Infinity) + gap);
            }
            (dp[row] as number[])[j] = best;
            (known[row] as boolean[])[j] = Number.isFinite(best);
            yield snap(
                `Best for ${node} with ${j} query character(s): ${Number.isFinite(best) ? best.toFixed(0) : "unreachable"} (match/mismatch and gap options).`,
                5,
                [row, j],
            );
            step += 1;
            yield snap(
                `Gap options at ${node}, prefix ${j}: delete a graph base or insert a query base.`,
                6,
                [row, j],
            );
            step += 1;
            yield snap(
                `Store dp[${node}][${j}] = ${Number.isFinite(best) ? best.toFixed(0) : "-"}.`,
                7,
                [row, j],
            );
            step += 1;
        }
    }

    const finalScore = dp[rowOf.get(sink) ?? rows - 1]?.[query.length] ?? 0;
    yield snap(
        `Done: the best alignment of "${query}" to the DAG scores ${finalScore.toFixed(0)}.`,
        8,
        [rowOf.get(sink) ?? rows - 1, query.length],
        { finalScore },
    );
}

const module: AlgorithmModule = {
    id: "partial-order-alignment",
    name: "Partial Order Alignment",
    category: "dynamic-programming",
    complexity: { time: "O(V * m * indegree)", space: "O(V * m)" },
    defaultInput: {
        dag: {
            nodes: ["s", "A1", "C1", "A2", "T1", "e"],
            bases: ["", "A", "C", "A", "T", ""],
            edges: [
                ["s", "A1"],
                ["s", "C1"],
                ["A1", "A2"],
                ["C1", "A2"],
                ["A2", "T1"],
                ["T1", "e"],
            ],
        },
        query: "ACG",
        match: 2,
        mismatch: -1,
        gap: -2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "order the DAG nodes topologically and collect their predecessors",
        "initialize the source cell: zero query characters cost zero",
        "fill the source row with one gap penalty per query character",
        "for each remaining node in topological order",
        "for each query prefix length",
        "score a match or mismatch from every predecessor",
        "also allow a gap in the graph or a gap in the query",
        "keep the best score for this node and prefix",
        "done: the sink cell at the full query length is the best alignment",
    ],
    education: {
        intuition:
            "An ordinary alignment table has one row per position of a single text. A partial order alignment graph generalizes that: a row is a node that several aligned sequences may share, and a predecessor edge says which columns may come next. Filling dp[node][j] therefore aligns the query against every path through the graph at once, and branches merge whenever two sequences agree on a column.",
        invariants: [
            "Every filled cell is reachable from the source by a path plus a sequence of insertions.",
            "dp[node][j] is the maximum score over all alignments of the query prefix of length j to paths ending at node.",
            "Nodes are processed after all their predecessors, so no cell is used before it is final.",
        ],
        correctness:
            "Consider an optimal alignment ending at node with j query characters consumed. Its last column either pairs the node base with the j-th query character, deletes the node base, or inserts the query character. Each case is exactly one of the transitions tried, and the prefix before it is itself optimal by the induction hypothesis. Conversely every transition extends a valid alignment. Taking the maximum over predecessors and gap moves therefore computes the true optimum for every cell, and the sink cell with all query characters consumed is the best global alignment.",
        complexityRationale:
            "There are V times (m+1) cells. A cell examines each incoming edge once and does constant work per edge, so the time is O(V m indegree) and the table takes O(V m) space. The default DAG has constant indegree, giving O(V m).",
        uses: [
            "Progressive multiple sequence alignment in genome assembly",
            "Consensus generation from a read alignment graph",
            "Comparing a sequence to a splicing graph or a variation graph",
        ],
        references: [
            "Lee, Grasso, and Sharlow, Multiple Sequence Alignment Using Partial Order Graphs, Bioinformatics, 2002",
            "Lee, Generating Consensus Sequences from Partial Order Multiple Sequence Alignment Graphs, Bioinformatics, 2003",
            "Needleman and Wunsch, A General Method Applicable to the Search for Similarities in the Amino Acid Sequence of Two Proteins, 1970",
        ],
        workedExample:
            "The default graph has paths AAT and CAT. Aligning ACG with match 2, mismatch -1, and gap -2, the best route starts with A, then takes C from the other branch, and closes with a gap plus G. The shared node A2 lets the alignment switch branches, which a single pairwise alignment could not do.",
    },
};

export default module;
