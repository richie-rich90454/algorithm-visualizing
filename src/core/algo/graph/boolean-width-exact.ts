/**
 * boolean-width-exact.ts – Boolean-Width
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Boolean-width measures how many different "views" a prefix of a vertex
 * ordering exposes to the rest of the graph. Fix an ordering and a prefix A.
 * Each vertex outside A sees the set N(v) ∩ A. If those sets take d distinct
 * values, the boolean dimension of A is log2(d). The boolean-width of the graph
 * is the minimum over all orderings of the maximum dimension over prefixes.
 * This module enumerates every ordering on a small graph and reports the best.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V! V (V + E)) – all orderings, all prefixes, all outside vertices
 *   Space: O(V + E) for the adjacency and the permutation buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already in the prefix A are ORANGE (comparing).
 *   - Vertices still outside A are GRAY (unvisited).
 *   - The final frame shows the best ordering with its prefix colored BLUE.
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

const MAX_VERTICES = 7;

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
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const orderings: number[][] = [];
    const used = new Array<boolean>(n).fill(false);
    const current: number[] = [];
    const permute = (): void => {
        if (current.length === n) {
            orderings.push([...current]);
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used[v]) continue;
            used[v] = true;
            current.push(v);
            permute();
            current.pop();
            used[v] = false;
        }
    };
    if (n <= MAX_VERTICES) permute();

    const prefixNames = (prefix: number[]): string => prefix.map((v) => labels[v]).join(",");

    let step = 0;
    const snap = (
        description: string,
        line: number,
        prefix: number[],
        best: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const inPrefix = new Set(prefix);
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            if (!node) continue;
            node.state = inPrefix.has(v) ? "comparing" : "unvisited";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    let bestWidth = n;
    let bestOrder: number[] = orderings[0] ?? [];
    // shortcut: all V! orderings are enumerated, so the search is factorial.
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact permutation search is capped at ${MAX_VERTICES}, so the boolean-width is undecided.`,
            0,
            [],
            0,
            { best: "undecided", capped: true },
        );
        return;
    }
    yield snap(
        `Boolean-width of ${n} vertex(s): minimize over orderings the largest prefix dimension.`,
        0,
        [],
        bestWidth,
        { best: bestWidth, orderings: orderings.length },
    );

    for (let o = 0; o < orderings.length; o += 1) {
        const order = orderings[o] as number[];
        yield snap(
            `Ordering ${o + 1}/${orderings.length}: ${order.map((v) => labels[v]).join(" -> ")}.`,
            1,
            [],
            bestWidth,
            { ordering: o, best: bestWidth },
        );
        let orderingMax = 0;
        for (let k = 0; k <= n; k += 1) {
            const prefix = order.slice(0, k);
            const inPrefix = new Set(prefix);
            const views = new Set<number>();
            for (let v = 0; v < n; v += 1) {
                if (inPrefix.has(v)) continue;
                let mask = 0;
                for (const w of adjacency[v] ?? []) {
                    if (inPrefix.has(w)) mask |= 1 << w;
                }
                views.add(mask);
            }
            const distinct = views.size;
            const dimension = distinct === 0 ? 0 : Math.log2(distinct);
            orderingMax = Math.max(orderingMax, dimension);
            yield snap(
                `Prefix A = {${prefixNames(prefix)}}: ${distinct} distinct neighborhood(s), dimension ${dimension.toFixed(3)}.`,
                2,
                prefix,
                bestWidth,
                { ordering: o, prefix: k, distinct, dimension, orderingMax, best: bestWidth },
            );
        }
        yield snap(`Ordering max dimension ${orderingMax.toFixed(3)}.`, 3, order, bestWidth, {
            ordering: o,
            orderingMax,
            best: bestWidth,
        });
        if (orderingMax < bestWidth) {
            bestWidth = orderingMax;
            bestOrder = order;
            yield snap(`New best boolean-width ${bestWidth.toFixed(3)}.`, 4, order, bestWidth, {
                ordering: o,
                orderingMax,
                best: bestWidth,
            });
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: boolean-width ${bestWidth.toFixed(3)} with ordering ${bestOrder.map((v) => labels[v]).join(" -> ")}.`,
        5,
        bestOrder,
        bestWidth,
        { best: bestWidth, bestOrder: bestOrder.map((v) => labels[v]).join(",") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Boolean-width asks how much information a cut exposes. Walk through the vertices in some order and keep a growing prefix A. Each vertex outside A is characterized only by which vertices of A it touches. If many outside vertices share the same pattern, the cut is simple; boolean-width finds the ordering whose cuts stay as simple as possible.",
        invariants: [
            "For a fixed prefix, the outside vertices are grouped by their neighborhood inside the prefix.",
            "The boolean dimension is the base-2 logarithm of the number of groups.",
            "The width of an ordering is the maximum dimension over its prefixes, and the boolean-width is the minimum of that maximum.",
        ],
        correctness:
            "The algorithm enumerates every ordering and every prefix. For each prefix it computes N(v) ∩ A exactly for every outside vertex, counts the distinct sets, and takes the logarithm. Taking the maximum over prefixes and then the minimum over orderings is precisely the definition of boolean-width, so the reported value is exact.",
        complexityRationale:
            "There are V! orderings, V + 1 prefixes each, and each prefix scans at most V vertices and their edges, giving O(V! V (V + E)). The adjacency lists and the permutation buffer use O(V + E) space.",
        uses: [
            "Parameterized algorithms that are fixed-parameter tractable in boolean-width",
            "Comparing information exposure of graph cuts",
            "Teaching how neighborhood diversity controls dynamic programming on graphs",
        ],
        references: [
            "Bui-Xuan, Telle, and Vatshelle, Boolean-Width of Graphs, 2011",
            "Vatshelle, New Width Parameters of Graphs, 2012",
        ],
        workedExample:
            "On a 5-cycle ordered A, B, C, D, E: the prefix {A, B} gives outside vertex C the view {B}, D the view {}, and E the view {A}, so there are three distinct views and dimension log2(3) ≈ 1.585. The best ordering over all prefixes is what the algorithm reports.",
    },
    id: "boolean-width-exact",
    name: "Boolean-Width (Exact)",
    category: "graph",
    complexity: { time: "O(V! V (V + E))", space: "O(V + E)" },
    defaultInput: { edges: FALLBACK },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set boolean-width to n",
        "enumerate every ordering of the vertices",
        "for each prefix A, collect N(v) ∩ A for v outside A",
        "boolean dimension = log2(number of distinct neighborhoods)",
        "keep the max over prefixes and the min over orderings",
        "done: report the boolean-width and the best ordering",
    ],
};

export default module;
