/**
 * orienteering-problem.ts – Orienteering (Prize-Collecting Walk with a Budget)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Orienteering is the routing cousin of the knapsack problem: starting at a
 * depot, travel to an end vertex within a length budget, and collect as much
 * prize as possible from the vertices you visit. It is NP-hard, but for a small
 * vertex set it is solved exactly by subset dynamic programming:
 *
 *   dp[S][v] = shortest walk that starts at the depot, visits exactly the
 *              vertices of S, and ends at v.
 *
 * Relaxing v → u extends a subset by one vertex, so each state corresponds to
 * a simple path. The best prize is the largest prize sum over subsets whose
 * end state fits in the budget. Since all weights are nonnegative, an optimal
 * walk can always be made simple, so restricting to simple paths loses
 * nothing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V·V·E) – every subset/vertex state scans its edges
 *   Space: O(2^V·V) for distances and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current end vertex is YELLOW (active).
 *   - Vertices in the recovered best path are GREEN (sorted).
 *   - Path edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for small graphs; exponential in the vertex count.
 *   - With unit prizes it becomes the longest path within a budget, and with
 *     a tight budget it resembles the traveling salesman path problem.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Edge = [string, string, number];

/** Build node entities with state overrides. */
function makeNodes(
    vertices: string[],
    prizes: Record<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label: `${label}(${prizes[label] ?? 0})`,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label, prize: prizes[label] ?? 0 },
    }));
}

