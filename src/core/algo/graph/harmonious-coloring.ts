/**
 * harmonious-coloring.ts - Harmonious Coloring by Exact Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A harmonious coloring is a proper coloring in which every pair of colors
 * appears on at most one edge. Equivalently, the edges must receive distinct
 * unordered color pairs. The harmonious chromatic number h(G) is the fewest
 * colors that allow such a coloring. The search tries k = 1, 2, ... and colors
 * vertices one at a time, rejecting a color when it equals a neighbor's color
 * or when its pair with a colored neighbor has already been used.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^n) worst case for each tried k, exponential overall
 *   Space: O(n + m) for the colors and the used-pair set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited); the conflict is RED (error).
 *   - A complete valid coloring turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The number of edges is at most C(k, 2) for a k-coloring to exist.
 *   - Complete graphs need exactly n colors.
 *   - Every proper coloring of a tree is harmonious only if pairs do not
 *     repeat, so trees often need more colors than their chromatic number.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

interface HarmoniousInput {
    graph?: Adjacency;
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A"],
    C: ["D"],
    D: ["C"],
    E: ["F"],
    F: ["E"],
};

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

const MAX_VERTICES = 8;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HarmoniousInput | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const allLabels = Object.keys(adjacency);
    const labels = allLabels.slice(0, MAX_VERTICES);
    const n = labels.length;
    const nodes = makeGraphNodes(labels);
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map((label) =>
        (adjacency[label] ?? [])
            .map((other) => index.get(other))
            .filter((v): v is number => v !== undefined),
    );
    const edges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (let u = 0; u < n; u += 1) {
        for (const v of neighbors[u] ?? []) {
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({
                id: `edge-${key}`,
                sourceId: `node-${labels[u]}`,
                targetId: `node-${labels[v]}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const colors = new Array<number>(n).fill(-1);
    const usedPairs = new Set<string>();
    let best = n + 1;
    let trial = 0;
    let current = -1;
    let conflict = -1;
    let solved = false;
    let step = 0;

    const pairKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

    const stateOf = (i: number): EntityState => {
        if (solved) return "sorted";
        if (i === conflict) return "error";
        if (i === current) return "comparing";
        if (colors[i] >= 0) return "visited";
        return "unvisited";
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => ({
            ...node,
            label: colors[i] >= 0 ? `${node.label}:c${colors[i]}` : node.label,
            state: stateOf(i),
            metadata: { ...node.metadata, color: colors[i] },
        }));
        const frameEdges = edges.map((edge) => {
            const [a, b] = edge.id.replace("edge-", "").split("-").map(Number) as [number, number];
            const pair = pairKey(a, b);
            return {
                ...edge,
                label: colors[a] >= 0 && colors[b] >= 0 ? pairKey(colors[a], colors[b]) : "",
                state: usedPairs.has(pair) ? "path" : "idle",
            } as VisualEdge;
        });
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        colors: colors.map((color) => (color < 0 ? "." : String(color))).join(""),
        usedPairs: usedPairs.size,
        best,
        trial,
        ...extra,
    });

    yield emit(
        `Read ${n} vertices and ${edges.length} edges; start with one color.${allLabels.length > MAX_VERTICES ? ` (capped to the first ${MAX_VERTICES} of ${allLabels.length})` : ""}`,
        0,
        meta(),
    );
    if (n === 0) {
        best = 0;
        yield emit("The harmonious chromatic number is 0.", 6, meta({ best, solved: true }));
        return;
    }
    if (allLabels.length > MAX_VERTICES) {
        yield emit(
            `Input has ${allLabels.length} vertices; the exact search is capped at ${MAX_VERTICES}, so the harmonious chromatic number is undecided.`,
            6,
            meta({ best: "undecided", capped: true, solved: false }),
        );
        return;
    }

    const backtrack = function* (v: number, k: number): Generator<VisualFrame, boolean, unknown> {
        if (v === n) {
            solved = true;
            best = k;
            yield emit(
                `All vertices are colored with k = ${k}; this coloring is harmonious.`,
                5,
                meta(),
            );
            return true;
        }
        current = v;
        for (let c = 0; c < k; c += 1) {
            colors[v] = c;
            yield emit(
                `Try ${labels[v]} with color c${c}.`,
                2,
                meta({ vertex: labels[v], color: c, k }),
            );
            let ok = true;
            let reason = 0;
            const added: string[] = [];
            for (const u of neighbors[v] ?? []) {
                if (colors[u] < 0) continue;
                if (colors[u] === c) {
                    ok = false;
                    reason = 3;
                    conflict = u;
                    break;
                }
                const pair = pairKey(c, colors[u]);
                if (usedPairs.has(pair)) {
                    ok = false;
                    reason = 4;
                    conflict = u;
                    break;
                }
                usedPairs.add(pair);
                added.push(pair);
            }
            if (!ok) {
                yield emit(
                    reason === 3
                        ? `Reject c${c}: neighbor ${labels[conflict]} already has it.`
                        : `Reject c${c}: pair ${pairKey(c, colors[conflict])} is already on an edge.`,
                    reason,
                    meta({ vertex: labels[v], color: c, k }),
                );
            } else if (yield* backtrack(v + 1, k)) {
                return true;
            }
            for (const pair of added) usedPairs.delete(pair);
            colors[v] = -1;
            conflict = -1;
        }
        current = -1;
        return false;
    };

    for (let k = 1; k <= Math.max(n, 1); k += 1) {
        trial = k;
        yield emit(`Try k = ${k} colors.`, 1, meta({ k }));
        if (yield* backtrack(0, k)) break;
    }
    current = -1;
    yield emit(`The harmonious chromatic number is ${best}.`, 6, meta({ best, solved }));
}

const module: AlgorithmModule = {
    id: "harmonious-coloring",
    name: "Harmonious Coloring",
    category: "graph",
    complexity: { time: "O(k^n) worst case", space: "O(n + m)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and list its edges",
        "try the next number of colors k",
        "color the next vertex with a candidate color",
        "reject the color if a neighbor already has it",
        "reject the color if its pair is already on an edge",
        "accept the coloring when every vertex is colored",
        "return the smallest k that worked",
    ],
    education: {
        intuition:
            "A proper coloring only forbids equal colors on an edge. Harmonious coloring is stricter: each unordered pair of colors may label at most one edge, so adding a color also spends pair budget. Since a k-coloring has only C(k, 2) pairs, sparse graphs with many edges force extra colors.",
        invariants: [
            "Every colored edge has a distinct unordered color pair.",
            "Adjacent vertices never share a color.",
            "usedPairs contains exactly the pairs of edges whose endpoints are colored.",
        ],
        correctness:
            "The backtracking assigns colors in order and accepts only complete assignments that satisfy both constraints, so every accepted coloring is harmonious and h(G) is at least the first accepted k. Conversely, an optimal coloring appears in the search for k = h(G) and is accepted, so the first accepted k equals h(G). The pair set is restored on backtrack, so no rejected branch leaks state into a sibling.",
        complexityRationale:
            "For a fixed k there are at most k^n color assignments, and each assignment scans at most the degree of one vertex, giving O(k^n * n) worst-case work per k and an exponential total. The color array and the set of used pairs hold O(n + m) entries.",
        uses: [
            "Assigning frequencies or channels so that every pair of resources is reused sparingly",
            "Designing experimental layouts where interactions must be distinguishable",
            "Teaching the gap between proper coloring and edge-pair constraints",
        ],
        references: [
            "Hopcroft and Krishnamoorthy, On the harmonious coloring of graphs, SIAM Journal on Algebraic and Discrete Methods 1983",
            "Mitchem, On the harmonious chromatic number of a graph, Discrete Mathematics 1987",
            "Kubale, Graph Colorings, Chapter 9",
        ],
        workedExample:
            "Three disjoint edges have chromatic number 2, but two colors offer only the pair 0-1, so the second edge would repeat it. With three colors the edges take 0-1, 0-2, and 1-2, one pair each, so the harmonious chromatic number is 3.",
    },
};

export default module;
