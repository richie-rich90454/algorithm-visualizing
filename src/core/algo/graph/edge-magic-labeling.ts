/**
 * edge-magic-labeling.ts - Edge-Magic Labeling by Backtracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An edge-magic labeling assigns the numbers 1, 2, ..., |V| + |E| bijectively to
 * the vertices and edges so that f(u) + f(v) + f(uv) is the same constant for
 * every edge uv. The constant is the magic sum. This module assigns elements in
 * a fixed order (vertices first, then edges), fixes the magic sum at the first
 * completed edge, and prunes any later edge whose sum disagrees. The first full
 * assignment that survives is returned as a witness.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + E)! * E) in the worst case (exhaustive permutation search)
 *   Space: O(V + E) for the graph and one labeling
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element being labeled is YELLOW (comparing).
 *   - Assigned vertices and edges are BLUE (visited).
 *   - An edge whose sum disagrees with the magic sum turns RED (error).
 *   - The winning labeling turns GREEN (sorted).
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

const DEFAULT_VERTICES = ["A", "B", "C"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "A"],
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
    const m = edges.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const pairs: Array<[number, number]> = edges.map(([u, v]) => [
        index.get(u) as number,
        index.get(v) as number,
    ]);

    const total = n + m;
    const labels = new Array<number>(total).fill(0);
    const used = new Set<number>();
    let found: number[] | null = null;
    let cursor = -1;
    let rejectedEdge = -1;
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

    const labelsText = (value: number[]): string =>
        [...vertices, ...edges.map(([u, v]) => `${u}${v}`)]
            .map((name, i) => `${name}:${value[i] ?? 0}`)
            .join(", ");

    const edgeSum = (j: number): number | null => {
        const [a, b] = pairs[j] as [number, number];
        const label = labels[n + j] as number;
        if (labels[a] === 0 || labels[b] === 0 || label === 0) return null;
        return (labels[a] as number) + (labels[b] as number) + label;
    };

    const magicSum = (): number => {
        for (let j = 0; j < m; j += 1) {
            const sum = edgeSum(j);
            if (sum !== null) return sum;
        }
        return -1;
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeState = (i: number): EntityState => {
            if (i === cursor) return "comparing";
            if (found) return "sorted";
            return labels[i]! > 0 ? "visited" : "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                label: labels[i]! > 0 ? `${node.label}=${labels[i]}` : node.label,
                state: nodeState(i),
            })),
            edges: visualEdges.map((edge, i) => {
                const label = labels[n + i] as number;
                return {
                    ...edge,
                    label: label > 0 ? String(label) : "",
                    state:
                        rejectedEdge === i
                            ? "error"
                            : found && label > 0
                              ? "sorted"
                              : label > 0
                                ? "visited"
                                : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                magic: magicSum(),
                attempts,
                rejections,
                assigned: labels.filter((label) => label > 0).length,
                labels: labelsText(labels),
                ...extra,
            },
        };
    };

    function* assign(i: number): Generator<VisualFrame, boolean, unknown> {
        if (i === total) {
            found = labels.slice();
            yield snapshot(`All elements are labeled with magic sum ${magicSum()}.`, 5);
            return true;
        }
        cursor = i;
        const isEdge = i >= n;
        for (let label = 1; label <= total; label += 1) {
            if (used.has(label)) continue;
            attempts += 1;
            labels[i] = label;
            used.add(label);
            let clash = false;
            if (isEdge) {
                const sums: number[] = [];
                for (let j = 0; j < m; j += 1) {
                    const sum = edgeSum(j);
                    if (sum !== null) sums.push(sum);
                }
                const first = sums[0] as number;
                if (sums.some((sum) => sum !== first)) {
                    clash = true;
                    rejectedEdge = i - n;
                }
            }
            yield snapshot(
                `Assign label ${label} to ${isEdge ? (edges[i - n] as [string, string]).join("") : vertices[i]}.`,
                2,
            );
            if (clash) {
                rejections += 1;
                yield snapshot(
                    `Edge ${(edges[i - n] as [string, string]).join("")} sums to a different value; reject.`,
                    3,
                );
                rejectedEdge = -1;
            } else if (yield* assign(i + 1)) {
                return true;
            }
            labels[i] = 0;
            used.delete(label);
            yield snapshot(`Undo label ${label} at position ${i}.`, 4);
        }
        cursor = -1;
        return false;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${m} edges need labels 1 to ${total}.`, 0, {
        vertices: n,
        edges: m,
    });
    yield snapshot("Start the backtracking search over all elements.", 1);

    const MAX_ELEMENTS = 9;
    if (total > MAX_ELEMENTS) {
        yield snapshot(
            `${total} elements would need ${total}! permutations; the exhaustive search is capped at ${MAX_ELEMENTS}.`,
            1,
            { capped: true },
        );
        return;
    }

    const success = yield* assign(0);

    cursor = -1;
    if (success && found) {
        for (let i = 0; i < total; i += 1) labels[i] = found[i] as number;
        yield snapshot(`Done: edge-magic labeling with magic sum ${magicSum()}.`, 6, {
            edgeMagic: true,
        });
    } else {
        yield snapshot("Done: this graph has no edge-magic labeling.", 6, { edgeMagic: false });
    }
}

const module: AlgorithmModule = {
    id: "edge-magic-labeling",
    name: "Edge-Magic Labeling",
    category: "graph",
    complexity: { time: "O((V + E)! · E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and prepare the labels 1..V+E",
        "start the backtracking search over vertices, then edges",
        "assign the next unused label to the next element",
        "reject if an edge sum differs from the first magic sum",
        "undo the label and try the next one",
        "if every element is labeled, record the edge-magic labeling",
        "done: report whether an edge-magic labeling exists",
    ],
    education: {
        intuition:
            "Give every vertex and every edge a different number from one shared pool. For each edge, add its two endpoint numbers and its own number; an edge-magic labeling makes that total identical across all edges. The search assigns numbers one element at a time, and the first edge it completes fixes the magic sum. From then on any edge that misses the sum is an immediate dead end, which prunes most permutations.",
        invariants: [
            "Every element (vertex or edge) carries a distinct integer from 1 to V+E.",
            "Once set, the magic sum never changes.",
            "Every fully labeled edge has endpoint-plus-edge sum equal to the magic sum.",
        ],
        correctness:
            "The backtracking tries every unused label for every element, so it enumerates all bijections. A branch is cut only when an edge sum provably differs from the fixed magic sum, which no completion can repair. A leaf is reached only if all edges agree, so the stored assignment is edge-magic. Exhausting the tree without a leaf proves that none exists.",
        complexityRationale:
            "There are (V+E)! bijections in the worst case. Each assignment checks at most one edge in O(1), so the search is O((V+E)! · E) including the final scan. The graph, the label array, and the used set occupy O(V + E) space.",
        uses: [
            "Teaching sum-constant labelings and constraint propagation",
            "A small model of balanced numbering across objects and connections",
            "Benchmarking permutation search with early edge pruning",
        ],
        references: [
            "A. Kotzig and A. Rosa, Magic Valuations of Finite Graphs, Canadian Mathematical Bulletin, 1970",
            "H. Enomoto, A. Llado, T. Nakamigawa, and G. Ringel, Super Edge-Magic Graphs, SUT Journal of Mathematics, 1998",
            "J. A. Gallian, A Dynamic Survey of Graph Labeling, Electronic Journal of Combinatorics, DS6",
        ],
        workedExample:
            "On the triangle A-B-C, label the vertices A=1, B=3, C=5 and the edges A-B=6, B-C=2, C-A=4. Every edge sum is 10, and the six labels 1 through 6 are used exactly once, so the triangle is edge-magic with magic sum 10.",
    },
};

export default module;
