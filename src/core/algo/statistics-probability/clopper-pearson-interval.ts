/**
 * clopper-pearson-interval.ts - Exact Clopper-Pearson Binomial Interval
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Clopper-Pearson interval is the exact confidence interval for a binomial
 * proportion. Instead of relying on a normal approximation it inverts the
 * binomial tail: the lower bound is the success probability at which the upper
 * tail P(X >= k) equals alpha/2, and the upper bound is the probability at
 * which the lower tail P(X <= k) equals alpha/2. Both bounds are found by
 * bisection, so the result is conservative: its coverage is at least the
 * requested confidence for every true proportion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n) for the tail sums, n trials
 *   Space: O(n) for the probability mass row
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per possible success count, showing its binomial mass at the
 *     current bisection probability; the observed count is highlighted.
 *   - meta records the current probability, bracket, tail, and final bounds.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CpInput {
    successes?: number;
    trials?: number;
    confidence?: number;
}

/** Binomial probability mass at k successes. */
function pmf(k: number, n: number, p: number, logChoose: (n: number, k: number) => number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    if (p <= 0) {
        return k === 0 ? 1 : 0;
    }
    if (p >= 1) {
        return k === n ? 1 : 0;
    }
    return Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p));
}

/** Bars of the binomial mass row with the observed count highlighted. */
function makeBars(
    n: number,
    p: number,
    observed: number,
    logChoose: (n: number, k: number) => number,
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    for (let k = 0; k <= n; k += 1) {
        const mass = pmf(k, n, p, logChoose);
        const state: EntityState = k === observed ? "sorted" : "idle";
        bars.push({
            id: `pmf-${k}`,
            type: "bar" as const,
            label: `${k}:${mass.toFixed(3)}`,
            value: mass,
            state,
            x: k,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: k, mass },
        });
    }
    return bars;
}

