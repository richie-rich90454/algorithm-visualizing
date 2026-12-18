/**
 * minimum-total-distance-robots-factories.ts - Minimum Total Distance Traveled
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Robots sit on a line and factories can repair a limited number of them.
 * Assign every robot to a factory to minimize the total travel distance:
 *
 *   dp[i][j] = min(dp[i][j-1], min over t of dp[i-t][j-1] + cost(t robots))
 *
 * Why DP works: robots and factories can be sorted, and an optimal assignment
 * never crosses: consecutive robots go to the same factory. So after choosing
 * how many of the last robots a factory repairs, the rest is a smaller prefix
 * problem with fewer factories.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * F * limit)
 *   Space: O(R * F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being filled is YELLOW (comparing).
 *   - The factory and robot block under test are BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[0][j] = 0: no robots cost nothing.
 *   - dp[i][0] = infinity for i > 0: robots need a factory.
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
                label: value === INF ? "inf" : String(value),
                value: value === INF ? "inf" : value,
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
 * The Minimum Total Distance Traveled generator.
 *
 * @param input `{ robots, factories }` where each factory is `[position, limit]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { robots?: number[]; factories?: [number, number][] } | null) ?? {};
    const robots = [...(Array.isArray(task.robots) ? task.robots : [0, 4, 6])]
        .sort((x, y) => x - y)
        .slice(0, 30);
    const factories = [
        ...(Array.isArray(task.factories)
            ? task.factories
            : [
                  [2, 2],
                  [6, 2],
              ]),
    ]
        .sort((x, y) => x[0] - y[0])
        .slice(0, 10);
    const n = robots.length;
    const f = factories.length;
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "No robots: the total distance is 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { robots: n, factories: f },
        };
        return;
    }

    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(f + 1).fill(INF));
    for (let j = 0; j <= f; j += 1) {
        dp[0][j] = 0;
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Robots at ${robots.join(", ")}; factories at ${factories.map((item) => `${item[0]}(x${item[1]})`).join(", ")}. dp[0][j] = 0.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { robots: n, factories: f },
    };
    step += 1;

    for (let j = 1; j <= f; j += 1) {
        const factory = factories[j - 1];
        if (!factory) {
            continue;
        }
        const [position, limit] = factory;
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Factory ${j} at ${position} can repair at most ${limit} robot(s).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { robots: n, factories: f, j },
        };
        step += 1;

        for (let i = 1; i <= n; i += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `dp[${i}][${j}]: place the first ${i} robots using the first ${j} factories.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { robots: n, factories: f, i, j },
            };
            step += 1;

            let best = dp[i]?.[j - 1] ?? INF;
            let bestT = 0;
            let cost = 0;
            for (let t = 1; t <= Math.min(limit, i); t += 1) {
                cost += Math.abs((robots[i - t] ?? 0) - position);
                const candidate = (dp[i - t]?.[j - 1] ?? INF) + cost;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i},${j}`, "comparing"],
                            [`${i - t},${j - 1}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Repair the last ${t} robot(s): ${dp[i - t]?.[j - 1]} + ${cost} = ${candidate}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: {
                        robots: n,
                        factories: f,
                        i,
                        j,
                        t,
                        candidate: candidate === INF ? "inf" : candidate,
                    },
                };
                step += 1;
                if (candidate < best) {
                    best = candidate;
                    bestT = t;
                }
            }

            dp[i][j] = best;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `dp[${i}][${j}] = ${best === INF ? "inf" : best} repairing ${bestT} robot(s) here.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { robots: n, factories: f, i, j, bestT },
            };
            step += 1;
        }
    }

    const answer = dp[n]?.[f] ?? INF;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([[`${n},${f}`, "sorted"]])),
        edges: [],
        description: `Answer: the minimum total distance is ${answer === INF ? "inf" : answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { robots: n, factories: f, answer: answer === INF ? "inf" : answer },
    };
}

/** The Minimum Total Distance Traveled module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sort the robots and the factories. In an optimal plan no two robots assigned to different factories cross, so each factory repairs a consecutive block of robots. The table tries, for every factory, how many of the last robots it repairs, and adds their distances to the best earlier prefix.",
        invariants: [
            "dp[i][j] is the minimum distance to repair the first i robots with the first j factories.",
            "dp[0][j] = 0 because no robots cost nothing.",
            "Each factory repairs at most its limit and only a consecutive block.",
        ],
        correctness:
            "After sorting, an exchange argument shows an optimal assignment has no crossings, so factory j repairs a suffix of the robots handled so far. Conditioning on that suffix size t gives the recurrence. Every feasible plan is represented by some t, so the minimum is optimal, and induction over i and j proves correctness.",
        complexityRationale:
            "There are R*F cells and each tries at most limit block sizes, for O(R*F*limit) time. The table uses O(R*F) space.",
        uses: [
            "Assigning service vehicles to customers",
            "Scheduling repair crews with capacity",
            "Facility location with ordered demand",
        ],
        references: [
            "LeetCode problem 2463, Minimum Total Distance Traveled",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
        ],
        workedExample:
            "For robots [0,4,6] and factories [2,2] and [6,2], send 0 and 4 to factory 2 for distances 2 and 2, and send 6 to factory 6 for distance 0. The total is 4, which is optimal.",
    },
    id: "minimum-total-distance-robots-factories",
    name: "Minimum Total Distance Traveled",
    category: "dynamic-programming",
    complexity: { time: "O(R·F·limit)", space: "O(R·F)" },
    defaultInput: {
        robots: [0, 4, 6],
        factories: [
            [2, 2],
            [6, 2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up sorted robots and factories, dp[0][j] <- 0",
        "dp[i][j] holds the minimum travel for the first i robots using the first j factories",
        "for each factory j, for each robot prefix i",
        "try repairing the last t robots here, 1 <= t <= limit[j]",
        "dp[i][j] <- min(dp[i][j-1], dp[i-t][j-1] + sum of those t distances)",
        "answer <- dp[n][F]",
    ],
};

export default module;
