/**
 * tiling-rectangle-fewest-squares.ts - Tiling a Rectangle with the Fewest Squares
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an h by w rectangle, find the minimum number of integer-sided squares
 * whose disjoint union covers it. The square covering the bottom-left corner
 * is anchored there, so it has some side s. Removing it leaves two independent
 * rectangles: the top one (h - s) by w and the right one s by (w - s).
 *
 *   f(h, w) = min over 1 <= s <= min(h, w) of
 *             1 + f(h - s, w) + f(s, w - s)
 *
 * Memoizing on the normalized pair (min, max) makes the search polynomial in
 * the rectangle dimensions instead of exponential in the number of squares.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(h * w * min(h, w))
 *   Space: O(h * w)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The memo table is a grid: row h, column w.
 *   - The rectangle being solved is YELLOW (comparing).
 *   - Rectangles read by the transition are BLUE (active).
 *   - The finished answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - f(h, 0) = 0 and f(0, w) = 0.
 *   - f(h, h) = 1 because a square covers itself.
 *   - f is symmetric: f(h, w) = f(w, h).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for a small matrix.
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
 * Minimum square tiling of a rectangle by memoized interval splitting.
 *
 * @param input `{ rows, cols }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number; cols?: number } | null) ?? {};
    const rawRows = Math.floor(Number(task.rows ?? 4));
    const rawCols = Math.floor(Number(task.cols ?? 6));
    const R = Math.max(1, Math.min(12, Number.isFinite(rawRows) ? rawRows : 4));
    const C = Math.max(1, Math.min(12, Number.isFinite(rawCols) ? rawCols : 6));
    const height = Math.min(R, C);
    const width = Math.max(R, C);
    const memo: number[][] = Array.from({ length: height + 1 }, () =>
        new Array<number>(width + 1).fill(-1),
    );
    const sideMemo: number[][] = Array.from({ length: height + 1 }, () =>
        new Array<number>(width + 1).fill(0),
    );
    let step = 0;

    const display = (): Array<Array<number | string>> =>
        memo.map((row) => row.map((value) => (value < 0 ? "\u00b7" : value)));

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

    const solve = function* (h0: number, w0: number): Generator<VisualFrame, number, unknown> {
        const h = Math.min(h0, w0);
        const w = Math.max(h0, w0);
        const cached = memo[h]?.[w] ?? -1;
        if (cached >= 0) return cached;
        if (h === 0) {
            memo[h]![w] = 0;
            yield frame(
                0,
                new Map([[`${h},${w}`, "sorted"]]),
                `Base case: a ${h} by ${w} rectangle has no area, so it needs 0 squares.`,
                { h, w },
            );
            return 0;
        }
        if (h === w) {
            memo[h]![w] = 1;
            yield frame(
                0,
                new Map([[`${h},${w}`, "sorted"]]),
                `Base case: a ${h} by ${w} square is covered by one square.`,
                { h, w },
            );
            return 1;
        }

        yield frame(
            1,
            new Map([[`${h},${w}`, "comparing"]]),
            `Solve the ${h} by ${w} rectangle; try every anchored square side.`,
            { h, w },
        );

        let best = Number.POSITIVE_INFINITY;
        let bestS = 1;
        for (let s = h; s >= 1; s -= 1) {
            yield frame(
                2,
                new Map([
                    [`${h},${w}`, "comparing"],
                    [`${Math.min(h - s, w)},${Math.max(h - s, w)}`, "active"],
                ]),
                `Try a ${s} by ${s} square in the corner of ${h} by ${w}.`,
                { h, w, side: s },
            );
            if (s === h) {
                yield frame(
                    3,
                    new Map([[`${h},${w}`, "comparing"]]),
                    `Place the ${s} by ${s} square at the bottom-left corner.`,
                    { h, w, side: s },
                );
            }
            const topH = Math.min(h - s, w);
            const topW = Math.max(h - s, w);
            yield frame(
                4,
                new Map([
                    [`${h},${w}`, "comparing"],
                    [`${topH},${topW}`, "active"],
                ]),
                `Tile the top ${h - s} by ${w} rectangle independently.`,
                { h, w, side: s, part: "top" },
            );
            const top = yield* solve(h - s, w);
            const rightH = Math.min(s, w - s);
            const rightW = Math.max(s, w - s);
            yield frame(
                5,
                new Map([
                    [`${h},${w}`, "comparing"],
                    [`${rightH},${rightW}`, "active"],
                ]),
                `Tile the right ${s} by ${w - s} rectangle independently.`,
                { h, w, side: s, part: "right" },
            );
            const right = yield* solve(s, w - s);
            const total = 1 + top + right;
            if (total < best) {
                best = total;
                bestS = s;
                yield frame(
                    6,
                    new Map([[`${h},${w}`, "highlight"]]),
                    `Side ${s} gives ${total} squares, the best for ${h} by ${w} so far.`,
                    { h, w, side: s, total },
                );
            }
        }
        memo[h]![w] = best;
        sideMemo[h]![w] = bestS;
        return best;
    };

    const answer = yield* solve(height, width);

    yield frame(
        7,
        new Map([[`${height},${width}`, "sorted"]]),
        `Done: the ${height} by ${width} rectangle needs ${answer} squares (best corner side ${sideMemo[height]?.[width] ?? 1}).`,
        { rows: height, cols: width, answer },
    );
}

/** The fewest-squares tiling module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tiling-rectangle-fewest-squares",
    name: "Tiling a Rectangle with the Fewest Squares",
    category: "dynamic-programming",
    complexity: { time: "O(h * w * min(h, w))", space: "O(h * w)" },
    defaultInput: { rows: 4, cols: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "set f(h, 0) <- 0, f(0, w) <- 0, and f(h, h) <- 1 for every square",
        "for each rectangle h by w with h <= w and increasing area:",
        "f(h, w) <- min over square side s <= h of 1 + f(h - s, w) + f(s, w - s)",
        "place the s by s square in the bottom-left corner",
        "tile the top rectangle (h - s) by w independently",
        "tile the right rectangle s by (w - s) independently",
        "keep the side s that minimizes the total square count",
        "done: f(rows, cols) is the minimum number of squares",
    ],
    education: {
        intuition:
            "Any tiling of a rectangle must cover its bottom-left corner with a square anchored at that corner. Once that square is fixed, the leftover region is an L-shape that splits into two smaller rectangles, and those two can be tiled independently. Trying every possible corner square and memoizing each rectangle therefore explores the whole space of tilings without repeating work.",
        invariants: [
            "f(h, w) is stored only after every smaller rectangle it depends on is final.",
            "The table is symmetric, so only pairs with h <= w are solved.",
            "Every candidate tiling counted for f(h, w) contains the anchored corner square exactly once.",
        ],
        correctness:
            "Take an optimal tiling of an h by w rectangle. The square covering the bottom-left unit cell touches both the left and bottom borders, so it is anchored at the corner with some side s. Removing it leaves exactly the top rectangle (h - s) by w and the right rectangle s by (w - s), and the remaining squares tile those two regions independently. Hence the optimum equals 1 plus the optima of the two parts for that s, and minimizing over s cannot miss it. Induction on area, with the square and empty base cases, proves the recurrence exact.",
        complexityRationale:
            "There are at most h times w memo states. Each state tries at most min(h, w) corner squares and does constant work per trial, so the total time is O(h * w * min(h, w)). The memo table uses O(h * w) space.",
        uses: [
            "Guillotine and non-guillotine cutting of sheet material",
            "VLSI floorplanning with square macro blocks",
            "Squaring the square and recreational tiling puzzles",
        ],
        references: [
            "Kenyon, Tiling a Rectangle with the Fewest Squares, Journal of Combinatorial Theory, Series A 76, 1996",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th edition, MIT Press, 2022",
            "LeetCode problem 1240, Tiling a Rectangle with the Fewest Squares",
        ],
        workedExample:
            "For a 2 by 3 rectangle, a 2 by 2 corner square leaves a 2 by 1 strip that needs two unit squares, giving 3. A unit corner square instead leaves a 1 by 3 rectangle plus a 1 by 2 rectangle, costing 6. The minimum is therefore 3.",
    },
};

export default module;
