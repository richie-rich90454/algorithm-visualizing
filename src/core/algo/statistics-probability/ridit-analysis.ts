/**
 * ridit-analysis.ts - Ridit Analysis for Ordered Categories
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ridit analysis compares groups on an ordered categorical scale relative to a
 * reference distribution. Each category receives a ridit, the midpoint of its
 * share of the reference distribution, so a ridit is the average percentile of
 * the reference observations in that category. A comparison group's mean ridit
 * estimates where that group sits on the reference scale: 0.5 matches the
 * reference, values above 0.5 sit higher, and values below 0.5 sit lower.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C + G * C) for C categories and G groups
 *   Space: O(C + G) for the ridits and group summaries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid lists category rows (reference count, ridit) and group rows.
 *   - The row being computed is yellow; finished rows are green.
 *   - meta carries the ridits, group means, standard errors, and z scores.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_REFERENCE = [10, 20, 40, 20, 10];
const DEFAULT_GROUPS = [
    [15, 25, 30, 20, 10],
    [5, 15, 45, 25, 10],
];

/** Standard normal CDF via the Abramowitz-Stegun polynomial. */
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const density = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const tail =
        density *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
}

/** Build the report table with one active row. */
function makeTable(
    labels: string[][],
    values: number[][],
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < labels.length; row += 1) {
        const cells = labels[row] ?? [];
        for (let col = 0; col < cells.length; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === activeRow) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: cells[col] ?? "",
                value: values[row]?.[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

/** The ridit analysis generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { reference?: number[]; groups?: number[][] } | null) ?? {};
    const reference =
        Array.isArray(task.reference) && task.reference.length >= 2
            ? task.reference.map((value) => Math.max(0, Number(value) || 0))
            : DEFAULT_REFERENCE;
    const source =
        Array.isArray(task.groups) && task.groups.length >= 1 ? task.groups : DEFAULT_GROUPS;
    const categories = reference.length;
    const groups = source.map((group) => {
        const row = Array.isArray(group) ? group : [];
        return Array.from({ length: categories }, (_, k) => Math.max(0, Number(row[k] ?? 0) || 0));
    });
    const g = groups.length;
    const refTotal = reference.reduce((sum, value) => sum + value, 0);
    const safeTotal = refTotal > 0 ? refTotal : 1;

    const cumulative: number[] = [];
    const ridits: number[] = [];
    let running = 0;
    for (let k = 0; k < categories; k += 1) {
        cumulative.push(running);
        ridits.push((running + 0.5 * (reference[k] ?? 0)) / safeTotal);
        running += reference[k] ?? 0;
    }

    const sizes = groups.map((group) => group.reduce((sum, value) => sum + value, 0));
    const weighted = groups.map((group) =>
        group.reduce((sum, count, k) => sum + count * (ridits[k] ?? 0), 0),
    );
    const means = weighted.map((sum, gi) => ((sizes[gi] ?? 0) > 0 ? sum / (sizes[gi] ?? 1) : 0.5));
    const variances = groups.map((group, gi) => {
        const n = sizes[gi] ?? 0;
        if (n <= 0) {
            return 1;
        }
        const mean = means[gi] ?? 0.5;
        const spread = group.reduce((sum, count, k) => {
            const p = count / n;
            return sum + p * ((ridits[k] ?? 0) - mean) ** 2;
        }, 0);
        return spread / n;
    });
    const standardErrors = variances.map((value) => Math.sqrt(Math.max(0, value)));
    const zScores = means.map((mean, gi) =>
        (standardErrors[gi] ?? 0) > 0 ? (mean - 0.5) / (standardErrors[gi] ?? 1) : 0,
    );
    const pValues = zScores.map((z) => Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));

    const rowCount = categories + g;
    const labels: string[][] = [
        ...Array.from({ length: categories }, (_, k) => [
            `C${k + 1}`,
            String(reference[k] ?? 0),
            ridits[k]?.toFixed(4) ?? "?",
            "",
            "",
            "",
        ]),
        ...groups.map((_group, gi) => [
            `G${gi + 1}`,
            String(sizes[gi] ?? 0),
            "",
            means[gi]?.toFixed(4) ?? "?",
            standardErrors[gi]?.toFixed(4) ?? "?",
            zScores[gi]?.toFixed(3) ?? "?",
        ]),
    ];
    const values = labels.map((row) =>
        row.map((cell) => (cell === "" || cell === "?" ? 0 : Number(cell))),
    );

    const meta = (phase: string, extra: Record<string, number | string | number[] | boolean> = {}) => ({
        phase,
        categories,
        groups: g,
        rowCount,
        reference: [...reference],
        refTotal,
        cumulative: [...cumulative],
        ridits: ridits.map((value) => Number(value.toFixed(6))),
        sizes: [...sizes],
        weighted: weighted.map((value) => Number(value.toFixed(6))),
        means: means.map((value) => Number(value.toFixed(6))),
        standardErrors: standardErrors.map((value) => Number(value.toFixed(6))),
        z: zScores.map((value) => Number(value.toFixed(6))),
        pValues: pValues.map((value) => Number(value.toFixed(8))),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Read ${categories} ordered categories, ${refTotal} reference observations, and ${g} groups.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("setup"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Cumulative reference counts are [${cumulative.join(", ")}].`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta("cumulative"),
    };
    step += 1;

    for (let k = 0; k < categories; k += 1) {
        yield {
            stepNumber: step,
            entities: makeTable(labels, values, k, false),
            edges: [],
            description: `Category ${k + 1}: ridit ${(ridits[k] ?? 0).toFixed(4)} is the midpoint of its reference share.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta("ridit", { activeCategory: k }),
        };
        step += 1;
    }

    for (let gi = 0; gi < g; gi += 1) {
        yield {
            stepNumber: step,
            entities: makeTable(labels, values, categories + gi, false),
            edges: [],
            description: `Group ${gi + 1}: weighted ridit sum ${(weighted[gi] ?? 0).toFixed(4)} over ${sizes[gi] ?? 0} observations.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("weighted", { activeGroup: gi }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeTable(labels, values, categories + gi, false),
            edges: [],
            description: `Group ${gi + 1}: mean ridit ${(means[gi] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta("mean", { activeGroup: gi }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeTable(labels, values, categories + gi, false),
            edges: [],
            description: `Group ${gi + 1}: standard error ${(standardErrors[gi] ?? 0).toFixed(4)}, z ${(zScores[gi] ?? 0).toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta("standard-error", { activeGroup: gi }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, true),
        edges: [],
        description: `Done: ${means.map((mean, gi) => `G${gi + 1} ${mean > 0.5 ? "above" : mean < 0.5 ? "below" : "at"} 0.5 (p = ${(pValues[gi] ?? 1).toFixed(3)})`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("done"),
    };
}

/** The ridit analysis module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine lining up every person in a reference group from lowest to highest on an ordered scale. A category's ridit is the average position, as a fraction, of the reference people inside that category. Each comparison group is then placed on the same ruler by averaging the ridits of its own members. A group average of one half means the group looks like the reference, while a larger value means it is shifted toward the high end.",
        invariants: [
            "Ridits increase with the category order and lie between zero and one.",
            "The reference group's own mean ridit is exactly 0.5 by construction.",
            "Each group mean is a weighted average of category ridits with weights summing to one.",
        ],
        correctness:
            "The ridit of a category is the mid-rank of its reference members, so it estimates the probability that a reference observation falls below a randomly chosen member of that category. Averaging over a comparison group therefore estimates the probability that a group member exceeds a reference member, which is a probabilistic index. For independent samples the group mean has variance approximately the ridit spread divided by the group size, giving the standard error and the normal z test against the reference value of one half.",
        complexityRationale:
            "Computing the cumulative reference counts and ridits is linear in the number of categories. Each group then scans the category ridits once, so G groups cost O(G C). Only the per-category and per-group summaries are retained.",
        uses: [
            "Comparing patient-reported severity across treatment groups",
            "Analyzing ordered survey responses against a baseline population",
            "Rank-based comparison when categories are ordered but distances are unknown",
        ],
        references: [
            "Bross, How to Use Ridit Analysis, Biometrics, 1958",
            "Agresti, Categorical Data Analysis, Section 6.3",
        ],
        workedExample:
            "With reference counts [10, 20, 40, 20, 10] over one hundred people, the first category has ridit (0 + 5)/100 = 0.05 and the third has (30 + 20)/100 = 0.50. A group whose counts concentrate in the high categories has a mean ridit above 0.5, and the sign of its z score says whether it sits above or below the reference.",
    },
    id: "ridit-analysis",
    name: "Ridit Analysis",
    category: "statistics-probability",
    complexity: { time: "O(C + G * C)", space: "O(C + G)" },
    defaultInput: { reference: DEFAULT_REFERENCE, groups: DEFAULT_GROUPS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the ordered categories, reference counts, and comparison groups",
        "for each category add the reference counts up to it",
        "ridit = (cumulative before + half the category count) / reference total",
        "for each group weight the category ridits by its own counts",
        "divide by the group size to get the mean ridit",
        "standard error = sqrt(sum p_k (r_k - mean)^2 / n)",
        "done: compare each mean ridit with 0.5",
    ],
};

export default module;
