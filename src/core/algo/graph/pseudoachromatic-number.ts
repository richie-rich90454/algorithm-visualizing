/**
 * pseudoachromatic-number.ts - Pseudoachromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A coloring is pseudo-complete when every pair of color classes has at least
 * one edge between them. Unlike a complete coloring it need not be proper:
 * adjacent vertices are allowed to share a color, they just fail to witness a
 * pair. The pseudoachromatic number is the largest number of colors in a
 * pseudo-complete coloring. This module enumerates canonical color assignments,
 * checks which color pairs actually appear on edges, and keeps the best one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B_n * (V + E)) where B_n is the n-th Bell number
 *   Space: O(V + E) for the graph and one coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited).
 *   - Edges that witness a color pair turn GREEN (sorted).
 *   - A coloring with a missing pair is flagged RED (error).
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

const MAX_VERTICES = 8;

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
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
    const pairs: Array<[number, number]> = edges.map(([u, v]) => [
        index.get(u) as number,
        index.get(v) as number,
    ]);

    const colors = new Array<number>(n).fill(0);
    let best = 0;
    let bestColors: number[] | null = null;
    let cursor = -1;
    let leaves = 0;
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
        const witnessed = new Set<string>();
        for (const [a, b] of pairs) {
            const ca = colors[a] as number;
            const cb = colors[b] as number;
            if (ca > 0 && cb > 0 && ca !== cb) {
                witnessed.add(`${Math.min(ca, cb)}-${Math.max(ca, cb)}`);
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({ ...node, state: nodeState(i) })),
            edges: visualEdges.map((edge, i) => {
                const [a, b] = pairs[i] as [number, number];
                const ca = colors[a] as number;
                const cb = colors[b] as number;
                return {
                    ...edge,
                    label: ca > 0 && cb > 0 ? `${ca}${cb}` : "",
                    state: ca > 0 && cb > 0 && ca !== cb ? "sorted" : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                best,
                leaves,
                colors: colorsText(colors),
                pairs: [...witnessed].sort().join(", "),
                ...extra,
            },
        };
    };

    function* assign(v: number): Generator<VisualFrame, void, unknown> {
        if (v === n) {
            leaves += 1;
            cursor = -1;
            let used = 0;
            for (const color of colors) used = Math.max(used, color);
            const witnessed = new Set<string>();
            for (const [a, b] of pairs) {
                const ca = colors[a] as number;
                const cb = colors[b] as number;
                if (ca !== cb) witnessed.add(`${Math.min(ca, cb)}-${Math.max(ca, cb)}`);
            }
            const missing: string[] = [];
            for (let i = 1; i <= used; i += 1) {
                for (let j = i + 1; j <= used; j += 1) {
                    if (!witnessed.has(`${i}-${j}`)) missing.push(`${i}-${j}`);
                }
            }
            yield snapshot(
                `Complete coloring with ${used} color(s); edge pairs: ${[...witnessed].sort().join(", ") || "none"}.`,
                2,
            );
            if (missing.length > 0) {
                yield snapshot(`Missing pair(s) ${missing.join(", ")}; reject this coloring.`, 3);
            } else if (used > best) {
                best = used;
                bestColors = colors.slice();
                yield snapshot(`All pairs appear and ${used} beats ${used - 1}; record it.`, 4);
            }
            yield snapshot("Undo the last color and keep searching.", 4);
            return;
        }
        cursor = v;
        let maxUsed = 0;
        for (let i = 0; i < v; i += 1) maxUsed = Math.max(maxUsed, colors[i] as number);
        for (let color = 1; color <= maxUsed + 1; color += 1) {
            colors[v] = color;
            yield snapshot(`Assign color ${color} to ${vertices[v]}.`, 1);
            yield* assign(v + 1);
            colors[v] = 0;
        }
        cursor = -1;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });

    if (n > MAX_VERTICES) {
        yield snapshot(
            `Input has ${n} vertices; the exhaustive partition search is capped at ${MAX_VERTICES}, so the pseudoachromatic number is undecided.`,
            5,
            { best: "undecided", capped: true },
        );
        return;
    }

    yield* assign(0);

    cursor = -1;
    if (bestColors) {
        for (let i = 0; i < n; i += 1) colors[i] = bestColors[i] as number;
    }
    yield snapshot(`Done: pseudoachromatic number ${best} with ${colorsText(colors)}.`, 5, {
        optimal: true,
    });
}

const module: AlgorithmModule = {
    id: "pseudoachromatic-number",
    name: "Pseudoachromatic Number",
    category: "graph",
    complexity: { time: "O(B_n · (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set best = 0",
        "assign colors to vertices in order, allowing one new color at a time",
        "at a full coloring, collect the color pairs seen on edges",
        "reject when some pair of used colors is missing",
        "otherwise, if the color count beats best, record it; then undo the last color and keep searching",
        "done: report the pseudoachromatic number and a best coloring",
    ],
    education: {
        intuition:
            "A complete coloring asks every pair of colors to meet somewhere, but it insists on properness. Dropping that insistence gives the pseudoachromatic number: colors may clash on an edge, they simply do not count as a meeting. The search assigns colors with a canonical first-use order, which visits each partition once, and scores a partition by how many color pairs its edges witness. Keeping the largest score gives the answer.",
        invariants: [
            "Colors always form an initial segment 1..m, so no assignment is visited twice under renaming.",
            "The witnessed set contains exactly the color pairs that occur on at least one edge.",
            "best is the largest color count seen so far among pseudo-complete colorings.",
        ],
        correctness:
            "Every canonical assignment is one partition of the vertices, and every partition has exactly one canonical representation, so the enumeration is complete. A leaf is pseudo-complete exactly when all pairs of used colors are witnessed, which is the definition. Keeping the maximum over all leaves therefore returns the pseudoachromatic number, and the stored coloring achieves it.",
        complexityRationale:
            "Canonical assignments of n vertices are counted by the Bell number B_n. Each leaf scans the m edges to build the witnessed set and then checks O(k^2) color pairs, which is dominated by O(V + E) per leaf. The graph, one color array, and the recursion stack are the only storage, so space is O(V + E).",
        uses: [
            "Teaching the difference between complete and pseudo-complete colorings",
            "Lower bounds for the achromatic number of a graph",
            "A compact example of exhaustive partition enumeration",
        ],
        references: [
            "F. Harary and S. Hedetniemi, The Achromatic Number of a Graph, Journal of Combinatorial Theory, 1970",
            "H. Bouchemakh and M. Zemir, On the Pseudoachromatic Number of a Graph, Discrete Applied Mathematics, 2010",
            "G. Chartrand and P. Zhang, Chromatic Graph Theory, CRC Press, 2009",
        ],
        workedExample:
            "On the 5-cycle A-B-C-D-E-A, three colors can be arranged as A=1, B=2, C=1, D=3, E=2. The edges witness 1-2 (A-B and E-A), 1-3 (C-D), and 2-3 (D-E), so three colors are pseudo-complete. Four colors would need six pairs but the cycle has only five edges, so the pseudoachromatic number is 3.",
    },
};

export default module;
