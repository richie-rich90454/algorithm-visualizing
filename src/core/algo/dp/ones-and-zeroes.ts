/**
 * ones-and-zeroes.ts - Ones and Zeroes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each string costs some zeros and some ones. Pick the largest subset whose
 * total zeros fit in m and total ones fit in n. This is 0/1 knapsack with two
 * capacity dimensions:
 *
 *   dp[z][o] = max(dp[z][o], dp[z - cz][o - co] + 1)
 *
 * where cz and co are the zeros and ones in the current string. Capacities are
 * scanned downward so each string is used at most once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(items * m * n)
 *   Space: O(m * n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are the zero budget, columns are the one budget.
 *   - The cell being updated is YELLOW (comparing); its two source cells are
 *     PINK (highlight); improved cells turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[z][o] never decreases as strings are added.
 *   - Descending scans stop a string from being counted twice.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { strs: ["10", "0001", "111001", "1", "0"], zeros: 5, ones: 3 };

/**
 * Build cells for the capacity table.
 *
 * @param table Row-major dp values.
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
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { zeros: row, ones: col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { strs?: string[]; zeros?: number; ones?: number } | null) ?? {};
    const strs = (Array.isArray(task.strs) ? task.strs : DEFAULT_INPUT.strs).slice(0, 50);
    const maxZeros =
        Number.isInteger(task.zeros) && (task.zeros ?? 0) >= 0
            ? Math.min(task.zeros as number, 30)
            : DEFAULT_INPUT.zeros;
    const maxOnes =
        Number.isInteger(task.ones) && (task.ones ?? 0) >= 0
            ? Math.min(task.ones as number, 30)
            : DEFAULT_INPUT.ones;

    const dp: number[][] = Array.from({ length: maxZeros + 1 }, () =>
        new Array<number>(maxOnes + 1).fill(0),
    );
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, new Map(), "Set up dp[z][o] = 0 for every zero and one budget.", {
        zeros: maxZeros,
        ones: maxOnes,
    });

    for (let index = 0; index < strs.length; index += 1) {
        const s = strs[index] ?? "";
        yield frame(1, new Map(), `Take string "${s}" (item ${index + 1}).`, { index, item: s });

        let cz = 0;
        let co = 0;
        for (const ch of s) {
            if (ch === "0") cz += 1;
            else if (ch === "1") co += 1;
        }
        yield frame(2, new Map(), `It costs ${cz} zeros and ${co} ones.`, { index, cz, co });

        for (let z = maxZeros; z >= cz; z -= 1) {
            yield frame(
                3,
                new Map<string, EntityState>([[`${z},0`, "active"]]),
                `Zero budget ${z}: update this row right to left.`,
                { index, z },
            );
            for (let o = maxOnes; o >= co; o -= 1) {
                yield frame(
                    4,
                    new Map<string, EntityState>([[`${z},${o}`, "active"]]),
                    `One budget ${o}: try placing the string here.`,
                    { index, z, o },
                );
                const source = dp[z - cz]?.[o - co] ?? 0;
                const candidate = source + 1;
                const current = dp[z]?.[o] ?? 0;
                const states = new Map<string, EntityState>([
                    [`${z},${o}`, "comparing"],
                    [`${z - cz},${o - co}`, "highlight"],
                ]);
                yield frame(
                    5,
                    states,
                    `Cell (${z}, ${o}): compare ${current} with dp[${z - cz}][${o - co}] + 1 = ${candidate}.`,
                    { index, z, o, candidate },
                );
                if (candidate > current) {
                    dp[z]![o] = candidate;
                    yield frame(
                        6,
                        new Map<string, EntityState>([[`${z},${o}`, "sorted"]]),
                        `Improved: dp[${z}][${o}] becomes ${candidate}.`,
                        { index, z, o, value: candidate },
                    );
                }
            }
        }
    }

    const answer = dp[maxZeros]?.[maxOnes] ?? 0;
    yield frame(
        7,
        new Map<string, EntityState>([[`${maxZeros},${maxOnes}`, "sorted"]]),
        `Largest valid subset has ${answer} strings.`,
        {
            answer,
        },
    );
}

const module: AlgorithmModule = {
    id: "ones-and-zeroes",
    name: "Ones and Zeroes",
    category: "dynamic-programming",
    complexity: { time: "O(items * m * n)", space: "O(m * n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0..m][0..n] <- 0",
        "for each string s",
        "count zeros cz and ones co in s",
        "for zero budget z from m down to cz",
        "for one budget o from n down to co",
        "candidate <- dp[z-cz][o-co] + 1",
        "if candidate > dp[z][o] then dp[z][o] <- candidate",
        "done: dp[m][n] is the largest valid subset size",
    ],
    education: {
        intuition:
            "A string can be taken or skipped, and taking it consumes zeros and ones from a shared budget. The table remembers, for every pair of remaining budgets, the best subset size seen so far. Scanning capacities downward keeps the update reading values from before the current string, which is what makes each string usable at most once.",
        invariants: [
            "After each string, dp[z][o] is the best subset size using only strings processed so far.",
            "dp[z][o] never exceeds the number of strings processed.",
            "Descending scans guarantee the source cell dp[z-cz][o-co] still belongs to the previous string round.",
        ],
        correctness:
            "The 0/1 knapsack recurrence considers exactly two choices for each string: skip it, leaving dp unchanged, or take it, adding one to the best solution for the reduced budgets. Because the source cell has not yet been updated in this round, taking the string cannot reuse it. By induction over strings, dp holds the optimum for every budget pair, so dp[m][n] is the answer.",
        complexityRationale:
            "Each string scans at most m * n capacity pairs with constant work, so time is O(items * m * n). The table itself uses O(m * n) space and only the final budgets are needed for the answer, though the full table is kept for the visualization.",
        uses: [
            "Packing items under two independent resource limits",
            "Selecting features with a budget on two cost dimensions",
            "Protocol or test-case selection where messages cost two resources",
        ],
        references: [
            "LeetCode problem 474, Ones and Zeroes",
            "Kellerer et al., Knapsack Problems, multidimensional knapsack",
        ],
        workedExample:
            "With strings 10, 0001, 111001, 1, 0 and budgets of five zeros and three ones, the best subset is 10, 0001, 1, 0: it uses five zeros and three ones and holds four strings.",
    },
};

export default module;
