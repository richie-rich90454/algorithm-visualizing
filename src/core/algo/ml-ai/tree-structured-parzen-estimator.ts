/**
 * tree-structured-parzen-estimator.ts - Tree-Structured Parzen Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TPE is a Bayesian optimization strategy that models the objective with two
 * one-dimensional kernel density estimates instead of a Gaussian process. The
 * observed points are sorted by objective value and split into a good set,
 * the best fraction gamma, and a bad set with the rest. A candidate is scored
 * by the ratio of the good density to the bad density, so promising regions
 * are those where good points are common and bad points are rare. The best
 * candidate is evaluated and added to the observations before the next round.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * candidates * observations)
 *   Space: O(observations + candidates)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per candidate on the search grid, showing the good density, the
 *     bad density, or their ratio depending on the phase.
 *   - Meta carries the observations, the split, the bandwidths, and the
 *     evaluated candidate.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface TpeInput {
    observations?: number[][];
    objective?: number[];
    candidates?: number;
    rounds?: number;
    gamma?: number;
}

/** Evaluate a polynomial given low-to-high coefficients. */
export function objectiveAt(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) {
        value = value * x + (coefficients[i] ?? 0);
    }
    return value;
}

/** Silverman bandwidth for a list of locations, with a floor. */
function bandwidthOf(points: number[]): number {
    if (points.length < 2) {
        return 0.2;
    }
    const mean = points.reduce((a, b) => a + b, 0) / points.length;
    const variance = points.reduce((total, x) => total + (x - mean) ** 2, 0) / (points.length - 1);
    return Math.max(0.05, 1.06 * Math.sqrt(variance) * Math.pow(points.length, -0.2));
}

/** Gaussian kernel density at x for the given centers and bandwidth. */
export function kernelDensity(centers: number[], bandwidth: number, x: number): number {
    const normalizer = bandwidth * Math.sqrt(2 * Math.PI);
    let total = 0;
    for (const center of centers) {
        total += Math.exp(-((x - center) ** 2) / (2 * bandwidth * bandwidth)) / normalizer;
    }
    return centers.length === 0 ? 0 : total / centers.length;
}

