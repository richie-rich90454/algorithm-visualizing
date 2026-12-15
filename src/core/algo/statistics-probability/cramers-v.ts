/**
 * cramers-v.ts - Cramer's V Association Coefficient
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cramer's V summarizes the strength of association in an r by c contingency
 * table. It starts from the Pearson chi-square statistic, which compares every
 * observed count with the count expected under independence, and rescales it
 * by the sample size and by the smaller table dimension. The result lies
 * between zero (no association) and one (complete association), so tables of
 * different sizes can be compared on the same scale.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * c) to scan the table once
 *   Space: O(r * c) for the expected counts and contributions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the contingency table, one cell per observed count.
 *   - The cell under evaluation is yellow; finished cells are green.
 *   - meta carries the margins, expected counts, chi-square, and V.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_TABLE = [
    [20, 30, 10],
    [10, 20, 30],
];

/** Build the table cells with one active coordinate. */
function makeCells(
    labels: string[][],
    values: number[][],
    active: [number, number] | null,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < labels.length; i += 1) {
        const row = labels[i] ?? [];
        for (let j = 0; j < row.length; j += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (active && active[0] === i && active[1] === j) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: row[j] ?? "",
                value: values[i]?.[j] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        }
    }
    return entities;
}

/** The Cramer's V generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { table?: number[][] } | null) ?? {};
    const source = Array.isArray(task.table) && task.table.length >= 2 ? task.table : DEFAULT_TABLE;
    const rows = source.length;
    const cols = Math.max(1, ...source.map((row) => (Array.isArray(row) ? row.length : 0)));
    const table: number[][] = [];
    for (let i = 0; i < rows; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < cols; j += 1) {
            const raw = Array.isArray(source[i]) ? Number(source[i]?.[j] ?? 0) : 0;
            row.push(Number.isFinite(raw) && raw > 0 ? raw : 0);
        }
        table.push(row);
    }

    const rowSums = table.map((row) => row.reduce((sum, value) => sum + value, 0));
    const colSums = Array.from({ length: cols }, (_, j) =>
        table.reduce((sum, row) => sum + (row[j] ?? 0), 0),
    );
    const total = rowSums.reduce((sum, value) => sum + value, 0);
    const safeTotal = total > 0 ? total : 1;

    const expected = table.map((_row, i) =>
        Array.from({ length: cols }, (_, j) => ((rowSums[i] ?? 0) * (colSums[j] ?? 0)) / safeTotal),
    );
    const contributions = table.map((row, i) =>
        row.map((value, j) => {
            const e = expected[i]?.[j] ?? 0;
            return e > 0 ? ((value - e) ** 2) / e : 0;
        }),
    );
    const chiSquare = contributions.reduce(
        (sum, row) => sum + row.reduce((inner, value) => inner + value, 0),
        0,
    );
    const dimension = Math.max(1, Math.min(rows - 1, cols - 1));
    const v = Math.sqrt(chiSquare / (safeTotal * dimension));

    const observedLabels = table.map((row) => row.map((value) => String(value)));
    const expectedLabels = expected.map((row) => row.map((value) => value.toFixed(2)));
    const meta = (extra: Record<string, number | string | number[][] | boolean>) => ({
        rows,
        cols,
        total,
        chiSquare: Number(chiSquare.toFixed(6)),
        dimension,
        v: Number(v.toFixed(6)),
        rowSums: [...rowSums],
        colSums: [...colSums],
        expected: expected.map((row) => row.map((value) => Number(value.toFixed(6)))),
        contributions: contributions.map((row) => row.map((value) => Number(value.toFixed(6)))),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(observedLabels, table, null, false),
        edges: [],
        description: `Read a ${rows} by ${cols} contingency table with ${total} observations.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "table" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(observedLabels, table, null, false),
        edges: [],
        description: `Row totals [${rowSums.join(", ")}] and column totals [${colSums.join(", ")}].`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ phase: "margins" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(expectedLabels, expected, null, false),
        edges: [],
        description: "Expected count in each cell is its row total times its column total over the grand total.",
        codeLineNumber: 2,
        layout: "grid",
        meta: meta({ phase: "expected" }),
    };
    step += 1;

    let running = 0;
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            const observed = table[i]?.[j] ?? 0;
            const exp = expected[i]?.[j] ?? 0;
            const add = contributions[i]?.[j] ?? 0;
            running += add;
            yield {
                stepNumber: step,
                entities: makeCells(observedLabels, table, [i, j], false),
                edges: [],
                description: `Cell (${i + 1}, ${j + 1}): observed ${observed}, expected ${exp.toFixed(2)}, adds ${add.toFixed(4)} to chi-square.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta({ phase: "cell", activeRow: i, activeCol: j, runningChiSquare: Number(running.toFixed(6)) }),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(observedLabels, table, null, false),
        edges: [],
        description: `Total chi-square is ${chiSquare.toFixed(4)} and the scaling dimension is ${dimension}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta({ phase: "chi-square" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(observedLabels, table, null, false),
        edges: [],
        description: `Divide chi-square by ${safeTotal} times ${dimension} and take the square root: V = ${v.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta({ phase: "v" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(observedLabels, table, null, true),
        edges: [],
        description: `Done: Cramer's V is ${v.toFixed(4)}, where 0 means independence and 1 means complete association.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ phase: "done" }),
    };
}

/** The Cramer's V module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A contingency table counts how often two categorical variables fall into each combination of categories. If the variables were unrelated, each cell would hold roughly the product of its row and column shares. Cramer's V adds up how far the actual counts drift from those independent counts, then divides by the largest amount that drift could possibly reach given the table shape. The result is a single number on a fixed scale, so a two-by-two table and a five-by-three table can be compared fairly.",
        invariants: [
            "Each expected count equals its row total times its column total divided by the grand total.",
            "The chi-square total is a sum of nonnegative cell contributions.",
            "Cramer's V lies between zero and one whenever the table has at least one degree of freedom.",
        ],
        correctness:
            "Under independence the expected count in cell (i, j) is exactly the product of the marginal probabilities times the sample size. The Pearson statistic sums the squared standardized residuals, and its large-sample distribution is chi-square with (r-1)(c-1) degrees of freedom. The maximum value of that statistic for a fixed sample size is n times the smaller of (r-1) and (c-1), which is why dividing by both n and that dimension and taking the square root bounds V by one. Therefore V is a normalized measure of departure from independence.",
        complexityRationale:
            "The table is scanned a constant number of times to form margins, expected counts, and contributions, so the work is proportional to the number of cells. Storing the expected and contribution tables doubles the memory but keeps the same O(r times c) bound.",
        uses: [
            "Measuring association between survey responses and demographic groups",
            "Comparing effect sizes across contingency tables of different shapes",
            "Screening categorical features before a chi-square test of independence",
        ],
        references: [
            "Cramer, Mathematical Methods of Statistics, 1946",
            "Agresti, Categorical Data Analysis, Chapter 2",
        ],
        workedExample:
            "For the two-by-three table [[20, 30, 10], [10, 20, 30]] the grand total is 120 and the row totals are 60 and 60. The first cell expects 30 times 30 over 120, which is 15, so its contribution is (20-15)^2/15 = 1.667. Adding all six contributions gives chi-square = 13.333, and V = sqrt(13.333/120) = 0.333 because the smaller dimension minus one is one.",
    },
    id: "cramers-v",
    name: "Cramer's V",
    category: "statistics-probability",
    complexity: { time: "O(r * c)", space: "O(r * c)" },
    defaultInput: { table: DEFAULT_TABLE },
    visualType: "grid",
    run,
    pseudocode: [
        "read the r by c table of observed counts",
        "sum each row and each column",
        "expected count = row total * column total / grand total",
        "add (observed - expected)^2 / expected to chi-square",
        "use the smaller of (r-1) and (c-1) as the scaling dimension",
        "Cramer's V = sqrt(chi-square / (n * dimension))",
        "done: V near 0 means independence, V near 1 strong association",
    ],
};

export default module;
