/**
 * mean-residual-life.ts - Mean Residual Life of an Erlang Lifetime
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The mean residual life m(t) is the expected additional lifetime given that
 * the item has already survived to age t: m(t) = E[T - t | T > t]. For a
 * survival function S it equals the tail integral of S from t to infinity
 * divided by S(t). For an Erlang lifetime with integer shape k and rate r the
 * survival and the tail integral both have finite sums, so m(t) is exact:
 *     S(t)   = exp(-r t) sum_{j<k} (r t)^j / j!
 *     m(t)   = (exp(-r t) sum_{m<k} (k - m)(r t)^m / m!) / (r S(t)).
 * The function starts at the mean k/r, decreases, and approaches the
 * exponential limit 1/r as t grows.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(g * k) for g displayed times and shape k
 *   Space: O(g) for the displayed values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per displayed age shows its survival, tail integral, or m(t).
 *   - The final frames mark the mean at age zero and the exponential limit.
 *   - Meta records the exact arrays so the curve can be checked off-line.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MrlInput {
    shape?: number;
    rate?: number;
    points?: number;
    horizon?: number;
}

/** Erlang survival function for integer shape and positive rate. */
function survival(t: number, shape: number, rate: number): number {
    let sum = 0;
    let term = 1;
    for (let j = 0; j < shape; j += 1) {
        sum += term;
        term *= (rate * t) / (j + 1);
    }
    return Math.exp(-rate * t) * sum;
}

/** Tail integral of the survival function from t to infinity. */
function tailIntegral(t: number, shape: number, rate: number): number {
    let sum = 0;
    let term = 1;
    for (let m = 0; m < shape; m += 1) {
        sum += (shape - m) * term;
        term *= (rate * t) / (m + 1);
    }
    return (Math.exp(-rate * t) * sum) / rate;
}

function bars(
    values: number[],
    states: EntityState[],
    metadata: Array<Record<string, number | string | boolean>>,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: metadata[index] ?? {},
    }));
}

