/**
 * minimum-k-edge-connected-spanning-subgraph.ts – Minimum k-Edge-Connected
 * Spanning Subgraph (augmentation heuristic)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A k-edge-connected spanning subgraph keeps every vertex connected even after
 * any k-1 edges are removed. Finding a minimum-cost one is NP-hard, so this
 * module builds a good solution by cut repair:
 *
 *   1. Start from a minimum spanning tree, which is connected but fragile.
 *   2. Compute a global minimum cut of the chosen edges (Stoer-Wagner).
 *   3. If that cut has fewer than k edges, add the cheapest original edge
 *      crossing it.
 *   4. Repeat until every cut has at least k edges.
 *
 * Each repair strictly raises the weakest cut, so the procedure terminates
 * with a feasible k-edge-connected subgraph. The result is a heuristic, not a
 * proof of optimality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(repairedCuts × V³) with Stoer-Wagner per round
 *   Space: O(V² + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are graph nodes.
 *   - Chosen edges are GREEN (sorted); the current min-cut edges are YELLOW.
 *   - The edge just added is CYAN (path); unused edges stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Feasibility is guaranteed by the cut test, optimality is not.
 *   - The MST seed keeps the initial cost low.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

/**
 * Stoer-Wagner global minimum cut on an undirected multigraph.
 *
 * @param vertices Vertex labels in a fixed order.
 * @param pairs The edges currently selected.
 * @returns The cut weight and one side of the cut.
 */
function globalMinCut(vertices: string[], pairs: Array<[string, string]>): { weight: number; side: Set<string> } {
    const n = vertices.length;
    const position = new Map(vertices.map((vertex, index) => [vertex, index]));
    const weights: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

    for (const [a, b] of pairs) {
        const i = position.get(a);
        const j = position.get(b);
        if (i === undefined || j === undefined || i === j) {
            continue;
        }
        weights[i]![j] = (weights[i]?.[j] ?? 0) + 1;
        weights[j]![i] = (weights[j]?.[i] ?? 0) + 1;
    }

    const groups: number[][] = vertices.map((_, index) => [index]);
    const active = new Set<number>(vertices.map((_, index) => index));
    let best = Number.POSITIVE_INFINITY;
    let bestSide: number[] = [];

    while (active.size > 1) {
        const added = new Set<number>();
        const connection = new Array<number>(n).fill(0);
        let previous = -1;
        let current = -1;

        for (let count = 0; count < active.size; count += 1) {
            current = -1;
            let bestConnection = -1;
            for (const vertex of active) {
                if (!added.has(vertex) && (connection[vertex] ?? 0) > bestConnection) {
                    bestConnection = connection[vertex] ?? 0;
                    current = vertex;
                }
            }
            if (current === -1) {
                break;
            }
            added.add(current);
            if (count === active.size - 1) {
                break;
            }
            for (const vertex of active) {
                if (!added.has(vertex)) {
                    connection[vertex] = (connection[vertex] ?? 0) + (weights[current]?.[vertex] ?? 0);
                }
            }
            previous = current;
        }

        if (current === -1 || previous === -1) {
            break;
        }

        const cut = connection[current] ?? 0;
        if (cut < best) {
            best = cut;
            bestSide = [...(groups[current] ?? [])];
        }

        const merged = groups[current] ?? [];
        (groups[previous] ?? []).push(...merged);
        for (const vertex of active) {
            if (vertex === current) {
                continue;
            }
            weights[previous]![vertex] = (weights[previous]?.[vertex] ?? 0) + (weights[current]?.[vertex] ?? 0);
            weights[vertex]![previous] = (weights[vertex]?.[previous] ?? 0) + (weights[vertex]?.[current] ?? 0);
        }
        active.delete(current);
    }

    return { weight: best, side: new Set(bestSide.map((index) => vertices[index] as string)) };
}

interface ConnectivityInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    k?: number;
}