/** Candidate bars; values follow the current phase. */
function makeBars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(4),
        value,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TpeInput | null) ?? {};
    const coefficients =
        Array.isArray(task.objective) && task.objective.length > 0 ? task.objective : [0, 2, -0.5];
    let observations: number[][] =
        Array.isArray(task.observations) && task.observations.length >= 4
            ? task.observations.map((pair) => [pair[0] ?? 0, pair[1] ?? 0])
            : [
                  [0, 0],
                  [1, 1.4],
                  [2.0, 1.8],
                  [3, 0.9],
                  [4, -1.6],
              ];
    const candidateCount =
        typeof task.candidates === "number"
            ? Math.max(5, Math.min(81, Math.floor(task.candidates)))
            : 25;
    const rounds =
        typeof task.rounds === "number" ? Math.max(1, Math.min(6, Math.floor(task.rounds))) : 2;
    const gamma = typeof task.gamma === "number" ? Math.max(0.1, Math.min(0.9, task.gamma)) : 0.4;

    const minX = Math.min(...observations.map((pair) => pair[0] ?? 0)) - 1;
    const maxX = Math.max(...observations.map((pair) => pair[0] ?? 0)) + 1;
    const grid = Array.from(
        { length: candidateCount },
        (_, index) => minX + ((maxX - minX) * index) / (candidateCount - 1),
    );

    let step = 0;
    let best = observations.reduce((top, pair) =>
        (pair[1] ?? -Infinity) > (top[1] ?? -Infinity) ? pair : top,
    );
    yield {
        stepNumber: step,
        entities: makeBars(
            grid.map(() => 0),
            -1,
        ),
        edges: [],
        description: `Start with ${observations.length} observations on [${minX.toFixed(2)}, ${maxX.toFixed(2)}].`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            observations: observations.map((pair) => pair.slice()),
            grid: grid.slice(),
            rounds,
            gamma,
        },
    };
    step += 1;

    for (let round = 0; round < rounds; round += 1) {
        const sorted = observations.slice().sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
        const goodCount = Math.max(1, Math.ceil(gamma * sorted.length));
        const good = sorted.slice(0, goodCount);
        const bad = sorted.slice(goodCount);
        const goodXs = good.map((pair) => pair[0] ?? 0);
        const badXs = bad.map((pair) => pair[0] ?? 0);

        yield {
            stepNumber: step,
            entities: makeBars(
                grid.map(() => 0),
                -1,
            ),
            edges: [],
            description: `Round ${round + 1}: the ${goodCount} best observations form the good set, the other ${bad.length} form the bad set.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                observations: observations.map((pair) => pair.slice()),
                good: goodXs.slice(),
                bad: badXs.slice(),
            },
        };
        step += 1;

        const hGood = bandwidthOf(goodXs);
        const goodDensity = grid.map((x) => kernelDensity(goodXs, hGood, x));
        yield {
            stepNumber: step,
            entities: makeBars(goodDensity, -1),
            edges: [],
            description: `Good-set kernel density with bandwidth ${hGood.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { bandwidthGood: hGood, goodDensity: goodDensity.slice(), good: goodXs.slice() },
        };
        step += 1;

        const hBad = bandwidthOf(badXs);
        const badDensity = grid.map((x) => kernelDensity(badXs, hBad, x));
        yield {
            stepNumber: step,
            entities: makeBars(badDensity, -1),
            edges: [],
            description: `Bad-set kernel density with bandwidth ${hBad.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { bandwidthBad: hBad, badDensity: badDensity.slice(), bad: badXs.slice() },
        };
        step += 1;

        const ratio = grid.map(
            (_x, index) => (goodDensity[index] ?? 0) / Math.max(1e-12, badDensity[index] ?? 0),
        );
        const chosenIndex = ratio.indexOf(Math.max(...ratio));
        const chosenX = grid[chosenIndex] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(ratio, chosenIndex),
            edges: [],
            description: `Density ratio peaks at x=${chosenX.toFixed(4)} with score ${(ratio[chosenIndex] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                ratio: ratio.slice(),
                chosenIndex,
                chosenX,
                goodDensity: goodDensity.slice(),
                badDensity: badDensity.slice(),
                observations: observations.map((pair) => pair.slice()),
            },
        };
        step += 1;

        const chosenY = objectiveAt(coefficients, chosenX);
        observations = [...observations, [chosenX, chosenY]];
        if (chosenY > (best[1] ?? -Infinity)) {
            best = [chosenX, chosenY];
        }
        yield {
            stepNumber: step,
            entities: makeBars(ratio, chosenIndex),
            edges: [],
            description: `Evaluate f(${chosenX.toFixed(4)})=${chosenY.toFixed(4)} and append it to the observations.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                chosenX,
                chosenY,
                observations: observations.map((pair) => pair.slice()),
                best: best.slice(),
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(ratio, chosenIndex),
            edges: [],
            description: `Round ${round + 1} complete: best point so far x=${(best[0] ?? 0).toFixed(4)} with value ${(best[1] ?? 0).toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { observations: observations.map((pair) => pair.slice()), best: best.slice() },
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of fitting a smooth surrogate and maximizing an acquisition function, TPE asks a simpler question: where do good points live compared with bad ones? It splits the data at a quantile, fits one density to each side, and proposes points where the good density dominates the bad one. This is cheap, handles irregular response surfaces, and naturally balances exploration, since a region with no bad points nearby scores highly.",
        invariants: [
            "The good set is exactly the fraction gamma of observations with the highest values.",
            "Both densities integrate to one over the real line because they are mixtures of normalized kernels.",
            "The chosen candidate maximizes the density ratio over the fixed grid.",
        ],
        correctness:
            "For a candidate x, the ratio of the good density to the bad density is proportional to the expected improvement in the sense of the tree-structured model: Bayes rule turns the ratio into the probability that x belongs to the good set. Maximizing it therefore selects the grid point with the largest modeled chance of being in the top quantile. Since the grid is finite, a plain linear scan finds the exact maximizer, which the test confirms by recomputing the ratio independently.",
        complexityRationale:
            "Each round sorts the observations, then evaluates two mixtures of kernels and their ratio at every grid point, so the cost is the number of candidates times the number of observations, repeated for each round. The observations and the grid are the only stored state.",
        uses: [
            "Hyperparameter search in AutoML systems such as Hyperopt",
            "Cheap black-box optimization where each evaluation is expensive",
            "Neural architecture search with mixed categorical and continuous knobs",
        ],
        references: [
            "Bergstra, Bardenet, Bengio, and Kegl, Algorithms for Hyper-Parameter Optimization, NeurIPS 2011",
            "Bergstra, Yamins, and Cox, Making a Science of Model Search, ICML 2013",
        ],
        workedExample:
            "Observations hover around x from 0 to 4 with the best value near x=2. The good set contains the points near 2, so its density peaks there, while the bad set, dominated by the far ends, is nearly flat. The ratio is therefore largest near x=2, the objective is evaluated there, and the next round sharpens the good density around the optimum.",
    },
    id: "tree-structured-parzen-estimator",
    name: "Tree-Structured Parzen Estimator",
    category: "ml-ai",
    complexity: {
        time: "O(rounds * candidates * observations)",
        space: "O(observations + candidates)",
    },
    defaultInput: {
        observations: [
            [0, 0],
            [1, 1.4],
            [2.0, 1.8],
            [3, 0.9],
            [4, -1.6],
        ],
        objective: [0, 2, -0.5],
        candidates: 25,
        rounds: 2,
        gamma: 0.4,
    },
    visualType: "array",
    run,
    pseudocode: [
        "start from the observed points and their objective values",
        "sort the observations and mark the best fraction as the good set",
        "fit a kernel density to the good points",
        "fit a kernel density to the remaining points",
        "score every candidate by the ratio of the two densities",
        "evaluate the objective at the best candidate and add it",
        "repeat and report the best point found",
    ],
};

export default module;
