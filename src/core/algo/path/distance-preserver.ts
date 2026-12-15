/**
 * distance-preserver.ts – Distance Preserver for a Terminal Set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A distance preserver is a sparse subgraph that keeps every distance between
 * a chosen set of terminals exactly the same as in the full graph. It is the
 * exact, terminal-only cousin of a spanner: a spanner approximates all pairs,
 * while a preserver reproduces the terminal pairs perfectly.
 *
 * The construction has two phases:
 *
 *   1. Grow a shortest-path tree from every terminal and take the union of
 *      their edges. Every terminal-to-vertex shortest path survives, so all
 *      terminal-to-terminal distances are already preserved.
 *   2. Visit the candidate edges in order and try to delete each one. Keep the
 *      deletion only when re-running Dijkstra from every terminal shows no
 *      terminal distance grew.
 *
 * The result is inclusion-minimal: a kept edge was needed when it was tested,
 * and deleting more edges later can only increase distances further.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · |T| · (V² + E)) – one pruning pass per candidate edge
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Terminals are PURPLE (highlight); the current root is YELLOW.
 *   - Edges of the current shortest-path tree are BLUE (active).
 *   - Preserved candidate edges are GREEN (sorted).
 *   - An edge under test is YELLOW; a failed test flashes RED (swapped).
 *   - Final preserver edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Distances in the preserver are never below the original (it is a
 *     subgraph), so equality is checked against the original matrix.
 *   - Every kept edge is essential for at least one terminal pair.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type WeightedEdge = [string, string, number];

interface Neighbor {
    to: string;
    weight: number;
    edge: number;
}

const DEFAULT_EDGES: WeightedEdge[] = [
    ["A", "B", 1],
    ["B", "C", 1],
    ["C", "D", 1],
    ["B", "D", 5],
    ["A", "C", 4],
    ["C", "E", 1],
];

const DEFAULT_TERMINALS = ["A", "D"];

interface SearchResult {
    dist: Map<string, number>;
    parentEdge: Map<string, number>;
}

/**
 * The distance-preserver generator.
 *
 * @param input `{ edges: [from, to, weight][], terminals: string[] }`, with
 *        edges treated as undirected.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: WeightedEdge[]; terminals?: string[] } | null) ?? {};
    const edgeList: WeightedEdge[] = (task.edges ?? DEFAULT_EDGES).map(([u, v, w]) => [u, v, w]);
    const vertices = Array.from(new Set(edgeList.flatMap(([u, v]) => [u, v])));
    const terminals = (task.terminals ?? DEFAULT_TERMINALS).filter((terminal) => vertices.includes(terminal));
    const terminalSet = terminals.length > 0 ? terminals : vertices.slice(0, 1);

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(edgeList[index]?.[2] ?? 0),
        state: "idle" as const,
        directed: false,
    }));

    const adjacency = new Map<string, Neighbor[]>();
    edgeList.forEach(([u, v, weight], edge) => {
        const forward = adjacency.get(u) ?? [];
        forward.push({ to: v, weight, edge });
        adjacency.set(u, forward);
        const backward = adjacency.get(v) ?? [];
        backward.push({ to: u, weight, edge });
        adjacency.set(v, backward);
    });

    const dijkstra = (start: string, allowed: Set<number>): SearchResult => {
        const dist = new Map<string, number>(vertices.map((vertex) => [vertex, Infinity]));
        const parentEdge = new Map<string, number>();
        const settled = new Set<string>();
        dist.set(start, 0);
        for (;;) {
            let current: string | null = null;
            let best = Infinity;
            for (const vertex of vertices) {
                if (!settled.has(vertex) && (dist.get(vertex) ?? Infinity) < best) {
                    best = dist.get(vertex) ?? Infinity;
                    current = vertex;
                }
            }
            if (current === null) break;
            settled.add(current);
            for (const neighbor of adjacency.get(current) ?? []) {
                if (!allowed.has(neighbor.edge)) continue;
                const candidate = best + neighbor.weight;
                if (candidate < (dist.get(neighbor.to) ?? Infinity)) {
                    dist.set(neighbor.to, candidate);
                    parentEdge.set(neighbor.to, neighbor.edge);
                }
            }
        }
        return { dist, parentEdge };
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        edgeStates: Map<number, EntityState>,
        nodeStates: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                state: nodeStates.get(String(node.metadata["label"])) ?? "unvisited",
            })),
            edges: edges.map((edge, index) => ({
                ...edge,
                state: edgeStates.get(index) ?? "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const terminalStates = (extra: Map<string, EntityState> = new Map()): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        for (const terminal of terminalSet) states.set(terminal, "highlight");
        extra.forEach((state, vertex) => states.set(vertex, state));
        return states;
    };

    const allEdges = new Set(edgeList.map((_, index) => index));

    yield snap(
        `Distance preserver for terminals ${terminalSet.join(", ")} on ${vertices.length} vertices and ${edgeList.length} edges.`,
        0,
        new Map(),
        terminalStates(),
        { terminals: terminalSet.length, edges: edgeList.length },
    );

    // ----------------------------------------------------------------
    // Shortest-path tree from every terminal, then their union.
    // ----------------------------------------------------------------
    const original = new Map<string, number>();
    const trees: SearchResult[] = [];
    const union = new Set<number>();

    for (let index = 0; index < terminalSet.length; index += 1) {
        const terminal = terminalSet[index] as string;
        const result = dijkstra(terminal, allEdges);
        trees.push(result);
        for (const terminal2 of terminalSet) {
            original.set(`${terminal}|${terminal2}`, result.dist.get(terminal2) ?? Infinity);
        }
        const treeStates = new Map<number, EntityState>();
        result.parentEdge.forEach((edge) => {
            treeStates.set(edge, "active");
            union.add(edge);
        });
        yield snap(
            `Shortest-path tree from ${terminal}: ${result.parentEdge.size} tree edge(s) reach ${[...result.dist.values()].filter((value) => value < Infinity).length} vertex/vertices.`,
            1,
            treeStates,
            terminalStates(new Map([[terminal, "comparing"]])),
            { root: terminal, treeEdges: result.parentEdge.size },
        );
    }

    const unionStates = new Map<number, EntityState>();
    union.forEach((edge) => unionStates.set(edge, "sorted"));
    yield snap(
        `Union of the terminal trees has ${union.size} candidate edge(s); every terminal distance is already preserved.`,
        2,
        unionStates,
        terminalStates(),
        { candidates: union.size },
    );

    // ----------------------------------------------------------------
    // Greedy pruning with an exact distance check after each attempt.
    // ----------------------------------------------------------------
    const kept = new Set<number>(union);
    const order = [...union].sort((a, b) => a - b);
    const removed: number[] = [];
    let checks = 0;

    if (order.length === 0) {
        for (const line of [3, 4, 5]) {
            yield snap("No candidate edges to prune.", line, new Map(), terminalStates(), { candidates: 0 });
        }
    }

    for (const edge of order) {
        if (!kept.has(edge)) continue;
        kept.delete(edge);
        const attemptStates = new Map<number, EntityState>();
        kept.forEach((keptEdge) => attemptStates.set(keptEdge, "sorted"));
        attemptStates.set(edge, "comparing");
        yield snap(
            `Testing edge ${edgeList[edge]?.[0]}–${edgeList[edge]?.[1]} (weight ${edgeList[edge]?.[2]}): remove it tentatively.`,
            3,
            attemptStates,
            terminalStates(),
            { testing: edge, kept: kept.size },
        );

        let intact = true;
        for (const terminal of terminalSet) {
            const result = dijkstra(terminal, kept);
            checks += 1;
            for (const other of terminalSet) {
                if ((result.dist.get(other) ?? Infinity) !== (original.get(`${terminal}|${other}`) ?? Infinity)) {
                    intact = false;
                }
            }
        }

        const checkStates = new Map<number, EntityState>(attemptStates);
        checkStates.set(edge, intact ? "visited" : "swapped");
        yield snap(
            intact
                ? `All ${terminalSet.length * terminalSet.length} terminal distance(s) survive without edge ${edge}.`
                : `Removing edge ${edge} breaks at least one terminal distance.`,
            4,
            checkStates,
            terminalStates(),
            { checks, intact },
        );

        if (intact) {
            removed.push(edge);
        } else {
            kept.add(edge);
        }

        const decisionStates = new Map<number, EntityState>();
        kept.forEach((keptEdge) => decisionStates.set(keptEdge, "sorted"));
        yield snap(
            intact ? `Keep edge ${edge} removed.` : `Restore edge ${edge}; it is essential.`,
            5,
            decisionStates,
            terminalStates(),
            { kept: kept.size, removed: removed.length },
        );
    }

    const finalStates = new Map<number, EntityState>();
    kept.forEach((edge) => finalStates.set(edge, "path"));
    yield snap(
        `Done: ${kept.size} edge(s) preserve every terminal distance; ${removed.length} edge(s) pruned.`,
        6,
        finalStates,
        terminalStates(),
        {
            keptEdges: [...kept].sort((a, b) => a - b),
            removed: removed.length,
            checks,
        },
    );
}

/** The distance-preserver module, registered with the engine. */
const module: AlgorithmModule = {
    id: "distance-preserver",
    name: "Distance Preserver",
    category: "shortest-path",
    complexity: { time: "O(E · |T| · (V² + E))", space: "O(V + E)" },
    defaultInput: {
        edges: DEFAULT_EDGES,
        terminals: DEFAULT_TERMINALS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: read the weighted graph and the terminal set",
        "run Dijkstra from each terminal and keep its shortest-path tree",
        "collect the union of tree edges as the initial preserver",
        "for each candidate edge in order: remove it tentatively",
        "recompute every terminal-to-terminal distance",
        "restore the edge if any terminal distance grew",
        "done: the remaining edges preserve all terminal distances",
    ],
    education: {
        intuition:
            "Shortest paths from a terminal fan out as a tree, and that tree alone keeps every distance from the terminal exact. Taking the trees of all terminals therefore keeps every terminal pair exact, but the union may hold edges that no terminal pair actually needs. Walking the candidates and deleting any edge whose loss changes no terminal distance trims the union down to a minimal preserver.",
        invariants: [
            "The kept edge set always preserves every original terminal-to-terminal distance.",
            "Every kept edge lies on some shortest path from a terminal.",
            "The preserver is a subgraph, so no distance can fall below the original.",
        ],
        correctness:
            "Each terminal tree contains a shortest path from its root to every reachable vertex, so the union preserves all terminal distances at the start. An edge is deleted only when a full recheck shows every terminal pair still matches the original matrix; otherwise it is restored. Distances only grow as edges are removed, so an edge that was essential earlier stays essential later. The final set preserves all terminal distances and no kept edge can be dropped, which is exactly an inclusion-minimal distance preserver.",
        complexityRationale:
            "The array-scan Dijkstra costs O(V² + E) per source. Building the trees takes |T| runs, and pruning tests at most E edges with |T| runs each, for O(E·|T|·(V²+E)) time. Distances, parent pointers, and the adjacency lists use O(V + E) space.",
        uses: [
            "Compressing road or network graphs while keeping key facility distances",
            "Verifying that a spanner-like structure is exact on critical nodes",
            "Reducing graph size for repeated distance queries between terminals",
        ],
        references: [
            "D. Coppersmith and M. Elkin, Sparse Source-wise and Pair-wise Distance Preservers, SODA 2005",
            "G. Bodwin, Linear Size Distance Preservers, SODA 2017",
            "M. Thorup and U. Zwick, Spanners and Emulators for Weighted Graphs, 2005",
        ],
        workedExample:
            "Edges A-B 1, B-C 1, C-D 1, B-D 5, A-C 4, C-E 1 with terminals A and D. The tree from A uses A-B, B-C, C-D, C-E; the tree from D uses D-C, C-B, B-A, C-E. The union is A-B, B-C, C-D, C-E. Removing A-B, B-C, or C-D each breaks the A-D distance of 3, but removing C-E changes no terminal distance, so the final preserver is the three-edge path A-B-C-D.",
    },
};

export default module;
