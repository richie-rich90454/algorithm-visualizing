/**
 * bicircular-matroid-basis.ts – Minimum-Weight Basis of the Bicircular Matroid
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pseudoforest is an undirected graph in which every connected component has
 * at most one cycle. Those edge sets are the independent sets of the
 * bicircular matroid, a close cousin of the graphic matroid where a component
 * may hold one cycle instead of none.
 *
 * Because it is a matroid, the greedy algorithm is exact: sort the edges by
 * weight and keep an edge whenever independence survives.
 *
 *   1. Edge inside one component with no cycle: accept and mark the cycle.
 *   2. Edge between two components, at most one of which has a cycle: accept
 *      and merge, carrying the cycle flag.
 *   3. Anything else would give a component two cycles: reject.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) for the sort plus near-constant union-find work
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being tested is YELLOW (comparing).
 *   - Accepted edges are GREEN (sorted); rejected edges flash RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];

const DEFAULT_EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["A", "C", 3],
    ["C", "D", 4],
    ["D", "E", 5],
    ["E", "F", 1],
    ["D", "F", 2],
    ["A", "D", 6],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Array<[string, string, number]> } | null) ?? {};
    const vertices =
        task.vertices && task.vertices.length > 0 ? task.vertices : DEFAULT_VERTICES;
    const edgeList = task.edges ?? DEFAULT_EDGES;

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    const parent = new Map<string, string>();
    const cycle = new Map<string, boolean>();
    for (const vertex of vertices) {
        parent.set(vertex, vertex);
        cycle.set(vertex, false);
    }
    const find = (x: string): string => {
        let root = x;
        while ((parent.get(root) ?? root) !== root) {
            root = parent.get(root) as string;
        }
        let current = x;
        while ((parent.get(current) ?? current) !== current) {
            const next = parent.get(current) as string;
            parent.set(current, root);
            current = next;
        }
        return root;
    };

    const accepted: number[] = [];
    let totalWeight = 0;

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const componentCount = (): number =>
        new Set(vertices.map((vertex) => find(vertex))).size;

    yield snap(
        `Bicircular matroid on ${vertices.length} vertices and ${edgeList.length} edges – each component may hold at most one cycle.`,
        0,
        { accepted: 0, totalWeight: 0, components: componentCount() },
    );

    const order = edgeList.map((_, index) => index).sort(
        (a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0),
    );

    for (const index of order) {
        const [a, b, weight] = edgeList[index] ?? [];
        if (!a || !b) {
            continue;
        }
        const edge = edges[index];
        if (!edge) {
            continue;
        }
        edge.state = "comparing";
        const ra = find(a);
        const rb = find(b);
        yield snap(
            `Consider ${a}–${b} (weight ${weight}): components ${ra} and ${rb}${cycle.get(ra) ? " (cyclic)" : ""}${cycle.get(rb) ? " (cyclic)" : ""}.`,
            1,
            { accepted: accepted.length, totalWeight, components: componentCount() },
        );

        if (ra !== rb && !(cycle.get(ra) && cycle.get(rb))) {
            const merged = Boolean(cycle.get(ra) || cycle.get(rb));
            parent.set(ra, rb);
            cycle.set(rb, merged);
            edge.state = "sorted";
            accepted.push(index);
            totalWeight += weight ?? 0;
            yield snap(
                `Accept ${a}–${b}: merging keeps at most one cycle${merged ? " (already unicyclic)" : ""}.`,
                2,
                { accepted: accepted.length, totalWeight, components: componentCount() },
            );
        } else if (ra === rb && !cycle.get(ra)) {
            cycle.set(ra, true);
            edge.state = "sorted";
            accepted.push(index);
            totalWeight += weight ?? 0;
            yield snap(
                `Accept ${a}–${b}: it closes the first cycle of component ${ra}.`,
                3,
                { accepted: accepted.length, totalWeight, components: componentCount() },
            );
        } else {
            edge.state = "error";
            yield snap(
                `Reject ${a}–${b}: component ${ra} would contain two cycles.`,
                4,
                { accepted: accepted.length, totalWeight, components: componentCount() },
            );
        }
    }

    yield snap(
        `Done – basis of ${accepted.length} edges with total weight ${totalWeight}.`,
        5,
        { accepted: accepted.length, totalWeight, components: componentCount() },
    );
}

const module: AlgorithmModule = {
    id: "bicircular-matroid-basis",
    name: "Bicircular Matroid Basis",
    category: "mst",
    complexity: { time: "O(E log E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: sort edges by increasing weight, one set per vertex with no cycle",
        "consider edge u–v: locate the components of u and v",
        "if the components differ and at most one has a cycle: add edge, merge",
        "if u and v share a component with no cycle: add edge, mark one cycle",
        "otherwise discard: the edge would create a second cycle",
        "done: accepted edges form a minimum-weight pseudoforest basis",
    ],
    education: {
        intuition:
            "The bicircular matroid generalizes spanning forests by letting each connected component keep one cycle. Greedy still works because the family of pseudoforests satisfies the matroid exchange property. When an edge joins two components that each already own a cycle, keeping it would create a component with two cycles, so it must be rejected even though the endpoints are in different components.",
        invariants: [
            "Every component of the accepted set contains at most one cycle.",
            "The cycle flag of a component root is true exactly when that component is unicyclic.",
            "Rejected edges cannot be added without breaking the one-cycle-per-component rule.",
        ],
        correctness:
            "Pseudoforests are the independent sets of a matroid: exchange holds because a component with fewer edges than its vertex count can absorb an edge from an overloaded component. For any matroid, the greedy algorithm that scans elements by nondecreasing weight and keeps every element that preserves independence produces a minimum-weight basis. The union-find with cycle flags is exactly the independence oracle for this matroid, so the accepted set is optimal.",
        complexityRationale:
            "Sorting E edges costs O(E log E). Each edge performs two finds and at most one union, which is O(α(V)) amortized with path compression, so the scan is near linear. The graph plus union-find arrays use O(V + E) space.",
        uses: [
            "Models of pseudoforests in network design and game theory",
            "A clean example of a matroid other than the graphic matroid",
            "The frame matroid of an all-negative signed graph",
        ],
        references: [
            "J. Edmonds, Submodular Functions, Matroids, and Certain Polyhedra, 1970",
            "J. Oxley, Matroid Theory, Oxford University Press, bicircular matroid chapter",
        ],
        workedExample:
            "Edges AB=1, EF=1, BC=2, DF=2, AC=3, CD=4, DE=5, AD=6. Greedy takes AB, EF, BC, DF, then AC closes the first cycle on A, B, C. CD merges the two components, so DE and AD are rejected because the merged component already has a cycle. The basis has 6 edges and total weight 13.",
    },
};

export default module;
