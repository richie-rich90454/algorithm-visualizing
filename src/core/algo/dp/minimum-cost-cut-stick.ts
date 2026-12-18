/**
 * minimum-cost-cut-stick.ts - Minimum Cost to Cut a Stick
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A stick of length n must be cut at every requested position. Each cut costs
 * the current length of the piece being cut, so the order of the cuts matters:
 *
 *   dp[i][j] = min over k in (i, j) of dp[i][k] + dp[k][j] + (pos[j] - pos[i])
 *
 * Why DP works: the first cut inside a segment splits it into two independent
 * segments, and each is solved optimally. The segment endpoints are the only
 * state needed, so an interval table covers every subproblem once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^3)
 *   Space: O(m^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval being solved is YELLOW (comparing).
 *   - The cut under test is BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Positions include the sentinels 0 and n.
 *   - Intervals are filled by increasing length so both halves are final.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = Number.POSITIVE_INFINITY;

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` to state overrides.
 * @returns Cell entities carrying row and column metadata.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The Minimum Cost to Cut a Stick generator.
 *
 * @param input `{ length, cuts }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { length?: number; cuts?: number[] } | null) ?? {};
    const length =
        typeof task.length === "number" && Number.isFinite(task.length) ? task.length : 7;
    const cuts = (Array.isArray(task.cuts) ? task.cuts : [1, 3, 4, 5])
        .slice(0, 30)
        .map((cut) => Number(cut))
        .filter((cut) => Number.isFinite(cut) && cut > 0 && cut < length);
    let step = 0;

    if (length <= 0 || cuts.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "No valid cuts: the stick costs nothing.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { length, cuts: cuts.length },
        };
        return;
    }

    const positions = [0, ...[...cuts].sort((a, b) => a - b), length];
    const m = positions.length;
    const dp: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Stick of length ${length} with cuts at ${cuts.join(", ")}. Positions are ${positions.join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { length, cuts: cuts.length },
    };
    step += 1;

    for (let span = 2; span < m; span += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Solve every interval holding ${span - 1} cut position(s).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { length, span },
        };
        step += 1;

        for (let i = 0; i + span < m; i += 1) {
            const j = i + span;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `Interval (${i}, ${j}) spans ${(positions[j] ?? 0) - (positions[i] ?? 0)} units.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { length, i, j },
            };
            step += 1;

            let best = INF;
            let bestK = -1;
            for (let k = i + 1; k < j; k += 1) {
                const cost =
                    (dp[i]?.[k] ?? INF) +
                    (dp[k]?.[j] ?? INF) +
                    ((positions[j] ?? 0) - (positions[i] ?? 0));
                const states = new Map<string, EntityState>([
                    [`${i},${j}`, "comparing"],
                    [`${i},${k}`, "active"],
                    [`${k},${j}`, "active"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, states),
                    edges: [],
                    description: `Cut at ${k}: ${dp[i]?.[k]} + ${dp[k]?.[j]} + ${(positions[j] ?? 0) - (positions[i] ?? 0)} = ${cost}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { length, i, j, k, cost },
                };
                step += 1;
                if (cost < best) {
                    best = cost;
                    bestK = k;
                }
            }

            dp[i][j] = best;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `dp[${i}][${j}] = ${best} with the first cut at ${bestK}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { length, i, j, bestK },
            };
            step += 1;
        }
    }

    const answer = dp[0]?.[m - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([[`0,${m - 1}`, "sorted"]])),
        edges: [],
        description: `Answer: the minimum total cutting cost is ${answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { length, answer },
    };
}

/** The Minimum Cost to Cut a Stick module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Cutting a stick costs the length of the piece being cut, so cutting a short piece first can be much cheaper. For a segment between two fixed positions, the first cut splits it into a left and a right segment that are then solved independently. The table stores the best total for every pair of endpoints.",
        invariants: [
            "dp[i][j] is the minimum cost to make every requested cut strictly inside positions i..j.",
            "Intervals are processed by increasing length, so both halves are already final when used.",
            "Adjacent positions need no cut and cost zero.",
        ],
        correctness:
            "The first cut inside an interval is at some position k. It costs the full interval length and leaves two independent intervals, each solved optimally. Since every possible first cut is tried and the halves do not interact, the minimum is optimal. Induction on interval length proves the table correct.",
        complexityRationale:
            "There are O(m^2) intervals and each tries O(m) cut positions, for O(m^3) time. The table stores O(m^2) values.",
        uses: [
            "Planning cuts on rods, pipes, or lumber",
            "Cost models for guillotine cutting",
            "A clean example of interval dynamic programming",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Chapter 15",
            "LeetCode problem 1547, Minimum Cost to Cut a Stick",
        ],
        workedExample:
            "For a stick of length 7 with cuts at 1, 3, 4, and 5, cutting at 3 first costs 7, then the left piece of 3 and right piece of 4 cost 3 and 4, and the remaining cuts cost 2. The total is 16.",
    },
    id: "minimum-cost-cut-stick",
    name: "Minimum Cost to Cut a Stick",
    category: "dynamic-programming",
    complexity: { time: "O(m³)", space: "O(m²)" },
    defaultInput: { length: 7, cuts: [1, 3, 4, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up sorted positions with sentinels 0 and n, dp[i][j] <- 0",
        "dp[i][j] holds the minimum cost to cut the segment between positions i and j",
        "for each interval length from 2 to m-1, for each start i with j <- i + length",
        "dp[i][j] <- min over k of dp[i][k] + dp[k][j] + (pos[j] - pos[i])",
        "answer <- dp[0][m-1]",
    ],
};

export default module;
