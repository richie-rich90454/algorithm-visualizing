/**
 * homomorphism-count.ts - Counting Homomorphisms Between Small Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A homomorphism from G to H maps every vertex of G to a vertex of H so that
 * every edge of G maps to an edge of H. Counting them generalizes several
 * familiar problems:
 *
 *   - H = Kq gives the proper q-colorings of G,
 *   - H = K1 gives 1 when G has no edges and 0 otherwise,
 *   - with G and H both edgeless the count is |V(H)|^|V(G)|,
 *   - H = K2 gives 2^(components) when G is bipartite and 0 otherwise.
 *
 * The search orders the vertices of G by decreasing degree and assigns images
 * one at a time. A candidate image is kept only if every edge to an already
 * assigned neighbor lands on an edge of H. Complete assignments are counted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|V(H)|^|V(G)| * |E(G)|) in the worst case, pruned in practice
 *   Space: O(|V(G)|) for the image map and recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being assigned is YELLOW (comparing).
 *   - Assigned vertices are GREEN (sorted); unassigned ones are GRAY.
 *   - A rejected candidate turns the offending vertex RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every graph has exactly one homomorphism to K1 when it has no edges.
 *   - Homomorphisms to K2 exist exactly when the source is bipartite.
 *   - The count is invariant under relabeling the vertices of either graph.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: Record<string, string[]>; target?: Record<string, string[]> } | null) ??
        {};
    const rawSource: Record<string, string[]> = task.graph ?? {
        A: ["B"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C"],
    };
    const rawTarget: Record<string, string[]> = task.target ?? {
        "0": ["1", "3"],
        "1": ["0", "2"],
        "2": ["1", "3"],
        "3": ["2", "0"],
    };

    const vertices = [...new Set([...Object.keys(rawSource), ...Object.values(rawSource).flat()])];
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) adjacency[vertex] = [];
    for (const [u, list] of Object.entries(rawSource)) {
        for (const v of list) {
            if (u === v || !adjacency[u] || !adjacency[v]) continue;
            if (!adjacency[u].includes(v)) adjacency[u].push(v);
            if (!adjacency[v].includes(u)) adjacency[v].push(u);
        }
    }
    const targetVertices = [
        ...new Set([...Object.keys(rawTarget), ...Object.values(rawTarget).flat()]),
    ];
    const targetNeighbors = new Map<string, Set<string>>(
        targetVertices.map((vertex) => [vertex, new Set<string>()]),
    );
    for (const [u, list] of Object.entries(rawTarget)) {
        for (const v of list) {
            if (u === v) continue;
            targetNeighbors.get(u)?.add(v);
            targetNeighbors.get(v)?.add(u);
        }
    }

    const order = [...vertices].sort((left, right) => {
        const byDegree = (adjacency[right] ?? []).length - (adjacency[left] ?? []).length;
        return byDegree !== 0 ? byDegree : left.localeCompare(right);
    });

    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const MAX_SEARCH_SPACE = 100_000;
    const searchSpace = targetVertices.length ** vertices.length;
    const image = new Map<string, string>();
    const assigned: string[] = [];
    let count = 0;
    let candidates = 0;
    let step = 0;

    const paint = (current: string | null, rejected: string | null): void => {
        for (const node of nodes) {
            const id = node.id.slice("node-".length);
            const mapped = image.get(id);
            node.label = mapped === undefined ? id : `${id}->${mapped}`;
            if (id === rejected) {
                node.state = "error";
            } else if (id === current) {
                node.state = "comparing";
            } else if (mapped !== undefined) {
                node.state = "sorted";
            } else {
                node.state = "unvisited";
            }
        }
    };

    const snap = (
        description: string,
        line: number,
        current: string | null,
        rejected: string | null,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        paint(current, rejected);
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => {
                const source = edge.sourceId.slice("node-".length);
                const targetId = edge.targetId.slice("node-".length);
                const mappedSource = image.get(source);
                const mappedTarget = image.get(targetId);
                const state =
                    mappedSource !== undefined && mappedTarget !== undefined
                        ? targetNeighbors.get(mappedSource)?.has(mappedTarget)
                            ? "path"
                            : "error"
                        : "idle";
                return { ...edge, state };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { count, assigned: assigned.length, candidates, ...meta },
        };
    };

    yield snap(
        `Order the vertices of G by decreasing degree: ${order.join(", ")}.`,
        0,
        null,
        null,
        { sourceVertices: vertices.length, targetVertices: targetVertices.length },
    );

    if (searchSpace > MAX_SEARCH_SPACE) {
        yield snap(
            `Search space ${targetVertices.length}^${vertices.length} = ${searchSpace} exceeds ${MAX_SEARCH_SPACE}; skipping the exact count.`,
            0,
            null,
            null,
            { count: "undecided", capped: true },
        );
        return;
    }

    const extend = function* (index: number): Generator<VisualFrame, void, unknown> {
        if (index === order.length) {
            count += 1;
            yield snap(`Complete assignment - count is now ${count}.`, 5, null, null);
            return;
        }

        const vertex = order[index] as string;
        for (const candidate of targetVertices) {
            candidates += 1;
            yield snap(`Try ${vertex} -> ${candidate}.`, 1, vertex, null, { candidate });

            let consistent = true;
            let culprit: string | null = null;
            for (const neighbor of adjacency[vertex] ?? []) {
                const mapped = image.get(neighbor);
                if (mapped !== undefined && !targetNeighbors.get(candidate)?.has(mapped)) {
                    consistent = false;
                    culprit = neighbor;
                    break;
                }
            }

            if (!consistent) {
                yield snap(
                    `Reject ${vertex} -> ${candidate}: ${vertex}-${culprit} would not map to an edge of H.`,
                    2,
                    vertex,
                    vertex,
                );
                continue;
            }

            image.set(vertex, candidate);
            assigned.push(vertex);
            yield snap(`Assign ${vertex} -> ${candidate} and recurse.`, 3, vertex, null);

            yield* extend(index + 1);

            assigned.pop();
            image.delete(vertex);
            yield snap(`Undo ${vertex} -> ${candidate}.`, 4, vertex, null);
        }
    };

    yield* extend(0);

    for (const node of nodes) {
        node.state = "sorted";
        node.label = node.id.slice("node-".length);
    }
    yield snap(`Done: G has ${count} homomorphism(s) into H.`, 5, null, null, { final: count });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A homomorphism is a map that sends edges to edges. The search builds the map vertex by vertex; as soon as an edge's two endpoints are mapped to a non-edge of H, that branch is impossible and is cut. Every surviving complete map is one homomorphism.",
        invariants: [
            "Every assigned pair of adjacent vertices maps to an adjacent pair in H.",
            "The partial map is a valid homomorphism on the subgraph induced by assigned vertices.",
            "Undoing an assignment restores exactly the previous partial map.",
        ],
        correctness:
            "The search enumerates every function from V(G) to V(H) exactly once, because at each vertex it tries every image and recurses on the rest. A function is counted exactly when all edges have been checked and none failed, which is the definition of a homomorphism. Pruning removes only branches that already violate an edge constraint, and no completion of such a branch could repair it, so the final count is exact.",
        complexityRationale:
            "There are |V(H)|^|V(G)| possible maps, and each consistency check scans the at most |E(G)| incident edges, giving the stated worst case. The recursion stores one image per vertex and a stack of depth |V(G)|, so space is linear in the source graph. Degree ordering and early pruning usually cut the search drastically.",
        uses: [
            "Counting graph colorings as homomorphisms to a complete graph",
            "Constraint satisfaction and database query evaluation",
            "Statistical physics partition functions and graph neural network theory",
            "Testing graph bipartiteness through the two-vertex target",
        ],
        references: [
            "P. Hell and J. Nesetril, Graphs and Homomorphisms, Oxford University Press, 2004",
            "M. Grohe, The complexity of homomorphism and constraint satisfaction problems seen from the other side, Journal of the ACM 54 (2007)",
            "L. Lovasz, Large networks and graph limits, AMS Colloquium Publications, 2012",
        ],
        workedExample:
            "From a path A-B-C-D to the four-cycle 0-1-2-3-0: A has 4 images, and each later vertex has exactly 2 neighbors of its predecessor's image, so the count is 4 * 2 * 2 * 2 = 32. Mapping instead to a triangle would fail for a path of length 3 only if an edge were mapped to a non-edge, which never happens here, so the answer for a triangle target is 3 * 2 * 2 * 2 = 24.",
    },
    id: "homomorphism-count",
    name: "Homomorphism Count",
    category: "graph",
    complexity: { time: "O(|V(H)|^|V(G)| * |E(G)|)", space: "O(|V(G)|)" },
    defaultInput: {
        graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
        target: { "0": ["1", "3"], "1": ["0", "2"], "2": ["1", "3"], "3": ["2", "0"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "order the vertices of G by decreasing degree",
        "for each candidate image h in H for the next vertex v:",
        "  reject h if some edge v-u has image[u] not adjacent to h",
        "  otherwise assign image[v] <- h and recurse",
        "  on return, undo the assignment and try the next h",
        "count complete assignments; return the total",
    ],
};

export default module;
