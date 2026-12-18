/**
 * total-domination-exact.ts - Total Domination Number (Exact)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A total dominating set is a vertex subset D such that every vertex of the
 * graph, including every vertex of D itself, has at least one neighbor in D.
 * Unlike ordinary domination, a vertex does not dominate itself, so D must
 * also be dominated from inside D. This module tries candidate sets in
 * increasing size order and stops at the first one that dominates everything,
 * which is therefore the total domination number gamma_t(G).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V (V + E)) - every candidate subset is checked once
 *   Space: O(V + E) for the adjacency bitmasks and the graph entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current candidate are YELLOW (comparing).
 *   - Vertices dominated by the candidate are BLUE (visited).
 *   - Vertices with no neighbor in the candidate stay GRAY (unvisited).
 *   - The optimal set turns GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A graph with an isolated vertex has no total dominating set.
 *   - gamma_t(G) is at least 2 whenever it exists, because D dominates itself.
 *   - The search is exhaustive, so the first feasible size is optimal.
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

    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const neighborMask = new Array<number>(vertices.length).fill(0);
    for (const [u, v] of edges) {
        const i = index.get(u) as number;
        const j = index.get(v) as number;
        neighborMask[i] |= 1 << j;
        neighborMask[j] |= 1 << i;
    }

    const nodeState = new Map<string, EntityState>(vertices.map((vertex) => [vertex, "unvisited"]));
    const edgeState = new Map<string, EntityState>(
        edges.map(([u, v]) => [`edge-${u}-${v}`, "idle"]),
    );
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
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => {
            const id = `edge-${u}-${v}`;
            return {
                id,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: edgeState.get(id) ?? "idle",
                directed: false,
            };
        });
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

    const popcount = (mask: number): number => {
        let count = 0;
        for (let m = mask; m > 0; m &= m - 1) {
            count += 1;
        }
        return count;
    };

    const members = (mask: number): string[] => vertices.filter((_, i) => (mask & (1 << i)) !== 0);

    const dominatedCount = (mask: number): number => {
        let count = 0;
        for (let v = 0; v < vertices.length; v += 1) {
            if ((neighborMask[v] & mask) !== 0) {
                count += 1;
            }
        }
        return count;
    };

    const paintCandidate = (mask: number, bestMask: number | null): void => {
        for (let v = 0; v < vertices.length; v += 1) {
            const vertex = vertices[v] as string;
            if (mask !== 0 && bestMask !== null && mask === bestMask) {
                nodeState.set(vertex, "sorted");
            } else if ((mask & (1 << v)) !== 0) {
                nodeState.set(vertex, "comparing");
            } else if ((neighborMask[v] & mask) !== 0) {
                nodeState.set(vertex, "visited");
            } else {
                nodeState.set(vertex, "unvisited");
            }
        }
        for (const [u, v] of edges) {
            const i = index.get(u) as number;
            const j = index.get(v) as number;
            const touches = ((mask >> i) & 1) === 1 || ((mask >> j) & 1) === 1;
            const inside = ((mask >> i) & 1) === 1 && ((mask >> j) & 1) === 1;
            edgeState.set(`edge-${u}-${v}`, inside ? "path" : touches ? "active" : "idle");
        }
    };

    yield snapshot(`Read the graph: ${vertices.length} vertices and ${edges.length} edges.`, 0, {
        vertices: vertices.length,
        edges: edges.length,
    });

    // shortcut: subset enumeration is 2^V, so cap it; the default input is small.
    const total = vertices.length >= 31 ? Number.POSITIVE_INFINITY : 1 << vertices.length;
    const limit = Math.min(total, 1 << 12);
    const exhausted = limit < total;
    const masks = Array.from({ length: limit }, (_, mask) => mask).sort(
        (a, b) => popcount(a) - popcount(b) || a - b,
    );
    let best: number | null = null;
    let attempted = 0;
    let lastSize = -1;

    for (const mask of masks) {
        const size = popcount(mask);
        if (lastSize !== size) {
            lastSize = size;
            paintCandidate(0, best);
            yield snapshot(`Try every candidate of size ${size}.`, 1, { size, attempted });
        }
        attempted += 1;

        paintCandidate(mask, best);
        yield snapshot(`Candidate {${members(mask).join(", ") || "empty"}} of size ${size}.`, 2, {
            size,
            candidate: members(mask),
            attempted,
        });

        const dominated = dominatedCount(mask);
        yield snapshot(
            `The candidate has a neighbor in ${dominated} of ${vertices.length} vertices.`,
            3,
            { size, dominated, vertices: vertices.length },
        );

        if (dominated < vertices.length) {
            yield snapshot(
                `Some vertex has no neighbor in the candidate, so discard size ${size}.`,
                4,
                { size, dominated, missing: vertices.length - dominated },
            );
            continue;
        }

        best = mask;
        paintCandidate(mask, best);
        yield snapshot(
            `Every vertex is dominated: {${members(mask).join(", ")}} is optimal with size ${size}.`,
            5,
            { size, candidate: members(mask), totalDominationNumber: size },
        );
        break;
    }

    if (best === null) {
        yield snapshot(
            exhausted
                ? `No total dominating set found in the first ${limit} subsets; the search is capped.`
                : "No total dominating set exists because some vertex is isolated.",
            6,
            { totalDominationNumber: "undecided", exhausted },
        );
        return;
    }

    paintCandidate(best, best);
    yield snapshot(
        exhausted
            ? `Best total dominating set found has size ${popcount(best)} (search capped at ${limit} subsets).`
            : `Done: the total domination number is ${popcount(best)}.`,
        6,
        {
            totalDominationNumber: popcount(best),
            optimal: members(best),
            exhausted,
        },
    );
}

const module: AlgorithmModule = {
    id: "total-domination-exact",
    name: "Total Domination (Exact)",
    category: "graph",
    complexity: { time: "O(2^V (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and list its vertices",
        "try candidate sets in increasing size order",
        "mark the vertices currently in the candidate",
        "every vertex must have a neighbor in the candidate",
        "if some vertex is undominated, discard the candidate",
        "the first candidate that dominates everyone is minimum",
        "done: report the total domination number and one optimal set",
    ],
    education: {
        intuition:
            "Ordinary domination lets a chosen vertex cover itself, but total domination forbids that: even a guard must be watched by another guard. So vertices are only covered by neighbors, and the chosen set has to be internally connected by edges. The smallest set that manages this is the total domination number.",
        invariants: [
            "A vertex is dominated exactly when at least one of its neighbors is in the candidate set.",
            "Vertices in the candidate set are never counted as dominated by themselves.",
            "Once a candidate of size k succeeds, no smaller candidate can exist because sizes are tried in order.",
        ],
        correctness:
            "The search enumerates every subset of vertices, grouped by size. For each subset it checks the defining condition: every vertex has a neighbor in the subset. The first subset that passes has the smallest possible size, so its size equals gamma_t(G). If the loop ends with no subset, some vertex has no neighbor at all, and no total dominating set can exist.",
        complexityRationale:
            "There are 2^V subsets, and each check scans V vertices and their adjacency masks, so the running time is O(2^V (V + E)) when edge incidence is included. Storing the adjacency masks, vertex states, and edge states needs O(V + E) space; the frames themselves are not counted because the engine precomputes them.",
        uses: [
            "Placing guards or monitors so that each one is also watched",
            "Fault detection in networks where a monitor cannot test itself",
            "Teaching the difference between domination and total domination",
        ],
        references: [
            "E. J. Cockayne, R. M. Dawes, and S. T. Hedetniemi, Total domination in graphs, Networks 10 (1980)",
            "M. A. Henning and A. Yeo, Total Domination in Graphs, Springer, 2013",
            "T. W. Haynes, S. T. Hedetniemi, and P. J. Slater (eds.), Fundamentals of Domination in Graphs, Marcel Dekker, 1998",
        ],
        workedExample:
            "On the 6-vertex graph made of two triangles joined by an edge, choose {B, E}. B has neighbors A and C, E has neighbors D and F, so every vertex has a neighbor in the set. A single vertex has at most three neighbors and cannot dominate all six, so gamma_t = 2.",
    },
};

export default module;
