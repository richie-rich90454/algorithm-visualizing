/**
 * cliffs-delta.ts - Cliff's Delta Dominance Effect Size
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cliff's delta measures how often one sample exceeds the other. For every
 * ordered pair across the two groups it adds one when the first value is
 * larger, subtracts one when it is smaller, and adds nothing for a tie. The
 * total divided by the number of pairs lands in the interval from minus one to
 * one: zero means no dominance, and the sign says which group tends to be
 * larger.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m) for the pairwise comparisons
 *   Space: O(n * m) for the comparison grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A matrix of cells holds one row per value of the first sample and one
 *     column per value of the second.
 *   - Each revealed cell shows the sign of the comparison; the running
 *     dominance count is accumulated in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CliffInput {
    a?: number[];
    b?: number[];
}

/** Build the comparison grid, revealing cells row by row. */
function makeCells(
    a: number[],
    b: number[],
    signs: number[][],
    currentRow: number,
    currentCol: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            const revealed = done || i < currentRow || (i === currentRow && j <= currentCol);
            const sign = signs[i]?.[j];
            let state: EntityState = "idle";
            if (revealed && sign !== undefined)
                state = sign > 0 ? "sorted" : sign < 0 ? "visited" : "highlight";
            if (!done && i === currentRow && j === currentCol) state = "comparing";
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label:
                    revealed && sign !== undefined ? (sign > 0 ? "+" : sign < 0 ? "-" : "0") : "?",
                value: sign ?? 0,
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

/** The Cliff's delta generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CliffInput | null) ?? {};
    const a = Array.isArray(task.a) ? task.a.slice(0, 40) : [3, 5, 7, 9];
    const b = Array.isArray(task.b) ? task.b.slice(0, 40) : [1, 4, 6, 8, 10];
    const n = a.length;
    const m = b.length;
    const signs: number[][] = a.map((x) => b.map((y) => (x > y ? 1 : x < y ? -1 : 0)));

    let step = 0;
    let dominance = 0;
    yield {
        stepNumber: step,
        entities: makeCells(a, b, signs, -1, -1, false),
        edges: [],
        description: `Read two samples of size ${n} (${a.join(", ")}) and ${m} (${b.join(", ")}).`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { n, m },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, signs, -1, -1, false),
        edges: [],
        description: "Set the dominance count to zero.",
        codeLineNumber: 1,
        layout: "matrix",
        meta: { n, m, dominance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, signs, -1, -1, false),
        edges: [],
        description: "Visit every value of the first sample.",
        codeLineNumber: 2,
        layout: "matrix",
        meta: { n, m, dominance },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(a, b, signs, i, -1, false),
            edges: [],
            description: `Row ${i}: compare x=${a[i] ?? 0} with every value of the second sample.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { n, m, dominance, i, x: a[i] ?? 0 },
        };
        step += 1;

        for (let j = 0; j < m; j += 1) {
            const sign = signs[i]?.[j] ?? 0;
            dominance += sign;
            yield {
                stepNumber: step,
                entities: makeCells(a, b, signs, i, j, false),
                edges: [],
                description: `Compare ${a[i] ?? 0} with ${b[j] ?? 0}: sign ${sign > 0 ? "+1" : sign < 0 ? "-1" : "0"}, dominance now ${dominance}.`,
                codeLineNumber: 4,
                layout: "matrix",
                meta: { n, m, dominance, i, j, sign },
            };
            step += 1;
        }
    }

    const pairs = Math.max(1, n * m);
    const delta = dominance / pairs;
    yield {
        stepNumber: step,
        entities: makeCells(a, b, signs, n, m, true),
        edges: [],
        description: `Divide the dominance count ${dominance} by the ${pairs} pairs to get delta ${delta.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "matrix",
        meta: { n, m, dominance, delta },
    };
    step += 1;

    const magnitude =
        Math.abs(delta) < 0.147
            ? "negligible"
            : Math.abs(delta) < 0.33
              ? "small"
              : Math.abs(delta) < 0.474
                ? "medium"
                : "large";
    yield {
        stepNumber: step,
        entities: makeCells(a, b, signs, n, m, true),
        edges: [],
        description: `Finished: Cliff's delta ${delta.toFixed(4)} is a ${magnitude} effect size.`,
        codeLineNumber: 6,
        layout: "matrix",
        meta: { n, m, dominance, delta, magnitude },
    };
}

/** The Cliff's delta module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If you draw one value from each group, how often is the first larger? Cliff's delta answers that question on a scale from minus one to one. It needs no assumption about the shape of either distribution, which makes it a natural effect size to report alongside a rank-based test.",
        invariants: [
            "Delta equals one exactly when every value of the first sample exceeds every value of the second, and minus one in the reverse case.",
            "Delta is unchanged if both samples are transformed by the same increasing function.",
            "Delta is related to the Mann-Whitney U statistic by delta = 2U/(n*m) - 1, where ties count one half.",
        ],
        correctness:
            "The dominance count is the difference between the number of winning and losing pairs. Dividing by the total number of pairs is the difference of two empirical probabilities, P(X > Y) minus P(X < Y). Since U counts wins plus half the ties, the count equals 2U minus the pairs, which gives the stated identity and proves the bounds.",
        complexityRationale:
            "Every value of the first sample is compared with every value of the second, so there are n times m comparisons. The grid used for the visualization stores one entry per comparison.",
        uses: [
            "Reporting effect size next to a Mann-Whitney test",
            "Comparing questionnaire scores between two groups",
            "Robust A/B comparisons when outliers are present",
        ],
        references: [
            "Cliff, Ordinal Methods for Behavioral Data Analysis, 1996",
            "Romano et al., Appropriate Statistics for Ordinal Level Data, 2006",
        ],
        workedExample:
            "For a = (3, 5, 7, 9) and b = (1, 4, 6, 8, 10), the first sample wins ten pairs and loses ten, so the dominance count is zero and delta is zero: neither group dominates. Adding a value 2 to the first sample would tip one pair from a loss to a win and move delta upward.",
    },
    id: "cliffs-delta",
    name: "Cliff's Delta",
    category: "statistics-probability",
    complexity: { time: "O(n * m)", space: "O(n * m)" },
    defaultInput: { a: [3, 5, 7, 9], b: [1, 4, 6, 8, 10] },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the two samples and their sizes n and m",
        "set the dominance count to zero",
        "for every value x in the first sample",
        "  compare it with every value y in the second sample",
        "    add the sign of x minus y to the dominance count",
        "divide the dominance count by n times m",
        "done: classify the magnitude and report Cliff's delta",
    ],
};

export default module;
