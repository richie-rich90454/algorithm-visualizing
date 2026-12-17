/**
 * turan-graph.ts - Turán's Extremal Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Turán's theorem answers a classic extremal question: how many edges can a
 * graph on n vertices have if it contains no clique of size r+1? The answer is
 * achieved by the Turán graph T(n, r), the complete r-partite graph whose part
 * sizes differ by at most one. Its edge count is
 *
 *     ex(n, K_{r+1}) = (n^2 - sum of the squared part sizes) / 2,
 *
 * which for r = 2 becomes floor(n^2 / 4), the triangle-free maximum.
 *
 * The module splits the vertices into r nearly equal parts, joins every pair
 * that lies in different parts, and reports the resulting edge count. Because
 * any r+1 vertices contain two in the same part, the construction is
 * K_{r+1}-free by design.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) to add at most n(n-1)/2 edges
 *   Space: O(n + m) for the vertices and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each part gets its own color from the palette.
 *   - The two endpoints of the edge being added are YELLOW (comparing).
 *   - The final graph turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - T(n, r) is K_{r+1}-free and has the maximum possible edges.
 *   - T(n, n) is the complete graph K_n and T(n, 1) is the empty graph.
 *   - The graph is regular when r divides n, and almost regular otherwise.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const PART_STATES: EntityState[] = [
    "sorted",
    "active",
    "pivot",
    "visited",
    "highlight",
    "comparing",
    "path",
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; r?: number } | null) ?? {};
    const rawN = typeof task.n === "number" ? Math.floor(task.n) : 6;
    const n = Math.max(0, Math.min(9, rawN));
    const rawR = typeof task.r === "number" ? Math.floor(task.r) : 3;
    const r = Math.max(1, Math.min(Math.max(1, n), rawR));

    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const nodes: VisualEntity[] = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const base = Math.floor(n / r);
    const extra = n % r;
    const partSizes = Array.from({ length: r }, (_, i) => base + (i < extra ? 1 : 0));
    const partOf: number[] = new Array<number>(n).fill(0);
    {
        let vertex = 0;
        for (let part = 0; part < r; part += 1) {
            for (let i = 0; i < (partSizes[part] ?? 0); i += 1) {
                partOf[vertex] = part;
                vertex += 1;
            }
        }
    }

    const states: EntityState[] = labels.map(
        (_, v) => PART_STATES[partOf[v]! % PART_STATES.length] ?? "idle",
    );
    const edges: VisualEdge[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({ ...node, state: states[i] ?? "idle" })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { n, r, edges: edges.length, partSizes: partSizes.join(","), ...meta },
    });

    yield snap(
        r === 1
            ? "One part holds every vertex; the graph will be empty."
            : `${r} parts of sizes ${partSizes.join(", ")} differ by at most one.`,
        0,
        { phase: "partition" },
    );
    yield snap(
        `Assign ${n} vertices to the parts: ${labels.map((label, v) => `${label}:${partOf[v]}`).join(", ") || "none"}.`,
        1,
        { phase: "assign" },
    );

    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (partOf[u] === partOf[v]) continue;
            states[u] = "comparing";
            states[v] = "comparing";
            yield snap(
                `Consider ${labels[u]} in part ${partOf[u]} and ${labels[v]} in part ${partOf[v]}.`,
                2,
                {
                    phase: "pair",
                    u,
                    v,
                },
            );
            edges.push({
                id: `edge-${labels[u]}-${labels[v]}`,
                sourceId: `node-${labels[u]}`,
                targetId: `node-${labels[v]}`,
                label: "",
                state: "active",
                directed: false,
            });
            states[u] = PART_STATES[partOf[u]! % PART_STATES.length] ?? "idle";
            states[v] = PART_STATES[partOf[v]! % PART_STATES.length] ?? "idle";
            yield snap(
                `Add ${labels[u]}-${labels[v]}; the graph now has ${edges.length} edge(s).`,
                3,
                {
                    phase: "add",
                    u,
                    v,
                },
            );
        }
    }

    const edgeCount = edges.length;
    const formula = partSizes.reduce((sum, size) => sum + size * size, 0);
    const bound = (n * n - formula) / 2;
    yield snap(
        `Complete ${r}-partite graph built: ${edgeCount} edges, matching (n^2 - sum of squares)/2 = ${bound}.`,
        4,
        { phase: "built", bound },
    );

    // Any r+1 vertices repeat a part, so no clique can be larger than r.
    let cliqueFree = true;
    if (r + 1 <= n) {
        for (let mask = 0; mask < 1 << n && cliqueFree; mask += 1) {
            let bits = 0;
            for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) bits += 1;
            if (bits !== r + 1) continue;
            let isClique = true;
            for (let u = 0; u < n && isClique; u += 1) {
                if (!((mask >> u) & 1)) continue;
                for (let v = u + 1; v < n; v += 1) {
                    if (!((mask >> v) & 1)) continue;
                    if (partOf[u] === partOf[v]) isClique = false;
                }
            }
            if (isClique) cliqueFree = false;
        }
    }
    yield snap(
        `Any ${Math.min(n, r + 1)} vertices contain two from the same part, so no K_{${r + 1}} exists.`,
        5,
        { phase: "clique-free", cliqueFree },
    );

    for (let v = 0; v < n; v += 1) states[v] = "sorted";
    yield snap(
        `Turán graph T(${n}, ${r}) has ${edgeCount} edges, the maximum for a K_{${r + 1}}-free graph.`,
        6,
        { phase: "done", edges: edgeCount, bound, ex: edgeCount },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "To avoid a clique of size r+1 while keeping as many edges as possible, split the vertices into r groups and join everything between groups. Any r+1 vertices must repeat a group, so no large clique appears. Making the groups as equal as possible maximizes the cross edges, because the edge count is the total number of pairs minus the pairs trapped inside groups.",
        invariants: [
            "There are exactly r parts and every vertex belongs to one.",
            "No edge has both endpoints in the same part.",
            "Part sizes differ by at most one at every stage.",
        ],
        correctness:
            "The construction is K_{r+1}-free because r+1 vertices distributed among r parts repeat a part, and vertices in one part are nonadjacent. For optimality, take any K_{r+1}-free graph. A standard shifting or symmetrization argument turns it into a complete multipartite graph with at least as many edges without creating a K_{r+1}. For a fixed number of parts, the edge count is maximized when the parts are balanced, since moving a vertex from a larger part to a smaller one increases the number of cross edges. Turán's theorem follows.",
        complexityRationale:
            "Every one of the n(n-1)/2 vertex pairs is considered once, so the construction is O(n^2). The output graph has O(n^2) edges and the vertex array is O(n), giving O(n + m) space.",
        uses: [
            "Extremal combinatorics and Ramsey-type bounds",
            "Worst-case examples for clique and coloring heuristics",
            "Designing dense graphs with a forbidden substructure",
        ],
        references: [
            "Turán, On an Extremal Problem in Graph Theory, 1941",
            "Aigner and Ziegler, Proofs from THE BOOK, Chapter 30",
            "Diestel, Graph Theory, Chapter 7",
        ],
        workedExample:
            "With n = 6 and r = 3 the parts are {A, B}, {C, D}, {E, F}. Joining different parts gives 2*2 + 2*2 + 2*2 = 12 edges, which equals (36 - 12)/2. With r = 2 the parts are {A, B, C} and {D, E, F}, giving 9 edges, the triangle-free maximum for six vertices.",
    },
    id: "turan-graph",
    name: "Turán Graph",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n + m)" },
    defaultInput: { n: 6, r: 3 },
    visualType: "graph",
    run,
    pseudocode: [
        "choose r parts whose sizes differ by at most one",
        "assign each vertex to a part",
        "for every pair of vertices in different parts",
        "  add the edge between them",
        "the result is the complete r-partite graph with balanced parts",
        "it contains no clique of size r+1",
        "report the edge count as the Turán number ex(n, K_{r+1})",
    ],
};

export default module;
