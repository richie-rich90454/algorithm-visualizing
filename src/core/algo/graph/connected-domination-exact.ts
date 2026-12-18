/**
 * connected-domination-exact.ts – Connected Domination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A connected dominating set is a vertex set S that dominates the graph (every
 * vertex is in S or next to S) and whose induced subgraph G[S] is connected. It
 * is the backbone of a routing tree: the vertices of S can reach each other
 * without leaving the set, while every other vertex touches it directly. This
 * module enumerates all subsets, keeps the ones that both dominate and stay
 * connected, and reports the smallest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V (V + E)) – each subset is tested for domination and connectivity
 *   Space: O(V + E) for the adjacency and the traversal marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current candidate set S is ORANGE (comparing).
 *   - The best connected dominating set so far is BLUE (path).
 *   - The final frame keeps the minimum set highlighted in GREEN (sorted).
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
    ["E", "A"],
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
    const dominates = (mask: number): boolean => {
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) !== 0) continue;
            let covered = false;
            for (const w of adjacency[v] ?? []) {
                if ((mask & (1 << w)) !== 0) {
                    covered = true;
                    break;
                }
            }
            if (!covered) return false;
        }
        return true;
    };
    const connected = (mask: number): boolean => {
        if (mask === 0) return false;
        let start = -1;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) !== 0) {
                start = v;
                break;
            }
        }
        if (start < 0) return false;
        const visited = new Set<number>([start]);
        const stack = [start];
        while (stack.length > 0) {
            const v = stack.pop() as number;
            for (const w of adjacency[v] ?? []) {
                if ((mask & (1 << w)) !== 0 && !visited.has(w)) {
                    visited.add(w);
                    stack.push(w);
                }
            }
        }
        return visited.size === popcount(mask);
    };
    const members = (mask: number): string[] => labels.filter((_, v) => (mask & (1 << v)) !== 0);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        candidate: number,
        bestMask: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        for (const node of nodes) node.state = "unvisited";
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            if (!node) continue;
            if ((bestMask & (1 << v)) !== 0) node.state = "path";
            if ((candidate & (1 << v)) !== 0) node.state = "comparing";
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

    let best = n + 1;
    let bestMask = -1;

    const MAX_VERTICES = 14;
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact 2^V subset search is capped at ${MAX_VERTICES}, so the connected domination number is undecided.`,
            0,
            0,
            -1,
            { best: null, capped: true, vertices: n },
        );
        return;
    }

    yield snap(
        `Connected domination of ${n} vertex(s): find the smallest dominating set that stays connected.`,
        0,
        0,
        bestMask,
        { best, vertices: n },
    );

    for (let mask = 0; mask < 1 << n; mask += 1) {
        const size = popcount(mask);
        yield snap(`Try S = {${members(mask).join(", ")}} with |S| = ${size}.`, 1, mask, bestMask, {
            mask,
            size,
            best,
        });
        const dom = dominates(mask);
        yield snap(
            dom
                ? `S dominates every vertex.`
                : `S fails to dominate: some vertex is neither in S nor adjacent to S.`,
            2,
            mask,
            bestMask,
            { mask, size, dominating: dom, best },
        );
        if (!dom) continue;
        const con = connected(mask);
        yield snap(
            con
                ? `G[S] is connected, so S is a connected dominating set.`
                : `G[S] is disconnected, so S is rejected even though it dominates.`,
            3,
            mask,
            bestMask,
            { mask, size, dominating: dom, connected: con, best },
        );
        if (con && size < best) {
            best = size;
            bestMask = mask;
            yield snap(
                `New best: ${size} with S = {${members(mask).join(", ")}}.`,
                4,
                mask,
                bestMask,
                { mask, size, best },
            );
        }
    }

    if (bestMask < 0) {
        yield snap(
            `Done: the graph is disconnected, so no connected dominating set exists.`,
            5,
            0,
            bestMask,
            { best: null },
        );
        return;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: minimum connected domination number ${best}, attained by S = {${members(bestMask).join(", ")}}.`,
        5,
        bestMask,
        bestMask,
        { best, bestMask, bestSet: members(bestMask).join(",") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A connected dominating set is a small connected core that touches every vertex. Think of picking a handful of hubs that are wired together and whose coverage reaches the whole network. Requiring connectivity is what makes the set usable as a backbone, and it is also what makes the problem harder than plain domination.",
        invariants: [
            "A candidate is accepted only after both the domination test and the connectivity test pass.",
            "The best value never increases; it drops only when a smaller valid set is found.",
            "If the graph is disconnected, no connected set can dominate all components, so the best stays unset.",
        ],
        correctness:
            "Every subset is examined. Domination is checked vertex by vertex, and connectivity is checked by a full traversal that must reach exactly the vertices of S. Hence a subset is recorded exactly when it is a connected dominating set, and taking the minimum over all recorded subsets gives the connected domination number.",
        complexityRationale:
            "There are 2^V subsets. Each test scans the vertices and their incident edges, so the worst case is O(2^V (V + E)). The adjacency lists and the traversal stack use O(V + E) space.",
        uses: [
            "Choosing a connected backbone for wireless and ad hoc networks",
            "Clustering and virtual backbone construction",
            "Teaching the gap between domination and connected domination",
        ],
        references: [
            "Sampathkumar and Walikar, The Connected Domination Number of a Graph, 1979",
            "Guha and Khuller, Approximation Algorithms for Connected Dominating Sets, 1998",
        ],
        workedExample:
            "On a 5-cycle, any two adjacent vertices cover at most four vertices, and two nonadjacent vertices are not connected. Three consecutive vertices dominate all five and induce a path, so the connected domination number is 3.",
    },
    id: "connected-domination-exact",
    name: "Connected Domination (Exact)",
    category: "graph",
    complexity: { time: "O(2^V (V + E))", space: "O(V + E)" },
    defaultInput: { edges: FALLBACK },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set the best connected dominating set to none",
        "enumerate every vertex subset S",
        "check that S dominates: every vertex is in S or adjacent to S",
        "check that G[S] is connected",
        "if S is valid and smaller than the best, record it",
        "done: report the minimum connected dominating set",
    ],
};

export default module;
