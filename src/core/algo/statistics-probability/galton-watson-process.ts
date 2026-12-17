/**
 * galton-watson-process.ts - Galton-Watson Branching Process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Galton-Watson process models a population that reproduces in discrete
 * generations: each individual independently leaves a random number of
 * children drawn from a fixed offspring distribution. The expected population
 * after n generations is m^n for mean offspring m, but the actual size is a
 * random walk that can die out. The extinction probability is the smallest
 * root in [0, 1] of the probability generating function fixed-point equation
 * q = g(q). The process is subcritical, critical, or supercritical according
 * to whether m is below, equal to, or above one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations * population)
 *   Space: O(generations) for the displayed history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per generation shows its realized population.
 *   - The current generation is highlighted; an extinct run turns to error.
 *   - meta carries the population, expected size, mean, and q iterate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Small deterministic 32-bit generator (mulberry32). */
function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Probability generating function g(s) = sum p_k s^k. */
function generating(pmf: number[], s: number): number {
    return pmf.reduce((acc, probability, k) => acc + probability * Math.pow(s, k), 0);
}

/** Draw one offspring count from the pmf using a uniform sample. */
function drawOffspring(pmf: number[], u: number): number {
    let cumulative = 0;
    for (let k = 0; k < pmf.length; k += 1) {
        cumulative += pmf[k] ?? 0;
        if (u < cumulative) {
            return k;
        }
    }
    return Math.max(0, pmf.length - 1);
}

/** Build generation bars with the current generation highlighted. */
function makeBars(populations: number[], active: number): VisualEntity[] {
    return populations.map((population, index) => {
        let state: EntityState = "visited";
        if (index === active) {
            state = "comparing";
        } else if (population === 0) {
            state = "error";
        }
        return {
            id: `generation-${index}`,
            type: "bar" as const,
            label: `Z${index}=${population}`,
            value: population,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { generation: index, population },
        };
    });
}

