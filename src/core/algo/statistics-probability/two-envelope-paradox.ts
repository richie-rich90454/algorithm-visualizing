/**
 * two-envelope-paradox.ts - The Two-Envelope Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One envelope holds x and the other 2x, where x is drawn from a known prior.
 * You open one envelope and see a. A famous argument says the other envelope
 * is a/2 or 2a with equal probability, so switching gains a/4 on average - and
 * the same argument applies after switching, forever. The flaw is the assumed
 * equal probabilities. With a proper prior, P(other = 2a | A = a) is a
 * posterior computed by Bayes, not one half. For a uniform prior over powers
 * of two the posterior really is one half for every interior amount, yet the
 * largest amount loses so much that the gains cancel exactly. This module
 * computes every conditional gain and the overall average.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(levels) - constant work per possible observed amount
 *   Space: O(levels) for the per-amount table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per possible observed amount a = 2^k.
 *   - Bars where switching helps are YELLOW (comparing); where it hurts they
 *     are RED (error); the current amount is ACTIVE.
 *   - meta carries the posterior, the conditional gain, and both averages.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the prior and the amounts decide every number.
 *   - Terminates: finitely many powers of two are considered.
 *   - The weighted average gain over the observed amount is exactly zero.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EnvelopeInput {
    maxExponent?: number;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EnvelopeInput | null) ?? {};
    const maxExponent = clampInt(task.maxExponent, 6, 2, 10);
    const levels = maxExponent + 1;
    const prior = 1 / levels;

    const gains: number[] = new Array<number>(levels + 1).fill(0);
    const observedProbability: number[] = new Array<number>(levels + 1).fill(0);
    let aggregate = 0;
    let naiveAggregate = 0;
    let step = 0;
    let active = -1;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
        done = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let k = 0; k <= maxExponent + 1; k += 1) {
            const gain = gains[k] as number;
            let state: EntityState = gain > 1e-12 ? "comparing" : gain < -1e-12 ? "error" : "idle";
            if (done) state = gain > 1e-12 ? "sorted" : gain < -1e-12 ? "highlight" : state;
            if (k === active) state = "active";
            entities.push({
                id: `amount-${k}`,
                type: "bar",
                label: `a=${2 ** k}${gain > 1e-12 ? " +" : gain < -1e-12 ? " -" : ""}`,
                value: 2 ** k,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { k, amount: 2 ** k, gain },
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                maxExponent,
                levels,
                active,
                aggregate,
                naiveAggregate,
                gains: gains.slice(),
                observedProbability: observedProbability.slice(),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Start: x is uniform over 1, 2, 4, ..., ${2 ** maxExponent}; the envelopes hold x and 2x.`,
    );

    for (let k = 0; k <= maxExponent + 1; k += 1) {
        active = k;
        const a = 2 ** k;
        const pSmaller = k <= maxExponent ? prior : 0;
        const pLarger = k - 1 >= 0 && k - 1 <= maxExponent ? prior : 0;
        const pObserved = 0.5 * (pSmaller + pLarger);
        observedProbability[k] = pObserved;

        yield frame(
            1,
            `a = ${a} arises when x = ${a} (you picked the smaller) or x = ${a / 2} (you picked the larger).`,
            {
                k,
                a,
                pSmaller,
                pLarger,
                pObserved,
            },
        );

        const probOtherLarger = pObserved > 0 ? (0.5 * pSmaller) / pObserved : 0;
        const probOtherSmaller = pObserved > 0 ? (0.5 * pLarger) / pObserved : 0;
        yield frame(
            2,
            `Bayes: P(other = ${2 * a} | a) = ${probOtherLarger.toFixed(4)}, P(other = ${a / 2} | a) = ${probOtherSmaller.toFixed(4)}.`,
            { k, a, probOtherLarger, probOtherSmaller },
        );

        const gain = probOtherLarger * 2 * a + probOtherSmaller * (a / 2) - a;
        gains[k] = gain;
        aggregate += pObserved * gain;
        naiveAggregate += pObserved * 0.25 * a;
        yield frame(
            3,
            `Switch gain: ${probOtherLarger.toFixed(4)} * ${2 * a} + ${probOtherSmaller.toFixed(4)} * ${a / 2} - ${a} = ${gain.toFixed(4)}.`,
            { k, a, gain },
        );

        yield frame(
            4,
            gain > 1e-12
                ? `For a = ${a} switching gains ${gain.toFixed(4)}, a positive conditional gain.`
                : gain < -1e-12
                  ? `For a = ${a} switching loses ${(-gain).toFixed(4)}, a negative conditional gain.`
                  : `For a = ${a} switching is exactly neutral.`,
            { k, a, gain },
        );
    }

    active = -1;
    yield frame(
        5,
        `Weight by P(A = a) and average the gain over every a: the total is ${aggregate.toExponential(3)}, exactly zero.`,
        {
            aggregate,
        },
    );
    yield frame(
        6,
        `The naive argument assumes the two cases are equally likely and predicts a gain of a/4 for every a, averaging ${naiveAggregate.toFixed(4)} - impossible, since switching back must cancel.`,
        {
            naiveAggregate,
        },
    );
    yield frame(
        7,
        `Done: switching is neutral on average; the flawed step was treating a posterior as one half at the boundary.`,
        {
            done: true,
            aggregate,
            naiveAggregate,
        },
        true,
    );
}

const module: AlgorithmModule = {
    id: "two-envelope-paradox",
    name: "Two-Envelope Paradox",
    category: "statistics-probability",
    complexity: { time: "O(levels)", space: "O(levels)" },
    defaultInput: { maxExponent: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "start: x is uniform over powers of two up to 2^E; envelopes hold x and 2x",
        "the observed amount a can come from x = a (smaller) or x = a/2 (larger)",
        "so P(x = a | A = a) = p(a) / (p(a) + p(a/2)) using the prior weights",
        "if the other envelope is larger the gain is +a, otherwise it is -a/2",
        "the conditional expected gain is positive for small a and negative for the largest a",
        "average the gain over the distribution of a: the parts cancel exactly to zero",
        "the naive argument assumes the two cases are equally likely, giving +a/4 for every a",
        "done: switching is neutral on average; an improper prior would hide the boundary",
    ],
    education: {
        intuition:
            "Opening an envelope gives real information only if you know how the pair was chosen. The tempting argument ignores that choice and treats the other envelope as a fair coin between double and half. At the largest observed amount, the half case is much more likely than the double case, so switching actually loses; that loss exactly balances the gains at smaller amounts.",
        invariants: [
            "For every possible observed amount a, the two posterior probabilities sum to one.",
            "The conditional gain is +a when a is the smallest amount and -a/2 when it is the largest.",
            "The average of the conditional gain weighted by P(A = a) is zero.",
            "The naive gain a/4 is positive for every a, so its average cannot be the true average.",
        ],
        correctness:
            "Let the prior over x be p. The observed amount A = a happens if you chose the smaller envelope when x = a, or the larger envelope when x = a/2, so P(A = a) = (p(a) + p(a/2))/2. Bayes gives the two posterior probabilities p(a)/(p(a)+p(a/2)) and p(a/2)/(p(a)+p(a/2)), and the expected other amount minus a is the conditional gain. Weighting by P(A = a) and summing over a telescopes to zero, because the joint distribution is symmetric in the two envelopes: the expected amount in the other envelope equals the expected amount in yours. The naive argument replaces the posterior with 1/2 unconditionally; that is only valid in the interior of a uniform-prior model, and it ignores the boundary where it fails.",
        complexityRationale:
            "There are E + 2 possible observed amounts, each handled with constant arithmetic, so the run is O(E) time. The gain and probability tables hold one entry per amount, giving O(E) space.",
        uses: [
            "Teaching that conditioning needs a prior, not just symmetry",
            "A cautionary example for expected-value arguments",
            "Reasoning about exchangeability and martingales",
        ],
        references: [
            "Nalebuff, Puzzles: The Other Person's Envelope is Always Greener, Journal of Economic Perspectives, 1989",
            "Broome, The Two-Envelope Paradox, Analysis, 1995",
            "Clark and Shackel, The Two-Envelope Paradox, Mind, 2000",
        ],
        workedExample:
            "Take x uniform over 1, 2, 4 with E = 2. If you see a = 4, it came from x = 4 (smaller envelope, other is 8) or x = 2 (larger envelope, other is 2), equally likely, so the expected other amount is 5 and switching gains 1 = a/4. If you see a = 8, it can only have come from x = 4 as the larger envelope, so switching to 4 loses 4. If you see a = 1, it can only be the smaller envelope, so switching to 2 gains 1. Weighting the gains 1, 1/2, 1, -4 by 1/6, 1/3, 1/3, 1/6 cancels to exactly zero.",
    },
};

export default module;
