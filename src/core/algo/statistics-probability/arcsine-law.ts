/**
 * arcsine-law.ts - The Arcsine Law for Random Walk Occupation Time
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Flip a fair coin n times and walk left or right. Record the fraction of
 * steps at which the walker stands to the right of the origin. Intuition says
 * the fraction should cluster near one half, but it actually follows the
 * U-shaped arcsine law: staying almost all the time on one side is common.
 * This module enumerates every path exactly, tallies the fractions, and
 * compares the tally with the arcsine density.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^n) to enumerate and score every path
 *   Space: O(n) for the tallies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show partial sums for sample paths, with positive steps marked.
 *   - Bars show running tallies, then the arcsine density.
 *   - Meta carries the exact counts and frequencies for every fraction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], active: number, prefix: string): VisualEntity[] {
    return values.map((value, index) => ({
        id: `${prefix}-${index}`,
        type: "bar" as const,
        label: `${prefix}${index}=${value.toFixed(4)}`,
        value,
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The arcsine law generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: number } | null) ?? {};
    const n = Math.max(
        1,
        Math.min(12, typeof task.steps === "number" ? Math.floor(task.steps) : 8),
    );
    const total = 2 ** n;
    const tally = new Array<number>(n + 1).fill(0);
    const stride = Math.max(1, Math.floor(total / 4));

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Preparing to enumerate all ${total} sign sequences of length ${n}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "setup", n, total },
    };
    step += 1;

    const examples = Math.min(6, total);
    let exampleCount = 0;
    let processed = 0;
    for (let mask = 0; mask < total; mask += 1) {
        const signs: number[] = [];
        for (let k = 0; k < n; k += 1) {
            signs.push(((mask >> k) & 1) === 1 ? 1 : -1);
        }
        const partial: number[] = [];
        let position = 0;
        let positive = 0;
        for (let k = 0; k < n; k += 1) {
            position += signs[k] ?? 0;
            partial.push(position);
            if (position > 0) {
                positive += 1;
            }
        }
        tally[positive] = (tally[positive] ?? 0) + 1;
        processed += 1;

        if (mask === 0) {
            yield {
                stepNumber: step,
                entities: [],
                edges: [],
                description: `Enumerating sign sequences from 0 to ${total - 1}; each becomes a walk.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { phase: "enumerate", processed, total },
            };
            step += 1;
        }

        if (exampleCount < examples) {
            yield {
                stepNumber: step,
                entities: partial.map((value, index) => ({
                    id: `sum-${index}`,
                    type: "bar" as const,
                    label: `S${index + 1}=${value}`,
                    value,
                    state: (value > 0 ? "sorted" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { index, positive: value > 0 },
                })),
                edges: [],
                description: `Path ${mask}: ${positive} of ${n} steps are positive, a fraction of ${(positive / n).toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: {
                    phase: "path",
                    mask,
                    signs: [...signs],
                    partial: [...partial],
                    positive,
                    fraction: positive / n,
                },
            };
            step += 1;
            exampleCount += 1;
        }

        if (processed % stride === 0 || processed === total) {
            const frequencies = tally.map((count) => count / processed);
            yield {
                stepNumber: step,
                entities: makeBars(frequencies, positive, "bin"),
                edges: [],
                description: `After ${processed} paths the running fraction tally is [${tally.join(", ")}].`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    phase: "tally",
                    processed,
                    tally: [...tally],
                    frequencies: frequencies.map((value) => Number(value.toFixed(6))),
                },
            };
            step += 1;
        }
    }

    const centers = tally.map((_count, index) => {
        const eps = 0.5 / n;
        return Math.min(1 - eps, Math.max(eps, index / n));
    });
    const density = centers.map((x) => 1 / (Math.PI * Math.sqrt(x * (1 - x))));
    yield {
        stepNumber: step,
        entities: makeBars(density, -1, "density"),
        edges: [],
        description: "Evaluated the arcsine density at the center of every fraction bin.",
        codeLineNumber: 4,
        layout: "array",
        meta: {
            phase: "density",
            centers: centers.map((value) => Number(value.toFixed(6))),
            density: density.map((value) => Number(value.toFixed(6))),
        },
    };
    step += 1;

    const frequencies = tally.map((count) => count / total);
    yield {
        stepNumber: step,
        entities: makeBars(frequencies, -1, "bin"),
        edges: [],
        description: `Finished: with ${n} steps the most common fractions are near 0 and 1, matching the U-shaped arcsine law.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            phase: "done",
            n,
            total,
            tally: [...tally],
            frequencies: frequencies.map((value) => Number(value.toFixed(6))),
            centers: centers.map((value) => Number(value.toFixed(6))),
            density: density.map((value) => Number(value.toFixed(6))),
        },
    };
}

/** The arcsine law module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A fair walker has no memory and no pull toward the origin, so crossings of zero are rare and irregular. Once the walk drifts to one side it tends to stay there for a long stretch. That makes the extreme fractions, almost always positive or almost always negative, far more likely than the balanced half-and-half outcome. Plotting the fraction against its probability gives a U shape that blows up at both ends.",
        invariants: [
            "Every path contributes exactly one fraction, so the tallies sum to 2^n.",
            "The fraction is the number of positive partial sums divided by n.",
            "The arcsine density integrates to one over the open unit interval.",
        ],
        correctness:
            "Exhaustive enumeration visits every sign sequence exactly once, so the tally counts are exact rather than estimated. The classical arcsine law states that as n grows the distribution of the positive-time fraction converges to the arcsine distribution with density 1/(pi sqrt(x(1-x))). For finite n the exact tally is the discrete counterpart, and comparing it with the density at bin centers shows the convergence and the characteristic U shape.",
        complexityRationale:
            "There are 2^n paths and each one is scored in n steps, giving O(n 2^n) time. The only storage beyond the current path is the array of n+1 tallies, so the space is O(n).",
        uses: [
            "Explaining why balanced time is not typical for random walks",
            "A first example of a non-Gaussian limit law",
            "Testing intuition about occupation times in stochastic processes",
        ],
        references: [
            "P. Levy, Sur certains processus stochastiques homogenes, Compositio Mathematica, 1939",
            "W. Feller, An Introduction to Probability Theory and Its Applications, Volume 2",
        ],
        workedExample:
            "For n = 2 there are four paths: ++ (both partial sums positive, fraction 1), +- (only the first positive, fraction 1/2), -+ (neither positive, fraction 0), and -- (fraction 0). The tallies are 2, 1, 1 over fractions 0, 1/2, and 1, already piling mass at the ends. At n = 8 the U shape dominates even more.",
    },
    id: "arcsine-law",
    name: "Arcsine Law",
    category: "statistics-probability",
    complexity: { time: "O(n * 2^n)", space: "O(n)" },
    defaultInput: { steps: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "enumerate all 2^n sign sequences of length n",
        "for each sequence form the partial sums S(0)=0, S(k)=S(k-1)+s(k)",
        "count the steps where S(k) > 0 and divide by n",
        "tally the fractions into bins",
        "evaluate the arcsine density 1/(pi sqrt(x(1-x))) at each bin center",
        "done: compare the empirical tallies with the arcsine law",
    ],
};

export default module;
