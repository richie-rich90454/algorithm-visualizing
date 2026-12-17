/**
 * sigma-coloring.ts - Sigma Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sigma coloring gives every vertex a color so that adjacent vertices see
 * different sums of colors around them: for an edge u-v, the sum of the colors
 * of u's neighbors must differ from the sum of the colors of v's neighbors.
 * The coloring itself need not be proper; only the neighbor sums must differ
 * across every edge. The sigma chromatic number is the fewest colors needed.
 *
 * This is a different constraint from proper coloring, acyclic coloring, or
 * injective coloring: it compares aggregate information computed one hop away
 * from each endpoint rather than the endpoint colors themselves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case, bounded by the k-colorings of V
 *   Space: O(V + E) for adjacency and the color array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Its color class is BLUE (visited) and the rest are ORANGE (unvisited).
 *   - An edge whose endpoints have equal sums turns RED (error).
 *   - The final coloring turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - One color works only if no edge joins two vertices of equal degree.
 *   - The neighbor sums depend on the colors of neighbors, not on the vertex.
 *   - The exact search proves the reported number is optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface SigmaInput {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

const PALETTE: EntityState[] = ["visited", "highlight", "active", "pivot", "sorted", "comparing"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SigmaInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const safeLabels = labels.length > 0 ? labels : ["A"];
    const neighbors = new Map<string, string[]>(safeLabels.map((label) => [label, []]));
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (!neighbors.has(u) || !neighbors.has(v) || u === v) continue;
            if (!neighbors.get(u)!.includes(v)) neighbors.get(u)!.push(v);
            if (!neighbors.get(v)!.includes(u)) neighbors.get(v)!.push(u);
        }
    }
    for (const list of neighbors.values()) list.sort();
    const edgePairs: Array<[string, string]> = [];
    for (const u of safeLabels) {
        for (const v of neighbors.get(u) ?? []) {
            if (u < v) edgePairs.push([u, v]);
        }
    }
    edgePairs.sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`));

    const nodes = makeGraphNodes(safeLabels);
    const edges: VisualEdge[] = edgePairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const order = [...safeLabels].sort((a, b) => {
        const diff = (neighbors.get(b)?.length ?? 0) - (neighbors.get(a)?.length ?? 0);
        return diff !== 0 ? diff : a.localeCompare(b);
    });

    const color = new Map<string, number>();
    const n = safeLabels.length;
    let step = 0;
    let currentK = 0;
    let active: string | null = null;
    let conflictEdge: [string, string] | null = null;
    let finalColors: Map<string, number> | null = null;
    // shortcut: backtracking is exponential, so cap the number of assignments.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const sumOf = (vertex: string): number | null => {
        let total = 0;
        for (const nb of neighbors.get(vertex) ?? []) {
            if (!color.has(nb)) return null;
            total += color.get(nb) ?? 0;
        }
        return total;
    };

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const sums = safeLabels.map((label) => {
            const value = sumOf(label);
            return `${label}:${value === null ? "-" : value}`;
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node) => {
                let state: EntityState;
                if (final) state = "sorted";
                else if (node.label === active)
                    state = conflictEdge !== null ? "error" : "comparing";
                else if (color.has(node.label))
                    state = PALETTE[(color.get(node.label) ?? 0) % PALETTE.length]!;
                else state = "unvisited";
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const u = edge.sourceId.replace(/^node-/, "");
                const v = edge.targetId.replace(/^node-/, "");
                const conflict =
                    conflictEdge !== null &&
                    ((conflictEdge[0] === u && conflictEdge[1] === v) ||
                        (conflictEdge[0] === v && conflictEdge[1] === u));
                return { ...edge, state: conflict ? ("error" as const) : ("idle" as const) };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                k: currentK,
                colors: safeLabels.map((label) =>
                    color.has(label) ? `${label}:${color.get(label)}` : `${label}:-`,
                ),
                sums,
                assigned: color.size,
                vertex: active ?? "",
                ...extra,
            },
        };
    };

    yield snap(`Read ${n} vertices and ${edgePairs.length} edges.`, 0);

    const firstConflict = (): [string, string] | null => {
        for (const [u, v] of edgePairs) {
            const su = sumOf(u);
            const sv = sumOf(v);
            if (su !== null && sv !== null && su === sv) return [u, v];
        }
        return null;
    };

    function* assign(position: number, k: number): Generator<VisualFrame, boolean, unknown> {
        if (work >= MAX_WORK) {
            exhausted = true;
            return false;
        }
        work += 1;
        if (position === n) return true;
        const vertex = order[position] ?? "";
        active = vertex;
        for (let value = 0; value < k; value += 1) {
            color.set(vertex, value);
            const conflict = firstConflict();
            if (conflict !== null) {
                conflictEdge = conflict;
                yield snap(
                    `Color ${value} on ${vertex} makes the sums at ${conflict[0]}-${conflict[1]} equal.`,
                    3,
                    { color: value, conflict: `${conflict[0]}-${conflict[1]}` },
                );
                color.delete(vertex);
                conflictEdge = null;
                continue;
            }
            conflictEdge = null;
            yield snap(
                `Color ${value} on ${vertex}; current sums ${safeLabels.map((label) => `${label}:${sumOf(label) ?? "-"}`).join(" ")}.`,
                2,
                { color: value },
            );
            if (yield* assign(position + 1, k)) return true;
            color.delete(vertex);
            active = vertex;
            yield snap(`Undo color ${value} on ${vertex}.`, 4, { color: value });
        }
        return false;
    }

    for (let k = 1; k <= n; k += 1) {
        currentK = k;
        color.clear();
        active = null;
        conflictEdge = null;
        yield snap(`Attempt k = ${k}.`, 1, { k });
        const success = yield* assign(0, k);
        if (success) {
            finalColors = new Map(color);
            yield snap(`${k} color(s) suffice; no smaller k survived.`, 5, { k });
            break;
        }
        if (exhausted) {
            yield snap(`Search budget exhausted while trying k = ${k}.`, 1, { k });
            break;
        }
        yield snap(`Every coloring with ${k} color(s) fails.`, 1, { k, exhausted: true });
    }

    if (finalColors !== null) {
        color.clear();
        for (const [label, value] of finalColors) color.set(label, value);
    }
    active = null;
    conflictEdge = null;
    yield snap(
        finalColors !== null
            ? `Sigma coloring uses ${currentK} color(s).`
            : exhausted
              ? `Search budget exhausted; no sigma coloring found up to k = ${currentK}.`
              : `No sigma coloring found within ${n} color(s).`,
        6,
        {
            chromaticNumber: finalColors !== null ? currentK : exhausted ? -1 : n,
            exhausted,
        },
        true,
    );
}

const module: AlgorithmModule = {
    id: "sigma-coloring",
    name: "Sigma Coloring",
    category: "graph",
    complexity: { time: "O(k^V) worst case", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and build adjacency",
        "for a candidate k, color vertices in order",
        "compute the neighbor color sum of each vertex",
        "if an edge joins equal sums, reject the coloring",
        "if a vertex runs out of colors, backtrack",
        "keep the smallest k that survives",
        "return the sigma coloring and its color count",
    ],
    education: {
        intuition:
            "Instead of asking neighbors to look different, sigma coloring asks them to see different surroundings. Each vertex summarizes its neighbors by the sum of their colors; an edge is satisfied when the two summaries differ. Small graphs often need more colors than a proper coloring would suggest because the sums, not the vertex colors, must separate every edge.",
        invariants: [
            "The neighbor sum of a vertex is undefined until all of its neighbors are colored.",
            "A rejected partial coloring has an edge whose two endpoints already have equal complete sums.",
            "The color map after a backtrack is exactly the earlier partial coloring.",
        ],
        correctness:
            "A partial coloring is discarded only when a fully determined edge has equal sums, which no extension can repair because sums never change once all neighbors are colored. Conversely, when all vertices are colored every edge has two defined sums and the search has verified they differ, so the result is a sigma coloring. The loop tries every k in increasing order and the exhaustive search proves each smaller k impossible, so the first success is the sigma chromatic number.",
        complexityRationale:
            "Each assignment recomputes neighbor sums by scanning adjacency, O(E) per node, and the backtracking tree has at most k^V leaves in the worst case. The adjacency lists and color map use O(V + E) space.",
        uses: [
            "Frequency assignment where aggregate interference must differ",
            "Teaching constraint satisfaction with global neighborhood checks",
            "Studying the gap between proper and sigma chromatic numbers",
        ],
        references: [
            "G. Chartrand, F. Okamoto, and P. Zhang, How Colorful Is a Graph?, 2009",
            "G. Chartrand and P. Zhang, Chromatic Graph Theory, CRC Press, 2009",
        ],
        workedExample:
            "On a 5-cycle, one color gives every neighbor sum equal to two, so every edge fails. With two colors an alternating coloring gives every vertex the same sum three, so all edges fail too. Three colors can separate the sums, and the exhaustive search confirms that no two-coloring works, so the sigma chromatic number is three.",
    },
};

export default module;
