/**
 * mim-width.ts – Mim-Width of a Vertex Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many graph algorithms work on a linear layout of the vertices. For a cut
 * that splits an ordering into a left part L and a right part R, look at the
 * bipartite graph of edges crossing the cut. A *maximum induced matching* of
 * that bipartite graph is a largest set of crossing edges that are pairwise
 * vertex-disjoint and have no other edge between their endpoints. Its size is
 * the cut's mim-value, and the mim-width of the ordering is the largest
 * mim-value over all cuts.
 *
 * Mim-width sits between clique-width and bounded-treewidth notions and is
 * interesting because it can be much smaller than the number of vertices while
 * still supporting dynamic programming for many problems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 2^n) worst case for the exact induced-matching search
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices left of the cut are BLUE (visited); right of the cut are
 *     ORANGE (unvisited).
 *   - Crossing edges are drawn in the ACTIVE state.
 *   - The edges of the best induced matching are drawn as the PATH, and their
 *     endpoints are YELLOW (comparing).
 *   - The whole graph turns GREEN (sorted) when the maximum is reported.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path has mim-width 1 for every ordering, and so does a complete graph.
 *   - The value for an ordering never decreases when a cut is added.
 *   - The mim-width of the graph is the minimum over all orderings, but this
 *     module reports the value of the ordering it is given.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "./graph-util";

interface MimInput {
    graph?: Record<string, string[]>;
    ordering?: string[];
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F", "C"],
    B: ["A", "C"],
    C: ["B", "D", "A"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

const DEFAULT_ORDERING = ["A", "B", "C", "D", "E", "F"];

const MAX_VERTICES = 16;

/**
 * Exact maximum induced matching of the bipartite graph between L and R.
 * A matched pair removes both endpoints and every neighbor of either endpoint,
 * because an induced matching forbids any extra edge between matched edges.
 */
