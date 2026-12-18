/**
 * matching-covered.ts - Matching-Covered Graph Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is matching-covered when every edge lies in at least one perfect
 * matching. This module enumerates all perfect matchings with a backtracking
 * search that always pairs the smallest unmatched vertex with each available
 * neighbor, marks the edges of every matching it completes, and finally checks
 * whether every edge was marked. A graph with no perfect matching is not
 * matching-covered unless it has no edges. The default is the 6-cycle, whose
 * two alternating perfect matchings together cover all six edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * E) in the worst case (matching enumeration)
 *   Space: O(V + E) for the graph and the current matching
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being paired is YELLOW (comparing).
 *   - Matched vertices are BLUE (visited) and matched edges are highlighted (active).
 *   - Edges seen in some perfect matching turn GREEN (sorted).
 *   - Uncovered edges are described in RED (error) prose at the end.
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

const MAX_VERTICES = 16;

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "A"],
];

function edgeKey(a: number, b: number): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function normalize(input: unknown): { vertices: string[]; edges: Array<[string, string]> } {
    const task = (input as GraphTask | null) ?? {};
    const labels = new Set<string>();
    for (const value of task.vertices ?? DEFAULT_VERTICES) labels.add(String(value));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        labels.add(String(a));
        labels.add(String(b));
    }
    const vertices = [...labels].sort();
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) continue;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([u, v]);
    }
    return { vertices, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { vertices, edges } = normalize(input);
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const neighbors: number[][] = vertices.map(() => []);
    for (const [u, v] of edges) {
        const a = index.get(u) as number;
        const b = index.get(v) as number;
        neighbors[a]?.push(b);
        neighbors[b]?.push(a);
    }
    neighbors.forEach((list) => list.sort((a, b) => a - b));

    const mate = new Array<number>(n).fill(-1);
    const covered = new Set<string>();
    let matchings = 0;
    let cursor = -1;
    let pairCursor: [number, number] | null = null;
    let done = false;
    let step = 0;

    const nodes: VisualEntity[] = vertices.map((label) => ({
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
    const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const matching = new Set<string>();
        for (let v = 0; v < n; v += 1) {
            if (mate[v] > v) matching.add(edgeKey(v, mate[v] as number));
        }
        const nodeState = (i: number): EntityState => {
            if (pairCursor && (i === pairCursor[0] || i === pairCursor[1])) return "comparing";
            if (i === cursor) return "comparing";
            if (mate[i] >= 0) return "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({ ...node, state: nodeState(i) })),
            edges: visualEdges.map((edge, i) => {
                const [u, v] = edges[i] as [string, string];
                const key = edgeKey(index.get(u) as number, index.get(v) as number);
                return {
                    ...edge,
                    state: matching.has(key) ? "active" : covered.has(key) ? "sorted" : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                matchings,
                covered: [...covered].length,
                matchingCovered: done && covered.size === edges.length,
                vertices: n,
                edges: edges.length,
                ...extra,
            },
        };
    };

    function* enumerate(): Generator<VisualFrame, void, unknown> {
        let v = -1;
        for (let i = 0; i < n; i += 1) {
            if (mate[i] < 0) {
                v = i;
                break;
            }
        }
        if (v < 0) {
            matchings += 1;
            for (let i = 0; i < n; i += 1) {
                if (mate[i] > i) covered.add(edgeKey(i, mate[i] as number));
            }
            yield snapshot(`Perfect matching ${matchings} found; mark its edges as allowed.`, 3);
            return;
        }
        cursor = v;
        for (const w of neighbors[v] ?? []) {
            if (mate[w] >= 0) continue;
            mate[v] = w;
            mate[w] = v;
            pairCursor = [v, w];
            yield snapshot(`Pair ${vertices[v]} with ${vertices[w]}.`, 2);
            yield* enumerate();
            mate[v] = -1;
            mate[w] = -1;
            pairCursor = null;
            yield snapshot(`Undo the pair ${vertices[v]}-${vertices[w]}.`, 4);
        }
        cursor = -1;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });
    yield snapshot("Pick the smallest unmatched vertex and enumerate its partners.", 1);

    if (n > MAX_VERTICES) {
        yield snapshot(
            `Input has ${n} vertices; the exact matching enumeration is capped at ${MAX_VERTICES}, so matching-covered is undecided.`,
            6,
            { matchingCovered: "undecided", capped: true },
        );
        return;
    }

    yield* enumerate();

    done = true;
    cursor = -1;
    yield snapshot(
        `${matchings} perfect matching(s) cover ${covered.size} of ${edges.length} edges.`,
        5,
    );
    if (covered.size === edges.length) {
        yield snapshot(
            "Done: every edge lies in a perfect matching, so G is matching-covered.",
            6,
            {
                matchingCovered: true,
            },
        );
    } else {
        const missing = edges.filter(
            ([u, v]) => !covered.has(edgeKey(index.get(u) as number, index.get(v) as number)),
        );
        yield snapshot(
            `Done: G is not matching-covered; ${missing.map(([u, v]) => `${u}-${v}`).join(", ")} lie in no perfect matching.`,
            6,
            { matchingCovered: false },
        );
    }
}

const module: AlgorithmModule = {
    id: "matching-covered",
    name: "Matching-Covered Test",
    category: "graph",
    complexity: { time: "O(2^n · E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set covered = empty",
        "enumerate perfect matchings by picking the smallest unmatched vertex",
        "try pairing it with each unmatched neighbor",
        "if every vertex is paired, record the matching's edges",
        "undo the pair and continue",
        "done: an edge is allowed iff it appears in some recorded matching",
        "report whether every edge is allowed (G is matching-covered)",
    ],
    education: {
        intuition:
            "A perfect matching pairs up all vertices. An edge is allowed when at least one pairing uses it, and a graph is matching-covered when no edge is left out. The search fixes the smallest unmatched vertex each time, which removes duplicate matchings, and records the edges of every complete pairing. At the end, comparing the recorded set with the edge list is the whole test.",
        invariants: [
            "mate is symmetric: mate[u] = v exactly when mate[v] = u.",
            "Every matched edge is disjoint from every other matched edge.",
            "covered contains exactly the edges of the perfect matchings found so far.",
        ],
        correctness:
            "Pairing the smallest unmatched vertex with each available neighbor enumerates every perfect matching exactly once: any matching must pair that vertex, and the choice of its partner determines the rest recursively. Therefore an edge is in covered if and only if some perfect matching uses it. The graph is matching-covered exactly when every edge is in covered, which is what the final comparison reports.",
        complexityRationale:
            "The recursion branches over choices of a partner for a vertex, so there are at most (n-1)(n-3)... pairings, bounded by 2^n. Each completed matching touches O(n) edges and each snapshot scans m edges, giving O(2^n · E). The graph, the mate array, and the covered set take O(V + E) space.",
        uses: [
            "Testing whether a network has a robust pairing structure",
            "A building block in matching theory and Pfaffian orientation checks",
            "Teaching symmetry-eliminating enumeration",
        ],
        references: [
            "L. Lovasz and M. D. Plummer, Matching Theory, North-Holland, 1986",
            "D. B. West, Introduction to Graph Theory, Prentice Hall, 2001",
            "J. A. Bondy and U. S. R. Murty, Graph Theory, Springer, 2008",
        ],
        workedExample:
            "On the 6-cycle A-B-C-D-E-F-A, the perfect matchings are A-B with C-D and E-F, or B-C with D-E and F-A. Every one of the six edges appears in one of the two, so the 6-cycle is matching-covered.",
    },
};

export default module;
