/**
 * optimal-division.ts - Optimal Division
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given positive numbers, insert parentheses and division signs so the whole
 * expression is as large as possible. Every interval [i..j] keeps both its
 * largest and smallest attainable value, because a later division may want a
 * small numerator or a small denominator:
 *
 *   max[i][j] = max over k of left / right for every max/min pairing
 *   min[i][j] = min over k of left / right for every max/min pairing
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top block of rows is the max table, the bottom block is the min table.
 *   - The split being tried is YELLOW (comparing); the two halves it reads are
 *     PINK (highlight); finalized intervals are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With positive numbers, min[i][j] <= max[i][j] on every interval.
 *   - The optimal value for the full array is max[0][n-1].
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_NUMS = [1000, 100, 10, 2];

/**
 * Build cells for the two value tables.
 *
 * @param table Row-major values.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities.
 */
function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const r = table[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? String(Number(value.toFixed(3))) : "-",
                value: Number.isFinite(value) ? value : 0,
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nums?: number[] } | null) ?? {};
    const nums = (Array.isArray(task.nums) && task.nums.length > 0 ? task.nums : DEFAULT_NUMS)
        .slice(0, 12)
        .map((v) => Number(v) || 0);
    const n = nums.length;
    const maxTable: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const minTable: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    let step = 0;

    const display = (): number[][] => [
        ...maxTable.map((r) => [...r]),
        ...minTable.map((r) => [...r]),
    ];
    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display(), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    const diagonal = new Map<string, EntityState>();
    for (let i = 0; i < n; i += 1) {
        maxTable[i]![i] = nums[i] ?? 0;
        minTable[i]![i] = nums[i] ?? 0;
        diagonal.set(`${i},${i}`, "sorted");
        diagonal.set(`${n + i},${i}`, "sorted");
    }
    yield frame(0, diagonal, "Every single number is its own max and min.", { n });

    for (let length = 2; length <= n; length += 1) {
        yield frame(1, new Map(), `Consider intervals of length ${length}.`, { length });
        for (let i = 0; i + length - 1 < n; i += 1) {
            yield frame(
                2,
                new Map<string, EntityState>([[`${i},${i}`, "active"]]),
                `Start interval at index ${i}.`,
                {
                    i,
                    length,
                },
            );
            const j = i + length - 1;
            yield frame(
                3,
                new Map<string, EntityState>([
                    [`${i},${j}`, "active"],
                    [`${n + i},${j}`, "active"],
                ]),
                `Interval [${i}..${j}] ends at index ${j}.`,
                { i, j },
            );
            let bestMax = -Infinity;
            let bestMin = Infinity;
            for (let k = i; k < j; k += 1) {
                const states = new Map<string, EntityState>([
                    [`${i},${k}`, "highlight"],
                    [`${k + 1},${j}`, "highlight"],
                    [`${n + i},${k}`, "highlight"],
                    [`${n + k + 1},${j}`, "highlight"],
                ]);
                yield frame(4, states, `Split after index ${k}.`, { i, j, k });
                const lefts = [maxTable[i]?.[k] ?? 0, minTable[i]?.[k] ?? 0];
                const rights = [maxTable[k + 1]?.[j] ?? 0, minTable[k + 1]?.[j] ?? 0];
                let splitMax = -Infinity;
                let splitMin = Infinity;
                for (const a of lefts) {
                    for (const b of rights) {
                        if (b === 0) continue;
                        const value = a / b;
                        splitMax = Math.max(splitMax, value);
                        splitMin = Math.min(splitMin, value);
                    }
                }
                yield frame(
                    5,
                    new Map<string, EntityState>([
                        [`${i},${j}`, "comparing"],
                        [`${n + i},${j}`, "comparing"],
                    ]),
                    `This split reaches at most ${Number(splitMax.toFixed(3))} and at least ${Number(splitMin.toFixed(3))}.`,
                    { i, j, k, splitMax: Number(splitMax.toFixed(3)) },
                );
                bestMax = Math.max(bestMax, splitMax);
                bestMin = Math.min(bestMin, splitMin);
                yield frame(
                    6,
                    new Map<string, EntityState>([
                        [`${i},${j}`, "sorted"],
                        [`${n + i},${j}`, "sorted"],
                    ]),
                    `Best so far: max ${Number(bestMax.toFixed(3))}, min ${Number(bestMin.toFixed(3))}.`,
                    { i, j, bestMax: Number(bestMax.toFixed(3)) },
                );
            }
            maxTable[i]![j] = bestMax;
            minTable[i]![j] = bestMin;
        }
    }

    const answer = maxTable[0]?.[n - 1] ?? 0;
    yield frame(
        7,
        new Map<string, EntityState>([
            [`0,${n - 1}`, "sorted"],
            [`${n},${n - 1}`, "sorted"],
        ]),
        `The largest value for the whole array is ${Number(answer.toFixed(3))}.`,
        { answer },
    );
}

const module: AlgorithmModule = {
    id: "optimal-division",
    name: "Optimal Division",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { nums: DEFAULT_NUMS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up max[i][i] <- min[i][i] <- nums[i]",
        "for length from 2 to n",
        "for i from 0 to n - length",
        "j <- i + length - 1",
        "for each split k from i to j-1",
        "left <- max or min over [i..k], right <- max or min over [k+1..j]",
        "keep the largest quotient in max[i][j] and the smallest in min[i][j]",
        "done: max[0][n-1] is the optimal value",
    ],
    education: {
        intuition:
            "Parenthesizing the array splits it into a left interval and a right interval at some index. The value of a split is a quotient of one left value and one right value. Because dividing by a small number helps, each interval must remember its smallest value as well as its largest, so both tables are filled together.",
        invariants: [
            "max[i][j] is the largest value any parenthesization of [i..j] can reach.",
            "min[i][j] is the smallest value any parenthesization of [i..j] can reach.",
            "Every interval is filled only after all shorter intervals inside it.",
        ],
        correctness:
            "Every full parenthesization has a top-level split k, with a parenthesization of [i..k] on the left and one of [k+1..j] on the right. The best quotient for that split is achieved by one of the four max/min pairings, so trying all splits with both tables covers every possibility. Length is processed in increasing order, so the subintervals are already exact. Hence max[0][n-1] is optimal.",
        complexityRationale:
            "There are O(n^2) intervals and each tries O(n) splits with constant work per split, so time is O(n^3). Two n by n tables give O(n^2) space.",
        uses: [
            "Placing parentheses in arithmetic expressions to hit an extremum",
            "Interval dynamic programming over associative operators",
            "Teaching why a single best value per interval is not always enough",
        ],
        references: [
            "LeetCode problem 553, Optimal Division",
            "Cormen et al., Introduction to Algorithms, matrix-chain multiplication as an interval DP template",
        ],
        workedExample:
            "For 1000, 100, 10, 2 the best grouping is 1000 / (100 / 10 / 2) = 1000 / 5 = 200, while dividing left to right gives only 0.5.",
    },
};

export default module;
