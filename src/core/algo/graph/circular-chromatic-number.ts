/**
 * circular-chromatic-number.ts - Circular Chromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A (k, d)-coloring assigns colors from 0..k-1 so that adjacent vertices differ
 * by at least d around the circle of k colors, that is
 * d <= |c(u) - c(v)| <= k - d. The circular chromatic number is the infimum of
 * k/d over all valid pairs. It lies between the chromatic number minus one and
 * the chromatic number, refining ordinary coloring: for example a 5-cycle has
 * chromatic number 3 but circular chromatic number 5/2.
 *
 * For a graph on n vertices the optimum is attained with a denominator d <= n,
 * so an exhaustive search over d = 1..n and k = d..n*d is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case, bounded here by n^2 * k^n backtracking
 *   Space: O(V + E) for the graph plus O(V) for the coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited).
 *   - Edges that meet the circular constraint exactly are GREEN (path).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    edges?: Array<[string, string]>;
}

const MAX_VERTICES = 10;

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

function circularDistance(a: number, b: number, k: number): number {
    const raw = Math.abs(a - b) % k;
    return Math.min(raw, k - raw);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges =
        Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : DEFAULT_EDGES;
    const edgesIn = rawEdges.filter(
        (pair) =>
            Array.isArray(pair) &&
            typeof pair[0] === "string" &&
            typeof pair[1] === "string" &&
            pair[0] !== pair[1],
    );
    const labels = [...new Set(edgesIn.flatMap(([a, b]) => [a, b]))].sort();
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [];
    for (const [a, b] of edgesIn) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    for (const label of labels) adjacency[label] = [...new Set(adjacency[label] ?? [])].sort();

    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    for (const edge of edges) edge.directed = false;

    const order = [...labels].sort(
        (a, b) => (adjacency[b]?.length ?? 0) - (adjacency[a]?.length ?? 0) || a.localeCompare(b),
    );
    const index = new Map(order.map((label, i) => [label, i]));

    let step = 0;
    let bestK = n;
    let bestD = 1;
    let bestValue = n;
    let bestColoring: Record<string, number> = Object.fromEntries(
        labels.map((label, i) => [label, i]),
    );
    let active: string | null = null;
    let working: Record<string, number> = {};

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue = {},
        coloring: Record<string, number> = working,
        pair: { k: number; d: number } = { k: bestK, d: bestD },
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const color = coloring[node.label];
            let state: EntityState = color === undefined ? "unvisited" : "visited";
            if (node.label === active) state = "comparing";
            return {
                ...node,
                label: color === undefined ? node.label : `${node.label}=${color}`,
                state,
                metadata: { ...node.metadata, color: color ?? -1 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => {
                const a = coloring[edge.sourceId.replace("node-", "")];
                const b = coloring[edge.targetId.replace("node-", "")];
                const tight =
                    a !== undefined && b !== undefined && circularDistance(a, b, pair.k) === pair.d;
                return { ...edge, state: tight ? "path" : "idle" };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                bestRatio: `${bestK}/${bestD}`,
                bestValue,
                bestK,
                bestD,
                bestColoring: { ...bestColoring },
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    if (n > MAX_VERTICES) {
        yield snapshot(
            `Input has ${n} vertices; the exact circular-coloring search is capped at ${MAX_VERTICES}, so the circular chromatic number is undecided.`,
            0,
            { capped: true, bestRatio: "undecided", bestValue: "undecided" },
        );
        return;
    }

    yield snapshot(
        `Read ${n} vertices and ${edgesIn.length} edges; order vertices by decreasing degree.`,
        0,
        {
            order,
        },
    );
    yield snapshot(
        `The trivial proper coloring uses ${n} colors, so the best ratio starts at ${n}/1.`,
        1,
        {
            bestRatio: `${bestK}/${bestD}`,
        },
    );

    for (let d = 1; d <= Math.max(1, n); d += 1) {
        yield snapshot(`Try denominator d = ${d}.`, 2, { d, bestRatio: `${bestK}/${bestD}` });
        const maxK = d === 1 ? n : n * d;
        for (let k = Math.max(d, 1); k <= maxK; k += 1) {
            const ratio = k / d;
            if (d > 1 && ratio >= bestValue - 1e-12) break;
            if (2 * d > k) continue;
            yield snapshot(`Try numerator k = ${k} (ratio ${k}/${d}).`, 3, { k, d, ratio });

            const color: Record<string, number> = {};
            const attempt = (position: number): boolean => {
                if (position === order.length) return true;
                const vertex = order[position] as string;
                const end = position === 0 ? 0 : k - 1;
                for (let candidate = 0; candidate <= end; candidate += 1) {
                    let ok = true;
                    for (const neighbor of adjacency[vertex] ?? []) {
                        const other = color[neighbor];
                        if (other !== undefined && circularDistance(candidate, other, k) < d) {
                            ok = false;
                            break;
                        }
                    }
                    if (!ok) continue;
                    color[vertex] = candidate;
                    active = vertex;
                    working = { ...color };
                    if (attempt(position + 1)) return true;
                    delete color[vertex];
                }
                return false;
            };

            const found = n === 0 ? true : attempt(0);
            yield snapshot(
                found
                    ? `A (${k},${d})-coloring exists.`
                    : `No (${k},${d})-coloring exists; backtrack.`,
                4,
                { k, d, found },
                found ? { ...color } : working,
                { k, d },
            );
            if (found) {
                working = { ...color };
                yield snapshot(
                    `Check every edge: all circular color distances are at least ${d}.`,
                    5,
                    { k, d },
                    working,
                    { k, d },
                );
                if (ratio < bestValue - 1e-12) {
                    bestValue = ratio;
                    bestK = k;
                    bestD = d;
                    bestColoring = { ...working };
                }
                yield snapshot(
                    `Keep the (${k},${d})-coloring; the best ratio is now ${bestK}/${bestD} = ${bestValue}.`,
                    6,
                    { k, d, bestRatio: `${bestK}/${bestD}` },
                    working,
                );
                break;
            }
        }
    }

    active = null;
    working = { ...bestColoring };
    yield snapshot(`Done: the circular chromatic number is ${bestK}/${bestD} = ${bestValue}.`, 7, {
        bestRatio: `${bestK}/${bestD}`,
        bestValue,
        bestK,
        bestD,
        bestColoring: { ...bestColoring },
    });
}

const module: AlgorithmModule = {
    id: "circular-chromatic-number",
    name: "Circular Chromatic Number",
    category: "graph",
    complexity: { time: "exponential, exact over d <= n", space: "O(V + E)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and fix an order on its vertices",
        "set the best ratio to the trivial proper coloring with n colors",
        "for each denominator d from 1 to n",
        "try numerators k from d while k/d is below the best ratio",
        "test (k,d)-colorability by backtracking over colors 0..k-1",
        "accept a color only when its circular distance to every colored neighbor is at least d",
        "if a coloring succeeds, keep it and lower the best ratio",
        "done: report the circular chromatic number",
    ],
    education: {
        intuition:
            "Ordinary coloring forbids equal colors on an edge. Circular coloring instead places colors on a circle and forbids neighbors from being too close. A 5-cycle cannot be 2-colored, but it can be colored with the five points of a pentagon using only every second point, which realizes the ratio 5/2. Searching over the denominator d lets the same graph be tested at finer and finer resolutions.",
        invariants: [
            "Every stored coloring assigns colors in 0..k-1 with pairwise circular distance at least d on each edge.",
            "The best ratio never increases during the search.",
            "The first vertex is fixed to color 0, which loses nothing because rotating all colors preserves distances.",
        ],
        correctness:
            "The optimum of a graph on n vertices is attained for some denominator d <= n, and its ratio is at most the chromatic number n, so the enumerated box contains an optimal pair. For each pair the backtracking explores every color assignment up to a global rotation, accepting exactly those assignments that satisfy all edge constraints. Keeping the smallest successful k/d over the box therefore returns the circular chromatic number exactly.",
        complexityRationale:
            "There are O(n^2) pairs (k,d), and each backtracking attempt may explore up to k^V assignments in the worst case. Constraint checks prune heavily on real graphs, and fixing the first color removes a factor of k. The graph and the current coloring need O(V + E) space, and the search stack adds O(V).",
        uses: [
            "Quantifying how far a graph is from being perfectly colorable",
            "Frequency assignment where adjacent channels must be separated around a band",
            "Theory of graph homomorphisms into circular cliques",
        ],
        references: [
            "Vince, Star chromatic number, Journal of Graph Theory 1988",
            "Zhu, Circular chromatic number: a survey, Discrete Mathematics 2001",
        ],
        workedExample:
            "For a 5-cycle with n = 5, d = 1 finds the ordinary 3-coloring, giving 3. With d = 2 no 4-coloring works, but k = 5 does: label the cycle 0, 2, 4, 1, 3. Consecutive labels differ by 2 modulo 5, so every edge has circular distance exactly 2, and 5/2 = 2.5 beats 3. No smaller ratio exists, so the circular chromatic number is 5/2.",
    },
};

export default module;
