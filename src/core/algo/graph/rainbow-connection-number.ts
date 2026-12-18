/**
 * rainbow-connection-number.ts - Rainbow Connection Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A path is rainbow when no color repeats on it. A coloring of the edges is
 * rainbow-connected when every pair of vertices is joined by at least one
 * rainbow path, and the rainbow connection number rc(G) is the fewest colors
 * that achieve this. This module tries k = 1, 2, ... and enumerates every
 * k-coloring of the edges. For each coloring it runs a breadth-first search
 * over states (vertex, set of colors used), which decides rainbow reachability,
 * and stops at the first k that connects all pairs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * k^m * V * 2^k) in the worst case (all colorings, all states)
 *   Space: O(V + E + V * 2^k) for the graph and the search states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges display their assigned color as a label.
 *   - The coloring being tested is YELLOW (active).
 *   - A rainbow-connected coloring turns GREEN (sorted).
 *   - A failed coloring stays neutral (idle).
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

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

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
    const m = edges.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const incident: Array<Array<[number, number]>> = vertices.map(() => []);
    edges.forEach(([u, v], e) => {
        const a = index.get(u) as number;
        const b = index.get(v) as number;
        incident[a]?.push([b, e]);
        incident[b]?.push([a, e]);
    });

    const colors = new Array<number>(m).fill(0);
    let k = 0;
    let bestK = 0;
    let witness: number[] | null = null;
    let connected = false;
    let colorings = 0;
    let step = 0;
    // shortcut: k^m colorings, so cap how many are tested.
    const MAX_COLORINGS = 2000;
    let exhausted = false;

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
        edges.map(([u, v], i) => `${u}${v}:${(value[i] ?? 0) + 1}`).join(", ");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const success = connected;
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: success
                    ? "sorted"
                    : (incident[index.get(node.label) as number]?.length ?? 0) > 0
                      ? "visited"
                      : "unvisited",
            })),
            edges: visualEdges.map((edge, i) => ({
                ...edge,
                label: k > 0 ? String((colors[i] ?? 0) + 1) : "",
                state: success ? "sorted" : k > 0 ? "active" : "idle",
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                k: bestK > 0 ? bestK : k,
                colorings,
                connected,
                coloring: colorsText(colors),
                witness: witness ? witness.map((c) => c + 1).join(",") : "",
                vertices: n,
                edges: m,
                ...extra,
            },
        };
    };

    function rainbowConnected(): boolean {
        for (let s = 0; s < n; s += 1) {
            const seen: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
            seen[s]?.add(0);
            const queue: Array<[number, number]> = [[s, 0]];
            for (let head = 0; head < queue.length; head += 1) {
                const [v, mask] = queue[head] as [number, number];
                for (const [w, e] of incident[v] ?? []) {
                    const bit = 1 << (colors[e] as number);
                    if ((mask & bit) !== 0) continue;
                    const next = mask | bit;
                    if (!(seen[w] as Set<number>).has(next)) {
                        (seen[w] as Set<number>).add(next);
                        queue.push([w, next]);
                    }
                }
            }
            if (seen.some((states) => states.size === 0)) return false;
        }
        return true;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${m} edges.`, 0, {
        vertices: n,
        edges: m,
    });

    for (k = 1; k <= m && witness === null; k += 1) {
        connected = false;
        yield snapshot(`Try k = ${k} colors.`, 1, { trying: k });
        yield snapshot(`Enumerate the ${k ** m} colorings of the ${m} edges.`, 2, { trying: k });
        const total = k ** m;
        for (let code = 0; code < total; code += 1) {
            if (colorings >= MAX_COLORINGS) {
                exhausted = true;
                break;
            }
            let value = code;
            for (let e = 0; e < m; e += 1) {
                colors[e] = value % k;
                value = Math.floor(value / k);
            }
            colorings += 1;
            yield snapshot(`Test coloring ${colorsText(colors)}.`, 3);
            const ok = rainbowConnected();
            connected = ok;
            yield snapshot(
                ok
                    ? "Every pair has a rainbow path; this coloring connects the graph."
                    : "Some pair has no rainbow path, because repeating a color breaks the path.",
                4,
            );
            if (ok) {
                witness = colors.slice();
                bestK = k;
                yield snapshot(`Record k = ${k} as the rainbow connection number.`, 5);
                break;
            }
        }
        if (exhausted) break;
    }

    if (witness) {
        for (let e = 0; e < m; e += 1) colors[e] = witness[e] as number;
        connected = true;
        yield snapshot(
            `Done: rainbow connection number ${bestK} with coloring ${colorsText(colors)}.`,
            6,
            { optimal: true },
        );
    } else {
        connected = false;
        yield snapshot(
            exhausted
                ? `Done: search capped after ${colorings} coloring(s); no rainbow-connected coloring found yet.`
                : "Done: no rainbow-connected coloring was found.",
            6,
            { optimal: false, exhausted },
        );
    }
}

const module: AlgorithmModule = {
    id: "rainbow-connection-number",
    name: "Rainbow Connection Number",
    category: "graph",
    complexity: { time: "O(m · k^m · V · 2^k)", space: "O(V + E + V · 2^k)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set m = number of edges",
        "for k = 1 to m:",
        "  enumerate all colorings of the edges with k colors",
        "  for each coloring, run a breadth-first search over (vertex, colors used)",
        "  a path is rainbow when no color repeats along it",
        "  if every vertex is reachable from every start, record k and stop",
        "done: report the rainbow connection number and a witness coloring",
    ],
    education: {
        intuition:
            "Imagine each edge painted a color and each traveler forbidden from reusing a color. A rainbow path is exactly such a trip with no repetition. The graph is rainbow-connected when every destination can be reached from every origin that way. The search tries palettes of increasing size and, for each palette, every assignment of colors to edges. Reachability is decided by a breadth-first search whose state remembers both the current vertex and the colors already spent.",
        invariants: [
            "A search state (v, S) means v is reachable from the start by a rainbow path using exactly the colors in S.",
            "A color bit already in S is never added again, so every discovered path is rainbow.",
            "The first k with a successful coloring is the minimum, because all smaller palettes were exhausted.",
        ],
        correctness:
            "The breadth-first search explores every rainbow path from a start, because any extension of a rainbow path is generated from its state and any non-rainbow extension is discarded. A vertex is reachable by a rainbow path exactly when some state containing it is discovered. The coloring is accepted only when this holds for every start and every vertex, which is the definition of rainbow-connected. Enumerating all colorings for each k and stopping at the first success yields the minimum k.",
        complexityRationale:
            "There are k^m colorings for a palette of size k. For each, the state space is V * 2^k and each state scans its incident edges, so one connectivity test costs O(E * 2^k) and the whole run is O(m · k^m · V · 2^k) in the worst case. The graph and the seen-state table take O(V + E + V * 2^k) space.",
        uses: [
            "Teaching state-space search with a memory of used resources",
            "Modeling secure routing where repeated keys weaken a path",
            "A small instance of an NP-hard connectivity parameter",
        ],
        references: [
            "G. Chartrand, G. L. Johns, K. A. McKeon, and P. Zhang, Rainbow Connection in Graphs, Mathematica Bohemica, 2008",
            "S. Chakraborty, E. Fischer, A. Matsliah, and R. Yuster, Hardness and Algorithms for Rainbow Connection, Journal of Combinatorial Optimization, 2011",
            "X. Li, Y. Shi, and Y. Sun, Rainbow Connections of Graphs: A Survey, Graphs and Combinatorics, 2013",
        ],
        workedExample:
            "On the 5-cycle A-B-C-D-E-A, two colors cannot work: with an alternating pattern the odd cycle forces two adjacent edges to share a color, and any pair at distance two then has no rainbow path of length two. Three colors do work, for example A-B=1, B-C=2, C-D=3, D-E=1, E-A=2, so the rainbow connection number is 3.",
    },
};

export default module;
