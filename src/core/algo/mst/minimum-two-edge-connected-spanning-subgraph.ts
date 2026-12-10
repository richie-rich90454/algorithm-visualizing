/**
 * minimum-two-edge-connected-spanning-subgraph.ts - Minimum 2-Edge-Connected
 * Spanning Subgraph (MST plus T-join, 2-approximation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A 2-edge-connected spanning subgraph stays connected after any single edge is
 * removed. A minimum spanning tree is not enough because every tree edge is a
 * bridge. Take an MST, let T be its odd-degree vertices, and add a minimum
 * T-join: a cheapest set of edges whose odd-degree boundary is exactly T. The
 * union has all degrees even and stays connected, so it has no bridges.
 * Minimum T-join equals minimum perfect matching on T under shortest-path
 * distances, which this module solves exactly by bitmask DP.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) for all-pairs distances plus O(2^|T| |T|^2) matching
 *   Space: O(V^2) for distances and O(2^|T|) for the matching table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - MST edges are GREEN (sorted); odd-degree vertices are ORANGE.
 *   - Shortest paths added by the matching are CYAN (path).
 *   - The edge being inspected is YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["C", "D", 3],
    ["D", "E", 4],
    ["E", "F", 5],
    ["F", "A", 6],
    ["A", "C", 2],
    ["B", "E", 3],
];

function makeDsu(): { find: (x: number) => number; union: (a: number, b: number) => boolean } {
    const parent = new Map<number, number>();
    const find = (x: number): number => {
        if (!parent.has(x)) parent.set(x, x);
        let root = parent.get(x) as number;
        if (root !== x) {
            root = find(root);
            parent.set(x, root);
        }
        return root;
    };
    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent.set(ra, rb);
        return true;
    };
    return { find, union };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const edgeList = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const vertices =
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices
            : [...new Set(edgeList.flatMap(([a, b]) => [a, b]))];
    const n = vertices.length;
    const indexOf = new Map(vertices.map((v, i) => [v, i]));
    const normalized = edgeList
        .map(([a, b, w], index) => ({ a, b, w, index }))
        .filter((e) => indexOf.has(e.a) && indexOf.has(e.b) && e.a !== e.b && Number.isFinite(e.w));

    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<number, EntityState>();
    const edgeCount = new Map<number, number>();
    let step = 0;
    let mstWeight = 0;
    let matchingCost = 0;
    let oddIndices: number[] = [];
    let matchingPairs: Array<[number, number]> = [];
    let multiset: number[] = [];

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((v) => ({
            id: `node-${v}`,
            type: "node" as const,
            label: v,
            value: v,
            state: nodeState.get(v) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: v },
        }));
        const edges: VisualEdge[] = normalized.map((e) => {
            const count = edgeCount.get(e.index) ?? 0;
            return {
                id: `edge-${e.index}`,
                sourceId: `node-${e.a}`,
                targetId: `node-${e.b}`,
                label: count > 1 ? `${e.w} x${count}` : String(e.w),
                state: edgeState.get(e.index) ?? "idle",
                directed: false,
            };
        });
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                mstWeight,
                matchingCost,
                weight: mstWeight + matchingCost,
                odd: oddIndices.map((i) => vertices[i] as string),
                pairs: matchingPairs.map(([a, b]) => `${vertices[a]}-${vertices[b]}`),
                multiset: multiset.slice(),
            },
        };
    };

    yield frame(
        `Start from ${n} vertices and ${normalized.length} weighted edges; a 2-edge-connected spanning subgraph must survive any single edge deletion.`,
        0,
    );

    // Kruskal MST.
    const order = normalized.slice().sort((x, y) => x.w - y.w || x.index - y.index);
    const dsu = makeDsu();
    const degree = new Array<number>(n).fill(0);
    const mstEdges: number[] = [];
    for (const e of order) {
        const ia = indexOf.get(e.a) as number;
        const ib = indexOf.get(e.b) as number;
        if (!dsu.union(ia, ib)) continue;
        mstEdges.push(e.index);
        edgeState.set(e.index, "sorted");
        edgeCount.set(e.index, 1);
        degree[ia] = (degree[ia] as number) + 1;
        degree[ib] = (degree[ib] as number) + 1;
        mstWeight += e.w;
    }
    yield frame(
        `MST with ${mstEdges.length} edge(s) and weight ${mstWeight}: ${mstEdges.map((i) => `${normalized.find((e) => e.index === i)?.a}-${normalized.find((e) => e.index === i)?.b}`).join(", ")}.`,
        1,
    );

    oddIndices = degree.map((d, i) => (d % 2 === 1 ? i : -1)).filter((i) => i >= 0);
    for (const i of oddIndices) nodeState.set(vertices[i] as string, "highlight");
    yield frame(
        `Odd-degree vertices in the MST: ${oddIndices.map((i) => vertices[i]).join(", ") || "none"}; a T-join must fix exactly these parities.`,
        2,
    );

    // All-pairs shortest distances with next-hop reconstruction.
    const dist: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    const nextHop: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
    for (let i = 0; i < n; i += 1) nextHop[i]![i] = i;
    for (const e of normalized) {
        const ia = indexOf.get(e.a) as number;
        const ib = indexOf.get(e.b) as number;
        if (e.w < (dist[ia]?.[ib] ?? Infinity)) {
            dist[ia]![ib] = e.w;
            dist[ib]![ia] = e.w;
            nextHop[ia]![ib] = ib;
            nextHop[ib]![ia] = ia;
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through = (dist[i]?.[k] ?? Infinity) + (dist[k]?.[j] ?? Infinity);
                if (through < (dist[i]?.[j] ?? Infinity)) {
                    dist[i]![j] = through;
                    nextHop[i]![j] = nextHop[i]?.[k] ?? -1;
                }
            }
        }
    }
    yield frame(
        `All-pairs shortest distances are ready; the ${oddIndices.length} odd vertices will be paired under that metric.`,
        3,
    );

    // Minimum perfect matching on the odd vertices.
    const m = oddIndices.length;
    const full = (1 << m) - 1;
    const dp = new Array<number>(full + 1).fill(Infinity);
    const choice = new Array<number>(full + 1).fill(-1);
    dp[0] = 0;
    for (let mask = 1; mask <= full; mask += 1) {
        const lowest = mask & -mask;
        const i = Math.log2(lowest) | 0;
        const restAfterI = mask ^ lowest;
        let best = Infinity;
        let bestJ = -1;
        for (let j = 0; j < m; j += 1) {
            if ((restAfterI & (1 << j)) === 0) continue;
            const rest = restAfterI ^ (1 << j);
            const candidate = (dp[rest] as number) + (dist[oddIndices[i] as number]?.[oddIndices[j] as number] ?? Infinity);
            if (candidate < best) {
                best = candidate;
                bestJ = j;
            }
        }
        if (bestJ >= 0 && best < (dp[mask] as number)) {
            dp[mask] = best;
            choice[mask] = bestJ;
        }
    }
    matchingCost = m === 0 ? 0 : (dp[full] as number);
    matchingPairs = [];
    for (let mask = full; mask !== 0 && m > 0; ) {
        const j = choice[mask] as number;
        if (j < 0) break;
        const lowest = mask & -mask;
        const i = Math.log2(lowest) | 0;
        matchingPairs.push([oddIndices[i] as number, oddIndices[j] as number]);
        mask ^= lowest | (1 << j);
    }
    yield frame(
        m === 0
            ? "No odd vertices: the MST is already Eulerian and 2-edge-connected."
            : `Minimum matching on the odd vertices costs ${matchingCost}: ${matchingPairs.map(([a, b]) => `${vertices[a]}-${vertices[b]}`).join(", ")}.`,
        4,
    );

    // Add each matching path to the tree.
    for (const [from, to] of matchingPairs) {
        let cursor = from;
        let guard = 0;
        while (cursor !== to && guard <= n) {
            guard += 1;
            const nxt = nextHop[cursor]?.[to] ?? -1;
            if (nxt < 0) break;
            let bestIndex = -1;
            let bestWeight = Infinity;
            for (const e of normalized) {
                const ia = indexOf.get(e.a) as number;
                const ib = indexOf.get(e.b) as number;
                if (((ia === cursor && ib === nxt) || (ia === nxt && ib === cursor)) && e.w < bestWeight) {
                    bestWeight = e.w;
                    bestIndex = e.index;
                }
            }
            if (bestIndex < 0) break;
            edgeState.set(bestIndex, "path");
            edgeCount.set(bestIndex, (edgeCount.get(bestIndex) ?? 0) + 1);
            multiset.push(bestIndex);
            nodeState.set(vertices[cursor] as string, "path");
            nodeState.set(vertices[nxt] as string, "path");
            yield frame(
                `Pair ${vertices[from]}-${vertices[to]}: add path edge ${vertices[cursor]}-${vertices[nxt]} (weight ${bestWeight}).`,
                5,
            );
            cursor = nxt;
        }
    }

    multiset = [...mstEdges, ...multiset];
    for (const v of vertices) nodeState.set(v, "sorted");
    yield frame(
        `Every vertex now has even degree and the graph is connected, so it is 2-edge-connected; the subgraph has ${multiset.length} edge copies.`,
        6,
    );
    yield frame(
        `Done: 2-edge-connected spanning subgraph weight ${mstWeight + matchingCost} (MST ${mstWeight} plus T-join ${matchingCost}).`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "minimum-two-edge-connected-spanning-subgraph",
    name: "Minimum 2-Edge-Connected Spanning Subgraph",
    category: "mst",
    complexity: { time: "O(V^3 + 2^|T| |T|^2)", space: "O(V^2 + 2^|T|)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the undirected weighted graph",
        "compute a minimum spanning tree with Kruskal",
        "collect the vertices of odd degree in that tree",
        "compute all-pairs shortest distances between them",
        "find a minimum-weight perfect matching on the odd vertices",
        "add the matching paths to the tree, allowing duplicate edges",
        "every degree is even and the result is connected, so it is 2-edge-connected",
        "done: report the 2-edge-connected spanning subgraph weight",
    ],
    education: {
        intuition:
            "A spanning tree is connected but fragile: deleting any tree edge splits it. Making every degree even closes that gap, because a connected graph with all even degrees has an Euler tour, and every edge of an Euler tour lies on a cycle, so no edge is a bridge. The cheapest way to fix the odd degrees is to pair them up and connect each pair by a shortest path, which is exactly a minimum T-join.",
        invariants: [
            "The MST is connected and has exactly V-1 edges.",
            "The T-join has odd degree exactly at the MST's odd-degree vertices.",
            "The union therefore has even degree at every vertex and remains connected.",
        ],
        correctness:
            "Adding a T-join toggles the parity of exactly the odd-degree vertices, so the union is Eulerian, and it stays connected because it contains the MST. A connected Eulerian graph has no bridges: every edge lies on a closed trail, hence on a cycle. The matching is minimum because a T-join in an undirected graph decomposes into paths pairing T plus cycles, and dropping cycles and taking shortest paths between paired vertices never costs more. The result is therefore at most twice the optimum, since the optimum is at least the MST weight and at least the matching cost.",
        complexityRationale:
            "Floyd-Warshall fills the distance matrix in O(V^3). The bitmask matching examines every even mask and every partner, O(2^|T| |T|^2), with O(2^|T|) entries stored. The distance matrix needs O(V^2) space.",
        uses: [
            "Designing networks that survive a single link failure",
            "Approximation baselines for survivable network design",
            "Teaching the connection between parity, Euler tours, and T-joins",
        ],
        references: [
            "J. Edmonds and E. L. Johnson, Matching: A Well-Solved Class of Integer Linear Programs, 1970",
            "D. B. Shmoys and D. P. Williamson, Analyzing the Held-Karp TSP Bound, 1995",
        ],
        workedExample:
            "On the default graph Kruskal takes A-B (1), B-C (2), B-E (3), C-D (3), and E-F (5) for weight 14. The odd vertices are A, B, D, and F. The cheapest pairing is A-B (1) and D-F (9 via D-E-F), costing 10, so the final 2-edge-connected subgraph weighs 24 while the MST alone weighs 14.",
    },
};

export default module;
