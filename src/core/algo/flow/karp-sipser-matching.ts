/**
 * karp-sipser-matching.ts - Karp-Sipser Greedy Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Karp and Sipser observed that a vertex of degree one has a safe partner:
 * some maximum matching always uses that edge. The algorithm therefore keeps
 * matching leaves to their only neighbor and deleting both endpoints. When no
 * leaf remains it falls back to a heuristic choice, matching a maximum-degree
 * vertex with a maximum-degree neighbor. On trees the leaf phase alone is
 * exact; on general graphs the result is a maximal matching, so it is always
 * at least half of the maximum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * E) with a linear degree scan per matched edge
 *   Space: O(V + E) for the adjacency sets and the matching
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current vertex or edge is YELLOW (comparing / active).
 *   - Degree-one vertices are ORANGE (highlight).
 *   - Matched edges are GREEN (sorted); removed vertices are GRAY (visited).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["B", "C"],
    ["C", "D"],
    ["D", "B"],
    ["A", "B"],
    ["A", "F"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = Array.isArray(task.vertices) && task.vertices.length > 0 ? task.vertices : DEFAULT_VERTICES;
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const vertexSet = new Set(vertices);

    const edges: Array<[string, string]> = [];
    for (const pair of rawEdges) {
        const a = String(pair[0]);
        const b = String(pair[1]);
        if (a === b || !vertexSet.has(a) || !vertexSet.has(b)) continue;
        edges.push([a, b]);
    }

    const adjacency = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    for (const [a, b] of edges) {
        adjacency.get(a)?.add(b);
        adjacency.get(b)?.add(a);
    }

    const matched = new Set<string>();
    const removed = new Set<string>();
    const pairs: Array<[string, string]> = [];
    const matchedEdge = new Set<string>();
    let active: string[] = [];
    let focus: [string, string] | null = null;
    let step = 0;

    const edgeKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((v) => {
            let state: EntityState = "unvisited";
            if (matched.has(v)) state = "sorted";
            else if (removed.has(v)) state = "visited";
            else if (active.includes(v)) state = "comparing";
            else if ((adjacency.get(v)?.size ?? 0) === 1) state = "highlight";
            return {
                id: `node-${v}`,
                type: "node" as const,
                label: matched.has(v) ? `${v} matched` : v,
                value: v,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: v, degree: adjacency.get(v)?.size ?? 0 },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([a, b], index) => {
            const key = edgeKey(a, b);
            let state: EntityState = "idle";
            if (matchedEdge.has(key)) state = "sorted";
            else if (focus && edgeKey(focus[0], focus[1]) === key) state = "comparing";
            return {
                id: `edge-${index}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state,
                directed: false,
            };
        });
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                matching: pairs.length,
                pairs: pairs.map(([a, b]) => `${a}-${b}`),
                alive: [...adjacency.values()].filter((set) => set.size > 0).length,
                removed: removed.size,
            },
        };
    };

    yield frame(`Karp-Sipser on ${vertices.length} vertices and ${edges.length} edges: start with an empty matching.`, 0);

    for (;;) {
        const alive = vertices.filter((v) => (adjacency.get(v)?.size ?? 0) > 0);
        if (alive.length === 0) break;
        yield frame(`While edges remain (${alive.length} active vertices), look for a leaf.`, 1);

        active = [];
        focus = null;
        const leaves = alive.filter((v) => (adjacency.get(v)?.size ?? 0) === 1).sort();
        for (const leaf of leaves) active.push(leaf);
        yield frame(
            leaves.length > 0
                ? `Degree-one vertices found: ${leaves.join(", ")}.`
                : "No degree-one vertex remains, so the forced phase is over.",
            2,
        );

        let u: string;
        let v: string;
        if (leaves.length > 0) {
            u = leaves[0] as string;
            v = [...(adjacency.get(u) ?? new Set<string>())][0] as string;
            active = [u, v];
            focus = [u, v];
            yield frame(`Match leaf ${u} with its only neighbor ${v}; this edge is safe.`, 3);
        } else {
            u = alive
                .slice()
                .sort((a, b) => (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0) || a.localeCompare(b))[0] as string;
            active = [u];
            yield frame(`No leaf exists; choose maximum-degree vertex ${u}.`, 4);
            v = [...(adjacency.get(u) ?? new Set<string>())]
                .slice()
                .sort((a, b) => (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0) || a.localeCompare(b))[0] as string;
            active = [u, v];
            focus = [u, v];
            yield frame(`Match ${u} with maximum-degree neighbor ${v}.`, 5);
        }

        matched.add(u);
        matched.add(v);
        matchedEdge.add(edgeKey(u, v));
        pairs.push([u, v]);
        for (const neighbor of [...(adjacency.get(u) ?? new Set<string>())]) adjacency.get(neighbor)?.delete(u);
        for (const neighbor of [...(adjacency.get(v) ?? new Set<string>())]) adjacency.get(neighbor)?.delete(v);
        adjacency.get(u)?.clear();
        adjacency.get(v)?.clear();
        removed.add(u);
        removed.add(v);
        active = [];
        focus = null;
        yield frame(`Remove ${u} and ${v} and all incident edges; matching size is ${pairs.length}.`, 6);
    }

    yield frame(
        `Done: Karp-Sipser produced a matching of size ${pairs.length}: ${pairs.map(([a, b]) => `${a}-${b}`).join(", ") || "none"}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "karp-sipser-matching",
    name: "Karp-Sipser Matching",
    category: "flow",
    complexity: { time: "O(V * E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty matching and the active graph",
        "while at least one edge remains",
        "if some vertex has degree one",
        "match it with its only neighbor (forced and safe)",
        "otherwise pick a vertex of maximum degree",
        "match it with a maximum-degree neighbor",
        "remove both endpoints and all their edges",
        "done: report the matching size",
    ],
    education: {
        intuition:
            "A leaf has no choice: whichever maximum matching exists, some maximum matching pairs it with its only neighbor. Repeatedly doing that shrinks the graph without losing optimality. On a general graph the process eventually leaves a core with no leaves, where a greedy maximum-degree choice is a heuristic; every choice still yields a maximal matching, which is at least half of the optimum.",
        invariants: [
            "The selected edges never share an endpoint.",
            "Every forced leaf edge belongs to some maximum matching of the remaining graph.",
            "When no edges remain, the matching is maximal.",
        ],
        correctness:
            "Matching a leaf to its neighbor is safe because any maximum matching either contains that edge or can exchange the neighbor's edge for it without changing its size. After the forced phase no leaf remains, so the chosen edge is simply removed and the invariant weakens to a maximal matching. Since a maximal matching cannot be extended, its size is at least half of a maximum matching, and on trees the exchange argument repeats until the forest is empty, leaving an exact maximum.",
        complexityRationale:
            "Each matched edge scans at most V vertices for degrees and clears at most E adjacency entries in total, giving O(V * E) time. The adjacency sets hold 2E entries and the matching holds O(V) pairs, for O(V + E) space.",
        uses: [
            "Fast approximate maximum matching on sparse graphs",
            "Initial matching to warm-start exact blossom solvers",
            "Kernelization before exact matching in parameterized solvers",
        ],
        references: [
            "R. M. Karp and M. Sipser, Maximum Matchings in Sparse Random Graphs, 1981",
            "S. Hougardy and D. E. Vinkemeier, Approximating Maximum Matchings in Sparse Graphs, 2006",
        ],
        workedExample:
            "The default graph is a triangle B-C-D with a two-edge tail A-F hanging off B. The leaf F is matched to A first, which removes the tail. The triangle that remains has no leaf, so B is matched to C by the heuristic, leaving D isolated. The final matching has two edges and is maximal.",
    },
};

export default module;
