/**
 * minimum-2-vertex-connected-spanning-subgraph.ts – Minimum 2-Vertex-Connected
 * Spanning Subgraph (Branch and Bound)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A 2-vertex-connected graph stays connected after any single vertex is
 * removed. Finding the cheapest spanning subgraph with that property is
 * NP-hard, so this module searches the include/exclude tree of edges in
 * increasing weight order and prunes aggressively:
 *
 *   - a branch dies when its cost already meets the best solution,
 *   - a branch dies when some vertex can no longer reach degree two,
 *   - a leaf is accepted only if every vertex removal leaves the rest connected.
 *
 * The result is exact for the small graphs the visualizer uses, and the
 * incumbents make the search far smaller than 2^E in practice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E · (V + E)) worst case, much less with pruning
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under consideration is YELLOW (comparing).
 *   - Included edges are GREEN (sorted); the incumbent is CYAN (path).
 *   - Vertices that would drop below degree two flash RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every accepted subgraph survives removal of each single vertex.
 *   - The bound is admissible, so the incumbent is the true optimum.
 *   - At least n edges are needed for n ≥ 3 vertices.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type WeightedEdge = [string, string, number];

interface ConnectivityInput {
    vertices?: string[];
    edges?: WeightedEdge[];
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: WeightedEdge[] = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["C", "D", 1],
    ["D", "E", 2],
    ["E", "A", 1],
    ["A", "C", 4],
    ["B", "D", 4],
    ["C", "E", 4],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConnectivityInput | null) ?? {};
    const vertices = task.vertices ?? DEFAULT_VERTICES;
    const edgeList = task.edges ?? DEFAULT_EDGES;
    const n = vertices.length;
    const vertexIndex = new Map(vertices.map((vertex, index) => [vertex, index]));
    const indexed = edgeList.map(([u, v, w], index) => ({
        index,
        a: vertexIndex.get(u) ?? 0,
        b: vertexIndex.get(v) ?? 0,
        w,
    }));
    indexed.sort((x, y) => x.w - y.w || x.index - y.index);

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, w], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    const selected = new Array<boolean>(edgeList.length).fill(false);
    let best = Infinity;
    let bestSet: number[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        current = -1,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const copy = { ...node, metadata: { ...node.metadata } };
            copy.state = "idle" as EntityState;
            return copy;
        });
        const framedEdges = edges.map((edge, index) => {
            const copy = { ...edge };
            if (index === current) copy.state = "comparing";
            else if (selected[index]) copy.state = "sorted";
            else if (bestSet.includes(index)) copy.state = "path";
            else copy.state = "idle";
            return copy;
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: framedEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                best: Number.isFinite(best) ? best : "none",
                size: selected.filter(Boolean).length,
                chosen: selected.map((value, index) => (value ? index : -1)).filter((index) => index >= 0),
                bestEdges: bestSet,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    const degrees = (): number[] => {
        const degree = new Array<number>(n).fill(0);
        for (const edge of indexed) {
            if (selected[edge.index]) {
                degree[edge.a] = (degree[edge.a] ?? 0) + 1;
                degree[edge.b] = (degree[edge.b] ?? 0) + 1;
            }
        }
        return degree;
    };

    const isTwoVertexConnected = (): boolean => {
        if (n <= 2) {
            const degree = degrees();
            return degree.every((value) => value >= 1);
        }
        for (let removed = -1; removed < n; removed += 1) {
            const first = Array.from({ length: n }, (_, index) => index).find((index) => index !== removed);
            if (first === undefined) continue;
            const seen = new Set<number>([first]);
            const queue = [first];
            while (queue.length > 0) {
                const vertex = queue.shift() as number;
                for (const edge of indexed) {
                    if (!selected[edge.index]) continue;
                    if (edge.a === removed || edge.b === removed) continue;
                    const other = edge.a === vertex ? edge.b : edge.b === vertex ? edge.a : -1;
                    if (other >= 0 && !seen.has(other)) {
                        seen.add(other);
                        queue.push(other);
                    }
                }
            }
            for (let vertex = 0; vertex < n; vertex += 1) {
                if (vertex !== removed && !seen.has(vertex)) return false;
            }
        }
        return true;
    };

    yield snap(
        `Minimum 2-vertex-connected spanning subgraph on ${n} vertices and ${edgeList.length} edges; edges sorted by weight.`,
        0,
        -1,
        { order: indexed.map((edge) => edge.index) },
    );

    function* search(position: number, cost: number): Generator<VisualFrame, void, unknown> {
        // Admissible bound: enough edges to span with minimum degree two.
        const remaining = indexed.slice(position);
        const need = Math.max(0, n - selected.filter(Boolean).length);
        let bound = cost;
        for (let k = 0; k < need && k < remaining.length; k += 1) bound += remaining[k]?.w ?? 0;

        if (bound >= best) {
            yield snap(
                `Prune at cost ${cost}: the bound ${bound} cannot beat the incumbent ${Number.isFinite(best) ? best : "∞"}.`,
                2,
                -1,
                { cost, bound },
            );
            return;
        }

        // Degree test: a vertex with no hope of reaching degree two kills it.
        const degree = degrees();
        let starved = -1;
        for (let vertex = 0; vertex < n; vertex += 1) {
            const reachable = remaining.filter((edge) => edge.a === vertex || edge.b === vertex).length;
            if ((degree[vertex] ?? 0) + reachable < 2) {
                starved = vertex;
                break;
            }
        }
        if (starved >= 0) {
            const reachable = remaining.filter((edge) => edge.a === starved || edge.b === starved).length;
            yield snap(
                `Prune at cost ${cost}: vertex ${vertices[starved]} can reach degree at most ${(degree[starved] ?? 0) + reachable}.`,
                3,
                -1,
                { cost, vertex: vertices[starved] ?? "" },
            );
            return;
        }
        if (position === 0) {
            yield snap(
                `Degree check passes: every vertex can still reach degree two from the remaining edges.`,
                3,
                -1,
                { cost },
            );
        }

        if (position === indexed.length) {
            const feasible = isTwoVertexConnected();
            yield snap(
                feasible
                    ? `Leaf with ${selected.filter(Boolean).length} edges and cost ${cost}: removing any vertex keeps the rest connected.`
                    : `Leaf with ${selected.filter(Boolean).length} edges and cost ${cost}: some vertex removal disconnects the graph.`,
                4,
                -1,
                { cost, feasible },
            );
            if (feasible && cost < best) {
                best = cost;
                bestSet = selected.map((value, index) => (value ? index : -1)).filter((index) => index >= 0);
                yield snap(`New incumbent: ${best} using edges ${bestSet.join(", ")}.`, 5, -1, { cost, best });
            }
            return;
        }

        const edge = indexed[position] as (typeof indexed)[number];
        selected[edge.index] = true;
        yield snap(
            `Include edge ${edge.index} (${vertices[edge.a]}-${vertices[edge.b]}, weight ${edge.w}).`,
            1,
            edge.index,
            { cost: cost + edge.w },
        );
        yield* search(position + 1, cost + edge.w);
        selected[edge.index] = false;

        yield snap(`Skip edge ${edge.index} (${vertices[edge.a]}-${vertices[edge.b]}).`, 1, edge.index, { cost });
        yield* search(position + 1, cost);
    }

    yield* search(0, 0);

    yield snap(
        Number.isFinite(best)
            ? `Done: the minimum 2-vertex-connected spanning subgraph costs ${best} with edges ${bestSet.join(", ")}.`
            : "Done: no 2-vertex-connected spanning subgraph exists.",
        6,
        -1,
        { best: Number.isFinite(best) ? best : "none" },
    );
}

const module: AlgorithmModule = {
    id: "minimum-2-vertex-connected-spanning-subgraph",
    name: "Minimum 2-Vertex-Connected Spanning Subgraph",
    category: "mst",
    complexity: { time: "O(2^E (V+E))", space: "O(V+E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "sort edges by weight; best ← ∞",
        "branch on the next edge: include it or skip it",
        "prune when the cost bound already reaches best",
        "prune when some vertex can no longer reach degree two",
        "at a leaf, test that removing any single vertex keeps the rest connected",
        "record the cheapest feasible subgraph",
        "done: best is the minimum 2-vertex-connected spanning subgraph",
    ],
    education: {
        intuition:
            "A minimum spanning tree is not enough here: every leaf of a tree disappears as a cut vertex when you remove its neighbor. The cheapest 2-vertex-connected subgraph needs redundancy, so the search trades extra edges against lower-weight ones. Degree two is a necessary condition for every vertex, which gives a cheap pruning rule, and a final connectivity check after each vertex removal certifies a leaf.",
        invariants: [
            "Every edge subset is considered exactly once by the include/skip branches.",
            "The bound never exceeds the true best completion of a branch, so pruning is safe.",
            "The incumbent is always a feasible 2-vertex-connected spanning subgraph.",
        ],
        correctness:
            "The search enumerates every subset of edges exactly once by deciding include or skip in a fixed order. A branch is cut only when its cost plus the cheapest possible completion cannot beat the incumbent, or when a vertex provably cannot reach degree two, and neither can lead to a better feasible solution. A leaf is accepted exactly when removing any vertex leaves the remaining graph connected, which is the definition of 2-vertex-connectivity. Taking the minimum over accepted leaves therefore yields the optimum.",
        complexityRationale:
            "There are 2^E subsets in the worst case, and each leaf check does n breadth-first searches over O(V+E) edges, giving O(2^E(V+E)). The pruning rules usually cut most branches on small dense graphs. Storage is the graph plus the selection array, O(V+E).",
        uses: [
            "Designing fault-tolerant communication or power networks",
            "Teaching the difference between edge and vertex connectivity",
            "A small exact baseline for comparing 2-connected approximations",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability, NP-hardness of minimum 2-connected spanning subgraph",
            "Khuller and Vishkin, Biconnectivity Approximations and Graph Carousels, SIAM J. Computing 1993",
            "Hopcroft and Tarjan, Dividing a Graph into Triconnected Components, 1973",
        ],
        workedExample:
            "On a five-cycle A-B-C-D-E-A every vertex has degree two and removing one vertex leaves a path on four vertices, so the cycle is feasible with cost the sum of its edge weights. Adding a chord can replace two heavier cycle edges by one lighter one, and the search compares both incumbents before settling on the cheaper.",
    },
};

export default module;
