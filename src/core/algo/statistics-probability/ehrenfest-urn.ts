/**
 * ehrenfest-urn.ts - Ehrenfest Urn Markov Chain
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Ehrenfest model places N balls in two urns. At every step one ball is
 * chosen uniformly and moved to the other urn. The number of balls in the left
 * urn is a Markov chain whose stationary distribution is binomial(N, 1/2):
 * even though every individual step is reversible and the chain never settles,
 * the count oscillates around N/2 with a spread it cannot escape.
 *
 * The raw chain has period two, because the parity of the count flips on every
 * move, so its distribution never converges. This module uses the standard lazy
 * version: with probability one half the chain stays where it is, which keeps
 * the same stationary law but removes the oscillation and lets convergence be
 * measured directly.
 *
 * This module propagates the exact probability distribution over the count
 * instead of simulating a single trajectory, so every frame is deterministic
 * and the convergence to the stationary law can be measured directly with the
 * total variation distance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * N) for N balls
 *   Space: O(N) for the distribution and the stationary law
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per possible count k shows P(k balls in the left urn).
 *   - The current mode is highlighted as the distribution spreads and
 *     converges to the stationary binomial.
 *   - meta carries the distribution, the stationary law, and the TV distance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    balls?: number;
    start?: number;
    tolerance?: number;
    maxSteps?: number;
}

/** Binomial coefficient via a multiplicative product. */
function choose(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 1; i <= k; i += 1) {
        result = (result * (n - k + i)) / i;
    }
    return result;
}

/** Bars for the current distribution, with the mode highlighted. */
function makeBars(distribution: number[], state: EntityState): VisualEntity[] {
    let mode = 0;
    for (let k = 1; k < distribution.length; k += 1) {
        if ((distribution[k] ?? 0) > (distribution[mode] ?? 0)) mode = k;
    }
    return distribution.map((value, k) => ({
        id: `k-${k}`,
        type: "bar" as const,
        label: `P(${k})=${value.toFixed(4)}`,
        value,
        state: k === mode ? state : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { count: k, probability: value },
    }));
}

