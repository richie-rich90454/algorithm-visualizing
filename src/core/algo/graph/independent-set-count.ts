/**
 * independent-set-count.ts - Counting Independent Sets
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An independent set is a vertex subset with no edge inside it. Counting them
 * exactly uses the branching rule f(S) = f(S - v) + f(S - N[v]) for a chosen
 * vertex v: either v is excluded, or v is included and every neighbor must go.
 * An isolated vertex doubles the count, and memoizing each remaining vertex
 * subset avoids recomputing shared branches. The empty set is counted once, so
 * f(empty) = 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) in the worst case with memoization
 *   Space: O(2^V) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Available vertices are ORANGE; the branching vertex is PINK.
 *   - In the include branch its neighbors turn RED (forced out).
 *   - The final frame reports the total count.
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const MAX_VERTICES = 18;

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["B", "E"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }
    const neighborMask = adjacency.map((neighbors) =>
        neighbors.reduce((mask, w) => mask | (1 << w), 0),
    );
    const popcount = (mask: number): number => {
        let total = 0;
        for (let value = mask; value > 0; value &= value - 1) total += 1;
        return total;
    };

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    let emitted = 0;
    const frameCap = 160;
    const snap = (
        description: string,
        line: number,
        mask: number,
        chosen: number,
        meta: Record<string, MetaValue>,
        done = false,
    ): VisualFrame | null => {
        if (emitted >= frameCap) return null;
        emitted += 1;
        for (const node of nodes) {
            const vertex = index.get(node.id.replace("node-", "")) ?? -1;
            const available = (mask & (1 << vertex)) !== 0;
            node.state = done
                ? "sorted"
                : !available
                  ? "unvisited"
                  : vertex === chosen
                    ? "highlight"
                    : "visited";
            if (
                !done &&
                chosen >= 0 &&
                ((neighborMask[chosen] ?? 0) & (1 << vertex)) !== 0 &&
                !available
            ) {
                node.state = "error";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge, state: done ? "sorted" : "idle" })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const memo = new Map<number, number>();
    const fullMask = (1 << n) - 1;

    function* count(mask: number): Generator<VisualFrame, number, unknown> {
        if (mask === 0) {
            const frame = snap("No vertices remain: the empty choice counts once.", 1, mask, -1, {
                mask,
                count: 1,
            });
            if (frame) yield frame;
            return 1;
        }
        const cached = memo.get(mask);
        if (cached !== undefined) {
            const frame = snap(`Memo hit for this vertex subset: reuse ${cached}.`, 5, mask, -1, {
                mask,
                count: cached,
                memo: true,
            });
            if (frame) yield frame;
            return cached;
        }
        let chosen = -1;
        let best = -1;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) === 0) continue;
            const degree = popcount((neighborMask[v] ?? 0) & mask);
            if (degree > best) {
                best = degree;
                chosen = v;
            }
        }
        const pickFrame = snap(
            `Pick ${labels[chosen] ?? ""} with ${best} available neighbor(s) inside the subset.`,
            2,
            mask,
            chosen,
            { mask, chosen: labels[chosen] ?? "", degree: best },
        );
        if (pickFrame) yield pickFrame;

        if (best === 0) {
            const rest = yield* count(mask & ~(1 << chosen));
            const result = 2 * rest;
            memo.set(mask, result);
            const frame = snap(
                `${labels[chosen] ?? ""} is isolated, so both choices are free: ${rest} doubles to ${result}.`,
                5,
                mask,
                chosen,
                { mask, count: result, doubled: true },
            );
            if (frame) yield frame;
            return result;
        }

        const withoutVertex = mask & ~(1 << chosen);
        const excludeFrame = snap(
            `Exclude ${labels[chosen] ?? ""}: keep the other vertices and count them.`,
            3,
            withoutVertex,
            -1,
            { mask: withoutVertex, branch: "exclude", vertex: labels[chosen] ?? "" },
        );
        if (excludeFrame) yield excludeFrame;
        const exclude = yield* count(withoutVertex);

        const withNeighbors = withoutVertex & ~(neighborMask[chosen] ?? 0);
        const includeFrame = snap(
            `Include ${labels[chosen] ?? ""}: remove it and all of its neighbors.`,
            4,
            withNeighbors,
            chosen,
            { mask: withNeighbors, branch: "include", vertex: labels[chosen] ?? "" },
        );
        if (includeFrame) yield includeFrame;
        const include = yield* count(withNeighbors);

        const result = exclude + include;
        memo.set(mask, result);
        const sumFrame = snap(
            `Sum the branches: ${exclude} + ${include} = ${result}; memoize it for this subset.`,
            5,
            mask,
            chosen,
            { mask, count: result, exclude, include },
        );
        if (sumFrame) yield sumFrame;
        return result;
    }

    const setup = snap(
        `Read ${pairs.length} edge(s) over ${n} vertex(s); every vertex starts available.`,
        0,
        fullMask,
        -1,
        { vertices: n, edges: pairs.length },
    );
    if (setup) yield setup;
    if (n > MAX_VERTICES) {
        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `Input has ${n} vertices; the exact count is capped at ${MAX_VERTICES}, so the total is undecided.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: { count: "undecided", capped: true, vertices: n, edges: pairs.length },
        };
        return;
    }
    const total = pairs.length === 0 ? 1 : yield* count(fullMask);

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: "sorted" as const })),
        edges: edges.map((edge) => ({ ...edge, state: "sorted" as const })),
        description: `Done: the graph has ${total} independent set(s), including the empty set.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { count: total, vertices: n, edges: pairs.length, memoSize: memo.size },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every vertex is either left out or taken, and taking one bans all of its neighbors. That single decision splits the problem into two smaller problems, so a branching search with memoization counts all independent sets without listing them. Isolated vertices are especially easy because they double the count.",
        invariants: [
            "The two branches are disjoint: one fixes v outside, the other fixes v inside.",
            "Every independent set of the current subset appears in exactly one branch.",
            "A memoized value depends only on the remaining vertex subset, not on the path that produced it.",
        ],
        correctness:
            "For any vertex v, an independent set either avoids v or contains v, and in the second case it cannot contain any neighbor of v. The two recursive calls therefore partition the independent sets of the current subset, so their sum is the exact count. The isolated-vertex rule is the special case where excluding v leaves a free choice, and the empty subset has exactly one independent set. Induction on the subset size proves every memoized value correct.",
        complexityRationale:
            "There are at most 2^V distinct vertex subsets, and each is solved once thanks to memoization; solving one scans V vertices and their adjacency, giving O(2^V (V + E)) worst-case time. The memo table stores one number per subset, which is O(2^V) space.",
        uses: [
            "Counting configurations on conflict graphs",
            "Evaluating the independence polynomial at one",
            "Benchmarking exact counters for a classic #P-complete problem",
        ],
        references: [
            "Fomin and Kratsch, Exact Exponential Algorithms, 2010",
            "Valiant, The Complexity of Enumeration and Reliability Problems, 1979",
        ],
        workedExample:
            "On a path A-B-C the call on A splits into excluding A (leaving B-C, which has three independent sets) and including A (leaving C, which has two). The total is five: the empty set, three singletons, and the pair A-C.",
    },
    id: "independent-set-count",
    name: "Counting Independent Sets",
    category: "graph",
    complexity: { time: "O(2^V (V + E))", space: "O(2^V)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["E", "F"],
            ["B", "E"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and start with every vertex available",
        "if no vertices remain the empty set counts once",
        "pick an available vertex v of highest degree",
        "branch on excluding v: count independent sets of the rest",
        "branch on including v: remove v and all its neighbors and count",
        "sum both branches and memoize the result for each vertex subset",
        "done: report the total number of independent sets",
    ],
};

export default module;