/**
 * The k-edge-connected spanning subgraph generator.
 *
 * @param input `{ vertices, edges, k }` – a weighted undirected graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConnectivityInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 3],
        ["D", "E", 4],
        ["E", "F", 5],
        ["F", "A", 6],
        ["A", "C", 7],
        ["B", "D", 8],
        ["C", "E", 9],
        ["D", "F", 10],
        ["E", "A", 11],
        ["F", "B", 12],
    ];
    const k = Math.max(1, Math.floor(task.k ?? 3));

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    const selected = new Set<number>();
    let step = 0;

    const cost = (): number =>
        [...selected].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const snapshot = (
        description: string,
        line: number,
        cutSide: Set<string> | null = null,
        justAdded = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: (cutSide && cutSide.has(node.label) ? "comparing" : selected.size > 0 ? "visited" : "unvisited") as EntityState,
        })),
        edges: edges.map((edge, index) => {
            if (index === justAdded) {
                return { ...edge, state: "path" as EntityState };
            }
            if (selected.has(index)) {
                const [a, b] = edgeList[index] ?? [];
                const onCut = cutSide !== null && a !== undefined && b !== undefined && cutSide.has(a) !== cutSide.has(b);
                return { ...edge, state: (onCut ? "comparing" : "sorted") as EntityState };
            }
            return { ...edge, state: "idle" as EntityState };
        }),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            k,
            selected: selected.size,
            cost: cost(),
            ...extra,
        },
    });

    const pairs = (): Array<[string, string]> =>
        [...selected].map((index) => {
            const [a, b] = edgeList[index] ?? [];
            return [a ?? "", b ?? ""];
        });

    yield snapshot(`Graph with ${vertices.length} vertices and ${edgeList.length} edges; target ${k}-edge-connectivity.`, 0);
    step += 1;

    // Kruskal seed.
    const parent = new Map<string, string>(vertices.map((vertex) => [vertex, vertex]));
    const find = (vertex: string): string => {
        let root = vertex;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        while (parent.get(vertex) !== root) {
            const next = parent.get(vertex) as string;
            parent.set(vertex, root);
            vertex = next;
        }
        return root;
    };
    const order = edgeList.map((_, index) => index).sort((a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0));
    for (const index of order) {
        const [a, b] = edgeList[index] ?? [];
        if (a === undefined || b === undefined) {
            continue;
        }
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            selected.add(index);
        }
    }
    yield snapshot("Seed with a minimum spanning tree, the cheapest connected subgraph.", 1);
    step += 1;

    const guard = k * vertices.length + 8;
    let achieved = 0;
    for (let round = 0; round < guard; round += 1) {
        const cut = globalMinCut(vertices, pairs());
        achieved = cut.weight;
        yield snapshot(
            `Global minimum cut has ${cut.weight} edge(s); one side is {${[...cut.side].join(", ")}}.`,
            2,
            cut.side,
        );
        step += 1;

        if (cut.weight >= k) {
            yield snapshot(`Every cut now has at least ${k} edges; the target is met.`, 4);
            step += 1;
            break;
        }

        let cheapest = -1;
        let cheapestWeight = Number.POSITIVE_INFINITY;
        edgeList.forEach(([a, b, weight], index) => {
            if (selected.has(index) || cut.side.has(a) === cut.side.has(b)) {
                return;
            }
            if (weight < cheapestWeight) {
                cheapestWeight = weight;
                cheapest = index;
            }
        });

        if (cheapest === -1) {
            yield snapshot("No unused edge crosses the cut, so it cannot be repaired.", 4);
            step += 1;
            break;
        }

        selected.add(cheapest);
        const [a, b, weight] = edgeList[cheapest] ?? [];
        yield snapshot(`Add ${a}–${b} (weight ${weight}) to raise the weakest cut.`, 3, cut.side, cheapest);
        step += 1;

        yield snapshot(`Cut repaired; repeat the minimum-cut test.`, 4);
        step += 1;
    }

    yield snapshot(
        `Done: ${selected.size} edges, cost ${cost()}, achieved connectivity ${achieved}.`,
        5,
        null,
        -1,
        { chosen: [...selected].join(","), achieved },
    );
}

/** The connectivity augmentation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A spanning tree connects everything but falls apart when one edge fails. To survive k-1 failures every cut needs at least k edges. Find the weakest cut, add the cheapest edge that crosses it, and repeat; each repair strengthens exactly the bottleneck that was found.",
        invariants: [
            "The selected edges always span every vertex.",
            "Each augmentation crosses the cut that was just found, so that cut's capacity increases by one.",
            "The loop stops only when the minimum cut reaches k or no crossing edge remains.",
        ],
        correctness:
            "Stoer-Wagner returns the global minimum cut, so if its weight is at least k then no cut is smaller and the subgraph is k-edge-connected. If it is smaller, any k-edge-connected subgraph must contain at least one edge crossing that cut, so adding the cheapest crossing edge cannot be worse than the best choice at that cut. The procedure is a heuristic for total cost but always terminates feasible when the graph admits a k-edge-connected subgraph.",
        complexityRationale:
            "Each Stoer-Wagner run is O(V^3) with a dense array implementation. The number of repair rounds is bounded by the guard k·V, so the worst case is O(k·V^4) time. The adjacency matrix is O(V^2) and the edge list O(E) space.",
        uses: [
            "Survivable network design",
            "Fault-tolerant backbone layout",
            "Redundant data-center interconnection",
            "Teaching the relation between cuts and connectivity",
        ],
        references: [
            "Mechthild Stoer and Frank Wagner, A Simple Min-Cut Algorithm, Journal of the ACM, 1997",
            "H. Nagamochi and T. Ibaraki, Computing Edge-Connectivity in Multigraphs, SIAM Journal on Discrete Mathematics, 1992",
            "David P. Williamson and David B. Shmoys, The Design of Approximation Algorithms, Cambridge University Press, 2011",
        ],
        workedExample:
            "Six vertices on a weighted cycle with chords, target k = 3. The MST is the five cheapest cycle edges, a path, so the minimum cut is 1. The weakest cut is repaired with the cheapest crossing chord, then the next weakest cut is found, and so on. The final subgraph has every cut at least 3 edges wide even though it uses far fewer than all twelve edges.",
    },
    id: "minimum-k-edge-connected-spanning-subgraph",
    name: "k-Edge-Connected Spanning Subgraph",
    category: "mst",
    complexity: { time: "O(k·V⁴) worst case", space: "O(V² + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["D", "E", 4],
            ["E", "F", 5],
            ["F", "A", 6],
            ["A", "C", 7],
            ["B", "D", 8],
            ["C", "E", 9],
            ["D", "F", 10],
            ["E", "A", 11],
            ["F", "B", 12],
        ],
        k: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the graph, edge costs, and target connectivity k",
        "build an initial spanning tree with Kruskal",
        "compute a global minimum cut of the selected subgraph",
        "if the cut has fewer than k edges, add the cheapest edge crossing it",
        "repeat until every cut has at least k edges",
        "done: report the selected edges, total cost, and achieved connectivity",
    ],
};

export default module;
