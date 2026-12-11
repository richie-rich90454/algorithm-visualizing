/**
 * robust-spanning-tree.ts – Minimum Worst-Case Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Edge weights are uncertain: each edge has one weight per scenario. A tree's
 * regret-free cost is its weight in the worst scenario, and the robust tree
 * minimizes that maximum. The search branches include/exclude over the edges
 * and prunes with an admissible bound: for every scenario, finish the partial
 * forest with a Kruskal tree on the remaining edges. If even that optimistic
 * completion cannot beat the best tree found so far, the branch is dropped.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E · S · E) worst case – exact branch and bound
 *   Space: O(V + E) for the stack, bounds, and best tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges already chosen are GREEN (sorted).
 *   - The edge being branched on is YELLOW (comparing).
 *   - A pruned branch flashes RED (error).
 *   - The best complete tree is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A single scenario reduces to ordinary Kruskal.
 *   - The bound is exact per scenario, which keeps the search small.
 *   - The problem is NP-hard in general, so exponential search is expected.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type ScenarioEdge = [string, string, ...number[]];

interface Dsu {
    parent: number[];
    find: (x: number) => number;
    union: (a: number, b: number) => boolean;
}

function makeDsu(n: number): Dsu {
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent[ra] = rb;
        return true;
    };
    return { parent, find, union };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: ScenarioEdge[] } | null) ?? {};
    const edgeList: ScenarioEdge[] = task.edges ?? [
        ["A", "B", 4, 5],
        ["A", "C", 2, 1],
        ["B", "C", 1, 4],
        ["B", "D", 5, 2],
        ["C", "D", 8, 7],
        ["C", "E", 10, 3],
        ["D", "E", 2, 6],
        ["D", "F", 6, 2],
        ["E", "F", 3, 8],
    ];
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of edgeList) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet].sort();
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    const scenarios = Math.max(
        1,
        ...edgeList.map((edge) => Math.max(0, edge.length - 2)),
    );
    // Normalize each edge to one weight per scenario.
    const weights: number[][] = edgeList.map((edge) => {
        const raw = edge.slice(2) as number[];
        return Array.from({ length: scenarios }, (_, s) => raw[s] ?? raw[raw.length - 1] ?? 0);
    });
    const endpoints: Array<[number, number]> = edgeList.map(([u, v]) => [
        index.get(u) ?? 0,
        index.get(v) ?? 0,
    ]);

    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges = edgeList.map(([u, v], e) => ({
        id: `edge-${e}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: weights[e]?.join("/") ?? "",
        state: "idle" as EntityState,
        directed: false,
    }));

    let step = 0;
    let frames = 0;
    const FRAME_CAP = 70;
    const seenLine = new Set<number>();
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    const emit = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
        force = false,
    ): void => {
        if (!force && frames >= FRAME_CAP && seenLine.has(line)) return;
        frames += 1;
        seenLine.add(line);
        pending.push(snap(description, line, meta));
        step += 1;
    };
    const pending: VisualFrame[] = [];

    if (vertices.length === 0) {
        yield snap("Empty graph – no tree to choose.", 0);
        return;
    }

    const n = vertices.length;
    let best = Infinity;
    let bestTree: number[] = [];
    let explored = 0;
    let pruned = 0;

    const scenarioSum = (chosen: number[], s: number): number =>
        chosen.reduce((sum, e) => sum + (weights[e]?.[s] ?? 0), 0);

    /** Kruskal completion cost for scenario s on the remaining edges. */
    const completion = (chosen: number[], from: number, s: number): number => {
        const dsu = makeDsu(n);
        for (const e of chosen) {
            const [a, b] = endpoints[e] as [number, number];
            dsu.union(a, b);
        }
        let cost = 0;
        let joined = chosen.length;
        const candidates: number[] = [];
        for (let e = from; e < edgeList.length; e += 1) candidates.push(e);
        candidates.sort(
            (x, y) => (weights[x]?.[s] ?? 0) - (weights[y]?.[s] ?? 0) || x - y,
        );
        for (const e of candidates) {
            const [a, b] = endpoints[e] as [number, number];
            if (dsu.union(a, b)) {
                cost += weights[e]?.[s] ?? 0;
                joined += 1;
            }
        }
        // Not enough remaining edges to connect everything.
        return joined >= n - 1 ? cost : Infinity;
    };

    const choose = (chosen: number[]): void => {
        for (const e of edges) e.state = "idle";
        for (const e of chosen) edges[e]!.state = "sorted";
    };

    const search = (depth: number, chosen: number[], dsu: Dsu): void => {
        explored += 1;
        if (chosen.length === n - 1) {
            let worst = 0;
            for (let s = 0; s < scenarios; s += 1) {
                worst = Math.max(worst, scenarioSum(chosen, s));
            }
            if (worst < best) {
                best = worst;
                bestTree = [...chosen];
                choose(chosen);
                emit(
                    `Complete tree with worst-case weight ${worst} becomes the new best.`,
                    5,
                    { best, explored, pruned },
                    true,
                );
            }
            return;
        }
        if (depth >= edgeList.length) return;

        // Optimistic completion per scenario.
        let bound = 0;
        for (let s = 0; s < scenarios; s += 1) {
            const value = scenarioSum(chosen, s) + completion(chosen, depth, s);
            bound = Math.max(bound, value);
        }
        if (!seenLine.has(3)) {
            choose(chosen);
            emit(`Lower bound across scenarios is ${bound}.`, 3, { best, bound, explored, pruned });
        }
        if (bound >= best) {
            pruned += 1;
            if (!seenLine.has(4)) {
                choose(chosen);
                edges[depth]!.state = "error";
                emit(
                    `Bound ${bound} cannot beat best ${best}: prune this branch.`,
                    4,
                    { best, bound, explored, pruned },
                );
            }
            return;
        }

        const [a, b] = endpoints[depth] as [number, number];
        const includeDsu = makeDsu(n);
        for (let i = 0; i < n; i += 1) includeDsu.parent[i] = dsu.find(i);
        if (includeDsu.union(a, b)) {
            if (!seenLine.has(1)) {
                choose(chosen);
                edges[depth]!.state = "comparing";
                emit(`Branch on edge ${edgeList[depth]?.[0]}–${edgeList[depth]?.[1]}.`, 1, {
                    best,
                    explored,
                    pruned,
                });
            }
            chosen.push(depth);
            search(depth + 1, chosen, includeDsu);
            chosen.pop();
        } else if (!seenLine.has(2)) {
            choose(chosen);
            edges[depth]!.state = "swapped";
            emit(
                `Edge ${edgeList[depth]?.[0]}–${edgeList[depth]?.[1]} closes a cycle: skip it.`,
                2,
                { best, explored, pruned },
            );
        }
        search(depth + 1, chosen, dsu);
    };

    yield snap(
        `Robust spanning tree over ${scenarios} scenario(s): minimize the worst-case weight.`,
        0,
        { best: -1, explored: 0, pruned: 0 },
    );
    step += 1;
    seenLine.add(0);

    search(0, [], makeDsu(n));
    yield* pending;

    choose(bestTree);
    for (const e of bestTree) edges[e]!.state = "path";
    yield snap(
        best < Infinity
            ? `Robust tree found: worst-case weight ${best} using ${bestTree.length} edges.`
            : `No spanning tree exists.`,
        6,
        { best: best < Infinity ? best : -1, explored, pruned },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When weights are uncertain, judge a tree by its cost in the worst scenario. Branch and bound explores spanning trees while a per-scenario Kruskal completion estimates the best possible finish of each partial forest. A branch whose optimistic worst case is already no better than the incumbent is discarded.",
        invariants: [
            "Chosen edges always form a forest.",
            "The bound never underestimates the worst-case weight of any completion.",
            "The incumbent is the best complete tree found so far.",
        ],
        correctness:
            "Every spanning tree is reachable by some include/exclude sequence, so the search covers the solution space. A branch is pruned only when its lower bound is at least the incumbent, which no completion can beat. Hence the final incumbent is the minimum worst-case spanning tree.",
        complexityRationale:
            "There are up to 2^E edge subsets. Bounds cost O(S · E) each, giving O(2^E · S · E) worst-case time; the recursion and best tree use O(V + E) space.",
        uses: [
            "Network design with demand uncertainty",
            "Choosing a backbone resilient to several traffic forecasts",
            "Teaching branch and bound on a combinatorial optimization problem",
        ],
        references: [
            "Kouvelis and Yu, Robust Discrete Optimization and Its Applications (1997)",
            "Yaman, Karaşan, and Pınar, The Robust Spanning Tree Problem with Uncertain Edge Costs (2001)",
        ],
        workedExample:
            "The default graph has two scenarios. A tree that is excellent in the first scenario may be poor in the second, so the search keeps the tree whose larger scenario cost is smallest, not the ordinary minimum spanning tree of either scenario.",
    },
    id: "robust-spanning-tree",
    name: "Robust Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^E·S·E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 4, 5],
            ["A", "C", 2, 1],
            ["B", "C", 1, 4],
            ["B", "D", 5, 2],
            ["C", "D", 8, 7],
            ["C", "E", 10, 3],
            ["D", "E", 2, 6],
            ["D", "F", 6, 2],
            ["E", "F", 3, 8],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← infinity; order the edges for branching",
        "pick the next edge and branch on include or exclude",
        "skip a branch when the chosen edges form a cycle",
        "for each scenario compute a lower bound on completion",
        "prune when the worst-case bound is at least best",
        "at a full spanning tree update best and remember it",
        "done: the remembered tree minimizes the worst-case weight",
    ],
};

export default module;