function maxInducedMatching(
    left: Set<string>,
    right: Set<string>,
    neighbors: Map<string, Set<string>>,
): Array<[string, string]> {
    const memo = new Map<string, Array<[string, string]>>();

    const solve = (
        availableLeft: Set<string>,
        availableRight: Set<string>,
    ): Array<[string, string]> => {
        const key = `${[...availableLeft].sort().join(",")}|${[...availableRight].sort().join(",")}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }

        let pivot: string | null = null;
        for (const candidate of [...availableLeft].sort()) {
            const hasNeighbor = [...(neighbors.get(candidate) ?? [])].some((w) =>
                availableRight.has(w),
            );
            if (hasNeighbor) {
                pivot = candidate;
                break;
            }
        }
        if (pivot === null) {
            memo.set(key, []);
            return [];
        }

        const withoutPivot = new Set(availableLeft);
        withoutPivot.delete(pivot);
        let best = solve(withoutPivot, availableRight);

        for (const partner of [...(neighbors.get(pivot) ?? [])].sort()) {
            if (!availableRight.has(partner)) {
                continue;
            }
            const partnerNeighbors = neighbors.get(partner) ?? new Set<string>();
            const nextLeft = new Set(
                [...availableLeft].filter((v) => v !== pivot && !partnerNeighbors.has(v)),
            );
            const nextRight = new Set(
                [...availableRight].filter((v) => v !== partner && !neighbors.get(pivot)?.has(v)),
            );
            const candidate = [[pivot, partner] as [string, string], ...solve(nextLeft, nextRight)];
            if (candidate.length > best.length) {
                best = candidate;
            }
        }

        memo.set(key, best);
        return best;
    };

    return solve(new Set(left), new Set(right));
}

/**
 * The mim-width generator.
 *
 * @param input `{ graph, ordering }` – an undirected adjacency list and a
 *        vertex ordering; missing vertices are appended in sorted order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MimInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const requested = task.ordering ?? DEFAULT_ORDERING;
    const ordering = [
        ...requested.filter((label) => labels.includes(label)),
        ...labels.filter((label) => !requested.includes(label)),
    ];

    const neighbors = new Map<string, Set<string>>();
    for (const label of labels) {
        neighbors.set(label, new Set());
    }
    const pairs = new Map<string, [string, string]>();
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (u === v || !neighbors.has(u) || !neighbors.has(v)) {
                continue;
            }
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!pairs.has(key)) {
                pairs.set(key, u < v ? [u, v] : [v, u]);
            }
        }
    }

    const nodes = makeGraphNodes(labels);
    const pairList = [...pairs.values()];
    const edges: VisualEdge[] = pairList.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const edgeEndpoints = new Map(edges.map((edge, i) => [edge.id, pairList[i]]));

    let step = 0;
    let best = 0;

    const snap = (
        description: string,
        line: number,
        left: Set<string>,
        matching: Array<[string, string]>,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const matchedVertices = new Set(matching.flat());
        const matchedEdges = new Set(matching.map(([u, v]) => (u < v ? `${u}|${v}` : `${v}|${u}`)));
        const entities: VisualEntity[] = nodes.map((node) => ({
            ...node,
            state: final
                ? "sorted"
                : matchedVertices.has(node.label)
                  ? "comparing"
                  : left.has(node.label)
                    ? "visited"
                    : "unvisited",
        }));
        const frameEdges = edges.map((edge) => {
            const pair = edgeEndpoints.get(edge.id);
            if (!pair) {
                return { ...edge };
            }
            const [u, v] = pair;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            const crossing = left.has(u) !== left.has(v);
            return {
                ...edge,
                state: (matchedEdges.has(key)
                    ? "path"
                    : crossing
                      ? "active"
                      : "idle") as EntityState,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { vertices: labels.length, best, ...extra },
        };
    };

    yield snap("Read the graph and the vertex ordering.", 0, new Set(), []);

    best = 0;
    yield snap("The running maximum starts at zero.", 1, new Set(), [], { best });

    if (labels.length > MAX_VERTICES) {
        yield snap(
            `Input has ${labels.length} vertices; the exact induced-matching search is capped at ${MAX_VERTICES}, so the mim-width is undecided.`,
            6,
            new Set(),
            [],
            { mimWidth: "undecided", capped: true },
        );
        return;
    }

    for (let cut = 1; cut < ordering.length; cut += 1) {
        const left = new Set(ordering.slice(0, cut));
        const right = new Set(ordering.slice(cut));

        yield snap(`Cut after position ${cut} of the ordering.`, 2, left, [], {
            cut,
            left: [...left],
            right: [...right],
        });

        yield snap(
            `Left side has ${left.size} vertices, right side has ${right.size}.`,
            3,
            left,
            [],
            {
                cut,
                left: [...left],
                right: [...right],
            },
        );

        const matching = maxInducedMatching(left, right, neighbors);
        yield snap(
            `Maximum induced matching across the cut has size ${matching.length}.`,
            4,
            left,
            matching,
            {
                cut,
                mim: matching.length,
                matching: matching.map(([u, v]) => `${u}-${v}`),
            },
        );

        if (matching.length > best) {
            best = matching.length;
        }
        yield snap(`Best mim-value so far is ${best}.`, 5, left, matching, {
            cut,
            mim: matching.length,
            best,
        });
    }

    yield snap(
        `Done – this ordering has mim-width ${best}.`,
        6,
        new Set(),
        [],
        { mimWidth: best },
        true,
    );
}

/** The mim-width module, registered with the engine. */
const module: AlgorithmModule = {
    id: "mim-width",
    name: "Mim-Width of an Ordering",
    category: "graph",
    complexity: { time: "O(n · 2^n) worst case", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH, ordering: DEFAULT_ORDERING },
    visualType: "graph",
    run,
    pseudocode: [
        "read graph G and vertex ordering π",
        "best ← 0",
        "for each cut i between π[i−1] and π[i]:",
        "  L ← π[0..i−1], R ← π[i..n−1]",
        "  m ← maximum induced matching of the cut graph (L, R)",
        "  best ← max(best, m)",
        "return best as the mim-width of this ordering",
    ],
    education: {
        intuition:
            "A linear layout exposes a graph through its cuts. Across one cut the only relevant structure is the bipartite graph between the left and right halves, and an induced matching measures how many independent edge-disjoint connections cross at once. The largest such value over all cuts is the mim-width of the layout.",
        invariants: [
            "Every cut partitions the same vertex set, so left and right are always disjoint and exhaustive.",
            "A matched pair in the induced matching has no edge to any other matched pair.",
            "The running best is the maximum over all cuts processed so far.",
        ],
        correctness:
            "The recursive search considers a vertex of the left side and either leaves it unmatched or matches it to each available right-side neighbor. When a pair is matched, every neighbor of either endpoint is removed, which is exactly the induced condition. Every induced matching is reached by one of these branches, so the search returns a maximum one. Taking the maximum over cuts and then reporting it is the definition of mim-width for the ordering.",
        complexityRationale:
            "There are at most 2^n combinations of available left and right vertices, and each state does polynomial work, giving the exponential bound for the exact induced-matching search. The graph, adjacency sets and edge lists use O(n^2) space.",
        uses: [
            "Fixed-parameter algorithms on dense graph classes",
            "Measuring how tree-like a graph decomposition is",
            "Comparing linear layouts for dynamic programming",
            "Structure theory for bounded mim-width classes",
        ],
        references: [
            'F. Vatshelle, "New width parameters of graphs", PhD thesis, University of Bergen, 2012',
            'N. Brettell, A. Munaro, and D. Paulusma, "Bounding the mim-width of hereditary graph classes", Journal of Graph Theory, 2022',
            "S. Mengel, F. Vatshelle, and others, parameterized algorithms using mim-width, 2013",
        ],
        workedExample:
            "For a 6-cycle ordered around the ring, every cut is a path of at most two crossing edges, and no two of them can be induced together, so each cut has value 1 and the mim-width is 1. Adding a chord that jumps across the ordering can create a cut whose crossing graph is a star with two independent edges, raising the value to 2.",
    },
};

export default module;
