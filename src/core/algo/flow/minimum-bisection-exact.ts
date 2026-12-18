/**
 * minimum-bisection-exact.ts – Minimum Bisection by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bisection splits the vertices of a graph into two equal halves and pays
 * for every edge with endpoints on different sides. Finding the cheapest
 * bisection is NP-hard, so this module searches the balanced assignments
 * directly. Vertices are assigned one at a time, the cut among assigned
 * vertices is tracked exactly, and a branch is abandoned as soon as its
 * running cut cannot beat the best complete bisection found so far or one
 * side is already full.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * (n + m)) worst case, much less with pruning
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Side 0 vertices are BLUE (visited), side 1 vertices ORANGE (highlight).
 *   - The vertex being assigned is YELLOW (comparing).
 *   - Cut edges are drawn in the SWAPPED state; the best bisection is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The running cut is a lower bound on every completion of the branch.
 *   - Pruning therefore never discards an optimal balanced cut.
 *   - On an unweighted cycle the answer is the two smallest opposite edges.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

/** Input shape: an undirected weighted edge list. */
interface BisectionInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/**
 * The minimum bisection generator.
 *
 * @param input `{ vertices, edges }` – an undirected weighted graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BisectionInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 3],
        ["B", "C", 1],
        ["C", "D", 4],
        ["D", "E", 1],
        ["E", "F", 5],
        ["F", "A", 2],
        ["A", "D", 6],
        ["B", "E", 2],
        ["C", "F", 3],
    ];
    const n = vertices.length;
    const cap0 = Math.floor(n / 2);
    const cap1 = n - cap0;

    const adjacency = new Map<string, Array<[string, number]>>();
    for (const v of vertices) {
        adjacency.set(v, []);
    }
    for (const [a, b, w] of edgeList) {
        adjacency.set(a, [...(adjacency.get(a) ?? []), [b, w]]);
        adjacency.set(b, [...(adjacency.get(b) ?? []), [a, w]]);
    }

    // Heaviest vertices first tends to find a good incumbent early.
    const order = [...vertices].sort((a, b) => {
        const wa = (adjacency.get(a) ?? []).reduce((sum, [, w]) => sum + w, 0);
        const wb = (adjacency.get(b) ?? []).reduce((sum, [, w]) => sum + w, 0);
        return wb - wa || a.localeCompare(b);
    });

    const nodes: VisualEntity[] = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([a, b, w], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    const side = new Map<string, number>();
    const count = [0, 0];
    let cut = 0;
    let best = Infinity;
    let bestSides: [string[], string[]] = [[], []];
    let step = 0;

    const states = (current: string): Map<number, EntityState> => {
        const map = new Map<number, EntityState>();
        vertices.forEach((v, index) => {
            if (v === current) {
                map.set(index, "comparing");
            } else if (side.get(v) === 0) {
                map.set(index, "visited");
            } else if (side.get(v) === 1) {
                map.set(index, "highlight");
            }
        });
        return map;
    };

    const edgeStates = (): VisualEdge[] =>
        edges.map((edge) => {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            const sa = side.get(a);
            const sb = side.get(b);
            if (sa === undefined || sb === undefined) {
                return { ...edge, state: "idle" as EntityState };
            }
            return {
                ...edge,
                state: sa === sb ? ("idle" as EntityState) : ("swapped" as EntityState),
            };
        });

    const frame = (
        description: string,
        codeLineNumber: number,
        current: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const stateMap = states(current);
        return {
            stepNumber: step++,
            entities: nodes.map((node, index) => ({
                ...node,
                state: stateMap.get(index) ?? "unvisited",
            })),
            edges: edgeStates(),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                cut,
                best: Number.isFinite(best) ? best : -1,
                size0: count[0],
                size1: count[1],
                ...extra,
            },
        };
    };

    yield frame(
        `Minimum bisection of ${n} vertices: sides hold at most ${cap0} and ${cap1}. Order ${order.join(", ")}.`,
        0,
        "",
        { order: order.join(",") },
    );

    const search = function* (position: number): Generator<VisualFrame, void, unknown> {
        if (position === n) {
            const improved = cut < best;
            if (improved) {
                best = cut;
                bestSides = [
                    vertices.filter((v) => side.get(v) === 0),
                    vertices.filter((v) => side.get(v) === 1),
                ];
            }
            yield frame(
                improved
                    ? `Balanced assignment (${bestSides[0].join(",")}) | (${bestSides[1].join(",")}) has cut ${cut} – a new best.`
                    : `Balanced assignment with cut ${cut} does not beat the best ${best}.`,
                6,
                "",
            );
            return;
        }

        const vertex = order[position] as string;
        for (const target of [0, 1]) {
            if (count[target] >= (target === 0 ? cap0 : cap1)) {
                yield frame(`Side ${target} is full, so ${vertex} cannot go there.`, 5, vertex);
                continue;
            }

            side.set(vertex, target);
            count[target] += 1;
            let added = 0;
            for (const [neighbor, weight] of adjacency.get(vertex) ?? []) {
                if (side.get(neighbor) !== undefined && side.get(neighbor) !== target) {
                    added += weight;
                }
            }

            yield frame(`Assign ${vertex} to side ${target}.`, target === 0 ? 1 : 2, vertex);

            cut += added;
            yield frame(
                `${added} new cut weight from ${vertex}; running cut is ${cut}.`,
                4,
                vertex,
                { added },
            );

            if (cut < best) {
                yield* search(position + 1);
            } else {
                yield frame(`Prune: running cut ${cut} cannot beat the best ${best}.`, 5, vertex);
            }

            cut -= added;
            count[target] -= 1;
            side.delete(vertex);
            yield frame(
                `Backtrack: unassign ${vertex} from side ${target} and try the other side.`,
                3,
                vertex,
            );
        }
    };

    yield* search(0);

    yield frame(
        `Done: minimum bisection is ${best} with sides (${bestSides[0].join(",")}) and (${bestSides[1].join(",")}).`,
        7,
        "",
        { optimal: bestSides[0].join(",") },
    );
}

/** The minimum bisection module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-bisection-exact",
    name: "Minimum Bisection (Exact)",
    category: "flow",
    complexity: { time: "O(2^n * (n + m))", space: "O(n + m)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 3],
            ["B", "C", 1],
            ["C", "D", 4],
            ["D", "E", 1],
            ["E", "F", 5],
            ["F", "A", 2],
            ["A", "D", 6],
            ["B", "E", 2],
            ["C", "F", 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "order the vertices by weighted degree and start with both sides empty",
        "assign the next vertex to side 0 if it has room",
        "assign the next vertex to side 1 if it has room",
        "backtrack: unassign the vertex and try the other side",
        "add the weight of edges joining opposite sides to the running cut",
        "prune when a side is full or the running cut cannot beat the best",
        "at a balanced complete assignment, record the cut and the two sides",
        "done: the best balanced cut is the minimum bisection",
    ],
    education: {
        intuition:
            "A bisection is the most balanced cut possible, and the balance constraint makes it harder than the ordinary minimum cut, which can isolate a single vertex. The exact algorithm behaves like a careful bookkeeper: it decides each vertex's side, immediately charges every edge that now crosses, and abandons a partial decision as soon as the charge already matches the best complete bisection. Because edge weights are non-negative, the running charge is a true lower bound.",
        invariants: [
            "Assigned vertices never exceed the capacity of either side.",
            "The running cut equals the total weight of edges with both endpoints assigned to opposite sides.",
            "The best value is always the cost of some complete balanced bisection.",
        ],
        correctness:
            "Assigning a vertex adds exactly the edges to already assigned vertices on the other side and no others, so the running cut is exact for the assigned set. Any completion can only add non-negative weight, hence a branch whose running cut already reaches the incumbent cannot improve it and is safely pruned. Capacity checks only remove assignments that violate the balance requirement. Every balanced assignment is explored unless pruned, so the final best is the minimum.",
        complexityRationale:
            "There are 2^n side assignments and each is charged in O(degree), so the worst case is O(2^n * (n + m)). The balance constraint and the cut bound prune most of them on small graphs. Storing the graph, the side map, and the recursion stack needs O(n + m) space.",
        uses: [
            "VLSI circuit placement and graph partitioning",
            "Clustering with balanced cluster sizes",
            "A benchmark for spectral and multilevel heuristics",
        ],
        references: [
            "M. R. Garey, D. S. Johnson, and L. Stockmeyer, Some Simplified NP-Complete Problems, Theoretical Computer Science 1978 (minimum bisection is NP-hard)",
            "B. Kernighan and S. Lin, An Efficient Heuristic Procedure for Partitioning Graphs, Bell System Technical Journal 1970",
            "C. M. Fiduccia and R. M. Mattheyses, A Linear-Time Heuristic for Improving Network Partitions, DAC 1982",
        ],
        workedExample:
            "On the six-vertex default graph with chords, assigning A and B to side 0 first charges A-B 3. Assigning C to side 1 then charges B-C 1, and placing D later charges C-D 4 when D goes to side 0. The search records complete balanced assignments only, and the cheapest one found wins. A brute-force enumeration of all 20 balanced subsets in the test confirms the reported optimum.",
    },
};

export default module;
