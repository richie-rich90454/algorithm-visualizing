/**
 * cordial-labeling.ts - Cordial Labeling by Exhaustive Assignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cordial labeling colors every vertex 0 or 1 so that the two vertex classes
 * differ in size by at most one, and the numbers of edges whose endpoints are
 * both 0 and whose endpoints are both 1 differ by at most one. Mixed edges are
 * not counted; they are neither 00 nor 11. This module enumerates all 2^n
 * binary assignments in vertex order, checks both balance conditions, and
 * records the first cordial labeling it meets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * (V + E)) (exhaustive assignment)
 *   Space: O(V + E) for the graph and one labeling
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being labeled is YELLOW (comparing).
 *   - Labeled vertices are BLUE (visited).
 *   - Edges with equal endpoint labels are highlighted (active).
 *   - A rejected assignment flashes RED (error) on unbalanced vertices.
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

const DEFAULT_VERTICES = ["A", "B", "C", "D"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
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

    const labels = new Array<number>(n).fill(-1);
    let found: number[] | null = null;
    let cursor = -1;
    let rejected = false;
    let attempts = 0;
    let rejections = 0;
    let v0 = 0;
    let v1 = 0;
    let e0 = 0;
    let e1 = 0;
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

    const labelsText = (value: number[]): string =>
        vertices.map((vertex, i) => `${vertex}:${value[i] ?? -1}`).join(", ");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeState = (i: number): EntityState => {
            if (rejected) return "error";
            if (i === cursor) return "comparing";
            if (found) return "sorted";
            return labels[i]! >= 0 ? "visited" : "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                label: labels[i]! >= 0 ? `${node.label}:${labels[i]}` : node.label,
                state: nodeState(i),
            })),
            edges: visualEdges.map((edge, i) => {
                const [a, b] = pairs[i] as [number, number];
                const la = labels[a] as number;
                const lb = labels[b] as number;
                const ready = la >= 0 && lb >= 0;
                const same = ready && la === lb;
                return {
                    ...edge,
                    label: ready ? `${la}${lb}` : "",
                    state: found && same ? "sorted" : same ? "active" : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                v0,
                v1,
                e0,
                e1,
                attempts,
                rejections,
                labels: labelsText(labels),
                ...extra,
            },
        };
    };

    function* assign(v: number): Generator<VisualFrame, boolean, unknown> {
        if (v === n) {
            attempts += 1;
            cursor = -1;
            v0 = 0;
            v1 = 0;
            e0 = 0;
            e1 = 0;
            for (let i = 0; i < n; i += 1) {
                if (labels[i] === 0) v0 += 1;
                else v1 += 1;
            }
            for (const [a, b] of pairs) {
                if (labels[a] === 0 && labels[b] === 0) e0 += 1;
                if (labels[a] === 1 && labels[b] === 1) e1 += 1;
            }
            yield snapshot(
                `Complete labeling: ${v0} zeros, ${v1} ones, ${e0} edges 00, ${e1} edges 11.`,
                2,
            );
            if (Math.abs(v0 - v1) > 1 || Math.abs(e0 - e1) > 1) {
                rejections += 1;
                rejected = true;
                yield snapshot("A count difference exceeds one, so reject this labeling.", 3);
                rejected = false;
                return false;
            }
            found = labels.slice();
            yield snapshot(
                `Both differences are at most one; record ${labelsText(labels)} as cordial.`,
                4,
            );
            return true;
        }
        cursor = v;
        for (const bit of [0, 1]) {
            labels[v] = bit;
            yield snapshot(`Try label ${bit} on ${vertices[v]}.`, 1);
            if (yield* assign(v + 1)) return true;
            labels[v] = -1;
        }
        cursor = -1;
        return false;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });

    const MAX_VERTICES = 16;
    if (n > MAX_VERTICES) {
        yield snapshot(
            `Input has ${n} vertices; the exhaustive 2^n labeling search is capped at ${MAX_VERTICES}, so cordiality is undecided.`,
            0,
            { capped: true, vertices: n, cordial: "undecided" },
        );
        return;
    }

    const success = yield* assign(0);

    cursor = -1;
    if (success && found) {
        for (let i = 0; i < n; i += 1) labels[i] = found[i] as number;
        yield snapshot(`Done: cordial labeling ${labelsText(labels)}.`, 5, { cordial: true });
    } else {
        yield snapshot("Done: this graph has no cordial labeling.", 5, { cordial: false });
    }
}

const module: AlgorithmModule = {
    id: "cordial-labeling",
    name: "Cordial Labeling",
    category: "graph",
    complexity: { time: "O(2^n · (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set found = false",
        "assign 0 or 1 to the next vertex",
        "at a full labeling, count vertices labeled 0/1 and edges 00/11",
        "reject when a count difference exceeds one",
        "otherwise record the labeling and stop",
        "done: report whether G is cordial with a witness labeling",
    ],
    education: {
        intuition:
            "A cordial labeling balances two things at once: the split of vertices between the two labels and the split of monochromatic edges between the 00 and 11 types. Mixed edges are neutral, so they neither help nor hurt the edge balance. The search simply tries every binary string in a fixed order, which is enough for small graphs and makes the first witness easy to reproduce.",
        invariants: [
            "Every vertex receives exactly one of the labels 0 or 1.",
            "e0 counts edges with both endpoints 0 and e1 counts edges with both endpoints 1; mixed edges are ignored.",
            "The first accepted assignment is the first one in vertex-order lexicographic order.",
        ],
        correctness:
            "The recursion enumerates every binary string of length n exactly once, so every possible labeling is tested. A leaf is accepted exactly when both balance inequalities hold, which is the definition of cordial. If no leaf is accepted the graph is not cordial, and if one is accepted the stored labels are a valid witness.",
        complexityRationale:
            "There are 2^n assignments. Counting vertex labels costs O(V) and scanning edges for e0 and e1 costs O(E) at each leaf, for O(2^n · (V + E)) total. The graph, one label array, and the recursion stack use O(V + E) space.",
        uses: [
            "Teaching binary vertex labelings with two simultaneous balance conditions",
            "A small model of balanced resource assignment on a network",
            "Benchmarking exhaustive search before adding symmetry breaking",
        ],
        references: [
            "I. Cahit, Cordial Graphs: A Weaker Version of Graceful and Harmonious Graphs, Ars Combinatoria, 1987",
            "J. A. Gallian, A Dynamic Survey of Graph Labeling, Electronic Journal of Combinatorics, DS6",
            "M. T. Vaghani and R. V. Chavda, Cordial Labeling of Some Graphs, International Journal of Mathematics and its Applications, 2016",
        ],
        workedExample:
            "On the 4-cycle A-B-C-D-A, the labeling A=0, B=0, C=1, D=1 gives two zeros and two ones, one edge 00 (A-B), one edge 11 (C-D), and two mixed edges. Both differences are zero, so the labeling is cordial.",
    },
};

export default module;
