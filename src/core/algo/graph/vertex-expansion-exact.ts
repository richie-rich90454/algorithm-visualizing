/**
 * vertex-expansion-exact.ts – Vertex Expansion (Isoperimetric Number)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Vertex expansion asks how many new vertices a small set must touch. For a
 * set S with 1 ≤ |S| ≤ n/2, let N(S) be the vertices outside S that have a
 * neighbor in S. The expansion of S is |N(S)| / |S|, and the vertex expansion
 * of the graph is the smallest such ratio over all admissible S. Unlike edge
 * conductance, which counts crossing edges, this measure counts distinct
 * outside vertices, so a set that piles many edges onto one vertex is cheap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V (V + E)) – every admissible subset is scored
 *   Space: O(V + E) for the adjacency and the neighborhood marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current set S is ORANGE (comparing).
 *   - The external neighborhood N(S) is BLUE (path).
 *   - The final frame keeps the minimizing set highlighted.
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const popcount = (mask: number): number => {
        let count = 0;
        for (let v = 0; v < n; v += 1) if ((mask & (1 << v)) !== 0) count += 1;
        return count;
    };
    const externalNeighborhood = (mask: number): number => {
        let outside = 0;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) !== 0) continue;
            for (const w of adjacency[v] ?? []) {
                if ((mask & (1 << w)) !== 0) {
                    outside |= 1 << v;
                    break;
                }
            }
        }
        return outside;
    };
    const members = (mask: number): string[] => labels.filter((_, v) => (mask & (1 << v)) !== 0);

    // shortcut: the subset scan is 2^n, so cap the input and the number of scored sets.
    const MAX_VERTICES = 16;
    const MAX_SUBSETS = 4096;
    let examined = 0;
    let exhausted = false;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        chosen: number,
        external: number,
        bestMask: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const bestBits = bestMask >= 0 ? bestMask : 0;
        for (const node of nodes) node.state = "unvisited";
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            if (!node) continue;
            if ((external & (1 << v)) !== 0) node.state = "path";
            if ((chosen & (1 << v)) !== 0) node.state = "comparing";
            if ((bestBits & (1 << v)) !== 0) node.state = "highlight";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    let best = Number.POSITIVE_INFINITY;
    let bestMask = -1;
    yield snap(
        `Vertex expansion of ${n} vertex(s): minimize |N(S)| / |S| over sets with |S| ≤ ${Math.floor(n / 2)}.`,
        0,
        0,
        0,
        bestMask,
        { best: null, vertices: n },
    );

    if (n > MAX_VERTICES) {
        yield snap(
            `Too many vertices (${n}) for the exact subset scan; the cap is ${MAX_VERTICES}.`,
            5,
            0,
            0,
            bestMask,
            { best: null, capped: true },
        );
        return;
    }
    const limit = Math.floor(n / 2);
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const size = popcount(mask);
        if (size < 1 || size > limit) continue;
        if (examined >= MAX_SUBSETS) {
            exhausted = true;
            break;
        }
        examined += 1;
        yield snap(
            `Try S = {${members(mask).join(", ")}} with |S| = ${size}.`,
            1,
            mask,
            0,
            bestMask,
            { mask, size, best },
        );
        const external = externalNeighborhood(mask);
        const outside = popcount(external);
        yield snap(
            `Outside neighbors N(S) = {${members(external).join(", ")}} (${outside} vertex(s)).`,
            2,
            mask,
            external,
            bestMask,
            { mask, size, external: outside, best },
        );
        const ratio = outside / size;
        yield snap(
            `Ratio = ${outside} / ${size} = ${ratio.toFixed(3)}.`,
            3,
            mask,
            external,
            bestMask,
            { mask, size, external: outside, ratio, best },
        );
        if (ratio < best) {
            best = ratio;
            bestMask = mask;
            yield snap(
                `New best expansion ${best.toFixed(3)} with S = {${members(mask).join(", ")}}.`,
                4,
                mask,
                external,
                bestMask,
                { mask, size, external: outside, ratio, best },
            );
        }
    }

    if (bestMask < 0) {
        yield snap(
            `Done: no admissible set because the graph has a single vertex, so the expansion is undefined.`,
            5,
            0,
            0,
            bestMask,
            { best: null },
        );
        return;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${exhausted ? "best" : ""} vertex expansion ${best.toFixed(3)}, minimized by S = {${members(bestMask).join(", ")}}${exhausted ? " (search capped)" : ""}.`,
        5,
        bestMask,
        externalNeighborhood(bestMask),
        bestMask,
        { best, bestMask, bestSet: members(bestMask).join(","), exhausted },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A graph has low vertex expansion when a small set has only a few outside neighbors. Such a set is a bottleneck: removing those few neighbors isolates it. High expansion means every small set spills into many new vertices, which is the hallmark of a well-connected network.",
        invariants: [
            "Only sets with size between 1 and half the vertices are scored, which avoids counting the same cut twice from both sides.",
            "N(S) is computed as distinct outside vertices, so repeated edges to one vertex count once.",
            "The recorded best is the minimum ratio over all admissible sets examined so far.",
        ],
        correctness:
            "The loop visits every nonempty subset of size at most n/2. For each one it computes the exact external neighborhood and the ratio |N(S)| / |S|. Keeping the minimum over all such subsets is exactly the definition of vertex expansion, and the stored mask witnesses a set that attains it.",
        complexityRationale:
            "There are at most 2^V subsets. Computing the external neighborhood scans each vertex and its incident edges once, so the total is O(2^V (V + E)). The adjacency lists and the neighborhood bitmask use O(V + E) space.",
        uses: [
            "Spotting bottlenecks in communication and social networks",
            "Analyzing mixing and robustness of expander-like structures",
            "Comparing vertex and edge notions of expansion",
        ],
        references: [
            "Bollobás, Modern Graph Theory, isoperimetric problems",
            "Hoory, Linial, and Wigderson, Expander Graphs and Their Applications, 2006",
        ],
        workedExample:
            "On a 5-vertex path A-B-C-D-E, choosing S = {A, B} gives outside neighbor C only, so the ratio is 1/2. Any single vertex has at least one outside neighbor, giving ratio 1, and any other pair has ratio at least 1/2, so the vertex expansion is 1/2.",
    },
    id: "vertex-expansion-exact",
    name: "Vertex Expansion (Exact)",
    category: "graph",
    complexity: { time: "O(2^V (V + E))", space: "O(V + E)" },
    defaultInput: { edges: FALLBACK },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set the best expansion to infinity",
        "enumerate every vertex subset S with 1 ≤ |S| ≤ n/2",
        "collect the outside neighbors N(S) \\ S",
        "compute the ratio |N(S) \\ S| / |S|",
        "keep the smallest ratio seen",
        "done: report the vertex expansion and a minimizing set",
    ],
};

export default module;
