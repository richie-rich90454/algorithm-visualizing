/**
 * antimagic-labeling.ts - Antimagic Edge Labeling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An antimagic labeling assigns the distinct labels 1, 2, ..., m to the m
 * edges of a graph so that the sums of labels seen at the vertices are all
 * different. The vertex sum is the total of the labels on incident edges, so
 * a vertex of degree d combines d labels. The antimagic labeling conjecture
 * of Hartsfield and Ringel says every connected graph except K2 admits one.
 * This module searches label permutations in lexicographic order and stops at
 * the first assignment with pairwise distinct vertex sums.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m! (V + E)) - every permutation is scored in the worst case
 *   Space: O(V + E) for the graph and the current labeling
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges carry their assigned label as the edge label.
 *   - Vertices with a repeated sum are YELLOW (comparing) and flagged RED.
 *   - Vertices with unique sums are BLUE (visited).
 *   - The winning labeling turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The labels are a permutation of 1..m, so no label repeats.
 *   - Isolated vertices have sum 0 and would collide with each other.
 *   - A successful labeling certifies that the graph is antimagic.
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
    ["A", "C"],
];

function permutationsOf(values: number[]): number[][] {
    if (values.length <= 1) {
        return [values];
    }
    const result: number[][] = [];
    for (let i = 0; i < values.length; i += 1) {
        const rest = [...values.slice(0, i), ...values.slice(i + 1)];
        for (const tail of permutationsOf(rest)) {
            result.push([values[i] as number, ...tail]);
        }
    }
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
    }

    const nodeState = new Map<string, EntityState>(vertices.map((vertex) => [vertex, "unvisited"]));
    const edgeState = new Map<string, EntityState>(
        edges.map(([u, v]) => [`edge-${u}-${v}`, "idle"]),
    );
    const edgeLabel = new Map<string, string>(edges.map(([u, v]) => [`edge-${u}-${v}`, ""]));
    const vertexSum = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node" as const,
            label: `${vertex}:${vertexSum.get(vertex) ?? 0}`,
            value: vertexSum.get(vertex) ?? 0,
            state: nodeState.get(vertex) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex, sum: vertexSum.get(vertex) ?? 0 },
        }));
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => {
            const id = `edge-${u}-${v}`;
            return {
                id,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: edgeLabel.get(id) ?? "",
                state: edgeState.get(id) ?? "idle",
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const reset = (): void => {
        for (const vertex of vertices) {
            nodeState.set(vertex, "unvisited");
            vertexSum.set(vertex, 0);
        }
        for (const [u, v] of edges) {
            edgeState.set(`edge-${u}-${v}`, "idle");
            edgeLabel.set(`edge-${u}-${v}`, "");
        }
    };

    yield snapshot(
        `Read the graph: ${vertices.length} vertices and ${edges.length} edges to label.`,
        0,
        { vertices: vertices.length, edges: edges.length },
    );

    const labels = Array.from({ length: edges.length }, (_, i) => i + 1);
    // shortcut: permutations are m! in count and all are materialized, so cap m.
    if (edges.length > 6) {
        yield snapshot(
            `Input has ${edges.length} edges; the exact permutation search is capped at 6, so no antimagic decision is made.`,
            0,
            { antimagic: "undecided", capped: true, edges: edges.length },
        );
        return;
    }
    const permutations = permutationsOf(labels);
    let found: number[] | null = null;
    let attempted = 0;

    for (const permutation of permutations) {
        attempted += 1;
        reset();
        yield snapshot(`Try label order (${permutation.join(", ")}) on the edges.`, 1, {
            permutation,
            attempted,
        });

        for (let i = 0; i < edges.length; i += 1) {
            const [u, v] = edges[i] as [string, string];
            const label = permutation[i] as number;
            const id = `edge-${u}-${v}`;
            edgeLabel.set(id, String(label));
            edgeState.set(id, "active");
            vertexSum.set(u, (vertexSum.get(u) ?? 0) + label);
            vertexSum.set(v, (vertexSum.get(v) ?? 0) + label);
        }
        for (const vertex of vertices) {
            nodeState.set(vertex, "visited");
        }
        yield snapshot("Assign the labels and add each to both endpoints.", 2, {
            permutation,
            sums: Object.fromEntries(vertexSum),
        });

        const counts = new Map<number, number>();
        for (const vertex of vertices) {
            const sum = vertexSum.get(vertex) ?? 0;
            counts.set(sum, (counts.get(sum) ?? 0) + 1);
        }
        const duplicates = vertices.filter(
            (vertex) => (counts.get(vertexSum.get(vertex) ?? 0) ?? 0) > 1,
        );
        for (const vertex of duplicates) {
            nodeState.set(vertex, "error");
        }
        yield snapshot(
            duplicates.length === 0
                ? `Vertex sums: ${vertices.map((v) => `${v}=${vertexSum.get(v)}`).join(", ")} are distinct.`
                : `Vertex sums: ${vertices.map((v) => `${v}=${vertexSum.get(v)}`).join(", ")} repeat.`,
            3,
            { permutation, duplicates, sums: Object.fromEntries(vertexSum) },
        );

        if (duplicates.length > 0) {
            yield snapshot(`Reject: ${duplicates.join(", ")} share a sum with another vertex.`, 4, {
                permutation,
                duplicates,
            });
            continue;
        }

        found = permutation;
        for (const vertex of vertices) {
            nodeState.set(vertex, "sorted");
        }
        for (const [u, v] of edges) {
            edgeState.set(`edge-${u}-${v}`, "path");
        }
        yield snapshot(`Found an antimagic labeling: (${permutation.join(", ")}).`, 5, {
            permutation,
            sums: Object.fromEntries(vertexSum),
        });
        break;
    }

    if (found === null) {
        yield snapshot(`Done: no antimagic labeling exists among ${attempted} orderings.`, 6, {
            antimagic: false,
            attempted,
        });
        return;
    }

    yield snapshot(`Done: the graph is antimagic with labels (${found.join(", ")}).`, 6, {
        antimagic: true,
        labeling: found,
        attempted,
    });
}

const module: AlgorithmModule = {
    id: "antimagic-labeling",
    name: "Antimagic Labeling",
    category: "graph",
    complexity: { time: "O(m! (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and its m edges",
        "enumerate permutations of the labels 1..m",
        "assign the permutation to the edges",
        "compute each vertex sum of incident labels",
        "reject when two vertex sums agree",
        "otherwise record the first antimagic labeling",
        "done: report whether the graph is antimagic",
    ],
    education: {
        intuition:
            "Give every edge a different number. Each vertex then sees a total made of its incident numbers, and the goal is to make all those totals different. A graph is antimagic when such an assignment exists. Small graphs can be decided by trying every assignment, and the first success also gives a certificate that a human can check by adding.",
        invariants: [
            "The edge labels are always a permutation of 1..m, so no label repeats.",
            "A vertex sum equals the sum of the labels on its incident edges.",
            "Once a permutation has a repeated sum, no later edge of that permutation can change the verdict for it.",
        ],
        correctness:
            "The generator visits every permutation of the m labels exactly once. For each one it computes all vertex sums and accepts only when the sums are pairwise distinct. If it accepts, the labeling satisfies the definition. If it exhausts the list, no labeling exists, because every possible assignment was tested.",
        complexityRationale:
            "There are m! permutations. For each, assigning labels and summing at endpoints costs O(E), and checking the sums costs O(V). The graph, the current labels, and the sums are the only state kept, so working space is O(V + E) apart from the precomputed frames.",
        uses: [
            "Teaching the antimagic labeling conjecture and its certificates",
            "Benchmarking backtracking and permutation pruning",
            "A compact example of a constraint problem with an additive objective",
        ],
        references: [
            "N. Hartsfield and G. Ringel, Pearls in Graph Theory, Academic Press, 1990",
            "N. Alon, G. Kaplan, A. Lev, Y. Roditty, and R. Yuster, Dense graphs are antimagic, Journal of Graph Theory 47 (2004)",
            "J. A. Gallian, A dynamic survey of graph labeling, Electronic Journal of Combinatorics, DS6",
        ],
        workedExample:
            "On a path A-B-C-D with edge labels 1, 2, 3 in order, the sums are A=1, B=3, C=5, D=3, so the labeling fails because B and D both total 3. Swapping the last two labels to 1, 3, 2 gives A=1, B=4, C=5, D=2, all distinct, so the path is antimagic.",
    },
};

export default module;
