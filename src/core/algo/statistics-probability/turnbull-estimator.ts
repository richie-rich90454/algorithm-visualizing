/**
 * turnbull-estimator.ts - Turnbull Estimator for Interval-Censored Data
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When a failure time is only known to lie inside an interval, the
 * Kaplan-Meier product-limit estimator no longer applies. Turnbull's estimator
 * is the nonparametric maximum likelihood estimate for this setting. It puts
 * mass on the intervals between sorted endpoints and iterates a
 * self-consistency step: each observation spreads its weight over the
 * intervals inside its range in proportion to current mass, and the masses are
 * replaced by the summed weights. The EM iterations converge to the NPMLE.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n * m) for n observations and m intervals
 *   Space: O(n * m) for the observation-to-interval incidence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per candidate interval, labeled by its endpoints.
 *   - The interval holding the most mass is highlighted; the final frame marks
 *     every interval as sorted.
 *   - meta carries the iteration, masses, log-likelihood, and survival curve.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Observation {
    left: number;
    right: number;
    count: number;
}

const DEFAULT_OBSERVATIONS: Observation[] = [
    { left: 1, right: 3, count: 1 },
    { left: 2, right: 5, count: 1 },
    { left: 3, right: 6, count: 1 },
    { left: 4, right: 7, count: 1 },
    { left: 5, right: 8, count: 1 },
    { left: 2, right: 4, count: 1 },
    { left: 3, right: 5, count: 1 },
    { left: 4, right: 6, count: 1 },
    { left: 6, right: 9, count: 1 },
    { left: 1, right: 4, count: 1 },
];

function makeBars(
    endpoints: number[],
    masses: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    return masses.map((mass, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "highlight";
        }
        return {
            id: `interval-${index}`,
            type: "bar",
            label: `[${endpoints[index]},${endpoints[index + 1]})`,
            value: mass,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                left: endpoints[index] ?? 0,
                right: endpoints[index + 1] ?? 0,
                mass,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as
            | { observations?: Observation[]; maxIterations?: number; tolerance?: number }
            | null) ?? {};
    const observations =
        Array.isArray(task.observations) && task.observations.length > 0
            ? task.observations
                  .filter(
                      (observation) =>
                          observation !== null &&
                          Number.isFinite(observation.left) &&
                          Number.isFinite(observation.right) &&
                          observation.right > observation.left,
                  )
                  .map((observation) => ({
                      left: observation.left,
                      right: observation.right,
                      count: Math.max(1, Math.floor(observation.count ?? 1)),
                  }))
            : DEFAULT_OBSERVATIONS;
    const maxIterations = Math.max(1, Math.min(500, Math.floor(task.maxIterations ?? 200)));
    const tolerance = typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-10;

    const endpoints = [...new Set(observations.flatMap((observation) => [observation.left, observation.right]))].sort(
        (a, b) => a - b,
    );
    if (endpoints.length < 2) {
        endpoints.push(1);
    }
    const intervals = Math.max(1, endpoints.length - 1);
    const ranges: number[][] = observations.map((observation) => {
        const inside: number[] = [];
        for (let index = 0; index < intervals; index += 1) {
            const left = endpoints[index] ?? 0;
            const right = endpoints[index + 1] ?? 0;
            if (left >= observation.left && right <= observation.right) {
                inside.push(index);
            }
        }
        if (inside.length === 0) {
            for (let index = 0; index < intervals; index += 1) {
                const left = endpoints[index] ?? 0;
                const right = endpoints[index + 1] ?? 0;
                if (left < observation.right && right > observation.left) {
                    inside.push(index);
                }
            }
        }
        return inside.length > 0 ? inside : [0];
    });
    const totalCount = observations.reduce((sum, observation) => sum + observation.count, 0);

    let masses = new Array<number>(intervals).fill(1 / intervals);
    let iteration = 0;
    let step = 0;

    const logLikelihood = (candidate: number[]) =>
        observations.reduce((sum, observation, index) => {
            const inside = ranges[index] ?? [];
            const probability = inside.reduce((acc, position) => acc + (candidate[position] ?? 0), 0);
            return sum + observation.count * Math.log(Math.max(probability, 1e-12));
        }, 0);

    const survival = (candidate: number[]) => {
        const curve: number[] = [];
        let cumulative = 0;
        for (let index = 0; index < candidate.length; index += 1) {
            curve.push(1 - cumulative);
            cumulative += candidate[index] ?? 0;
        }
        curve.push(1 - cumulative);
        return curve;
    };

    yield {
        stepNumber: step,
        entities: makeBars(endpoints, masses, -1, false),
        edges: [],
        description: `Turnbull setup: ${observations.length} interval-censored observations over ${intervals} intervals between ${endpoints.join(", ")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { iteration, masses: [...masses], logLikelihood: logLikelihood(masses), maxChange: 0, survival: survival(masses) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(endpoints, masses, -1, false),
        edges: [],
        description: `Repeat the self-consistency update until the largest mass change falls below ${tolerance}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { iteration, masses: [...masses], logLikelihood: logLikelihood(masses), maxChange: 0, survival: survival(masses) },
    };
    step += 1;

    let converged = false;
    for (let index = 0; index < maxIterations; index += 1) {
        iteration = index + 1;
        const expected = new Array<number>(intervals).fill(0);
        for (let observation = 0; observation < observations.length; observation += 1) {
            const current = observations[observation]!;
            const inside = ranges[observation] ?? [];
            const probability = inside.reduce((sum, position) => sum + (masses[position] ?? 0), 0);
            if (probability <= 0) {
                for (const position of inside) {
                    expected[position] = (expected[position] ?? 0) + current.count / inside.length;
                }
            } else {
                for (const position of inside) {
                    expected[position] =
                        (expected[position] ?? 0) + (current.count * (masses[position] ?? 0)) / probability;
                }
            }
        }
        const next = expected.map((value) => value / Math.max(1, totalCount));
        let maxChange = 0;
        for (let position = 0; position < intervals; position += 1) {
            maxChange = Math.max(maxChange, Math.abs((next[position] ?? 0) - (masses[position] ?? 0)));
        }
        const active = next.reduce((best, value, position) => (value > (next[best] ?? 0) ? position : best), 0);

        if (index < 8) {
            yield {
                stepNumber: step,
                entities: makeBars(endpoints, masses, active, false),
                edges: [],
                description: `Iteration ${iteration}: every observation sees ${ranges.reduce((sum, range) => sum + range.length, 0) / Math.max(1, ranges.length)} candidate intervals on average.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { iteration, masses: [...masses], logLikelihood: logLikelihood(masses), maxChange, survival: survival(masses) },
            };
            step += 1;
        }

        if (index < 8) {
            yield {
                stepNumber: step,
                entities: makeBars(endpoints, expected, active, false),
                edges: [],
                description: `Iteration ${iteration}: distribute observation weight over the intervals in proportion to current mass.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { iteration, masses: [...expected], logLikelihood: logLikelihood(expected), maxChange, survival: survival(expected) },
            };
            step += 1;
        }

        masses = next;
        if (index < 8) {
            yield {
                stepNumber: step,
                entities: makeBars(endpoints, masses, active, false),
                edges: [],
                description: `Iteration ${iteration}: normalized masses ${masses.map((mass) => mass.toFixed(4)).join(", ")}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { iteration, masses: [...masses], logLikelihood: logLikelihood(masses), maxChange, survival: survival(masses) },
            };
            step += 1;
        }

        if (index < 8) {
            yield {
                stepNumber: step,
                entities: makeBars(endpoints, masses, active, false),
                edges: [],
                description: `Iteration ${iteration}: log-likelihood ${logLikelihood(masses).toFixed(6)}, largest mass change ${maxChange.toExponential(2)}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { iteration, masses: [...masses], logLikelihood: logLikelihood(masses), maxChange, survival: survival(masses) },
            };
            step += 1;
        }

        if (maxChange < tolerance) {
            converged = true;
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(endpoints, masses, -1, false),
        edges: [],
        description: converged
            ? `Converged after ${iteration} iterations with largest mass change below ${tolerance}.`
            : `Stopped at the iteration cap of ${maxIterations} with largest mass change still above ${tolerance}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { iteration, masses: [...masses], logLikelihood: logLikelihood(masses), maxChange: 0, survival: survival(masses) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(endpoints, masses, -1, true),
        edges: [],
        description: `Done: NPMLE masses ${masses.map((mass) => mass.toFixed(4)).join(", ")} with log-likelihood ${logLikelihood(masses).toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            iteration,
            masses: [...masses],
            logLikelihood: logLikelihood(masses),
            maxChange: 0,
            survival: survival(masses),
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An observation such as 'failure happened between month 3 and month 6' tells us the event is somewhere in a range but not where. Turnbull treats the unknown location as missing data: if the current estimate says most mass sits near month 4, an observation spanning months 3 to 6 should contribute most of its weight there. Re-estimating the masses from those contributions and repeating is exactly the EM algorithm for a multinomial with grouped observations.",
        invariants: [
            "The interval masses are nonnegative and sum to one.",
            "An observation only contributes to intervals contained in its censoring range.",
            "The log-likelihood never decreases from one iteration to the next.",
        ],
        correctness:
            "The complete-data likelihood is a multinomial over intervals, and the observed-data likelihood sums the masses over each observation's range. The E-step computes the conditional expected interval counts, and the M-step sets the masses to their normalized expectations. By the standard EM argument the observed-data log-likelihood is nondecreasing and every limit point is a stationary point, the Turnbull NPMLE.",
        complexityRationale:
            "Each observation touches the intervals in its range, so one EM sweep costs O(n m) in the worst case, and the total is that times the number of iterations. The incidence structure needs O(n m) space, while the masses themselves need only O(m).",
        uses: [
            "Analyzing HIV or cancer progression from periodic screening",
            "Reliability studies where failures are only checked at inspections",
            "Estimating event-time distributions from coarse grouped records",
        ],
        references: [
            "Turnbull, The Empirical Distribution Function with Arbitrarily Grouped, Censored and Truncated Data, JRSS B, 1976",
            "Gentleman and Geyer, Maximum Likelihood for Interval Censored Data: Consistency and Computation, Biometrika, 1994",
        ],
        workedExample:
            "Two observations, one known to lie in [1, 3] and one in [2, 4], give intervals [1,2], [2,3], [3,4]. Starting from equal masses, the first observation splits over the first two intervals and the second over the last two. Summing gives higher mass to the middle interval, and the next iteration shifts even more weight there until the estimates settle.",
    },
    id: "turnbull-estimator",
    name: "Turnbull Estimator",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n * m)", space: "O(n * m)" },
    defaultInput: { observations: DEFAULT_OBSERVATIONS, maxIterations: 200, tolerance: 1e-10 },
    visualType: "array",
    run,
    pseudocode: [
        "collect the sorted unique endpoints and put equal mass on every interval",
        "repeat until the largest mass change is below the tolerance",
        "for each censored observation find the intervals inside its range",
        "distribute its weight over those intervals in proportion to their mass",
        "sum the distributed weights and normalize to get new masses",
        "compute the log-likelihood and the largest mass change",
        "stop when the masses have converged",
        "done: report the NPMLE masses and survival curve",
    ],
};

export default module;
