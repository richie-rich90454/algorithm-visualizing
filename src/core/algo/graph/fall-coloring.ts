/**
 * fall-coloring.ts - Fall Coloring by Backtracking Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fall coloring with k colors is a proper coloring in which every vertex has
 * at least one neighbor of every other color. Equivalently, each color class is
 * an independent dominating set, so a vertex never needs to look further than
 * its own neighborhood to see all k colors. Not every graph admits one. This
 * module tries k = 1, 2, ... upward and uses backtracking with canonical color
 * order to decide each k, reporting the smallest k that works (the fall
 * chromatic number) together with a witness coloring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^n * (V + E)) in the worst case (exhaustive search)
 *   Space: O(V + E) for the graph and one coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited), one shade per assignment.
 *   - A rejected assignment flashes RED (error) at the conflicting vertex.
 *   - The winning coloring turns GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface GraphTask {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "A"],
];

function normalize(input: unknown): { vertices: string[]; edges: Array<[string, string]> } {
    const task = (input as GraphTask | null) ?? {};
    const labels = new Set<string>();
    for (const value of task.vertices ?? DEFAULT_VERTICES) labels.add(String(value));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        labels.add(String(a));
        labels.add(String(b));
    }
    const vertices = [...labels].sort();
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) continue;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([u, v]);
    }
    return { vertices, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { vertices, edges } = normalize(input);
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const neighbors: number[][] = vertices.map(() => []);
    for (const [u, v] of edges) {
        const a = index.get(u) as number;
        const b = index.get(v) as number;
        neighbors[a]?.push(b);
        neighbors[b]?.push(a);
    }

    const colors = new Array<number>(n).fill(0);
    let best: number[] | null = null;
    let bestK = 0;
    let cursor = -1;
    let attempts = 0;
    let rejections = 0;
    let step = 0;

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const colorsText = (value: number[]): string =>
        vertices.map((vertex, i) => `${vertex}:${value[i] ?? 0}`).join(", ");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeState = (i: number): EntityState => {
            if (i === cursor) return "comparing";
            return colors[i]! > 0 ? "visited" : "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({ ...node, state: nodeState(i) })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                k: bestK,
                attempts,
                rejections,
                colors: colorsText(colors),
                ...extra,
            },
        };
    };

    function isFall(k: number): boolean {
        const used = new Set(colors);
        if (used.size !== k) return false;
        for (let v = 0; v < n; v += 1) {
            const seen = new Set<number>([colors[v] as number]);
            for (const w of neighbors[v] ?? []) seen.add(colors[w] as number);
            if (seen.size !== k) return false;
        }
        return true;
    }

    function* search(v: number, k: number): Generator<VisualFrame, boolean, unknown> {
        if (v === n) {
            if (isFall(k)) {
                best = colors.slice();
                bestK = k;
                yield snapshot(
                    `All ${k} colors appear around every vertex; this is a fall coloring.`,
                    5,
                );
                return true;
            }
            return false;
        }
        cursor = v;
        let maxUsed = 0;
        for (let i = 0; i < v; i += 1) maxUsed = Math.max(maxUsed, colors[i] as number);
        const limit = Math.min(k, maxUsed + 1);
        for (let color = 1; color <= limit; color += 1) {
            attempts += 1;
            let clash = false;
            for (const w of neighbors[v] ?? []) {
                if (w < v && colors[w] === color) clash = true;
            }
            if (clash) {
                rejections += 1;
                yield snapshot(
                    `Color ${color} on ${vertices[v]} repeats at a neighbor, so reject it.`,
                    4,
                );
                continue;
            }
            colors[v] = color;
            yield snapshot(`Try color ${color} on ${vertices[v]}.`, 3);
            if (yield* search(v + 1, k)) return true;
            colors[v] = 0;
        }
        cursor = -1;
        return false;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });

    const MAX_VERTICES = 12;
    if (n > MAX_VERTICES) {
        yield snapshot(
            `Input has ${n} vertices; the exhaustive fall-coloring search is capped at ${MAX_VERTICES}, so the fall chromatic number is undecided.`,
            0,
            { optimal: "undecided", capped: true },
        );
        return;
    }

    for (let k = 1; k <= n; k += 1) {
        colors.fill(0);
        yield snapshot(`Try k = ${k} colors.`, 1, { trying: k });
        yield snapshot(`Clear the coloring and start the backtracking search for k = ${k}.`, 2, {
            trying: k,
        });
        if (yield* search(0, k)) break;
    }

    cursor = -1;
    if (best) {
        for (let i = 0; i < n; i += 1) colors[i] = best[i] as number;
        yield snapshot(
            `Done: fall chromatic number ${bestK} with coloring ${colorsText(colors)}.`,
            6,
            { optimal: true },
        );
    } else {
        yield snapshot("Done: no fall coloring exists for this graph.", 6, { optimal: false });
    }
}

const module: AlgorithmModule = {
    id: "fall-coloring",
    name: "Fall Coloring",
    category: "graph",
    complexity: { time: "O(k^n · (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set best = n + 1",
        "for k = 1 to n:",
        "  clear the colors and start a backtracking search",
        "  try a color on the next uncolored vertex",
        "  reject it if an adjacent vertex already has that color",
        "  if every vertex sees all other colors, record k and stop",
        "done: report the fall chromatic number and a coloring",
    ],
    education: {
        intuition:
            "A fall coloring is a proper coloring with a strong local promise: standing at any vertex, you can see every color in the palette just by looking at yourself and your neighbors. That makes each color class both independent and dominating. The search colors vertices one at a time, refuses a color that already sits on a neighbor, and only accepts a complete assignment when every vertex has all k colors in its closed neighborhood. Trying k in increasing order returns the smallest possible palette.",
        invariants: [
            "No two adjacent vertices ever share a color.",
            "Colors are introduced in order, so a vertex never receives a color more than one larger than the largest color already used.",
            "At a complete assignment, every vertex has all k colors in its closed neighborhood.",
        ],
        correctness:
            "The backtracking enumerates every proper coloring that uses colors canonically, which covers every partition into at most k independent sets up to renaming. A leaf is accepted exactly when the fall condition holds, so every accepted coloring is a fall coloring. The k loop starts at one and stops at the first success, and all smaller k were fully exhausted, so the reported k is the fall chromatic number.",
        complexityRationale:
            "There are at most k choices for each of n vertices, so the search tree has O(k^n) leaves. Each leaf checks V closed neighborhoods of size at most 1 + Δ, and each edge conflict check costs O(Δ), giving O(k^n · (V + E)) overall. The graph, the color array, and the recursion stack are the only state, so space is O(V + E).",
        uses: [
            "Teaching the link between fall colorings and independent dominating sets",
            "Modeling frequency assignment where every site must hear every channel nearby",
            "A compact stress test for backtracking with symmetry breaking",
        ],
        references: [
            "J. E. Dunbar, S. M. Hedetniemi, S. T. Hedetniemi, D. P. Jacobs, J. Knisely, R. C. Laskar, and D. F. Rall, Fall Colorings of Graphs, Journal of Combinatorial Mathematics and Combinatorial Computing, 1997",
            "M. A. Henning, Graphs with Large Fall Sets, Discrete Mathematics, 2011",
            "D. B. West, Introduction to Graph Theory, Prentice Hall, 2001",
        ],
        workedExample:
            "On the 6-cycle A-B-C-D-E-F-A, one color fails immediately because B must differ from A. With two colors the alternating coloring A=1, B=2, C=1, D=2, E=1, F=2 is proper, and every vertex has a neighbor of the other color, so k = 2 is the fall chromatic number.",
    },
};

export default module;
