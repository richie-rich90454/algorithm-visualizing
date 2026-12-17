/**
 * multiple-imputation.ts - Multiple Imputation with Rubin's Rules
 *
 * Missing entries are filled several times over by drawing from a probabilistic
 * model of the observed data, producing several plausible complete datasets.
 * The estimate of interest is computed on each one and the results are then
 * pooled: the average is the point estimate, and the total variance adds the
 * average within-imputation variance to an inflation term for the spread
 * between the imputations. That between term is exactly the extra uncertainty
 * the missingness contributes, which a single fill-in would hide.
 *
 * Time:  O(M * n) for M imputations of n rows
 * Space: O(M * n) for the completed datasets
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MiInput {
    values?: Array<number | null>;
    imputations?: number;
    seed?: number;
}

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function mean(values: number[]): number {
    return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Unbiased sample variance with the n-1 denominator. */
function variance(values: number[]): number {
    if (values.length < 2) return 0;
    const m = mean(values);
    return values.reduce((sum, value) => sum + (value - m) * (value - m), 0) / (values.length - 1);
}

function makeGrid(
    columns: Array<Array<number | null>>,
    imputed: boolean[][],
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < (columns[0]?.length ?? 0); row += 1) {
        for (let col = 0; col < columns.length; col += 1) {
            const value = columns[col]?.[row] ?? null;
            const isImputed = imputed[col]?.[row] ?? false;
            let state: EntityState = "idle";
            if (value === null) state = "error";
            else if (done) state = "sorted";
            else if (isImputed) state = "highlight";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === null ? "?" : value.toFixed(2),
                value: value ?? "missing",
                state,
                x: col * 12,
                y: row * 12,
                width: 10,
                height: 10,
                metadata: { row, col, imputed: isImputed },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MiInput | null) ?? {};
    const raw = Array.isArray(task.values) ? task.values : [];
    const values: Array<number | null> =
        raw.length >= 3
            ? raw.map((value) =>
                  typeof value === "number" && Number.isFinite(value) ? value : null,
              )
            : [12, 15, null, 18, 21, null, 24, 27, 30, 33];
    const imputations = Math.min(20, Math.max(2, Math.floor(Number(task.imputations ?? 5)) || 5));
    const seed = Math.floor(Number(task.seed ?? 42)) || 42;
    const rng = makeRng(seed);
    const n = values.length;
    const observed = values.filter((value): value is number => value !== null);
    const missingCount = n - observed.length;
    const mu = mean(observed);
    const sd = Math.sqrt(variance(observed));

    const normal = (): number => {
        const u1 = Math.max(1e-12, rng());
        const u2 = rng();
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    };

    const completed: number[][] = [];
    const q: number[] = [];
    const u: number[] = [];
    for (let m = 0; m < imputations; m += 1) {
        const filled = values.map((value) => (value === null ? mu + sd * normal() : value));
        completed.push(filled);
        q.push(mean(filled));
        u.push(variance(filled) / n);
    }

    const qbar = mean(q);
    const ubar = mean(u);
    const between = variance(q);
    const total = ubar + (1 + 1 / imputations) * between;
    const se = Math.sqrt(total);
    const df =
        between === 0
            ? Number.POSITIVE_INFINITY
            : (imputations - 1) * (1 + ubar / ((1 + 1 / imputations) * between)) ** 2;
    const z = 1.959964;
    const ciLow = qbar - z * se;
    const ciHigh = qbar + z * se;

    const base = {
        n,
        observedCount: observed.length,
        missingCount,
        mu,
        sd,
        imputations,
        seed,
        q: q.slice(),
        u: u.slice(),
    };

    const columnsFor = (count: number): Array<Array<number | null>> => {
        const cols: Array<Array<number | null>> = [values.slice()];
        for (let m = 0; m < count; m += 1) cols.push((completed[m] ?? []).slice());
        return cols;
    };
    const imputedFor = (count: number): boolean[][] => {
        const flags: boolean[][] = [values.map((value) => value === null)];
        for (let m = 0; m < count; m += 1) flags.push(values.map((value) => value === null));
        return flags;
    };

    yield {
        stepNumber: 0,
        entities: makeGrid(columnsFor(0), imputedFor(0), false),
        edges: [],
        description: `Load ${n} rows with ${missingCount} missing value(s); estimate the mean ${mu.toFixed(3)} and spread ${sd.toFixed(3)} from the rest.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            ...base,
            phase: "load",
            qbar: 0,
            ubar: 0,
            between: 0,
            total: 0,
            se: 0,
            df: 0,
            ciLow: 0,
            ciHigh: 0,
        },
    };

    let step = 1;
    yield {
        stepNumber: step++,
        entities: makeGrid(columnsFor(0), imputedFor(0), false),
        edges: [],
        description: `Observed entries estimate mean ${mu.toFixed(4)} and spread ${sd.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            ...base,
            phase: "estimate",
            qbar: 0,
            ubar: 0,
            between: 0,
            total: 0,
            se: 0,
            df: 0,
            ciLow: 0,
            ciHigh: 0,
        },
    };
    yield {
        stepNumber: step++,
        entities: makeGrid(columnsFor(0), imputedFor(0), false),
        edges: [],
        description: `Repeat the draw-and-analyze step for each of the ${imputations} imputations.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: {
            ...base,
            phase: "impute",
            qbar: 0,
            ubar: 0,
            between: 0,
            total: 0,
            se: 0,
            df: 0,
            ciLow: 0,
            ciHigh: 0,
        },
    };
    for (let m = 0; m < imputations; m += 1) {
        yield {
            stepNumber: step++,
            entities: makeGrid(columnsFor(m + 1), imputedFor(m + 1), false),
            edges: [],
            description: `Imputation ${m + 1}/${imputations}: draw a value for each missing entry and complete the dataset.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                ...base,
                phase: "impute",
                completedThrough: m + 1,
                qbar: 0,
                ubar: 0,
                between: 0,
                total: 0,
                se: 0,
                df: 0,
                ciLow: 0,
                ciHigh: 0,
            },
        };
        yield {
            stepNumber: step++,
            entities: makeGrid(columnsFor(m + 1), imputedFor(m + 1), false),
            edges: [],
            description: `Imputation ${m + 1}: estimate q_m ${(q[m] ?? 0).toFixed(4)} with within variance u_m ${(u[m] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                ...base,
                phase: "impute",
                completedThrough: m + 1,
                qbar: mean(q.slice(0, m + 1)),
                ubar: mean(u.slice(0, m + 1)),
                between: 0,
                total: 0,
                se: 0,
                df: 0,
                ciLow: 0,
                ciHigh: 0,
            },
        };
    }

    const poolMeta = {
        ...base,
        phase: "pool",
        completedThrough: imputations,
        completed: completed.map((row) => row.slice()),
        qbar,
        ubar,
        between,
        total,
        se,
        df,
        ciLow,
        ciHigh,
    };
    yield {
        stepNumber: step++,
        entities: makeGrid(columnsFor(imputations), imputedFor(imputations), true),
        edges: [],
        description: `Pool the estimates: q_bar = ${qbar.toFixed(4)} and u_bar = ${ubar.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: poolMeta,
    };
    yield {
        stepNumber: step++,
        entities: makeGrid(columnsFor(imputations), imputedFor(imputations), true),
        edges: [],
        description: `Between-imputation variance b = ${between.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: poolMeta,
    };
    yield {
        stepNumber: step++,
        entities: makeGrid(columnsFor(imputations), imputedFor(imputations), true),
        edges: [],
        description: `Total variance T = ${total.toFixed(4)}; 95% interval [${ciLow.toFixed(3)}, ${ciHigh.toFixed(3)}].`,
        codeLineNumber: 7,
        layout: "grid",
        meta: poolMeta,
    };
    yield {
        stepNumber: step,
        entities: makeGrid(columnsFor(imputations), imputedFor(imputations), true),
        edges: [],
        description: `Done: pooled estimate ${qbar.toFixed(4)} with total variance ${total.toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...poolMeta, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A single fill-in of missing data pretends the filled values are known, so it understates uncertainty. Multiple imputation admits there are many plausible fills: draw several complete datasets from the observed-data model, analyze each one normally, and let the disagreement between their answers add to the final error bar. Averaging the answers gives the estimate, and the spread across answers measures what the missingness cost you.",
        invariants: [
            "Observed entries are never altered; only missing positions differ between imputations.",
            "The pooled point estimate is the average of the per-imputation estimates.",
            "The total variance is the average within variance plus (1 + 1/M) times the between variance.",
            "The total variance is never smaller than the average within variance, and equals it when all imputations agree.",
        ],
        correctness:
            "Rubin's rules combine unbiased per-imputation estimates and variances into a pooled estimate whose variance accounts for both sampling noise and imputation uncertainty. The factor (1 + 1/M) corrects for using a finite number of imputations instead of the true posterior. The degrees of freedom come from a Satterthwaite-style matching of the combined variance to a t reference. The test recomputes every completed mean and within variance from the exposed imputation matrix and verifies the pooled formulas.",
        complexityRationale:
            "Each of M imputations walks n rows once to fill and once to summarize, so the work is O(M n). Keeping all M completed datasets and their summaries needs O(M n) space.",
        uses: [
            "Handling item non-response in surveys and clinical registries",
            "Sensitivity analysis of missing-at-random assumptions",
            "Privacy-aware synthesis where each imputation is a plausible release",
        ],
        references: [
            "Rubin, Multiple Imputation for Nonresponse in Surveys, Wiley, 1987",
            "Schafer, Analysis of Incomplete Multivariate Data, Chapman and Hall, 1997",
            "van Buuren, Flexible Imputation of Missing Data, CRC Press, 2018",
        ],
        workedExample:
            "Ten rows with two gaps and observed values averaging 23 produce five completed datasets whose means differ slightly because each fills the gaps with a different draw. If the five means are 23.1, 23.4, 22.9, 23.3 and 23.2, the pooled estimate is 23.18. Their disagreement adds to the average within variance, widening the final interval compared with any single completed dataset.",
    },
    id: "multiple-imputation",
    name: "Multiple Imputation (Rubin's Rules)",
    category: "statistics-probability",
    complexity: { time: "O(M * n)", space: "O(M * n)" },
    defaultInput: {
        values: [12, 15, null, 18, 21, null, 24, 27, 30, 33],
        imputations: 5,
        seed: 42,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the data with missing entries and choose the number of imputations M",
        "estimate the mean and spread of the observed entries",
        "for each imputation m",
        "draw a value from the fitted model for every missing entry and complete the dataset",
        "compute the estimate q_m and its within variance u_m on the completed data",
        "pool: q_bar is the mean of q_m and u_bar is the mean of u_m",
        "between variance b is the variance of the q_m",
        "total variance T = u_bar + (1 + 1/M) b and the interval is q_bar plus or minus z sqrt(T)",
        "done: report the pooled estimate and interval",
    ],
};

export default module;