/** The Ehrenfest generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const balls = typeof task.balls === "number" ? Math.max(2, Math.floor(task.balls)) : 8;
    const start =
        typeof task.start === "number" ? Math.min(balls, Math.max(0, Math.floor(task.start))) : 0;
    const tolerance = typeof task.tolerance === "number" ? task.tolerance : 0.005;
    const maxSteps = typeof task.maxSteps === "number" ? Math.max(1, task.maxSteps) : 60;

    const stationary = Array.from({ length: balls + 1 }, (_, k) => choose(balls, k) / 2 ** balls);
    let distribution: number[] = Array.from({ length: balls + 1 }, (_, k) => (k === start ? 1 : 0));
    let step = 0;
    let tv = 1;

    const totalVariation = (p: number[]): number => {
        let half = 0;
        for (let k = 0; k <= balls; k += 1) half += Math.abs((p[k] ?? 0) - (stationary[k] ?? 0));
        return 0.5 * half;
    };

    const expected = (p: number[]): number => p.reduce((acc, value, k) => acc + k * value, 0);

    yield {
        stepNumber: step,
        entities: makeBars(distribution, "active"),
        edges: [],
        description: `Initialize ${balls} balls with ${start} in the left urn, so the distribution is concentrated at ${start}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            balls,
            distribution: [...distribution],
            stationary: [...stationary],
            expected: expected(distribution),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(distribution, "visited"),
        edges: [],
        description: `Stationary law is binomial(${balls}, 1/2): P(k) = C(${balls}, k) / 2^${balls}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { balls, stationary: [...stationary], expected: expected(stationary) },
    };
    step += 1;

    for (let t = 0; t < maxSteps; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(distribution, "comparing"),
            edges: [],
            description: `Step ${t + 1}: TV distance to the stationary law is ${tv.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                step: t + 1,
                tv,
                distribution: [...distribution],
                expected: expected(distribution),
            },
        };
        step += 1;

        const left = Array.from({ length: balls + 1 }, (_, k) =>
            k + 1 <= balls ? (0.5 * (distribution[k + 1] ?? 0) * (k + 1)) / balls : 0,
        );
        yield {
            stepNumber: step,
            entities: makeBars(left, "active"),
            edges: [],
            description: `Half-weight flow from k+1 to k: a ball leaves the left urn with probability (k+1)/${balls}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { contributions: [...left] },
        };
        step += 1;

        const right = Array.from({ length: balls + 1 }, (_, k) =>
            k - 1 >= 0 ? (0.5 * (distribution[k - 1] ?? 0) * (balls - (k - 1))) / balls : 0,
        );
        yield {
            stepNumber: step,
            entities: makeBars(right, "active"),
            edges: [],
            description: `Half-weight flow from k-1 to k: a ball enters the left urn with probability (N-k+1)/${balls}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { contributions: [...right] },
        };
        step += 1;

        const next = left.map((value, k) => value + (right[k] ?? 0) + 0.5 * (distribution[k] ?? 0));
        const mass = next.reduce((acc, value) => acc + value, 0) || 1;
        distribution = next.map((value) => value / mass);
        yield {
            stepNumber: step,
            entities: makeBars(distribution, "active"),
            edges: [],
            description: `Add the lazy stay term, combine all contributions, and normalize (total mass ${mass.toFixed(6)}).`,
            codeLineNumber: 5,
            layout: "array",
            meta: { distribution: [...distribution], expected: expected(distribution) },
        };
        step += 1;

        tv = totalVariation(distribution);
        yield {
            stepNumber: step,
            entities: makeBars(distribution, "highlight"),
            edges: [],
            description: `Total variation distance after step ${t + 1}: ${tv.toFixed(5)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: {
                step: t + 1,
                tv,
                distribution: [...distribution],
                expected: expected(distribution),
            },
        };
        step += 1;

        const converged = tv < tolerance;
        yield {
            stepNumber: step,
            entities: makeBars(distribution, converged ? "sorted" : "comparing"),
            edges: [],
            description: converged
                ? `TV ${tv.toFixed(5)} is below the tolerance ${tolerance}; stop.`
                : `TV ${tv.toFixed(5)} is still above ${tolerance}; continue.`,
            codeLineNumber: 7,
            layout: "array",
            meta: { step: t + 1, tv, converged, distribution: [...distribution] },
        };
        step += 1;
        if (converged) break;
    }

    yield {
        stepNumber: step,
        entities: makeBars(distribution, "sorted"),
        edges: [],
        description: `Done: final TV distance ${tv.toFixed(5)} with expected count ${expected(distribution).toFixed(4)} (stationary mean ${(balls / 2).toFixed(4)}).`,
        codeLineNumber: 8,
        layout: "array",
        meta: {
            tv,
            expected: expected(distribution),
            stationaryMean: balls / 2,
            distribution: [...distribution],
            stationary: [...stationary],
        },
    };
}

/** The Ehrenfest urn module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Moving one uniformly chosen ball between two urns is a reversible chain, yet it never comes to rest: from the extreme state where every ball sits on one side, the only possible move is back toward the middle. The count therefore behaves like a random walk on 0 to N that is pulled toward N/2, and its long-run law is the binomial distribution. Watching the exact distribution spread shows how a deterministic transition rule produces a stable statistical equilibrium.",
        invariants: [
            "The distribution sums to one after every normalization.",
            "The expected count moves by (N - 2E[k]) / (2N) per step, so it is pulled toward N/2.",
            "The stationary distribution satisfies detailed balance: P(k) * (k/N) = P(k-1) * (N-k+1)/N, and the lazy stay factor cancels on both sides.",
        ],
        correctness:
            "From count k the chain moves to k-1 with probability k/N and to k+1 with probability (N-k)/N, because exactly k of the N balls sit in the left urn. The lazy version keeps the current count with the remaining one half of the probability. The binomial law is stationary: C(N,k)/2^N * k/N = C(N,k-1)/2^N * (N-k+1)/N, which is detailed balance, and the stay term appears on both sides. Laziness makes the chain aperiodic as well as irreducible, so its distribution converges to that stationary law and the total variation distance measures how close it is.",
        complexityRationale:
            "Each step updates N+1 probabilities with a constant amount of arithmetic per count, so the cost is O(steps * N). The distribution, the stationary law, and the two flow arrays each hold N+1 numbers, giving O(N) space.",
        uses: [
            "Teaching convergence of finite Markov chains",
            "Modeling gas molecules exchanging between two volumes",
            "A testbed for mixing-time and coupling arguments",
        ],
        references: [
            "Ehrenfest and Ehrenfest, Über zwei bekannte Einwände gegen das Boltzmannsche H-Theorem, 1907",
            "Grimmett and Stirzaker, Probability and Random Processes, 3rd edition, 2001",
        ],
        workedExample:
            "With N = 2, both balls on the left, and the lazy step, the distribution is (1, 0, 0). After one step it is (0.5, 0.5, 0): with probability one half nothing happens, and otherwise the single possible move puts the count at 1. After two steps it is (0.375, 0.5, 0.125), and it keeps approaching the binomial(2, 1/2) law (0.25, 0.5, 0.25), which the lazy chain reaches in the limit.",
    },
    id: "ehrenfest-urn",
    name: "Ehrenfest Urn",
    category: "statistics-probability",
    complexity: { time: "O(steps * N)", space: "O(N)" },
    defaultInput: { balls: 8, start: 0, tolerance: 0.005, maxSteps: 60 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the distribution with all balls in the left urn",
        "compute the stationary binomial distribution for reference",
        "for each step",
        "for each count k: add the half-weight flow from k+1 moving a ball left",
        "for each count k: add the half-weight flow from k-1 moving a ball right",
        "add the lazy stay term and normalize the updated distribution",
        "compute the total variation distance to the stationary law",
        "stop when the distance is below the tolerance, else continue",
        "done: report the final distribution and distance",
    ],
};

export default module;
