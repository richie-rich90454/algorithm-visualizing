/**
 * neighbor-locating-coloring.ts - Neighbor-Locating Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A neighbor-locating coloring is a proper coloring in which any two vertices
 * can be told apart by the colors visible next door: the set of colors on the
 * open neighborhood of u differs from the set on the open neighborhood of v
 * for every pair u, v. This is the graph version of placing landmarks so that
 * every position has a unique signature. The module searches k = 1, 2, ...
 * upward with backtracking and reports the smallest palette that works,
 * together with a witness coloring. Twin vertices with identical open
 * neighborhoods can never be separated, so the search may also report failure.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^n * (V + E)) in the worst case (exhaustive search)
 *   Space: O(V + E) for the graph and one coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited).
 *   - Vertices whose neighborhood color sets collide are RED (error).
 *   - The winning coloring turns GREEN (sorted).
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

const MAX_VERTICES = 12;
const MAX_ATTEMPTS = 200_000;

const DEFAULT_VERTICES = ["A", "B", "C", "D"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
];

function normalize(input: unknown): {
    allVertices: string[];
    vertices: string[];
    edges: Array<[string, string]>;
} {
    const task = (input as GraphTask | null) ?? {};
    const labels = new Set<string>();
    for (const value of task.vertices ?? DEFAULT_VERTICES) labels.add(String(value));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        labels.add(String(a));
        labels.add(String(b));
    }
    const allVertices = [...labels].sort();
    const vertices = allVertices.slice(0, MAX_VERTICES);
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
    return { allVertices, vertices, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { allVertices, vertices, edges } = normalize(input);
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const neighbors: number[][] = vertices.map(() => []);
    for (const [u, v] of edges) {
        const a = index.get(u) as number;
        const b = index.get(v) as number;
        neighbors[a]?.push(b);
        neighbors[b]?.push(a);
    }

    const colors = new Array<number>(n).fill(0);
    let best: number[] | null = null;
    let bestK = 0;
    let cursor = -1;
    let flagged = new Set<number>();
    let attempts = 0;
    let exhausted = false;
    let collisions = 0;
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

    const colorsText = (value: number[]): string =>
        vertices.map((vertex, i) => `${vertex}:${value[i] ?? 0}`).join(", ");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeState = (i: number): EntityState => {
            if (flagged.has(i)) return "error";
            if (i === cursor) return "comparing";
            if (colors[i]! > 0) return best ? "sorted" : "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({ ...node, state: nodeState(i) })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                k: bestK,
                attempts,
                collisions,
                colors: colorsText(colors),
                ...extra,
            },
        };
    };

    function signature(v: number): string {
        const seen = new Set<number>();
        for (const w of neighbors[v] ?? []) seen.add(colors[w] as number);
        return [...seen].sort((a, b) => a - b).join(",");
    }

    function colliding(): number[] {
        const groups = new Map<string, number[]>();
        for (let v = 0; v < n; v += 1) {
            const key = signature(v);
            groups.set(key, [...(groups.get(key) ?? []), v]);
        }
        const result: number[] = [];
        for (const group of groups.values()) {
            if (group.length > 1) result.push(...group);
        }
        return result;
    }

    function* search(v: number, k: number): Generator<VisualFrame, boolean, unknown> {
        if (v === n) {
            cursor = -1;
            const clash = colliding();
            flagged = new Set(clash);
            if (clash.length === 0) {
                best = colors.slice();
                bestK = k;
                yield snapshot(`Every neighborhood color set is distinct; k = ${k} works.`, 6);
                return true;
            }
            collisions += 1;
            yield snapshot(
                `${clash.map((i) => vertices[i]).join(", ")} share a neighborhood signature, so reject k = ${k}.`,
                5,
            );
            flagged = new Set();
            return false;
        }
        cursor = v;
        let used = 0;
        for (let i = 0; i < v; i += 1) used = Math.max(used, colors[i] as number);
        const limit = Math.min(k, used + 1);
        for (let color = 1; color <= limit; color += 1) {
            attempts += 1;
            if (attempts > MAX_ATTEMPTS) {
                exhausted = true;
                return false;
            }
            let clash = false;
            for (const w of neighbors[v] ?? []) {
                if (w < v && colors[w] === color) clash = true;
            }
            if (clash) {
                flagged = new Set([v]);
                yield snapshot(
                    `Color ${color} on ${vertices[v]} repeats at a neighbor, so reject it.`,
                    4,
                );
                flagged = new Set();
                continue;
            }
            colors[v] = color;
            yield snapshot(`Try color ${color} on ${vertices[v]}.`, 3);
            if (yield* search(v + 1, k)) return true;
            if (exhausted) return false;
            colors[v] = 0;
        }
        cursor = -1;
        return false;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });

    if (allVertices.length > n) {
        yield snapshot(
            `Input has ${allVertices.length} vertices; the exact search is capped at ${MAX_VERTICES}, so the neighbor-locating chromatic number is undecided.`,
            7,
            { optimal: "undecided", capped: true },
        );
        return;
    }

    for (let k = 1; k <= n; k += 1) {
        colors.fill(0);
        yield snapshot(`Try k = ${k} colors.`, 1, { trying: k });
        yield snapshot(`Clear the coloring and start the backtracking search for k = ${k}.`, 2, {
            trying: k,
        });
        if (yield* search(0, k)) break;
        if (exhausted) break;
    }

    cursor = -1;
    if (exhausted && !best) {
        yield snapshot(
            `Search hit the ${MAX_ATTEMPTS}-attempt cap, so the neighbor-locating chromatic number is undecided.`,
            7,
            { optimal: "undecided", capped: true },
        );
        return;
    }
    if (best) {
        for (let i = 0; i < n; i += 1) colors[i] = best[i] as number;
        yield snapshot(
            `Done: neighbor-locating chromatic number ${bestK} with ${colorsText(colors)}.`,
            7,
            { optimal: true },
        );
    } else {
        yield snapshot("Done: no neighbor-locating coloring exists for this graph.", 7, {
            optimal: false,
        });
    }
}

const module: AlgorithmModule = {
    id: "neighbor-locating-coloring",
    name: "Neighbor-Locating Coloring",
    category: "graph",
    complexity: { time: "O(k^n · (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set best = n + 1",
        "for k = 1 to n:",
        "  clear the colors and start a backtracking search",
        "  try a color on the next vertex, skipping colors used by a neighbor",
        "  reject a color that repeats at a neighbor",
        "  at a full coloring, compare the neighborhood color sets of every pair",
        "  if all pairs differ, record k and stop",
        "done: report the neighbor-locating chromatic number and a coloring",
    ],
    education: {
        intuition:
            "Colors act like landmarks: a vertex is described by the set of colors it can see next door. If two vertices see the same set, no observer can tell them apart, so the coloring fails. The search is an ordinary proper-coloring backtrack that only judges a candidate at the leaves, when every neighborhood signature can be compared. Increasing k adds landmarks, and the first k that separates all vertices is the neighbor-locating chromatic number.",
        invariants: [
            "Adjacent vertices always receive different colors.",
            "Colors are introduced canonically, so no vertex gets a color more than one above the current maximum.",
            "At a leaf, the coloring is accepted exactly when all open-neighborhood color sets are pairwise distinct.",
        ],
        correctness:
            "The backtracking visits every canonical proper coloring with at most k colors. The leaf test is the definition of neighbor-locating, so an accepted leaf is a valid witness and a rejected one is not. Since k increases from one and each smaller k is exhausted, the first success is the minimum. If two vertices have identical open neighborhoods they can never be separated, and the search correctly runs out of k values and reports failure.",
        complexityRationale:
            "The search tree has at most k^n leaves. Each leaf builds n signatures of size at most Δ and groups them, which costs O(n · Δ log Δ) inside an O(V + E) bound, and each edge check along the way costs O(Δ). The total is O(k^n · (V + E)). Only the graph, one color array, and the recursion stack are stored, so space is O(V + E).",
        uses: [
            "Fault detection in networks where monitors report the colors they observe",
            "Teaching the distinction between locating and neighbor-locating colorings",
            "A small example of a coloring constraint that is checked globally rather than locally",
        ],
        references: [
            "G. Chartrand, E. Salehi, and P. Zhang, The Partition Dimension of a Graph, Aequationes Mathematicae, 2000",
            "F. Okamoto, E. Salehi, and P. Zhang, A Checkerboard Problem and Locating Colorings, Bulletin of the Institute of Combinatorics and its Applications, 2010",
            "M. Korivand, A. R. Ashrafi, and S. A. Hosseini, Neighbor-Locating Colorings of Graphs, Discrete Applied Mathematics, 2021",
        ],
        workedExample:
            "On the path A-B-C-D, two colors force A and C to share the signature {2} while B and D share {1}, so k = 2 fails. With three colors, A=1, B=2, C=3, D=1 is proper and the signatures are A:{2}, B:{1,3}, C:{1,2}, D:{3}, all different, so the neighbor-locating chromatic number is 3.",
    },
};

export default module;