/** The Clopper-Pearson generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CpInput | null) ?? {};
    const trials = Math.max(1, Math.min(200, Math.floor(Number(task.trials ?? 20)) || 20));
    const successes = Math.min(trials, Math.max(0, Math.floor(Number(task.successes ?? 7)) || 0));
    const confidence =
        typeof task.confidence === "number" && Number.isFinite(task.confidence)
            ? Math.min(0.999, Math.max(0.5, task.confidence))
            : 0.95;
    const alpha = 1 - confidence;

    const logFactorial: number[] = [0];
    for (let i = 1; i <= trials; i += 1) {
        logFactorial[i] = (logFactorial[i - 1] ?? 0) + Math.log(i);
    }
    const logChoose = (n: number, k: number): number =>
        (logFactorial[n] ?? 0) - (logFactorial[k] ?? 0) - (logFactorial[n - k] ?? 0);

    const lowerTail = (k: number, n: number, p: number): number => {
        let sum = 0;
        for (let i = 0; i <= k; i += 1) {
            sum += pmf(i, n, p, logChoose);
        }
        return Math.min(1, sum);
    };
    const upperTail = (k: number, n: number, p: number): number => {
        let sum = 0;
        for (let i = k; i <= n; i += 1) {
            sum += pmf(i, n, p, logChoose);
        }
        return Math.min(1, sum);
    };

    let step = 0;
    let lower = 0;
    let upper = 1;

    const emit = (
        line: number,
        description: string,
        p: number,
        lo: number,
        hi: number,
        tail: number,
        phase: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(trials, p, successes, logChoose),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                trials,
                successes,
                confidence,
                alpha,
                p,
                lo,
                hi,
                tail,
                lower,
                upper,
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Exact interval for ${successes} successes out of ${trials} trials at ${(confidence * 100).toFixed(1)}% confidence.`,
        successes / trials,
        0,
        1,
        0,
        "init",
    );

    const maxShown = 8;
    if (successes === 0) {
        lower = 0;
        yield emit(
            1,
            "With zero successes the lower tail bound is clamped to 0.",
            0,
            0,
            0,
            1,
            "lower",
        );
        yield emit(
            2,
            "The lower bracket is a single point, so the lower bound is 0.",
            0,
            0,
            0,
            1,
            "lower",
        );
    } else {
        let lo = 0;
        let hi = successes / trials;
        let count = 0;
        while (hi - lo > 1e-12 && count < 100) {
            const mid = (lo + hi) / 2;
            const tail = upperTail(successes, trials, mid);
            if (count < maxShown) {
                yield emit(
                    1,
                    `Lower bound search: upper tail at p = ${mid.toFixed(6)} is ${tail.toFixed(6)}.`,
                    mid,
                    lo,
                    hi,
                    tail,
                    "lower",
                );
            }
            if (tail < alpha / 2) {
                lo = mid;
            } else {
                hi = mid;
            }
            if (count < maxShown) {
                yield emit(
                    2,
                    `Shrunk the lower bracket to [${lo.toFixed(6)}, ${hi.toFixed(6)}].`,
                    mid,
                    lo,
                    hi,
                    tail,
                    "lower",
                );
            }
            count += 1;
        }
        lower = (lo + hi) / 2;
    }

    if (successes === trials) {
        upper = 1;
        yield emit(
            3,
            "With all successes the upper tail bound is clamped to 1.",
            1,
            1,
            1,
            1,
            "upper",
        );
        yield emit(
            4,
            "The upper bracket is a single point, so the upper bound is 1.",
            1,
            1,
            1,
            1,
            "upper",
        );
    } else {
        let lo = successes / trials;
        let hi = 1;
        let count = 0;
        while (hi - lo > 1e-12 && count < 100) {
            const mid = (lo + hi) / 2;
            const tail = lowerTail(successes, trials, mid);
            if (count < maxShown) {
                yield emit(
                    3,
                    `Upper bound search: lower tail at p = ${mid.toFixed(6)} is ${tail.toFixed(6)}.`,
                    mid,
                    lo,
                    hi,
                    tail,
                    "upper",
                );
            }
            if (tail > alpha / 2) {
                lo = mid;
            } else {
                hi = mid;
            }
            if (count < maxShown) {
                yield emit(
                    4,
                    `Shrunk the upper bracket to [${lo.toFixed(6)}, ${hi.toFixed(6)}].`,
                    mid,
                    lo,
                    hi,
                    tail,
                    "upper",
                );
            }
            count += 1;
        }
        upper = (lo + hi) / 2;
    }

    yield emit(
        5,
        `Clamped interval: [${lower.toFixed(6)}, ${upper.toFixed(6)}] around ${(successes / trials).toFixed(6)}.`,
        successes / trials,
        lower,
        upper,
        0,
        "report",
        {
            finished: true,
        },
    );
    yield emit(
        6,
        `Done: the exact ${(confidence * 100).toFixed(1)}% interval is [${lower.toFixed(6)}, ${upper.toFixed(6)}].`,
        successes / trials,
        lower,
        upper,
        0,
        "done",
        {
            done: true,
        },
    );
}

/** The Clopper-Pearson module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A point estimate k/n says nothing about how uncertain it is. The Clopper-Pearson interval asks which true proportions could plausibly have produced this count: it slides the success probability until the observed count sits at the edge of the binomial distribution. Because it uses the exact binomial tails rather than a normal approximation it never undercovers, at the price of being a little wider than necessary.",
        invariants: [
            "The lower bound never exceeds the observed proportion and the upper bound never falls below it.",
            "The interval is contained in [0, 1] and shrinks toward the point estimate as n grows.",
            "The coverage probability is at least the nominal confidence for every true proportion.",
        ],
        correctness:
            "The event that the interval misses a true proportion p below it is exactly the event that the upper tail at p is below alpha/2, which has probability at most alpha/2 by the definition of the binomial tail. The same argument bounds the miss above, so by a union bound the total miss probability is at most alpha. Bisection finds the unique crossing because both tails are monotone in p.",
        complexityRationale:
            "Each bisection step sums at most n binomial terms, and about log2(1/epsilon) steps reach precision epsilon, so the running time is O(n log(1/epsilon)). The mass row and factorials need O(n) space.",
        uses: [
            "Reporting a proportion from a small clinical or A/B sample",
            "Exact intervals for rare events where the normal approximation fails",
            "Quality control when the number of trials is modest",
        ],
        references: [
            "Clopper and Pearson, The Use of Confidence or Fiducial Limits Illustrated in the Case of the Binomial, Biometrika, 1934",
            "Brown, Cai, and DasGupta, Interval Estimation for a Binomial Proportion, Statistical Science, 2001",
        ],
        workedExample:
            "For 7 successes in 20 trials the point estimate is 0.35. At 95% confidence the exact interval is about [0.154, 0.592], noticeably wider than the normal-approximation interval because 20 trials is a small sample.",
    },
    id: "clopper-pearson-interval",
    name: "Clopper-Pearson Interval",
    category: "statistics-probability",
    complexity: { time: "O(n log(1/epsilon))", space: "O(n)" },
    defaultInput: { successes: 7, trials: 20, confidence: 0.95 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize alpha = 1 - confidence and the interval bounds",
        "for the lower bound, bisect p in [0, k/n]: compute the upper tail P(X >= k; n, p)",
        "shrink the bracket to the half that still brackets alpha/2",
        "for the upper bound, bisect p in [k/n, 1]: compute the lower tail P(X <= k; n, p)",
        "shrink the bracket the same way until it is narrow",
        "clamp both bounds to [0, 1] and report the interval",
        "done: report the exact interval for k successes out of n trials",
    ],
};

export default module;
