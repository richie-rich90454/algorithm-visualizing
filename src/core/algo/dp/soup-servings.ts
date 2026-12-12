/**
 * soup-servings.ts - Soup Servings
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two soups A and B start with n ml each. Each turn serves one of
 * (100, 0), (75, 25), (50, 50), or (25, 75) ml of A and B with equal
 * probability. What is the chance A runs out before B? The DP is
 *
 *   f(a, b) = ( f(a-100, b) + f(a-75, b-25) + f(a-50, b-50) + f(a-25, b-75) ) / 4
 *
 * with f(a <= 0, b > 0) = 1, f(a > 0, b <= 0) = 0, and f(a <= 0, b <= 0) = 1/2.
 *
 * Why DP works: the answer depends only on the two remaining amounts, and
 * every serve moves to a state with less soup, so states can be filled in
 * reverse order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n/25)^2)
 *   Space: O((n/25)^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being computed is YELLOW (comparing).
 *   - The four successor states are BLUE (active).
 *   - Terminal states are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every state reads only states with smaller amounts.
 *   - Probabilities stay within [0, 1].
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a grid of probability cells.
 *
 * @param matrix The probability table (NaN marks a state not computed yet).
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(matrix: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            const known = Number.isFinite(value);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: known ? value.toFixed(3) : "\u00b7",
                value: known ? value : -1,
                state: states.get(`${row},${col}`) ?? (known ? "sorted" : "idle"),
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
 * The Soup Servings generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const raw = typeof task.n === "number" ? task.n : 50;
    const n = Math.max(0, Math.min(400, Math.floor(raw)));
    const size = Math.floor(n / 25) + 1;
    const last = size - 1;

    const amount = (index: number): number => Math.max(0, n - 25 * index);
    const table: number[][] = [];
    for (let i = 0; i < size; i += 1) {
        table.push(new Array<number>(size).fill(NaN));
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Set up f(a, b) for ${n} ml of each soup; the table is filled from empty servings backward.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, size },
    };
    step += 1;

    const read = (i: number, j: number): number => {
        const ii = Math.min(i, last);
        const jj = Math.min(j, last);
        const a = amount(ii);
        const b = amount(jj);
        if (a <= 0 && b <= 0) return 0.5;
        if (a <= 0) return 1;
        if (b <= 0) return 0;
        return table[ii]?.[jj] ?? 0;
    };

    const serves: Array<[number, number]> = [
        [4, 0],
        [3, 1],
        [2, 2],
        [1, 3],
    ];

    for (let i = last; i >= 0; i -= 1) {
        for (let j = last; j >= 0; j -= 1) {
            const a = amount(i);
            const b = amount(j);
            const row = table[i];
            if (!row) continue;

            if (a <= 0 && b <= 0) {
                row[j] = 0.5;
                yield {
                    stepNumber: step,
                    entities: makeCells(table, new Map([[`${i},${j}`, "sorted"]])),
                    edges: [],
                    description: `Both soups empty at (${a}, ${b}) - half credit: f = 0.5.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: { i, j },
                };
                step += 1;
                continue;
            }
            if (a <= 0 || b <= 0) {
                row[j] = a <= 0 ? 1 : 0;
                yield {
                    stepNumber: step,
                    entities: makeCells(table, new Map([[`${i},${j}`, "sorted"]])),
                    edges: [],
                    description:
                        a <= 0
                            ? `A is empty at (${a}, ${b}) while B remains - f = 1.`
                            : `B is empty at (${a}, ${b}) while A remains - f = 0.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { i, j },
                };
                step += 1;
                continue;
            }

            yield {
                stepNumber: step,
                entities: makeCells(table, new Map([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `Average the four serves from (${a}, ${b}).`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, j },
            };
            step += 1;

            let total = 0;
            for (const [di, dj] of serves) {
                const value = read(i + di, j + dj);
                total += value;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        table,
                        new Map<string, EntityState>([
                            [`${i},${j}`, "comparing"],
                            [`${Math.min(i + di, last)},${Math.min(j + dj, last)}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Serve moves to (${amount(i + di)}, ${amount(j + dj)}) with value ${value.toFixed(3)}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { i, j, value },
                };
                step += 1;
            }

            row[j] = total / 4;
            yield {
                stepNumber: step,
                entities: makeCells(table, new Map([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `f(${a}, ${b}) = ${total.toFixed(3)} / 4 = ${row[j].toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { i, j, value: row[j] },
            };
            step += 1;
        }
    }

    const answer = table[0]?.[0] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Answer: f(${n}, ${n}) = ${answer.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Only the amounts left in the two bowls matter. From a state (a, b) the process jumps to one of four smaller states with equal probability, so the chance of A finishing first is the average of the four successor chances. Empty bowls are terminal.",
        invariants: [
            "f(a, b) lies in [0, 1] for every state.",
            "f(a, b) depends only on states with smaller a or b.",
            "f(a <= 0, b > 0) = 1 and f(a > 0, b <= 0) = 0.",
        ],
        correctness:
            "Condition on the first serve. Each of the four serves has probability 1/4, and after it the remaining chance is exactly the value of the successor state. Summing gives the recurrence. Because every serve reduces the total soup, the states form a DAG, and filling it in reverse order computes every value exactly once by induction.",
        complexityRationale:
            "The amounts only take values n - 25k, so there are about (n/25)^2 states, and each state does constant work for its four serves. Storing the whole table costs the same quadratic space.",
        uses: [
            "Modeling competing depletion processes",
            "An example of probability DP with terminal rewards",
            "Estimating race outcomes between two resource pools",
        ],
        references: [
            "LeetCode 808, Soup Servings",
            "Bertsekas and Tsitsiklis, Introduction to Probability",
        ],
        workedExample:
            "With 50 ml each, f(25, 25) = (1 + 0.5 + 0.5 + 0) / 4 = 0.5, and f(50, 50) = (1 + 1 + 0.5 + 0) / 4 = 0.625.",
    },
    id: "soup-servings",
    name: "Soup Servings",
    category: "dynamic-programming",
    complexity: { time: "O((n/25)\u00b2)", space: "O((n/25)\u00b2)" },
    defaultInput: { n: 50 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up f(a, b) <- probability that A finishes first from servings a and b",
        "if a <= 0 and b <= 0: both empty, return 1/2",
        "if a <= 0: return 1; if b <= 0: return 0",
        "otherwise average the four equally likely serves",
        "f(a,b) <- (f(a-100,b) + f(a-75,b-25) + f(a-50,b-50) + f(a-25,b-75)) / 4",
        "memoize each state; answer <- f(n, n)",
    ],
};

export default module;
