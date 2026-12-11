/**
 * p-hacking.ts - P-Hacking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Runs many independent analyses on pure noise, keeps the one with the
 * smallest p-value, and reports it as a discovery. Each analysis flips n fair
 * coins from a seeded generator and computes the exact one-sided binomial
 * p-value for the observed number of heads. With m analyses the chance of at
 * least one p-value below alpha is 1 - (1 - alpha)^m, which is 64% for
 * alpha = 0.05 and m = 20. The honest correction is alpha / m.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * n) flips plus O(m * n) to sum the binomial tails
 *   Space: O(m) for the stored p-values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per analysis, whose height is its p-value.
 *   - The analysis being computed is YELLOW; the minimum is PINK (highlight).
 *   - Raw-significant bars are GREEN; after correction they turn RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Seeded Mulberry32 generator. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Exact one-sided binomial tail P(X >= heads) for X ~ Binomial(flips, 1/2). */
function binomialTail(heads: number, flips: number): number {
    const choose = (n: number, k: number): number => {
        let result = 1;
        for (let i = 0; i < k; i += 1) result = (result * (n - i)) / (i + 1);
        return result;
    };
    let numerator = 0;
    for (let k = heads; k <= flips; k += 1) numerator += choose(flips, k);
    return numerator / 2 ** flips;
}

function makeBars(
    pValues: number[],
    active: number,
    minIndex: number,
    alpha: number,
    corrected: number,
): VisualEntity[] {
    return pValues.map((p, index) => {
        let state: EntityState = "idle";
        if (index === active) state = "comparing";
        else if (index === minIndex) state = p <= corrected ? "sorted" : "error";
        else if (p <= alpha) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: p.toFixed(3),
            value: p,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { study: index, pValue: p, significant: p <= alpha },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            studies?: number;
            flips?: number;
            alpha?: number;
            seed?: number;
        } | null) ?? {};
    const studies = Math.max(1, Math.min(40, Math.trunc(task.studies ?? 20)));
    const flips = Math.max(1, Math.min(40, Math.trunc(task.flips ?? 20)));
    const alpha = Number.isFinite(task.alpha)
        ? Math.max(0.001, Math.min(0.5, Number(task.alpha)))
        : 0.05;
    const seed = Number.isFinite(task.seed) ? Math.trunc(Number(task.seed)) : 2024;
    const corrected = alpha / studies;

    const random = makeRandom(seed);
    const pValues: number[] = [];
    const headsList: number[] = [];
    let minIndex = -1;
    let minP = 1;

    let step = 0;
    const snap = (
        line: number,
        description: string,
        active: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(pValues, active, minIndex, alpha, corrected),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array" as const,
        meta: {
            studies,
            flips,
            alpha,
            seed,
            pValues: [...pValues],
            minP,
            minStudy: minIndex,
            corrected,
            ...meta,
        },
    });

    yield snap(
        0,
        `Set up ${studies} analyses of ${flips} coin flips each; alpha = ${alpha}, seed = ${seed}.`,
        -1,
    );
    step += 1;

    for (let s = 0; s < studies; s += 1) {
        if (s === 0) {
            yield snap(
                1,
                `Each analysis draws ${flips} fair-coin outcomes from the seeded generator.`,
                -1,
            );
            step += 1;
        }
        let heads = 0;
        for (let f = 0; f < flips; f += 1) if (random() < 0.5) heads += 1;
        headsList.push(heads);
        const p = binomialTail(heads, flips);
        pValues.push(p);
        if (p < minP) {
            minP = p;
            minIndex = s;
        }
        yield snap(2, `Analysis ${s}: ${heads} of ${flips} heads, p-value ${p.toFixed(4)}.`, s, {
            heads,
            headsList: [...headsList],
        });
        step += 1;
    }

    yield snap(
        3,
        `The smallest p-value is ${minP.toFixed(4)} from analysis ${minIndex}.`,
        minIndex,
    );
    step += 1;

    const rawSignificant = pValues.filter((p) => p <= alpha).length;
    yield snap(
        4,
        minP <= alpha
            ? `Publish analysis ${minIndex}: p = ${minP.toFixed(4)} is at most alpha, so it is "significant".`
            : `Even the best of ${studies} looks has p = ${minP.toFixed(4)} above alpha; no discovery today.`,
        minIndex,
        { rawSignificant },
    );
    step += 1;

    const correctedSignificant = pValues.filter((p) => p <= corrected).length;
    yield snap(
        5,
        `For ${studies} looks the honest threshold is alpha/m = ${corrected.toFixed(4)}; ${correctedSignificant} analyses survive it.`,
        minIndex,
        { rawSignificant, correctedSignificant },
    );
    step += 1;

    yield snap(
        6,
        `Done: with pure noise, ${rawSignificant} raw "significant" result(s) and ${correctedSignificant} after correction. The ${(100 * (1 - (1 - alpha) ** studies)).toFixed(0)}% chance of at least one raw hit is not evidence.`,
        -1,
        { done: true, rawSignificant, correctedSignificant },
    );
}

const module: AlgorithmModule = {
    id: "p-hacking",
    name: "P-Hacking",
    category: "statistics-probability",
    complexity: { time: "O(m * n)", space: "O(m)" },
    defaultInput: { studies: 20, flips: 20, alpha: 0.05, seed: 2024 },
    visualType: "array",
    run,
    pseudocode: [
        "choose m analyses, n flips each, level alpha, and a seeded generator",
        "for each analysis, draw n fair-coin outcomes from the generator",
        "count the heads and compute the exact one-sided binomial p-value",
        "remember the analysis with the smallest p-value",
        "declare it significant if that p-value is at most alpha",
        "the honest threshold for m looks is alpha/m (Bonferroni)",
        "done: the discovery is the luckiest of many looks, not evidence",
    ],
    education: {
        intuition:
            "If you try enough things, something will look significant by chance. P-hacking is the habit of trying many analyses and reporting only the winner, which converts noise into a headline. The p-value of the winner is not the p-value of a preplanned test, because the winner was selected after seeing the data.",
        invariants: [
            "Each analysis is independent of the others because the generator is advanced between them.",
            "Under the null hypothesis every p-value is uniform on [0, 1], so each is below alpha with probability alpha.",
            "The probability that at least one of m null p-values is below alpha is 1 - (1 - alpha)^m.",
        ],
        correctness:
            "The binomial tail is exact: it sums the probabilities of every outcome at least as extreme as the observed head count, using the binomial coefficients over 2^n. Selecting the minimum is a deterministic post-processing step. The selection is precisely what invalidates the nominal alpha: the reported p-value is the minimum of m uniforms, whose own distribution is skewed toward zero.",
        complexityRationale:
            "There are m analyses of n flips, so O(m * n) time for the flips and O(m * n) for the tails when summed with a running combination. The p-values and head counts are O(m) space. The correction costs nothing extra, which is the point: honesty is cheap.",
        uses: [
            "Explaining replication crises and publication bias",
            "Motivating pre-registration and multiple-testing corrections",
            "Teaching why the winner of many looks needs independent confirmation",
        ],
        references: [
            "Simmons, Nelson, and Simonsohn, False-Positive Psychology, 2011",
            "Benjamini and Hochberg, Controlling the False Discovery Rate, 1995",
            "Ioannidis, Why Most Published Research Findings Are False, 2005",
        ],
        workedExample:
            "With seed 2024, twenty analyses of twenty flips produce one p-value of about 0.021, below 0.05. The Bonferroni threshold is 0.0025, and no analysis beats it. The raw hit is exactly the kind of result that 64% of pure-noise experiments produce at least once.",
    },
};

export default module;
