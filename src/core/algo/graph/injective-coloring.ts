/**
 * injective-coloring.ts - Injective Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An injective coloring is a proper coloring with one extra rule: two
 * vertices at distance two must also receive different colors. Equivalently,
 * the neighbors of every vertex are pairwise distinct in color. The injective
 * chromatic number is the smallest number of colors that works, which is
 * exactly the chromatic number of the graph square G^2 (pairs at distance one
 * or two joined).
 *
 * The module builds the square, orders vertices by constraint degree, and runs
 * an exact backtracking search for k = 1, 2, ... until a coloring succeeds.
 * Unlike greedy coloring, it proves that no smaller k works.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case, bounded by the k-colorings of G^2
 *   Space: O(V + E) for the constraint graph and the color array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Vertices sharing its color class are BLUE (visited) and the rest are
 *     ORANGE (unvisited).
 *   - A backtracked choice turns RED (error).
 *   - The final coloring turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every proper coloring of G^2 is an injective coloring of G, and back.
 *   - Adjacent vertices and distance-two vertices always differ.
 *   - The search is exhaustive, so the reported k is optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface ColoringInput {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

const PALETTE: EntityState[] = ["visited", "highlight", "active", "pivot", "sorted", "comparing"];

const MAX_VERTICES = 12;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ColoringInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const safeLabels = labels.length > 0 ? labels : ["A"];
    const neighbors = new Map<string, Set<string>>(
        safeLabels.map((label) => [label, new Set<string>()]),
    );
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (!neighbors.has(u) || !neighbors.has(v) || u === v) continue;
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }

    const constrained = new Set<string>();
    const constraintPairs: Array<[string, string]> = [];
    const addPair = (u: string, v: string): void => {
        if (u === v) return;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (constrained.has(key)) return;
        constrained.add(key);
        constraintPairs.push(u < v ? [u, v] : [v, u]);
    };
    for (const label of safeLabels) {
        for (const nb of neighbors.get(label) ?? []) addPair(label, nb);
        for (const nb of neighbors.get(label) ?? []) {
            for (const second of neighbors.get(nb) ?? []) addPair(label, second);
        }
    }
    constraintPairs.sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`));
    const constraintNeighbors = new Map<string, Set<string>>(
        safeLabels.map((label) => [label, new Set<string>()]),
    );
    for (const [u, v] of constraintPairs) {
        constraintNeighbors.get(u)?.add(v);
        constraintNeighbors.get(v)?.add(u);
    }

    const nodes = makeGraphNodes(safeLabels);
    const edges: VisualEdge[] = constraintPairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: neighbors.get(u)?.has(v) ? "" : "d2",
        state: "idle",
        directed: false,
    }));

    const order = [...safeLabels].sort((a, b) => {
        const diff =
            (constraintNeighbors.get(b)?.size ?? 0) - (constraintNeighbors.get(a)?.size ?? 0);
        return diff !== 0 ? diff : a.localeCompare(b);
    });

    const colors = new Map<string, number>();
    const n = safeLabels.length;
    let step = 0;
    let currentK = 0;
    let active: string | null = null;
    let failed = false;
    let finalColors: Map<string, number> | null = null;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            let state: EntityState;
            if (final) state = "sorted";
            else if (node.label === active) state = failed ? "error" : "comparing";
            else if (colors.has(node.label))
                state = PALETTE[(colors.get(node.label) ?? 0) % PALETTE.length]!;
            else state = "unvisited";
            return { ...node, state };
        }),
        edges: edges.map((edge) => {
            const u = edge.sourceId.replace(/^node-/, "");
            const v = edge.targetId.replace(/^node-/, "");
            const both = colors.has(u) && colors.has(v);
            const conflict = both && colors.get(u) === colors.get(v);
            return { ...edge, state: conflict ? ("error" as const) : ("idle" as const) };
        }),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            k: currentK,
            colors: safeLabels.map((label) =>
                colors.has(label) ? `${label}:${colors.get(label)}` : `${label}:-`,
            ),
            assigned: colors.size,
            vertex: active ?? "",
            ...extra,
        },
    });

    yield snap(
        `Read ${n} vertices and ${constraintPairs.length} distance-one-or-two constraints.`,
        0,
    );
    yield snap("The constraint graph is the square G^2; a proper coloring of it is injective.", 1);

    if (labels.length > MAX_VERTICES) {
        yield snap(
            `Input has ${labels.length} vertices; the exact search is capped at ${MAX_VERTICES}, so the injective chromatic number is undecided.`,
            6,
            { chromaticNumber: "undecided", capped: true },
        );
        return;
    }

    const compatible = (vertex: string, color: number): boolean => {
        for (const nb of constraintNeighbors.get(vertex) ?? []) {
            if (colors.get(nb) === color) return false;
        }
        return true;
    };

    function* assign(position: number, k: number): Generator<VisualFrame, boolean, unknown> {
        if (position === n) return true;
        const vertex = order[position] ?? "";
        active = vertex;
        yield snap(`Next vertex ${vertex} at position ${position + 1}.`, 3, { position });
        for (let color = 0; color < k; color += 1) {
            if (!compatible(vertex, color)) continue;
            colors.set(vertex, color);
            failed = false;
            yield snap(`Try color ${color} on ${vertex}.`, 4, { color });
            if (yield* assign(position + 1, k)) return true;
            colors.delete(vertex);
            failed = true;
            yield snap(`Color ${color} on ${vertex} leads to a dead end: undo.`, 5, { color });
        }
        return false;
    }

    for (let k = 1; k <= n; k += 1) {
        currentK = k;
        colors.clear();
        active = null;
        failed = false;
        yield snap(`Attempt k = ${k}.`, 2, { k });
        const success = yield* assign(0, k);
        if (success) {
            finalColors = new Map(colors);
            break;
        }
        yield snap(`No injective coloring with ${k} color(s).`, 2, { k, exhausted: true });
    }

    if (finalColors !== null) {
        colors.clear();
        for (const [label, color] of finalColors) colors.set(label, color);
    }
    active = null;
    failed = false;
    yield snap(
        finalColors !== null
            ? `Minimum injective coloring uses ${currentK} color(s).`
            : `No coloring found within ${n} color(s).`,
        6,
        { chromaticNumber: finalColors !== null ? currentK : n },
        true,
    );
}

const module: AlgorithmModule = {
    id: "injective-coloring",
    name: "Injective Coloring",
    category: "graph",
    complexity: { time: "O(k^V) worst case", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and build its adjacency",
        "join every pair at distance one or two into the constraint graph",
        "try each number of colors k from one upward",
        "pick the next vertex in constraint-degree order",
        "give it a color not used by a constrained neighbor",
        "if no color fits, undo the last choice and backtrack",
        "return the smallest k that colors every vertex",
    ],
    education: {
        intuition:
            "A proper coloring only separates neighbors. Injective coloring also separates vertices that share a neighbor, because those two vertices could otherwise be confused when a vertex looks at the colors around it. Building the square of the graph turns the extra rule into an ordinary adjacency constraint, and then an exact backtracking search finds the fewest colors.",
        invariants: [
            "Every assigned pair of constrained vertices carries different colors.",
            "The color map is always a partial proper coloring of G^2.",
            "A vertex is uncolored again only after its whole color range failed.",
        ],
        correctness:
            "The constraint graph contains exactly the pairs at distance one or two, so a proper coloring of it satisfies both the adjacency and the distance-two rule, and every injective coloring is such a proper coloring. The search tries all k colors for every vertex in a fixed order and backtracks only after exhausting them, so it returns true for k exactly when a k-coloring exists. Starting at k = 1 and stopping at the first success therefore yields the minimum.",
        complexityRationale:
            "The square has O(V + E) constraints for bounded-degree graphs but can have O(V^2) pairs in general, and the backtracking explores up to k^V leaves in the worst case. The color array, order, and constraint sets use O(V + E) space beyond the input.",
        uses: [
            "Channel assignment where transmitters two hops apart interfere",
            "Register allocation with distance-two conflicts",
            "Benchmarking exact coloring search on graph squares",
        ],
        references: [
            "G. Hahn, J. Kratochvil, J. Siran, and D. Sotteau, On the Injective Chromatic Number of Graphs, Discrete Mathematics, 2002",
            "M. Demange, P. Eklin, and M. R. Fellows, Injective Colorings of Graphs, 2006",
        ],
        workedExample:
            "On a 6-cycle the square adds chords between vertices two apart. Two colors fail because the even cycle forces alternating colors and a distance-two pair then collides. Three colors succeed with A=0, B=1, C=2, D=0, E=1, F=2, since every neighbor pair and every distance-two pair differs.",
    },
};

export default module;
