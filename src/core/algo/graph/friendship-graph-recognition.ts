/**
 * friendship-graph-recognition.ts – Recognizing windmills of triangles.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A friendship graph (also called a windmill) is a collection of triangles
 * that all share one common center vertex. The friendship theorem says that a
 * finite graph is a friendship graph exactly when every two distinct vertices
 * have precisely one common neighbor. That gives a direct recognition test:
 * enumerate every vertex pair, intersect their neighborhoods, and reject as
 * soon as some intersection does not have size one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V² · Δ) with adjacency sets, or O(V³) with a matrix
 *   Space: O(V + E) for the adjacency structure
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under test is YELLOW (active).
 *   - Shared neighbors are PURPLE (comparing).
 *   - Edges from the pair to a shared neighbor are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every accepted graph has an odd number of vertices and even degree.
 *   - A graph with a pair that has zero or two or more common neighbors is
 *     rejected immediately.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface FriendshipInput {
    vertices?: string[];
    edges?: Array<[string, string]>;
}

const DEFAULT_VERTICES = ["0", "1", "2", "3", "4"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["0", "1"],
    ["1", "2"],
    ["2", "0"],
    ["0", "3"],
    ["3", "4"],
    ["4", "0"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FriendshipInput | null) ?? {};
    const vertices = Array.isArray(task.vertices) && task.vertices.length > 0
        ? [...new Set(task.vertices.map(String))]
        : DEFAULT_VERTICES;
    const allowed = new Set(vertices);
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const pairs = rawEdges
        .filter((edge) => Array.isArray(edge) && edge.length === 2)
        .map(([a, b]) => [String(a), String(b)] as [string, string])
        .filter(([a, b]) => a !== b && allowed.has(a) && allowed.has(b));

    const neighbors = new Map<string, Set<string>>(vertices.map((vertex) => [vertex, new Set()]));
    for (const [a, b] of pairs) {
        neighbors.get(a)?.add(b);
        neighbors.get(b)?.add(a);
    }

    const edges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (const [a, b] of pairs) {
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push({
            id: `edge-${key}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }

    const baseNodes: VisualEntity[] = vertices.map((label) => ({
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

    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
    const edgeKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

    let step = 0;
    const frame = (
        nodeState: Map<string, VisualEntity["state"]>,
        edgeState: Map<string, VisualEntity["state"]>,
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: baseNodes.map((node) => ({
            ...node,
            state: nodeState.get(node.id) ?? "unvisited",
        })),
        edges: edges.map((edge) => ({
            ...edge,
            state: edgeState.get(edge.id) ?? "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        new Map(baseNodes.map((node) => [node.id, "active"])),
        new Map(),
        `Read the undirected graph: ${vertices.length} vertices and ${edges.length} edges.`,
        0,
        { vertices: vertices.length, edges: edges.length },
    );

    let accepted = true;
    let failingPair: [string, string] | null = null;

    outer: for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            const u = vertices[i];
            const v = vertices[j];
            const nodeState = new Map<string, VisualEntity["state"]>();
            nodeState.set(`node-${u}`, "active");
            nodeState.set(`node-${v}`, "active");

            yield frame(
                nodeState,
                new Map(),
                `Check the pair (${u}, ${v}).`,
                1,
                { pair: [u, v] },
            );

            const shared = [...(neighbors.get(u) ?? [])]
                .filter((candidate) => neighbors.get(v)?.has(candidate))
                .sort();
            for (const vertex of shared) {
                nodeState.set(`node-${vertex}`, "comparing");
            }
            const edgeState = new Map<string, VisualEntity["state"]>();
            for (const vertex of shared) {
                for (const end of [u, v]) {
                    const id = `edge-${edgeKey(end, vertex)}`;
                    if (edgeById.has(id)) {
                        edgeState.set(id, "path");
                    }
                }
            }

            yield frame(
                nodeState,
                edgeState,
                `Common neighbors of ${u} and ${v}: ${shared.length === 0 ? "none" : shared.join(", ")}.`,
                2,
                { pair: [u, v], common: shared, count: shared.length },
            );

            if (shared.length !== 1) {
                accepted = false;
                failingPair = [u, v];
                yield frame(
                    nodeState,
                    edgeState,
                    `The pair (${u}, ${v}) has ${shared.length} common neighbor(s), not exactly one: reject.`,
                    3,
                    { pair: [u, v], count: shared.length, accepted: false },
                );
                break outer;
            }

            yield frame(
                nodeState,
                edgeState,
                `The pair (${u}, ${v}) has exactly one common neighbor: it passes.`,
                3,
                { pair: [u, v], count: 1, accepted: true },
            );
        }
    }

    if (accepted) {
        yield frame(
            new Map(baseNodes.map((node) => [node.id, "visited"])),
            new Map(edges.map((edge) => [edge.id, "path"])),
            "Every pair has exactly one common neighbor, so the graph is a friendship graph.",
            4,
            { accepted: true },
        );
    }

    yield frame(
        new Map(baseNodes.map((node) => [node.id, accepted ? "path" : "error"])),
        new Map(),
        accepted
            ? "Done: the graph is a windmill of triangles sharing one center."
            : `Done: rejected because of the pair (${failingPair?.[0]}, ${failingPair?.[1]}).`,
        5,
        { accepted },
    );
}

const module: AlgorithmModule = {
    id: "friendship-graph-recognition",
    name: "Friendship Graph Recognition",
    category: "graph",
    complexity: { time: "O(V² · Δ)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the undirected graph as an adjacency map",
        "for every pair of distinct vertices u, v",
        "common ← the set of neighbors shared by u and v",
        "if common does not have exactly one element, reject the graph",
        "if every pair has exactly one common neighbor, accept",
        "done: accepted graphs are windmills of triangles sharing a center",
    ],
    education: {
        intuition:
            "In a windmill every pair of vertices sees exactly one triangle corner: two vertices in the same triangle share the third one, and vertices from different triangles share the center. The friendship theorem turns that observation around: if every pair shares exactly one neighbor, the graph must be a windmill.",
        invariants: [
            "Pairs are examined in a fixed order until a failure is found.",
            "A single pair with zero or at least two common neighbors is enough to reject.",
            "Acceptance means every one of the C(V,2) pairs passed the size-one test.",
        ],
        correctness:
            "A windmill clearly satisfies the common-neighbor condition. Conversely, the friendship theorem (Erdős, Rényi and Sós) states that any finite graph in which every two vertices have exactly one common neighbor consists of triangles sharing a single center vertex. The loop tests exactly that hypothesis, so it accepts precisely the friendship graphs.",
        complexityRationale:
            "There are O(V²) vertex pairs. Intersecting two adjacency sets costs O(Δ) with hash sets, giving O(V²·Δ) time, or O(V) per pair with a matrix, giving O(V³). The adjacency structure needs O(V + E) space.",
        uses: [
            "Detecting cluster graphs with a shared hub",
            "Teaching the friendship theorem and common-neighbor arguments",
            "Sanity checks for triangle-based network motifs",
        ],
        references: [
            "Erdős, Rényi and Sós, On a Problem of Graph Theory, Studia Scientiarum Mathematicarum Hungarica, 1966",
            "West, Introduction to Graph Theory, Section 1.3",
        ],
        workedExample:
            "Two triangles sharing vertex 0 on vertices 0,1,2,3,4: the pair (1,2) shares 0, the pair (1,3) shares 0, and the pair (0,1) shares 2. Every pair has exactly one shared neighbor, so the graph is accepted.",
    },
};

export default module;
