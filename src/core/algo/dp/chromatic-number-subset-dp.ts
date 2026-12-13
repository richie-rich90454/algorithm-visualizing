/**
 * chromatic-number-subset-dp.ts - Chromatic Number (Subset DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The chromatic number is the fewest colors needed to color a graph so that
 * no edge joins two vertices of the same color. The subset DP builds an exact
 * answer bottom-up: for every vertex subset S it peels off one independent set
 * I (a legal color class) and pays one color plus the best cost of S \ I.
 *
 * To avoid counting the same partition many times, I is required to contain
 * the lowest-numbered vertex of S. Every proper coloring has exactly one color
 * class containing that vertex, so the restriction loses no optimum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) - all (S, I) subset pairs in the worst case
 *   Space: O(2^n) - one table entry per subset
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subset S under consideration is YELLOW (comparing).
 *   - The chosen color class I is BLUE (active).
 *   - Settled table entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[S] is the exact chromatic number of the induced subgraph on S.
 *   - Independent-set precomputation makes each candidate test O(1).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = 999;

function bitIndex(mask: number): number {
    return 31 - Math.clz32(mask & -mask);
}

function makeCells(labels: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    const cols = Math.max(1, Math.ceil(Math.sqrt(labels.length)));
    return labels.map((label, mask) => ({
        id: `mask-${mask}`,
        type: "cell" as const,
        label,
        value: mask,
        state: states.get(mask) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { mask, row: Math.floor(mask / cols), col: mask % cols },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; edges?: Array<[number, number]> } | null) ?? {};
    const n = Math.max(1, Math.min(7, Math.floor(task.n ?? 5)));
    const rawEdges = task.edges ?? [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 0],
        [0, 2],
    ];
    const adj = new Array<number>(n).fill(0);
    for (const [u, v] of rawEdges) {
        if (u === undefined || v === undefined) continue;
        if (u < 0 || v < 0 || u >= n || v >= n || u === v) continue;
        adj[u] = (adj[u] ?? 0) | (1 << v);
        adj[v] = (adj[v] ?? 0) | (1 << u);
    }

    const size = 1 << n;
    const full = size - 1;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(new Array<string>(size).fill("?")),
        edges: [],
        description: `Build the adjacency of ${n} vertices from ${rawEdges.length} edges.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, edges: rawEdges.length },
    };
    step += 1;

    const independent = new Array<boolean>(size).fill(false);
    independent[0] = true;
    for (let mask = 0; mask < size; mask += 1) {
        if (mask > 0) {
            const low = mask & -mask;
            const v = bitIndex(low);
            const rest = mask ^ low;
            independent[mask] =
                (independent[rest] ?? false) && ((adj[v] ?? 0) & rest) === 0;
        }
        const labels = new Array<string>(size).fill("N");
        for (let m = 0; m <= mask; m += 1) {
            labels[m] = independent[m] ? "Y" : "N";
        }
        yield {
            stepNumber: step,
            entities: makeCells(
                labels,
                new Map<number, EntityState>([
                    [mask, independent[mask] ? "sorted" : "comparing"],
                ]),
            ),
            edges: [],
            description: independent[mask]
                ? `Subset ${mask} is independent: no edge has both ends inside it.`
                : `Subset ${mask} is not independent: it contains an edge.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { mask, independent: independent[mask] },
        };
        step += 1;
    }

    const dp = new Array<number>(size).fill(INF);
    dp[0] = 0;
    const choice = new Array<number>(size).fill(0);
    const dpLabels = () => dp.map((value) => (value >= INF ? "\u221e" : String(value)));
    yield {
        stepNumber: step,
        entities: makeCells(
            dpLabels(),
            new Map<number, EntityState>([[0, "sorted"]]),
        ),
        edges: [],
        description: "Initialize dp[empty] = 0 and dp[S] = infinity for every other subset.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { dp: [...dp] },
    };
    step += 1;

    for (let mask = 1; mask < size; mask += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(
                dpLabels(),
                new Map<number, EntityState>([
                    [mask, "comparing"],
                    [choice[mask] ?? 0, "active"],
                ]),
            ),
            edges: [],
            description: `Subset ${mask}: solve it before any superset that needs it.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { mask },
        };
        step += 1;

        const bit = mask & -mask;
        const v = bitIndex(bit);
        yield {
            stepNumber: step,
            entities: makeCells(
                dpLabels(),
                new Map<number, EntityState>([
                    [mask, "comparing"],
                    [bit, "highlight"],
                ]),
            ),
            edges: [],
            description: `Anchor on vertex ${v}, the lowest vertex of subset ${mask}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { mask, vertex: v },
        };
        step += 1;

        const rest = mask ^ bit;
        let best = INF;
        let bestSub = bit;
        for (let s = rest; ; s = (s - 1) & rest) {
            const sub = s | bit;
            if (independent[sub]) {
                const candidate = (dp[mask ^ sub] ?? INF) + 1;
                if (candidate < best) {
                    best = candidate;
                    bestSub = sub;
                }
            }
            if (s === 0) break;
        }
        dp[mask] = best;
        choice[mask] = bestSub;

        yield {
            stepNumber: step,
            entities: makeCells(
                dpLabels(),
                new Map<number, EntityState>([
                    [mask, "comparing"],
                    [bestSub, "active"],
                ]),
            ),
            edges: [],
            description: `Best color class containing vertex ${v}: subset ${bestSub}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { mask, colorClass: bestSub },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(
                dpLabels(),
                new Map<number, EntityState>([[mask, "sorted"]]),
            ),
            edges: [],
            description: `dp[${mask}] = dp[${mask ^ bestSub}] + 1 = ${best}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { mask, value: best },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            dpLabels(),
            new Map<number, EntityState>([[full, "sorted"]]),
        ),
        edges: [],
        description: `Chromatic number of the whole graph = dp[${full}] = ${dp[full] ?? 0}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { chromatic: dp[full] ?? 0, dp: [...dp] },
    };
}

const module: AlgorithmModule = {
    id: "chromatic-number-subset-dp",
    name: "Chromatic Number (Subset DP)",
    category: "dynamic-programming",
    complexity: { time: "O(3^n)", space: "O(2^n)" },
    defaultInput: {
        n: 5,
        edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 0],
            [0, 2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the adjacency bitmask of the graph",
        "mark every subset that is an independent set",
        "set dp[empty] <- 0 and dp[S] <- infinity for nonempty S",
        "for each nonempty subset S in increasing order",
        "pick the lowest-numbered vertex v in S",
        "enumerate independent subsets I of S that contain v",
        "dp[S] <- min(dp[S], dp[S minus I] + 1)",
        "done: the chromatic number is dp[all vertices]",
    ],
    education: {
        intuition:
            "The chromatic number is the fewest colors needed so that adjacent vertices differ. The subset DP builds it bottom-up: for each vertex subset, peel off one independent set (a color class) and pay one color plus the optimal cost of what remains. Trying every independent subset that contains a fixed vertex covers every optimal coloring exactly once.",
        invariants: [
            "dp[S] is the minimum number of colors for the subgraph induced by S.",
            "Every candidate color class I is an independent set, so no two of its vertices are adjacent.",
            "Fixing the lowest vertex of S inside I removes symmetric duplicates without losing an optimum.",
        ],
        correctness:
            "Any proper coloring of S partitions S into independent color classes. One class contains the lowest vertex v, and the remaining classes color S minus I, so dp[S] is at most dp[S minus I] + 1 for every independent I containing v. Conversely every independent I containing v is a legal color class, so the recurrence never underestimates. Induction over increasing subset size yields the exact chromatic number at the full set.",
        complexityRationale:
            "Enumerating independent subsets for every S costs O(3^n) subset pairs in the worst case, and the table holds 2^n entries. Independent-set precomputation is O(2^n).",
        uses: [
            "Register allocation and compiler interference graphs",
            "Frequency assignment in wireless networks",
            "Timetabling and exam scheduling",
        ],
        references: [
            "Christofides, Graph Theory: An Algorithmic Approach, 1975",
            "Bjorklund, Husfeldt, Koivisto, Set Partitioning via Inclusion-Exclusion, SIAM Journal on Computing, 2009",
        ],
        workedExample:
            "For a 5-cycle, every single vertex and every adjacent pair is independent, but no three consecutive vertices are. The DP peels one vertex, then one edge, then one more vertex, reaching 3 colors; two colors fail because an odd cycle is not bipartite.",
    },
};

export default module;
