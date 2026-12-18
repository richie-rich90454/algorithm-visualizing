/**
 * polygon-game-interval-dp.ts - Polygon Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A polygon has a number on every vertex and an operator (+ or *) on every
 * edge. Remove one edge, then repeatedly merge two adjacent vertices by
 * applying the operator between them to their values. Maximize the final
 * number. Because multiplication can turn a large negative into a large
 * positive, every interval keeps both its maximum and its minimum:
 *
 *   max[i][j] = max over k of combine(max/min[i][k], max/min[k+1][j], op[k])
 *   min[i][j] = min over k of the same candidates
 *
 * Duplicating the polygon turns the circular problem into linear intervals.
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
 *   - Rows 0..n-1 hold the interval maxima, rows n..2n-1 the interval minima.
 *   - The interval under construction is active, the two halves of the split
 *     are comparing, and a cell that improves an extreme turns sorted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - max[i][j] >= min[i][j] for every interval.
 *   - Keeping only maxima is wrong for multiplication: two negative minima can
 *     produce the largest product.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for a small matrix whose entries may be numbers or labels.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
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
 * The polygon game.
 *
 * @param input `{ values, ops }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; ops?: string[] } | null) ?? {};
    const values = (Array.isArray(task.values) ? task.values : [1, 2, 3, 4])
        .slice(0, 12)
        .map((v) => Number(v) || 0);
    const ops = (Array.isArray(task.ops) ? task.ops : ["+", "*", "+", "*"])
        .slice(0, 12)
        .map((op) => String(op));
    const n = values.length;
    const total = 2 * n;
    const val = Array.from({ length: total }, (_, i) => values[i % n] ?? 0);
    const op = Array.from({ length: total }, (_, i) => ops[i % n] ?? "+");
    const max: number[][] = Array.from({ length: total }, () => new Array<number>(total).fill(0));
    const min: number[][] = Array.from({ length: total }, () => new Array<number>(total).fill(0));
    let step = 0;

    const display = (): Array<Array<number | string>> => {
        const rows: Array<Array<number | string>> = [];
        for (let i = 0; i < n; i += 1) {
            rows.push(
                Array.from({ length: n }, (_, j) =>
                    j >= i && j < i + n ? (max[i]?.[j] ?? 0) : "\u00b7",
                ),
            );
        }
        for (let i = 0; i < n; i += 1) {
            rows.push(
                Array.from({ length: n }, (_, j) =>
                    j >= i && j < i + n ? (min[i]?.[j] ?? 0) : "\u00b7",
                ),
            );
        }
        return rows;
    };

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

    yield frame(
        0,
        new Map(),
        `Duplicate the ${n}-vertex polygon: values ${val.slice(0, n).join(",")} and operators ${op.slice(0, n).join(",")}.`,
        { n, values: [...values], ops: [...ops] },
    );

    for (let i = 0; i < total; i += 1) {
        max[i]![i] = val[i] ?? 0;
        min[i]![i] = val[i] ?? 0;
    }
    yield frame(
        1,
        new Map(
            Array.from({ length: n }, (_, i) => [`${i},${i}`, "sorted"] as [string, EntityState]),
        ),
        "Every single vertex is both its own maximum and minimum.",
        { n },
    );

    for (let length = 2; length <= n; length += 1) {
        for (let i = 0; i + length - 1 < total; i += 1) {
            const j = i + length - 1;
            const visible = i < n;
            if (visible) {
                yield frame(
                    2,
                    new Map([
                        [`${i},${j}`, "active"],
                        [`${n + i},${j}`, "active"],
                    ]),
                    `Interval [${i},${j}] of length ${length}: try every edge inside it.`,
                    { i, j, length },
                );
            }

            let bestMax = Number.NEGATIVE_INFINITY;
            let bestMin = Number.POSITIVE_INFINITY;
            for (let k = i; k < j; k += 1) {
                const operator = op[k] ?? "+";
                if (visible) {
                    yield frame(
                        3,
                        new Map([
                            [`${i},${j}`, "active"],
                            [`${i},${k}`, "comparing"],
                            [`${k + 1},${j}`, "comparing"],
                            [`${n + i},${k}`, "comparing"],
                            [`${n + k + 1},${j}`, "comparing"],
                        ]),
                        `Split at ${k} with operator ${operator}: combine the left and right intervals.`,
                        { i, j, k, operator },
                    );
                }

                const lMax = max[i]?.[k] ?? 0;
                const lMin = min[i]?.[k] ?? 0;
                const rMax = max[k + 1]?.[j] ?? 0;
                const rMin = min[k + 1]?.[j] ?? 0;
                const candidates =
                    operator === "*"
                        ? [lMax * rMax, lMax * rMin, lMin * rMax, lMin * rMin]
                        : [lMax + rMax, lMin + rMin];
                if (visible) {
                    yield frame(
                        4,
                        new Map([
                            [`${i},${j}`, "active"],
                            [`${i},${k}`, "highlight"],
                            [`${k + 1},${j}`, "highlight"],
                        ]),
                        `Candidates for ${operator}: ${candidates.join(", ")}.`,
                        { i, j, k, candidates },
                    );
                }

                const candidateMax = Math.max(...candidates);
                const candidateMin = Math.min(...candidates);
                if (candidateMax > bestMax || candidateMin < bestMin) {
                    bestMax = Math.max(bestMax, candidateMax);
                    bestMin = Math.min(bestMin, candidateMin);
                    max[i]![j] = bestMax;
                    min[i]![j] = bestMin;
                    if (visible) {
                        yield frame(
                            5,
                            new Map([
                                [`${i},${j}`, "sorted"],
                                [`${n + i},${j}`, "sorted"],
                            ]),
                            `Update [${i},${j}]: max ${bestMax}, min ${bestMin}.`,
                            { i, j, bestMax, bestMin },
                        );
                    }
                }
            }
            max[i]![j] = bestMax;
            min[i]![j] = bestMin;
        }
    }

    const answer = Math.max(...Array.from({ length: n }, (_, i) => max[i]?.[i + n - 1] ?? 0));
    yield frame(
        6,
        new Map(
            Array.from(
                { length: n },
                (_, i) => [`${i},${i + n - 1}`, "sorted"] as [string, EntityState],
            ),
        ),
        `Done: removing the right edge and merging optimally reaches ${answer}.`,
        { answer },
    );
}

/** The polygon game module, registered with the engine. */
const module: AlgorithmModule = {
    id: "polygon-game-interval-dp",
    name: "Polygon Game (Interval DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { values: [1, 2, 3, 4], ops: ["+", "*", "+", "*"] },
    visualType: "grid",
    run,
    pseudocode: [
        "duplicate the polygon so every removed edge becomes a linear interval",
        "set max[i][i] <- min[i][i] <- value[i] for every vertex",
        "for length <- 2 to n: for each start i with end j = i+length-1",
        "for split k <- i to j-1: combine [i,k] and [k+1,j] with edge operator op[k]",
        "for +: candidates are max+max and min+min; for *: all four max/min products",
        "update max[i][j] and min[i][j] with the candidate extremes",
        "done: answer = max over i of max[i][i+n-1]",
    ],
    education: {
        intuition:
            "Merging the last two vertices of an interval splits it into a left and a right interval joined by one edge. If that edge multiplies, the largest product may come from two very negative minima, so each interval has to remember both its largest and its smallest value.",
        invariants: [
            "max[i][j] is the largest value reachable by merging values i..j.",
            "min[i][j] is the smallest value reachable by merging values i..j.",
            "max[i][j] >= min[i][j] for every interval.",
        ],
        correctness:
            "Every complete merge order has a final merge, which joins some left interval [i,k] and right interval [k+1,j] across edge k. The value of that final merge depends only on the extreme values of the two halves, because + and * are monotone in each argument when the other is fixed. Keeping both extremes therefore captures every possible final value, and considering every split covers every merge order. Induction on interval length gives the optimum.",
        complexityRationale:
            "There are O(n^2) intervals and O(n) splits per interval, so time is O(n^3). The two O(n^2) tables dominate the space.",
        uses: [
            "The IOI 1998 Polygon problem and its variants",
            "Teaching interval DP where a second dimension of state (min and max) is required",
            "Modeling merge orders in expression evaluation with signed values",
        ],
        references: [
            "International Olympiad in Informatics 1998, problem Polygon",
            "Kleinberg and Tardos, Algorithm Design, dynamic programming chapters",
        ],
        workedExample:
            "For values 1,2,3,4 and operators +,*,+,*, remove the + edge between 3 and 4. The remaining chain is 4*1+2*3, and the parenthesization 4*(1+2)*3 gives 36, the optimum.",
    },
};

export default module;