/** The Galton-Watson generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            offspring?: number[];
            generations?: number;
            seed?: number;
            maxPopulation?: number;
        } | null) ?? {};
    const raw =
        Array.isArray(task.offspring) && task.offspring.length > 0
            ? task.offspring.filter(
                  (value): value is number =>
                      typeof value === "number" && Number.isFinite(value) && value >= 0,
              )
            : [0.3, 0.4, 0.2, 0.1];
    const mass = raw.reduce((acc, value) => acc + value, 0);
    const pmf = mass > 0 ? raw.map((value) => value / mass) : [1];
    const generations =
        typeof task.generations === "number"
            ? Math.max(1, Math.min(12, Math.floor(task.generations)))
            : 7;
    const seed = typeof task.seed === "number" && Number.isFinite(task.seed) ? task.seed : 11;
    const maxPopulation =
        typeof task.maxPopulation === "number"
            ? Math.max(1, Math.min(5000, Math.floor(task.maxPopulation)))
            : 400;
    const mean = pmf.reduce((acc, probability, k) => acc + probability * k, 0);

    const rng = makeRng(seed);
    const populations: number[] = [1];
    let step = 0;
    let capped = false;

    yield {
        stepNumber: step,
        entities: makeBars(populations, 0),
        edges: [],
        description: `Start with one individual; offspring distribution ${pmf.map((value) => value.toFixed(3)).join(", ")} has mean ${mean.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { generation: 0, population: 1, expected: 1, mean, extinctionProbability: 0 },
    };
    step += 1;

    for (let generation = 1; generation <= generations; generation += 1) {
        const previous = populations[generation - 1] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(populations, generation - 1),
            edges: [],
            description: `Generation ${generation}: ${previous} individuals reproduce.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                generation,
                population: previous,
                expected: Math.pow(mean, generation - 1),
                mean,
                extinctionProbability: 0,
            },
        };
        step += 1;

        let next = 0;
        for (let individual = 0; individual < previous; individual += 1) {
            next += drawOffspring(pmf, rng());
            if (next > maxPopulation) {
                next = maxPopulation;
                capped = true;
                break;
            }
        }

        yield {
            stepNumber: step,
            entities: makeBars(populations, generation - 1),
            edges: [],
            description: `Draw ${previous} offspring counts for generation ${generation}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                generation,
                population: next,
                drawn: previous,
                expected: Math.pow(mean, generation - 1),
                mean,
                extinctionProbability: 0,
                capped,
            },
        };
        step += 1;

        populations.push(next);
        yield {
            stepNumber: step,
            entities: makeBars(populations, generation),
            edges: [],
            description: `Generation ${generation} has population ${next}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                generation,
                population: next,
                expected: Math.pow(mean, generation),
                mean,
                extinctionProbability: 0,
                capped,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(populations, generation),
            edges: [],
            description: `Expected size is ${Math.pow(mean, generation).toFixed(3)}; realized size is ${next}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                generation,
                population: next,
                expected: Math.pow(mean, generation),
                mean,
                extinctionProbability: 0,
                capped,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(populations, generation),
            edges: [],
            description:
                next === 0
                    ? `Extinction check: the population died out at generation ${generation}.`
                    : `Extinction check: ${next} individuals remain, so continue.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                generation,
                population: next,
                expected: Math.pow(mean, generation),
                mean,
                extinctionProbability: 0,
                extinct: next === 0,
            },
        };
        step += 1;

        if (next === 0) {
            break;
        }
    }

    let q = 0;
    for (let iteration = 0; iteration < 8; iteration += 1) {
        q = generating(pmf, q);
        yield {
            stepNumber: step,
            entities: makeBars(populations, populations.length - 1),
            edges: [],
            description: `Fixed-point iteration ${iteration + 1}: q = g(q) = ${q.toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                generation: populations.length - 1,
                population: populations[populations.length - 1] ?? 0,
                expected: Math.pow(mean, populations.length - 1),
                mean,
                extinctionProbability: q,
            },
        };
        step += 1;
    }
    for (
        let iteration = 0;
        iteration < 500 && Math.abs(generating(pmf, q) - q) > 1e-13;
        iteration += 1
    ) {
        q = generating(pmf, q);
    }

    yield {
        stepNumber: step,
        entities: makeBars(populations, populations.length - 1),
        edges: [],
        description: `Done after ${populations.length - 1} generations: population ${populations[populations.length - 1] ?? 0}, mean offspring ${mean.toFixed(3)}, extinction probability ${q.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            generation: populations.length - 1,
            population: populations[populations.length - 1] ?? 0,
            expected: Math.pow(mean, populations.length - 1),
            mean,
            extinctionProbability: q,
            capped,
            done: true,
        },
    };
}

/** The Galton-Watson module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Family names used to die out or multiply by chance, and the same model describes epidemics, mutations, and neutron chains. Each generation replaces itself with a random number of children. Even when the average family size exceeds one, a run can still hit zero early, but the chance of that is a fixed number q that solves q = g(q), where g is the generating function of the offspring distribution.",
        invariants: [
            "The population is a nonnegative integer in every generation.",
            "Zero is absorbing: once the population is empty it stays empty.",
            "The expected population after n generations is the mean offspring raised to n.",
        ],
        correctness:
            "Conditioning on the first generation, extinction happens exactly when each of the Z1 families dies out, so q = E[q^{Z1}] = g(q) by independence. The smallest nonnegative root is the true extinction probability because the iterates starting from zero increase monotonically to it. The expectation identity E[Z_{n+1} | Z_n] = m Z_n gives E[Z_n] = m^n by induction, and the process is almost surely extinct when m is at most one and has positive survival chance when m exceeds one.",
        complexityRationale:
            "Each living individual costs one uniform draw and one pmf scan, so a generation with population Z costs O(Z * support) and the whole run is proportional to the total population. The history keeps one integer per generation, so space is linear in the number of generations.",
        uses: [
            "Epidemic outbreak and extinction modeling",
            "Population genetics and mutation accumulation",
            "Neutron chain reactions and cascade reliability",
        ],
        references: [
            "Galton and Watson, On the Probability of the Extinction of Families, Journal of the Anthropological Institute, 1875",
            "Athreya and Ney, Branching Processes, Springer, 1972",
        ],
        workedExample:
            "With offspring probabilities (0.3, 0.4, 0.2, 0.1) the mean is 1.1 and g(s) = 0.3 + 0.4s + 0.2s^2 + 0.1s^3. Iterating q = g(q) from zero converges to about 0.895, so even though the mean exceeds one, roughly 89.5 percent of runs eventually die out.",
    },
    id: "galton-watson-process",
    name: "Galton-Watson Process",
    category: "statistics-probability",
    complexity: { time: "O(generations * population)", space: "O(generations)" },
    defaultInput: { offspring: [0.3, 0.4, 0.2, 0.1], generations: 7, seed: 11, maxPopulation: 400 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize generation 0 with one individual and the offspring distribution",
        "for each generation until the cap",
        "sum them to get the next population",
        "iterate q = g(q) to estimate the extinction probability",
        "check whether the population died out and stop if so",
        "done: report the generation sizes and the extinction probability",
    ],
};

export default module;
