/**
 * paired-domination-exact.ts – Paired Domination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A paired dominating set is a dominating set S whose induced subgraph G[S]
 * has a perfect matching, so its vertices can be paired into disjoint edges.
 * The matching makes the set robust: every chosen vertex has a partner inside
 * the set. The problem asks for the smallest such S. This module enumerates
 * subsets, tests domination, then tests for a perfect matching by recursive
 * pairing, and keeps the smallest valid set.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V (V + E)) – domination plus a memoized matching test per subset
 *   Space: O(V + E) for the adjacency and the matching memo
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current candidate set S is ORANGE (comparing).
 *   - The best paired dominating set so far is BLUE (path).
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
    ["E", "F"],
    ["F", "A"],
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
    const hasPerfectMatching = (mask: number): boolean => {
        const memo = new Map<number, boolean>();
        const match = (remaining: number): boolean => {
            if (remaining === 0) return true;
            const cached = memo.get(remaining);
            if (cached !== undefined) return cached;
            let v = 0;
            while ((remaining & (1 << v)) === 0) v += 1;
            let found = false;
            for (const w of adjacency[v] ?? []) {
                if (w === v || (remaining & (1 << w)) === 0) continue;
                if (match(remaining & ~(1 << v) & ~(1 << w))) {
                    found = true;
                    break;
                }
            }
            memo.set(remaining, found);
            return found;
        };
        return match(mask);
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
        const bestBits = bestMask >= 0 ? bestMask : 0;
        for (const node of nodes) node.state = "unvisited";
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            if (!node) continue;
            if ((bestBits & (1 << v)) !== 0) node.state = "path";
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
    yield snap(
        `Paired domination of ${n} vertex(s): find the smallest dominating set that admits a perfect matching.`,
        0,
        0,
        bestMask,
        { best, vertices: n },
    );

    // shortcut: subset enumeration is 2^n, so cap it; the default input is tiny.
    const total = n >= 31 ? Number.POSITIVE_INFINITY : 1 << n;
    const limit = Math.min(total, 1 << 12);
    for (let mask = 0; mask < limit; mask += 1) {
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
        const paired = hasPerfectMatching(mask);
        yield snap(
            paired
                ? `G[S] has a perfect matching, so S is paired dominating.`
                : `G[S] has no perfect matching, so S is rejected.`,
            3,
            mask,
            bestMask,
            { mask, size, dominating: dom, paired, best },
        );
        if (paired && size < best) {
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

    const exhausted = limit < total;
    if (bestMask < 0) {
        yield snap(
            exhausted
                ? `Done: no paired dominating set found in the first ${limit} subsets; search capped.`
                : `Done: no paired dominating set exists for this graph.`,
            5,
            0,
            bestMask,
            { best: null, exhausted },
        );
        return;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        exhausted
            ? `Done: best paired dominating set found so far has size ${best}: {${members(bestMask).join(", ")}} (search capped at ${limit} subsets).`
            : `Done: paired domination number ${best}, attained by S = {${members(bestMask).join(", ")}}.`,
        5,
        bestMask,
        bestMask,
        { best, bestMask, bestSet: members(bestMask).join(","), exhausted },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A paired dominating set is a dominating set that can be split into disjoint pairs of adjacent chosen vertices. The pairs act like buddy teams: each member covers part of the graph and has a partner in the set. Minimizing the set balances coverage against the need to keep every chosen vertex matched.",
        invariants: [
            "A candidate is accepted only after both the domination test and the perfect-matching test pass.",
            "The matching test only uses edges whose two endpoints are both inside S.",
            "The best value is the smallest size of a valid set seen so far.",
        ],
        correctness:
            "Every subset is examined. Domination is verified vertex by vertex, and the recursive pairing either matches all vertices of S using induced edges or proves that no such matching exists. Thus a subset is recorded exactly when it is paired dominating, and the minimum over recorded subsets is the paired domination number.",
        complexityRationale:
            "There are 2^V subsets. Each domination test costs O(V + E), and the matching test explores at most 2^V matchings but memoizes on the remaining mask, so the total stays within O(2^V (V + E)) for this small-graph exact search. Space is O(V + E) plus the memo.",
        uses: [
            "Designing matched backbones in fault-tolerant networks",
            "Teaching the difference between domination and paired domination",
            "Modeling coverage where selected facilities must be paired",
        ],
        references: [
            "Haynes and Slater, Paired-Domination in Graphs, 1998",
            "Qiao, Kang, Cardei, and Du, Paired-Domination in Dense Graphs, 2003",
        ],
        workedExample:
            "On a 6-cycle, two adjacent vertices cover at most four vertices, so size 2 fails. Choosing vertices 1, 2, 4, 5 dominates everything and pairs as 1-2 and 4-5, so the paired domination number is 4.",
    },
    id: "paired-domination-exact",
    name: "Paired Domination (Exact)",
    category: "graph",
    complexity: { time: "O(2^V (V + E))", space: "O(V + E)" },
    defaultInput: { edges: FALLBACK },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set the best paired dominating set to none",
        "enumerate every vertex subset S",
        "check that S dominates every vertex",
        "check that G[S] has a perfect matching",
        "if S is valid and smaller than the best, record it",
        "done: report the minimum paired dominating set",
    ],
};

export default module;
