/**
 * graph-profile-exact.ts - Graph Profile (Exact)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A layout of a graph is an ordering of its vertices. For a vertex at position
 * i, its row width is the distance from i to the farthest neighbor that sits
 * to its right (zero when it has no right neighbor). The profile of the
 * layout is the sum of those widths, which is exactly the number of entries
 * stored above the diagonal when the adjacency matrix is banded by the
 * ordering. This module evaluates every ordering and reports the one with the
 * smallest profile, a classic measure of sparse-matrix envelope and VLSI
 * wiring congestion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V! (V + E)) - every ordering is scored
 *   Space: O(V + E) for the adjacency lists and the current ordering
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current ordering are BLUE (visited).
 *   - The vertex whose row is being measured is YELLOW (comparing).
 *   - The best ordering found so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The profile is zero for an edgeless graph and for any ordering that
 *     places every edge from right to left.
 *   - Reversing an ordering leaves the profile unchanged.
 *   - The profile is at least the bandwidth times (bandwidth + 1) / 2 only in
 *     special cases; in general the two parameters are incomparable.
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

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "A"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "D"],
];

const MAX_VERTICES = 7;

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

    const adjacency = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    for (const [u, v] of edges) {
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
    }

    const nodeState = new Map<string, EntityState>(vertices.map((vertex) => [vertex, "unvisited"]));
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node" as const,
            label: vertex,
            value: vertex,
            state: nodeState.get(vertex) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex },
        }));
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "idle" as const,
            directed: false,
        }));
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

    const permutations: string[][] = [];
    if (vertices.length > MAX_VERTICES) {
        yield snapshot(
            `Input has ${vertices.length} vertices; the exact profile search is capped at ${MAX_VERTICES}.`,
            0,
            { vertices: vertices.length, bestProfile: "undecided", capped: true },
        );
        return;
    }
    const generate = (prefix: string[], remaining: string[]): void => {
        if (remaining.length === 0) {
            permutations.push(prefix);
            return;
        }
        for (let i = 0; i < remaining.length; i += 1) {
            generate(
                [...prefix, remaining[i] as string],
                [...remaining.slice(0, i), ...remaining.slice(i + 1)],
            );
        }
    };
    generate([], vertices);

    const paint = (ordering: string[], best: string[] | null): void => {
        const position = new Map<string, number>(ordering.map((vertex, i) => [vertex, i]));
        for (const vertex of vertices) {
            if (best !== null && best.join() === ordering.join()) {
                nodeState.set(vertex, "sorted");
            } else if (position.has(vertex)) {
                nodeState.set(vertex, "visited");
            } else {
                nodeState.set(vertex, "unvisited");
            }
        }
    };

    yield snapshot(`Read the graph: ${vertices.length} vertices and ${edges.length} edges.`, 0, {
        vertices: vertices.length,
        edges: edges.length,
    });

    let bestProfile = Number.POSITIVE_INFINITY;
    let bestOrdering: string[] = [];

    for (const ordering of permutations) {
        paint(ordering, bestOrdering.length > 0 ? bestOrdering : null);
        yield snapshot(`Consider the ordering ${ordering.join(" - ")}.`, 1, {
            ordering,
            profile: bestProfile,
        });

        const position = new Map<string, number>(ordering.map((vertex, i) => [vertex, i]));
        const offsets: number[] = [];
        for (let i = 0; i < ordering.length; i += 1) {
            const vertex = ordering[i] as string;
            let farthest = i;
            for (const neighbor of adjacency.get(vertex) ?? []) {
                farthest = Math.max(farthest, position.get(neighbor) ?? i);
            }
            offsets.push(farthest - i);
        }
        yield snapshot(`Farthest right-neighbor offsets: ${offsets.join(", ")}.`, 2, {
            ordering,
            offsets,
        });

        const profile = offsets.reduce((sum, offset) => sum + offset, 0);
        yield snapshot(`The profile of this ordering is ${profile}.`, 3, {
            ordering,
            profile,
        });

        if (profile < bestProfile) {
            bestProfile = profile;
            bestOrdering = ordering;
            paint(ordering, bestOrdering);
            yield snapshot(`New best profile ${bestProfile} for ${ordering.join(" - ")}.`, 4, {
                ordering,
                profile,
                bestProfile,
                bestOrdering,
            });
        }
    }

    paint(bestOrdering, bestOrdering);
    yield snapshot(
        `All ${permutations.length} orderings scored; the minimum is ${bestProfile}.`,
        5,
        {
            orderings: permutations.length,
            bestProfile,
            bestOrdering,
        },
    );
    yield snapshot(`Done: minimum profile ${bestProfile} at ${bestOrdering.join(" - ")}.`, 6, {
        bestProfile,
        bestOrdering,
        orderings: permutations.length,
    });
}

const module: AlgorithmModule = {
    id: "graph-profile-exact",
    name: "Graph Profile (Exact)",
    category: "graph",
    complexity: { time: "O(V! (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and its vertices",
        "consider every ordering of the vertices",
        "for each position, find the farthest neighbor to the right",
        "add that distance to the running profile",
        "remember the ordering when the profile is smallest",
        "after all orderings, report the minimum profile",
        "done: the optimal ordering and its profile",
    ],
    education: {
        intuition:
            "When you store an adjacency matrix, an ordering of the vertices decides how far entries spread from the diagonal. Put tightly connected vertices next to each other and rows stay short; separate them and the matrix fills with far-away entries. The profile adds up the width of every row, so it measures the total envelope, not just the worst row as bandwidth does.",
        invariants: [
            "Each row contributes its farthest right-neighbor distance, or zero if it has none.",
            "The profile of an ordering equals the profile of its reverse.",
            "The running minimum never increases as orderings are examined.",
        ],
        correctness:
            "The generator enumerates every permutation exactly once, and for each one it computes the row widths directly from the positions and the adjacency lists, then sums them. Therefore the stored minimum is the minimum over all layouts, and the final frame reports a layout whose measured profile equals that minimum.",
        complexityRationale:
            "There are V! orderings. Scoring one ordering builds a position map in O(V), scans every vertex and its incident edges in O(V + E), and sums V widths. The permutations are generated lazily one at a time, so only the adjacency and one ordering need to be kept, giving O(V + E) working space.",
        uses: [
            "Sparse matrix envelope reduction before banded factorization",
            "VLSI placement and wiring-length estimation",
            "Comparing layout heuristics against an exact reference on small graphs",
        ],
        references: [
            "R. E. Tarjan, The hair of the dog: a graph-theoretic analysis of the profile, 1975",
            "N. E. Gibbs, W. G. Poole, and P. K. Stockmeyer, An algorithm for reducing the bandwidth and profile of a sparse matrix, SIAM Journal on Numerical Analysis 13 (1976)",
            "J. Diaz, A. M. Gibbons, M. L. Paterson, and J. Toran, The profile of binary trees, SIAM Journal on Computing 16 (1987)",
        ],
        workedExample:
            "On a path A-B-C-D with the natural ordering, the row widths are 1, 1, 1, 0, so the profile is 3. Reversing to D-C-B-A gives 1, 1, 1, 0 again. A star with center A and leaves B, C, D ordered A-B-C-D has widths 3, 0, 0, 0 and profile 3, while ordering the leaves first gives 3 + 3 + 3 + 0 = 9.",
    },
};

export default module;