/** The mean residual life generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MrlInput | null) ?? {};
    const shape = Math.max(1, Math.min(8, typeof task.shape === "number" ? Math.floor(task.shape) : 3));
    const rate = Math.max(0.05, Math.min(5, typeof task.rate === "number" && task.rate > 0 ? task.rate : 1));
    const points = Math.max(8, Math.min(60, typeof task.points === "number" ? Math.floor(task.points) : 21));
    const horizon = Math.max(1, Math.min(20, typeof task.horizon === "number" ? task.horizon : 8));
    const times = Array.from({ length: points }, (_, index) => (horizon * index) / (points - 1));
    const survivals = times.map((t) => survival(t, shape, rate));
    const tails = times.map((t) => tailIntegral(t, shape, rate));
    const mrls = times.map((t, index) => {
        const s = survivals[index] ?? 0;
        return s <= 1e-12 ? 1 / rate : (tails[index] ?? 0) / s;
    });
    const mean = shape / rate;
    const limit = 1 / rate;
    const minimumIndex = mrls.reduce((best, value, index) => (value < (mrls[best] ?? Infinity) ? index : best), 0);

    const baseMeta = { shape, rate, points, horizon, mean, limit, times };
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(
            times.map(() => 0),
            times.map(() => "idle"),
            times.map((t) => ({ t })),
        ),
        edges: [],
        description: `Set up an Erlang lifetime with shape ${shape} and rate ${rate}; its mean is ${mean.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...baseMeta, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            times,
            times.map(() => "active"),
            times.map((t) => ({ t })),
        ),
        edges: [],
        description: `Lay out ${points} ages from zero to ${horizon}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...baseMeta, phase: "grid" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            survivals,
            survivals.map(() => "comparing"),
            times.map((t, index) => ({ t, survival: survivals[index] ?? 0 })),
        ),
        edges: [],
        description: "Evaluate the survival function at every age; it starts at one and decays.",
        codeLineNumber: 2,
        layout: "array",
        meta: { ...baseMeta, phase: "survival", survivals },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            tails,
            tails.map(() => "visited"),
            times.map((t, index) => ({ t, tail: tails[index] ?? 0 })),
        ),
        edges: [],
        description: "Integrate the survival function from each age to infinity to get the expected remaining lifetime.",
        codeLineNumber: 3,
        layout: "array",
        meta: { ...baseMeta, phase: "tail", tails },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            mrls,
            mrls.map(() => "sorted"),
            times.map((t, index) => ({ t, mrl: mrls[index] ?? 0 })),
        ),
        edges: [],
        description: `Divide by the survival at each age: m(t) falls from the mean ${mean.toFixed(4)} toward ${limit.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...baseMeta, phase: "mrl", survivals, tails, mrls },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            mrls,
            mrls.map((value, index) =>
                index === minimumIndex ? "pivot" : Math.abs(value - limit) < 0.05 ? "highlight" : "idle",
            ),
            times.map((t, index) => ({
                t,
                mrl: mrls[index] ?? 0,
                nearLimit: Math.abs((mrls[index] ?? 0) - limit) < 0.05,
            })),
        ),
        edges: [],
        description: `The minimum residual life ${(mrls[minimumIndex] ?? 0).toFixed(4)} occurs at age ${(times[minimumIndex] ?? 0).toFixed(2)}; the exponential limit is ${limit.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...baseMeta, phase: "compare", mrls, minimumIndex },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            mrls,
            mrls.map(() => "path"),
            times.map((t, index) => ({ t, mrl: mrls[index] ?? 0 })),
        ),
        edges: [],
        description: "Done: the mean residual life summarizes how much longer a survivor is expected to last at every age.",
        codeLineNumber: 6,
        layout: "array",
        meta: { ...baseMeta, phase: "done", survivals, tails, mrls },
    };
}

/** The mean residual life module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Knowing that a component has already lasted t years changes the expected additional life. The mean residual life conditions on survival and averages the remaining time, so it starts at the ordinary mean and then bends toward the exponential limit as the memory of the starting age fades. A decreasing m(t) says the item ages, a flat one says it is memoryless, and an increasing one says it wears in.",
        invariants: [
            "m(0) equals the ordinary mean k/r.",
            "For the exponential, m(t) is constant at 1/r for every age.",
            "For an Erlang shape above one, 1/r < m(t) < k/r and m(t) decreases to 1/r.",
        ],
        correctness:
            "By definition E[T - t | T > t] equals the integral of P(T - t > s | T > t) over s, which is the integral of S(t + s)/S(t). Substituting u = t + s gives the tail integral of S divided by S(t). For the Erlang lifetime the survival is exp(-r t) times a finite sum, and integrating term by term gives exp(-r t) times a second finite sum divided by r. Dividing the two sums yields the displayed m(t), and at t = 0 the ratio is exactly k/r.",
        complexityRationale:
            "Each age needs a sum over the k shape terms for the survival and another for the tail, so g ages cost O(g k) time and O(g) storage for the results.",
        uses: [
            "Reliability and maintenance planning",
            "Life insurance reserving at a given age",
            "Comparing aging patterns across survival models",
        ],
        references: [
            "Guess and Proschan, Mean Residual Life: Theory and Applications, Handbook of Statistics, 1988",
            "Barlow and Proschan, Statistical Theory of Reliability and Life Testing",
            "Ross, Introduction to Probability Models, Chapter 9",
        ],
        workedExample:
            "For shape 3 and rate 1 the mean is 3. At age 2 the survival is exp(-2)(1 + 2 + 2) = 5 exp(-2) and the tail integral is exp(-2)(3 + 4 + 2) = 9 exp(-2), so m(2) = 9/5 = 1.8. Far into the tail the ratio tends to 1, the exponential limit.",
    },
    id: "mean-residual-life",
    name: "Mean Residual Life",
    category: "statistics-probability",
    complexity: { time: "O(g k)", space: "O(g)" },
    defaultInput: { shape: 3, rate: 1, points: 21, horizon: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "read the integer shape k, the rate r, and the ages to display",
        "lay out a grid of ages from zero to the horizon",
        "evaluate the Erlang survival S(t) at each age",
        "integrate S from each age to infinity",
        "divide the tail integral by S(t) to get m(t)",
        "compare m(t) with the mean and the exponential limit",
        "done: report the residual life curve",
    ],
};

export default module;