/** Build undirected edge entities with state overrides. */
function makeEdges(edges: Edge[], states: Map<number, EntityState> = new Map()): VisualEdge[] {
    return edges.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: states.get(index) ?? "idle",
        directed: false,
    }));
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Edge[];
            prizes?: Record<string, number>;
            start?: string;
            end?: string;
            budget?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edges: Edge[] = task.edges ?? [
        ["A", "B", 2],
        ["A", "C", 3],
        ["B", "C", 2],
        ["B", "D", 4],
        ["C", "D", 2],
        ["C", "E", 5],
        ["D", "E", 2],
        ["D", "F", 3],
        ["E", "F", 2],
        ["B", "E", 6],
    ];
    const prizes = task.prizes ?? { A: 0, B: 10, C: 8, D: 12, E: 6, F: 15 };
    const start =
        task.start && vertices.includes(task.start) ? task.start : (vertices[0] as string);
    const end =
        task.end && vertices.includes(task.end)
            ? task.end
            : (vertices[vertices.length - 1] as string);
    const budget = task.budget ?? 12;

    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Empty vertex set - nothing to explore.",
            codeLineNumber: 0,
            layout: "graph",
            meta: { budget, bestPrize: 0, vertices: 0 },
        };
        return;
    }
    const startIndex = index.get(start) as number;
    const endIndex = index.get(end) as number;

    const adjacency = new Map<number, Array<{ to: number; weight: number; edge: number }>>(
        vertices.map((_, i) => [i, []]),
    );
    edges.forEach(([a, b, weight], edgeIndex) => {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia === undefined || ib === undefined) {
            return;
        }
        adjacency.get(ia)?.push({ to: ib, weight, edge: edgeIndex });
        adjacency.get(ib)?.push({ to: ia, weight, edge: edgeIndex });
    });

    const full = (1 << n) - 1;
    const dp: number[][] = Array.from({ length: 1 << n }, () =>
        new Array<number>(n).fill(Infinity),
    );
    const parent: Array<Array<number | undefined>> = Array.from({ length: 1 << n }, () =>
        new Array<number | undefined>(n).fill(undefined),
    );
    dp[1 << startIndex]![startIndex] = 0;

    const prizeOf = (mask: number): number => {
        let total = 0;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) !== 0) {
                total += prizes[vertices[v] as string] ?? 0;
            }
        }
        return total;
    };

    let step = 0;
    let bestPrize = 0;
    let bestMask = 1 << startIndex;
    let bestEnd = startIndex;
    let pathEdges = new Set<number>();

    const snap = (
        description: string,
        line: number,
        options: {
            active?: number;
            visited?: Set<number>;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const nodeStates = new Map<string, EntityState>();
        for (const v of options.visited ?? []) {
            nodeStates.set(vertices[v] as string, "sorted");
        }
        if (options.active !== undefined) {
            nodeStates.set(vertices[options.active] as string, "active");
        }
        const edgeStates = new Map<number, EntityState>();
        for (const indexEdge of pathEdges) {
            edgeStates.set(indexEdge, "path");
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, prizes, nodeStates),
            edges: makeEdges(edges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                budget,
                bestPrize,
                vertices: n,
                ...options.meta,
            },
        };
    };

    yield snap(`Orienteering from ${start} to ${end} with budget ${budget}.`, 0, {
        active: startIndex,
        meta: { bestLength: 0 },
    });
    step += 1;

    for (let mask = 0; mask <= full; mask += 1) {
        if ((mask & (1 << startIndex)) === 0) {
            continue;
        }
        let touched = false;
        let pruned = 0;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) === 0) {
                continue;
            }
            const current = dp[mask]![v] as number;
            if (current === Infinity) {
                continue;
            }
            touched = true;
            for (const { to, weight } of adjacency.get(v) ?? []) {
                if ((mask & (1 << to)) !== 0) {
                    continue;
                }
                const nextMask = mask | (1 << to);
                const candidate = current + weight;
                if (candidate > budget) {
                    pruned += 1;
                    continue;
                }
                if (candidate < (dp[nextMask]![to] as number)) {
                    dp[nextMask]![to] = candidate;
                    parent[nextMask]![to] = v;
                }
            }
        }
        if (!touched) {
            continue;
        }

        const members = vertices.filter((_, i) => (mask & (1 << i)) !== 0);
        yield snap(
            `Subset {${members.join(", ")}}: relax every extension that stays within the budget.`,
            1,
            {
                visited: new Set(members.map((m) => index.get(m) as number)),
                meta: { mask, prize: prizeOf(mask) },
            },
        );
        step += 1;

        const bestEndLength = Math.min(...(dp[mask] as number[]));
        yield snap(
            `Relaxed out of subset ${mask.toString(2).padStart(n, "0")}; shortest end distance ${bestEndLength === Infinity ? "∞" : bestEndLength}.`,
            2,
            { meta: { mask } },
        );
        step += 1;

        yield snap(
            pruned > 0
                ? `Budget filter pruned ${pruned} extension(s) from this subset.`
                : "Budget filter pruned nothing from this subset.",
            3,
            { meta: { mask, pruned } },
        );
        step += 1;

        const reachedEnd = dp[mask]![endIndex] as number;
        if ((mask & (1 << endIndex)) !== 0 && reachedEnd <= budget) {
            const prize = prizeOf(mask);
            if (prize > bestPrize) {
                bestPrize = prize;
                bestMask = mask;
                bestEnd = endIndex;
                yield snap(
                    `New best: prize ${prize} with a ${reachedEnd}-length path ending at ${end}.`,
                    4,
                    { active: endIndex, meta: { bestLength: reachedEnd } },
                );
                step += 1;
            }
        }
    }

    yield snap(
        `Dynamic program finished: best subset prize ${bestPrize} (mask ${bestMask.toString(2).padStart(n, "0")}).`,
        4,
        { meta: { bestMask } },
    );
    step += 1;

    // Reconstruct the best path.
    const reversed: number[] = [];
    let maskCursor = bestMask;
    let vertexCursor = bestEnd;
    while (vertexCursor !== startIndex) {
        reversed.push(vertexCursor);
        const previous = parent[maskCursor]?.[vertexCursor];
        if (previous === undefined) {
            break;
        }
        maskCursor ^= 1 << vertexCursor;
        vertexCursor = previous;
    }
    reversed.push(startIndex);
    const path = reversed.reverse();
    for (let i = 0; i + 1 < path.length; i += 1) {
        const from = path[i] as number;
        const to = path[i + 1] as number;
        const edge = (adjacency.get(from) ?? []).find((item) => item.to === to);
        if (edge) {
            pathEdges.add(edge.edge);
        }
    }

    yield snap(
        `Recovered path ${path.map((v) => vertices[v]).join(" → ")} with prize ${bestPrize}.`,
        5,
        {
            active: bestEnd,
            visited: new Set(path),
            meta: { pathLength: dp[bestMask]![bestEnd] as number },
        },
    );
    step += 1;

    yield snap(
        `Best orienteering tour: prize ${bestPrize}, length ${dp[bestMask]![bestEnd]}, budget ${budget}.`,
        6,
        {
            visited: new Set(path),
            meta: {
                bestPrize,
                bestLength: dp[bestMask]![bestEnd] as number,
                visited: path.map((v) => vertices[v]),
                done: true,
            },
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Try every set of vertices you could visit. For each set, remember the cheapest way to tour it and finish at each possible vertex. Extending a set by one neighbor is just one more edge, and a state that costs more than the budget can be thrown away immediately.",
        invariants: [
            "dp[S][v] is the shortest simple path from the start that visits exactly S and ends at v.",
            "Every relaxed state keeps its subset growing by one vertex, so no vertex is counted twice.",
            "The recorded best prize only increases and always comes from a state within budget.",
        ],
        correctness:
            "Any simple start-to-end path visits some vertex set S and ends at some v, and its length is at least dp[S][v]. The relaxation enumerates every extension by one unvisited neighbor, so by induction dp holds the true shortest path for each (S, v). Scanning all states within budget therefore finds the maximum prize over all feasible simple paths. Cycles never help because weights and prizes are nonnegative, so an optimal walk can be simplified to a path.",
        complexityRationale:
            "There are 2^V subsets and V possible end vertices, and each state scans the edges out of its end vertex, giving O(2^V·V·E). The distance and parent tables each hold 2^V·V entries.",
        uses: [
            "Tourist itinerary planning with a time limit",
            "Drone or robot inspection routes with battery budgets",
            "Prize-collecting logistics and field-service routing",
        ],
        references: [
            "Golden, Levy, and Dahl, Two generalizations of the traveling salesman problem (1981)",
            "Held and Karp, A dynamic programming approach to sequencing problems (1962)",
            "Vansteenwegen, Souffriau, and Van Oudheusden, The orienteering problem: a survey (2011)",
        ],
        workedExample:
            "Start A, end D, budget 5, edges A-B 2, B-C 2, C-D 2, A-C 4, prizes B=3, C=4, D=1. Visiting A-B-C-D costs 6, too long. A-C-D costs 6, too long. A-B-D is not an edge. The best feasible route is A-C (4) then C-D (2) is over budget, so A-C alone cannot end at D; A-B at cost 2 scores 3, and A-C at cost 4 scores 4. The optimum is prize 4.",
    },
    id: "orienteering-problem",
    name: "Orienteering Problem",
    category: "shortest-path",
    complexity: { time: "O(2^V·V·E)", space: "O(2^V·V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 2],
            ["A", "C", 3],
            ["B", "C", 2],
            ["B", "D", 4],
            ["C", "D", 2],
            ["C", "E", 5],
            ["D", "E", 2],
            ["D", "F", 3],
            ["E", "F", 2],
            ["B", "E", 6],
        ],
        prizes: { A: 0, B: 10, C: 8, D: 12, E: 6, F: 15 },
        start: "A",
        end: "F",
        budget: 12,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize dp[{start}][start] ← 0 and the best prize ← 0",
        "for each subset S containing start, in increasing size:",
        "for each end vertex v in S: relax dp[S ∪ {u}][u] ← dp[S][v] + w(v,u)",
        "prune states whose length exceeds the budget",
        "record prize(S) whenever dp[S][end] ≤ budget and prize(S) is larger",
        "recover the best subset and its path from the stored predecessors",
        "return the walk from start to end collecting the maximum prize within the budget",
    ],
};

export default module;
