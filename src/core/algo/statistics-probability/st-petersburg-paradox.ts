/**
 * st-petersburg-paradox.ts - St. Petersburg Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A casino flips a fair coin until the first head. If that happens on flip k,
 * the payout is 2^k. The probability of that outcome is 2^-k, so every outcome
 * contributes exactly 1 to the expected payout and the expectation is the sum
 * of infinitely many ones: it diverges. Yet the median payout is only 2, so a
 * player would rarely see the huge prizes that drive the mean. This module
 * computes the truncated expectation (exactly K when the payout is capped at
 * K flips) and simulates the game with a seeded generator to show the mean
 * climbing with the cap while the median stays at 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds + trials) - one pass over the cap and the sample
 *   Space: O(rounds) for the outcome counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per cap level k, whose height is the payout 2^k.
 *   - The level being examined is YELLOW (comparing); final bars are GREEN.
 *   - meta carries the probability, the contribution, the running expectation,
 *     and the sample mean and median.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic for a fixed seed.
 *   - The truncated expectation is exactly K, independent of the seed.
 *   - Terminates: the cap and the trial count are both finite.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface PetersburgInput {
    rounds?: number;
    trials?: number;
    seed?: number;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PetersburgInput | null) ?? {};
    const rounds = clampInt(task.rounds, 8, 1, 12);
    const trials = clampInt(task.trials, 4000, 1, 20000);
    const seed = clampInt(task.seed, 7, 0, 1_000_000);

    let step = 0;
    let active = -1;
    let expectation = 0;
    let sampleMean = 0;
    let sampleMedian = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
        done = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let k = 1; k <= rounds; k += 1) {
            let state: EntityState = done ? "sorted" : k === active ? "comparing" : "idle";
            if (done && k === rounds) state = "highlight";
            entities.push({
                id: `level-${k}`,
                type: "bar",
                label: `k=${k}:${2 ** k}`,
                value: 2 ** k,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { k, payout: 2 ** k, probability: 2 ** -k },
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
                rounds,
                trials,
                seed,
                active,
                expectation,
                truncatedExpectation: rounds,
                cappedExpectation: rounds + 1,
                sampleMean,
                sampleMedian,
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Flip a fair coin until the first head; cap the game at ${rounds} flips and play ${trials} seeded trials.`,
    );

    for (let k = 1; k <= rounds; k += 1) {
        active = k;
        const payout = 2 ** k;
        const probability = 2 ** -k;
        yield frame(1, `k = ${k}: payout ${payout} with probability ${probability.toFixed(6)}.`, {
            k,
            payout,
            probability,
        });
        expectation += probability * payout;
        yield frame(
            2,
            `Contribution ${probability.toFixed(6)} times ${payout} = ${(probability * payout).toFixed(6)}; running expectation ${expectation.toFixed(6)}.`,
            {
                k,
                payout,
                probability,
                contribution: probability * payout,
                expectation,
            },
        );
    }

    active = -1;
    yield frame(
        3,
        `The first ${rounds} terms already sum to ${rounds}; the series has no finite limit because every term adds 1.`,
        {
            truncatedExpectation: rounds,
        },
    );
    yield frame(
        4,
        `Capping the flips at ${rounds} turns the tail into one last payout of ${2 ** rounds}, so the expected payout is ${rounds + 1}.`,
        {
            cappedExpectation: rounds + 1,
        },
    );

    const random = mulberry32(seed);
    const counts = new Array<number>(rounds + 1).fill(0);
    for (let trial = 0; trial < trials; trial += 1) {
        let k = 1;
        while (k < rounds && random() < 0.5) k += 1;
        counts[k] = (counts[k] ?? 0) + 1;
    }
    let weighted = 0;
    for (let k = 1; k <= rounds; k += 1) weighted += (counts[k] ?? 0) * 2 ** k;
    sampleMean = weighted / trials;
    let cumulative = 0;
    sampleMedian = 2 ** rounds;
    for (let k = 1; k <= rounds; k += 1) {
        cumulative += counts[k] ?? 0;
        if (cumulative >= trials / 2) {
            sampleMedian = 2 ** k;
            break;
        }
    }
    yield frame(
        5,
        `Simulated ${trials} games from seed ${seed}: mean ${sampleMean.toFixed(3)}, median ${sampleMedian}.`,
        {
            counts,
            sampleMean,
            sampleMedian,
        },
    );

    yield frame(
        6,
        `Done: the capped mean is ${rounds + 1} in expectation, but the median payout is only 2 - the paradox.`,
        {
            done: true,
            sampleMean,
            sampleMedian,
        },
        true,
    );
}

const module: AlgorithmModule = {
    id: "st-petersburg-paradox",
    name: "St. Petersburg Paradox",
    category: "statistics-probability",
    complexity: { time: "O(rounds + trials)", space: "O(rounds)" },
    defaultInput: { rounds: 8, trials: 4000, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "start: flip a fair coin until the first head",
        "if the first head is on flip k, the payout is 2^k with probability 2^-k",
        "each outcome contributes probability times payout = 1 to the expectation",
        "so the first K terms already sum to K, and the series diverges",
        "capping the flips at K gives an expected payout of K + 1",
        "simulate many seeded games and record the mean and the median",
        "done: the mean climbs with the cap while the median stays at 2",
    ],
    education: {
        intuition:
            "Rare, enormous prizes can make an average infinite even though almost every round pays a small amount. The mean is dominated by outcomes that happen with probability 2^-k but pay 2^k, while half of all rounds pay just 2. Raising the cap adds one more unit to the theoretical mean and almost nothing to what a typical player sees.",
        invariants: [
            "Every outcome k contributes exactly 1 to the truncated expectation.",
            "The payout doubles when k increases by one while the probability halves.",
            "The median payout is 2 because the first flip is heads with probability one half.",
        ],
        correctness:
            "For a fair coin, P(k) = 2^-k, so the partial sum of the expectation over k from 1 to K is the sum of 2^-k * 2^k = 1, namely exactly K. The series diverges because the partial sums grow without bound. If instead the number of flips is capped at K, all runs that reach K flips pay 2^K, an event with probability 2^-(K-1), so the exact expected payout of the capped game is (K - 1) + 2 = K + 1. The median is the smallest payout whose cumulative probability reaches one half; since P(payout = 2) = 1/2, it is 2 for every cap. The simulation draws the same capped law with a seeded generator, so its mean estimates K + 1 and its median estimates 2.",
        complexityRationale:
            "The exact part loops over the K cap levels, and each simulated trial flips until a head or the cap, two flips in expectation, so the total expected time is O(K + trials). The outcome counters hold K + 1 integers, giving O(K) space. Both the partial sum (K) and the capped expectation (K + 1) grow linearly with the cap, which is why raising the cap does nothing for the typical payout.",
        uses: [
            "Teaching expected value and risk aversion in decision theory",
            "A classic argument for utility functions such as log utility",
            "Sizing insurance premiums and lotteries with heavy-tailed payouts",
        ],
        references: [
            "Bernoulli, Specimen theoriae novae de mensura sortis, 1738 (translated as Exposition of a New Theory on the Measurement of Risk)",
            "Feller, An Introduction to Probability Theory and Its Applications, Volume 1 (divergent expectation)",
            "Peters, The ergodicity problem in economics, Nature Physics, 2019",
        ],
        workedExample:
            "With a cap of four flips: heads pays 2 (half the time), tail-then-head pays 4 (a quarter), two tails then head pays 8 (an eighth), and three tails then anything pays 16 (an eighth). The partial sum is 1 + 1 + 1 + 1 = 4, the capped expectation is 1 + 1 + 1 + 2 = 5 = K + 1, and the median is 2 because half of all games end on the first flip.",
    },
};

export default module;
