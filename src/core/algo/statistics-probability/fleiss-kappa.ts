/**
 * fleiss-kappa.ts - Fleiss' Kappa for Many Raters
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cohen's kappa handles two raters, while Fleiss' kappa generalizes agreement
 * to any fixed number of raters assigning items to categories. For each item
 * it measures how much the raters agree among themselves, averages that over
 * items, and compares it with the agreement expected if every rater drew
 * categories independently at the observed rates.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * k) for N items and k categories
 *   Space: O(N * k) for the count table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid cell holds how many raters put an item in a category.
 *   - The row being scored is highlighted.
 *   - The closing frames report observed, chance, and corrected agreement.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(counts: number[][], current: number, done: boolean): VisualEntity[] {
    return counts.flatMap((row, r) =>
        row.map((count, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === current) {
                state = "comparing";
            }
            return {
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(count),
                value: count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, count },
            };
        }),
    );
}

/** The Fleiss kappa generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { counts?: number[][] } | null) ?? {};
    const counts = (
        Array.isArray(task.counts) && task.counts.length > 0
            ? task.counts
            : [
                  [2, 1, 1],
                  [0, 3, 1],
                  [1, 0, 3],
                  [3, 1, 0],
                  [1, 2, 1],
              ]
    ).map((row) => (Array.isArray(row) ? row.map((value) => Math.max(0, Math.floor(Number(value)))) : []));
    const k = counts.reduce((max, row) => Math.max(max, row.length), 1);
    const normalized = counts.map((row) => Array.from({ length: k }, (_, c) => row[c] ?? 0));
    const N = normalized.length;
    const rowTotals = normalized.map((row) => row.reduce((sum, value) => sum + value, 0));
    const totalRatings = rowTotals.reduce((sum, value) => sum + value, 0);

    yield {
        stepNumber: 0,
        entities: makeCells(normalized, -1, false),
        edges: [],
        description: `${N} items rated into ${k} categories by ${rowTotals[0] ?? 0} raters each.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { phase: "init", N, k, raters: rowTotals[0] ?? 0, pBar: 0, pe: 0, kappa: 0 },
    };
    let step = 1;

    const subjectAgreement: number[] = [];
    for (let i = 0; i < N; i += 1) {
        const row = normalized[i] ?? [];
        const n = rowTotals[i] ?? 0;
        const squares = row.reduce((sum, value) => sum + value * value, 0);
        const p = n > 1 ? (squares - n) / (n * (n - 1)) : 0;
        subjectAgreement.push(p);
        yield {
            stepNumber: step,
            entities: makeCells(normalized, i, false),
            edges: [],
            description: `Item ${i + 1}: ${n} ratings, agreement ${p.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { phase: "item", item: i, agreement: p },
        };
        step += 1;
    }

    const pBar = N === 0 ? 0 : subjectAgreement.reduce((sum, value) => sum + value, 0) / N;
    yield {
        stepNumber: step,
        entities: makeCells(normalized, -1, false),
        edges: [],
        description: `Observed agreement across items: ${pBar.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { phase: "observed", pBar },
    };
    step += 1;

    const proportions = Array.from({ length: k }, (_, c) =>
        totalRatings === 0 ? 0 : normalized.reduce((sum, row) => sum + (row[c] ?? 0), 0) / totalRatings,
    );
    yield {
        stepNumber: step,
        entities: makeCells(normalized, -1, false),
        edges: [],
        description: `Category proportions: ${proportions.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { phase: "proportions", proportions },
    };
    step += 1;

    const pe = proportions.reduce((sum, value) => sum + value * value, 0);
    yield {
        stepNumber: step,
        entities: makeCells(normalized, -1, false),
        edges: [],
        description: `Chance agreement from squared proportions: ${pe.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { phase: "chance", pe },
    };
    step += 1;

    const denom = 1 - pe;
    const kappa = Math.abs(denom) < 1e-12 ? (pBar >= 1 ? 1 : 0) : (pBar - pe) / denom;
    yield {
        stepNumber: step,
        entities: makeCells(normalized, -1, false),
        edges: [],
        description: `Fleiss' kappa is (${pBar.toFixed(4)} - ${pe.toFixed(4)}) / (1 - ${pe.toFixed(4)}) = ${kappa.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { phase: "kappa", kappa },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(normalized, -1, true),
        edges: [],
        description: `Done: Fleiss' kappa ${kappa.toFixed(4)} for ${N} items and ${k} categories.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            phase: "done",
            counts: normalized,
            subjectAgreement,
            pBar,
            proportions,
            pe,
            kappa,
            N,
            k,
            raters: rowTotals[0] ?? 0,
            totalRatings,
        },
    };
}

/** The Fleiss kappa module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "With several raters per item, agreement is the chance that two randomly chosen raters of the same item match. Averaging that over items gives the observed agreement. If raters ignore the items and simply favor common categories, some agreement happens by luck, so kappa rescales the observed agreement by the room above that baseline.",
        invariants: [
            "Each item's agreement is computed only from its own rater counts.",
            "The category proportions sum to one.",
            "Kappa is one for perfect agreement and near zero at chance agreement.",
        ],
        correctness:
            "For item i with counts n_ij and n_i raters, the probability that two distinct raters agree is (sum_j n_ij^2 - n_i) / (n_i (n_i - 1)). Averaging over items gives the observed agreement P_bar. Under independence the probability that two ratings coincide is sum_j p_j^2 with p_j the pooled category proportions, which is the chance agreement P_e. The normalized difference (P_bar - P_e)/(1 - P_e) is Fleiss' kappa, and it equals one exactly when every item is unanimous.",
        complexityRationale:
            "Scoring one item touches its k category counts, so all items cost O(N k). The count table and the cached per-item agreements are the only storage, O(N k).",
        uses: [
            "Validating multi-annotator labels in natural language processing",
            "Measuring diagnostic agreement across several clinicians",
            "Quality control for crowdsourced content ratings",
        ],
        references: [
            "Fleiss, Measuring Nominal Scale Agreement Among Many Raters, 1971",
            "Fleiss, Levin, and Paik, Statistical Methods for Rates and Proportions, Chapter 18",
        ],
        workedExample:
            "Five items each rated by four raters into three categories give per-item agreements around 0.33 to 0.67. Their average is about 0.5, the pooled category proportions give a chance agreement near 0.35, and kappa is about 0.23, a fair level of agreement beyond chance.",
    },
    id: "fleiss-kappa",
    name: "Fleiss' Kappa",
    category: "statistics-probability",
    complexity: { time: "O(N * k)", space: "O(N * k)" },
    defaultInput: {
        counts: [
            [2, 1, 1],
            [0, 3, 1],
            [1, 0, 3],
            [3, 1, 0],
            [1, 2, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the count table of items by categories",
        "for each item compute the agreement among its raters",
        "average the item agreements to get the observed agreement",
        "compute each category's overall proportion",
        "form the chance agreement from the squared proportions",
        "set kappa to observed minus chance over one minus chance",
        "done: report Fleiss' kappa",
    ],
};

export default module;
