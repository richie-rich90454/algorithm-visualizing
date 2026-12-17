/**
 * graph-kth-power.ts - Build the k-th power of a graph.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The k-th power G^k keeps every vertex of G and joins two vertices whenever
 * their distance in G is at most k. Equivalently, each vertex is expanded by a
 * breadth-first search truncated at depth k, and every reached vertex becomes
 * a neighbor. For k = 1 the power is the original graph; once k reaches the
 * diameter the power is the complete graph on each connected component.
 *
 * Powers show up whenever "within k steps" is the natural relation: radio
 * channel assignment, distance-k domination, parallel machine scheduling,
 * and the fact that the square of a tree is chordal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V(V + E)) - one bounded BFS per vertex
 *   Space: O(V^2) for the power adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The BFS source is YELLOW (comparing).
 *   - Vertices reached within k steps are ORANGE (visited).
 *   - The vertex currently expanded is BLUE (active).
 *   - New power edges turn BLUE (path); original edges stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - u and v are adjacent in G^k exactly when their G-distance is at most k.
 *   - G^k contains G as a subgraph.
 *   - G^k is connected on every connected component of G.
 *   - For k at least the diameter, G^k is complete on that component.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D", "E"],
    C: ["A", "F"],
    D: ["B"],
    E: ["B"],
    F: ["C"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; k?: number } | null) ?? {};
    const provided = task.graph;
    const raw = provided && Object.keys(provided).length > 0 ? provided : DEFAULT_ADJACENCY;
    const k = Math.max(
        1,
        Math.floor(typeof task.k === "number" && Number.isFinite(task.k) ? task.k : 2),
    );

    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])];
    if (labels.length === 0) {
        labels.push("A");
    }
    const indexOf = new Map(labels.map((label, index) => [label, index]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const original = new Set<string>();
    const keyOf = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
    for (const [u, neighbors] of Object.entries(raw)) {
        const iu = indexOf.get(u);
        if (iu === undefined || !Array.isArray(neighbors)) {
            continue;
        }
        for (const v of neighbors) {
            const iv = indexOf.get(v);
            if (iv === undefined) {
                continue;
            }
            if (!adjacency[iu].includes(iv)) {
                adjacency[iu].push(iv);
            }
            if (!adjacency[iv].includes(iu)) {
                adjacency[iv].push(iu);
            }
            original.add(keyOf(u, v));
        }
    }
    for (const list of adjacency) {
        list.sort((a, b) => a - b);
    }

    const symmetric: Record<string, string[]> = {};
    for (let v = 0; v < n; v += 1) {
        symmetric[labels[v] as string] = (adjacency[v] ?? []).map((w) => labels[w] as string);
    }
    const nodes = makeGraphNodes(labels);
    const visualEdges = makeGraphEdges(symmetric);
    const nodeState = new Map<string, EntityState>(labels.map((label) => [label, "unvisited"]));
    const edgeState = new Map<string, EntityState>();

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeState.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: visualEdges.map((edge) => ({
            ...edge,
            state:
                edgeState.get(
                    keyOf(edge.sourceId.replace("node-", ""), edge.targetId.replace("node-", "")),
                ) ?? "idle",
        })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap(`Read the graph and the exponent k = ${k}.`, 0, {
        vertices: n,
        originalEdges: original.size,
        k,
    });
    step += 1;

    const powerEdges = new Set<string>(original);
    let added = 0;

    for (const source of labels) {
        for (const label of labels) {
            nodeState.set(label, "unvisited");
        }
        nodeState.set(source, "comparing");
        yield snap(`Start a breadth-first search from ${source}, limited to depth ${k}.`, 1, {
            source,
            k,
        });
        step += 1;

        const distance = new Map<string, number>([[source, 0]]);
        const queue: string[] = [source];
        for (let head = 0; head < queue.length; head += 1) {
            const current = queue[head] as string;
            const depth = distance.get(current) ?? 0;
            if (depth >= k) {
                continue;
            }
            const currentIndex = indexOf.get(current) as number;
            for (const neighborIndex of adjacency[currentIndex] ?? []) {
                const neighbor = labels[neighborIndex] as string;
                if (distance.has(neighbor)) {
                    continue;
                }
                const nextDepth = depth + 1;
                distance.set(neighbor, nextDepth);
                queue.push(neighbor);
                nodeState.set(neighbor, "visited");
                nodeState.set(current, "active");
                const key = keyOf(source, neighbor);
                const isNew = !powerEdges.has(key);
                if (isNew) {
                    powerEdges.add(key);
                    added += 1;
                    edgeState.set(key, "path");
                }
                yield snap(
                    `${neighbor} is at distance ${nextDepth} from ${source}, so ${
                        isNew ? "a new power edge is added" : "the edge already exists"
                    }.`,
                    2,
                    { source, target: neighbor, distance: nextDepth, added: isNew },
                );
                step += 1;
                if (isNew) {
                    yield snap(`Add ${key} to G^${k}.`, 3, { edge: key, total: powerEdges.size });
                    step += 1;
                }
            }
        }
    }

    for (const label of labels) {
        nodeState.set(label, "sorted");
    }
    yield snap(`Every source has been expanded; G^${k} is complete.`, 4, {
        edges: powerEdges.size,
        added,
    });
    step += 1;

    const sorted = [...powerEdges].sort();
    yield snap(`G^${k} has ${sorted.length} edge(s): ${added} beyond the original graph.`, 5, {
        edges: sorted,
        added,
        originalEdges: original.size,
    });
}

const module: AlgorithmModule = {
    id: "graph-kth-power",
    name: "Graph k-th Power",
    category: "graph",
    complexity: { time: "O(V(V + E))", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_ADJACENCY, k: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the exponent k",
        "for each source vertex, run a breadth-first search to depth k",
        "every vertex reached within k steps is a neighbor in G^k",
        "add the undirected edge when it is not already present",
        "continue until every source has been expanded",
        "report the edge set of G^k",
    ],
    education: {
        intuition:
            "Replace 'one step away' with 'at most k steps away'. Running a shallow breadth-first search from every vertex discovers exactly those pairs, so the power graph is the original graph plus a shortcut for every path of length at most k. When k grows, more shortcuts appear, and at the diameter the component becomes a clique.",
        invariants: [
            "Every original edge belongs to G^k because its distance is 1.",
            "A pair enters G^k only when a path of at most k edges connects it.",
            "The bounded BFS from a source visits vertices in nondecreasing distance.",
            "Distances are computed in G, never in the growing power graph.",
        ],
        correctness:
            "A breadth-first search finds shortest paths, so it reaches a vertex at depth d exactly when the graph distance is d. Truncating at depth k therefore reaches exactly the vertices at distance at most k, and the algorithm adds exactly those pairs. Conversely, if a pair has graph distance at most k, the BFS from either endpoint reaches the other within the limit and the pair is added. Hence the final edge set is precisely the definition of G^k.",
        complexityRationale:
            "Each of the V sources runs a BFS that touches each edge at most once, so the total time is O(V(V + E)). The distance map is O(V) per source and the power adjacency stores O(V^2) possible edges, giving O(V^2) space.",
        uses: [
            "Frequency assignment where transmitters within k hops conflict",
            "Distance-k dominating sets and clustering on graphs",
            "Modeling k-step reachability in communication and social networks",
            "Explaining why the square of a tree is chordal",
        ],
        references: [
            "C. Berge, Graphs and Hypergraphs, North-Holland, 1973",
            "A. Brandstadt, V. B. Le, and J. P. Spinrad, Graph Classes: A Survey, SIAM, 1999",
            "M. C. Golumbic, Algorithmic Graph Theory and Perfect Graphs, Academic Press, 1980",
        ],
        workedExample:
            "In the default tree, A reaches D and E in two steps through B, and F in two steps through C. Those pairs are added to G^2, while D and C stay nonadjacent because their distance is three. The farthest pair is D and F, four edges apart, so G^4 becomes the complete graph on its six vertices.",
    },
};

export default module;
