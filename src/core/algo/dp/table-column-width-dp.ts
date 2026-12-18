/**
 * table-column-width-dp.ts - Choosing Column Widths for a Text Table.
 *
 * A table has k columns; column j holds words of the given lengths. Every
 * column is wrapped greedily at its chosen width w, so its height is the
 * number of resulting lines. Rows of the table align, so the table is as tall
 * as its tallest column. Choosing wider columns lowers the height but costs
 * horizontal space, giving the objective
 *
 *   minimize  sum_j w_j + heightPenalty * max_j height_j(w_j)
 *
 * subject to longestWord_j <= w_j <= maxWidth. This is a DP over columns where
 * the state is the tallest column seen so far:
 *
 *   dp[j][h] = minimum total width for the first j columns
 *              whose maximum height is exactly h.
 *
 * Time O(k * H * W) where H bounds the height and W the width range.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    columns?: number[][];
    maxWidth?: number;
    heightPenalty?: number;
}

const DEFAULTS = {
    columns: [
        [3, 5, 2, 4],
        [6, 2, 3],
        [4, 4, 5],
    ],
    maxWidth: 12,
    heightPenalty: 2,
};

function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "-",
                value: Number.isFinite(value) ? value : 0,
                state: states.get(`${row},${col}`) ?? "unvisited",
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

/** Number of lines a column needs when its words are wrapped at `width`. */
function lineCount(words: number[], width: number): number {
    let lines = 1;
    let used = 0;
    for (const length of words) {
        const needed = used === 0 ? length : used + 1 + length;
        if (needed <= width) {
            used = needed;
        } else {
            lines += 1;
            used = length;
        }
    }
    return lines;
}

function normalize(input: unknown): {
    columns: number[][];
    maxWidth: number;
    heightPenalty: number;
} {
    const task = (input as Input | null) ?? {};
    const raw =
        Array.isArray(task.columns) && task.columns.length > 0 ? task.columns : DEFAULTS.columns;
    const columns = raw
        .slice(0, 5)
        .map((column) =>
            (Array.isArray(column) && column.length > 0 ? column : [1])
                .slice(0, 6)
                .map((length) => Math.max(1, Math.min(16, Math.floor(Number(length))))),
        );
    const longest = Math.max(...columns.map((column) => Math.max(...column)));
    const maxWidth = Math.max(
        longest,
        Math.min(20, Math.floor(task.maxWidth ?? DEFAULTS.maxWidth)),
    );
    const heightPenalty = Math.max(0, task.heightPenalty ?? DEFAULTS.heightPenalty);
    return { columns, maxWidth, heightPenalty };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { columns, maxWidth, heightPenalty } = normalize(input);
    const k = columns.length;
    const maxHeight = Math.max(...columns.map((column) => column.length));
    const dp: number[][] = Array.from({ length: k + 1 }, () =>
        new Array<number>(maxHeight + 1).fill(Number.POSITIVE_INFINITY),
    );
    const choice: ({ from: number; width: number } | null)[][] = Array.from({ length: k + 1 }, () =>
        new Array<{ from: number; width: number } | null>(maxHeight + 1).fill(null),
    );
    dp[0]![0] = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Lay out ${k} columns with widths at most ${maxWidth} and height penalty ${heightPenalty}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { columns: k, maxHeight, maxWidth, heightPenalty },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([["0,0", "sorted"]])),
        edges: [],
        description:
            "Base case: zero columns have width 0 and height 0; every other state is unreachable.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: k + 1, cols: maxHeight + 1 },
    };
    step += 1;

    for (let j = 1; j <= k; j += 1) {
        const words = columns[j - 1] ?? [1];
        const minWidth = Math.max(...words);
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Column ${j}: widths range from ${minWidth} (its longest word) to ${maxWidth}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { column: j, minWidth, maxWidth },
        };
        step += 1;

        for (let h = 0; h <= maxHeight; h += 1) {
            if (!Number.isFinite(dp[j - 1]?.[h])) continue;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    new Map<string, EntityState>([[`${j - 1},${h}`, "comparing"]]),
                ),
                edges: [],
                description: `Column ${j} can start from height ${h}, reached with width ${dp[j - 1]?.[h]}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { column: j, height: h, width: dp[j - 1]?.[h] },
            };
            step += 1;

            for (let w = minWidth; w <= maxWidth; w += 1) {
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([[`${j - 1},${h}`, "comparing"]]),
                    ),
                    edges: [],
                    description: `Try width ${w} for column ${j}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { column: j, height: h, width: w },
                };
                step += 1;

                const lines = lineCount(words, w);
                if (w === minWidth) {
                    yield {
                        stepNumber: step,
                        entities: makeCells(
                            dp,
                            new Map<string, EntityState>([[`${j - 1},${h}`, "active"]]),
                        ),
                        edges: [],
                        description: `At the narrowest width ${w}, column ${j} wraps into ${lines} lines.`,
                        codeLineNumber: 5,
                        layout: "grid",
                        meta: { column: j, height: h, width: w, lines },
                    };
                    step += 1;
                }

                const nextHeight = Math.max(h, lines);
                const candidate = (dp[j - 1]?.[h] ?? 0) + w;
                if (candidate < (dp[j]?.[nextHeight] ?? Number.POSITIVE_INFINITY)) {
                    dp[j]![nextHeight] = candidate;
                    choice[j]![nextHeight] = { from: h, width: w };
                    yield {
                        stepNumber: step,
                        entities: makeCells(
                            dp,
                            new Map<string, EntityState>([[`${j},${nextHeight}`, "sorted"]]),
                        ),
                        edges: [],
                        description: `Width ${w} gives height ${nextHeight} at total width ${candidate}; this improves the state.`,
                        codeLineNumber: 6,
                        layout: "grid",
                        meta: { column: j, height: nextHeight, width: w, totalWidth: candidate },
                    };
                    step += 1;
                }
            }
        }
    }

    let bestHeight = 0;
    let answer = Number.POSITIVE_INFINITY;
    for (let h = 0; h <= maxHeight; h += 1) {
        const value = dp[k]?.[h];
        if (value === undefined || !Number.isFinite(value)) continue;
        const objective = value + heightPenalty * h;
        if (objective < answer) {
            answer = objective;
            bestHeight = h;
        }
    }

    const widths = new Array<number>(k).fill(0);
    let height = bestHeight;
    for (let j = k; j >= 1; j -= 1) {
        const picked = choice[j]?.[height];
        if (!picked) break;
        widths[j - 1] = picked.width;
        height = picked.from;
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([[`${k},${bestHeight}`, "sorted"]])),
        edges: [],
        description: `Best objective ${Math.round(answer * 100) / 100} at table height ${bestHeight} with widths ${widths.join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            answer,
            widths,
            maxHeight: bestHeight,
            totalWidth: widths.reduce((sum, w) => sum + w, 0),
        },
    };
}

const module: AlgorithmModule = {
    id: "table-column-width-dp",
    name: "Table Column Width DP",
    category: "dynamic-programming",
    complexity: { time: "O(k\u00b7H\u00b7W)", space: "O(k\u00b7H)" },
    defaultInput: {
        columns: DEFAULTS.columns,
        maxWidth: DEFAULTS.maxWidth,
        heightPenalty: DEFAULTS.heightPenalty,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with a row per column and a column per possible height",
        "dp[0][0] <- 0 and every other entry to infinity",
        "for each column j from 1 to k",
        "for each height h reachable with the first j-1 columns",
        "for each width w from the longest word of column j to maxWidth",
        "lines <- greedy line count of column j at width w",
        "dp[j][max(h, lines)] <- min(dp[j][max(h, lines)], dp[j-1][h] + w)",
        "report min over h of dp[k][h] + heightPenalty*h and backtrack the widths",
    ],
    education: {
        intuition:
            "Narrow columns save horizontal space but wrap into many lines, and the table is only as short as its tallest column. That coupling is what makes the problem a DP rather than k independent choices: when a new column is added, only the running maximum height matters. The state therefore records that maximum, and each transition trades a wider column for a possible increase in height.",
        invariants: [
            "dp[j][h] is the least total width of the first j columns whose tallest column is exactly h.",
            "Every chosen width is at least the longest word in its column, so wrapping is always possible.",
            "Unreachable height states stay at infinity and are never extended.",
        ],
        correctness:
            "Any assignment of widths to the first j columns has a well-defined maximum height h and total width, and it is built from an assignment for the first j-1 columns by appending column j. The recurrence tries every reachable h and every legal width, so it considers every assignment and keeps the cheapest for each resulting height. Induction on j proves the table, and the final minimum over h adds the height penalty exactly once, after which the choice pointers reconstruct the widths.",
        complexityRationale:
            "There are k columns, at most H height states per column, and at most W widths per state. Computing the greedy line count for a column takes time proportional to its word count, which is bounded by H, so the total is O(k*H*W*H) in the strictest reading and O(k*H*W) when the line count is treated as a cheap scan. The table stores k*H entries, giving O(k*H) space.",
        uses: [
            "Automatic layout of tables in document and report generators",
            "Choosing column widths for terminal output and dashboards",
            "Teaching DP with a coupled maximum objective",
        ],
        references: [
            "Knuth, The TeXbook, Addison-Wesley, 1984",
            "Bringhurst, The Elements of Typographic Style, Hartley and Marks",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
        ],
        workedExample:
            "With column word lengths [3, 5, 2, 4], [6, 2, 3], and [4, 4, 5], the longest words force widths of at least 5, 6, and 5. Choosing 5, 6, and 5 gives heights 3, 3, and 2, so the maximum height is 3 and the objective is 16 + 2*3 = 22. Widening the first column to 9 drops its height to 2, giving 22 + 2*2 = 26, which is worse, so the DP keeps the narrower layout.",
    },
};

export default module;
