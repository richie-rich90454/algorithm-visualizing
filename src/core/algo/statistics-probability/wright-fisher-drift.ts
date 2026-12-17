/**
 * wright-fisher-drift.ts - Wright-Fisher Genetic Drift
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Wright-Fisher model tracks the number of copies of an allele in a
 * population of fixed size N. Each generation is formed by sampling N
 * individuals with replacement, so the next count is a binomial draw with N
 * trials and success probability equal to the current frequency. Allele
 * frequencies drift at random, and the states zero and N are absorbing: once
 * the allele is lost or fixed it never changes again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations * N) for the N Bernoulli draws per generation
 *   Space: O(generations) for the recorded frequency path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per generation shows the allele frequency.
 *   - The current generation is highlighted; fixation is green and loss is red.
 *   - meta carries the count path, frequencies, and fixation flags.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Draw one bar per recorded generation. */
function makeBars(counts: number[], population: number): VisualEntity[] {
    return counts.map((count, index) => {
        const frequency = population > 0 ? count / population : 0;
        let state: EntityState = "visited";
        if (index === counts.length - 1) {
            state = "comparing";
        } else if (count === 0) {
            state = "error";
        } else if (count === population) {
            state = "sorted";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${count}/${population}`,
            value: frequency,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, count, frequency },
        };
    });
}

/** The Wright-Fisher generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            population?: number;
            initialCount?: number;
            generations?: number;
            seed?: number;
        } | null) ?? {};
    const N = Math.max(1, Math.floor(Number(task.population ?? 20)) || 20);
    const k0 = Math.min(N, Math.max(0, Math.floor(Number(task.initialCount ?? 5))));
    const generations = Math.max(1, Math.floor(Number(task.generations ?? 10)) || 10);
    const seed = Math.floor(Number(task.seed ?? 3)) || 3;
    const rng = makeRng(seed);

    const counts: number[] = [k0];
    let step = 0;

    const metaNow = (generation: number, p: number, draw: number) => ({
        population: N,
        generations,
        seed,
        generation,
        p,
        draw,
        counts: [...counts],
        frequencies: counts.map((count) => count / N),
        fixed: (counts[counts.length - 1] ?? 0) === N,
        lost: (counts[counts.length - 1] ?? 0) === 0,
    });

    yield {
        stepNumber: step,
        entities: makeBars(counts, N),
        edges: [],
        description: `Start with ${k0} of ${N} allele copies.`,
        codeLineNumber: 0,
        layout: "array",
        meta: metaNow(0, k0 / N, k0),
    };
    step += 1;

    for (let generation = 1; generation <= generations; generation += 1) {
        const p = (counts[generation - 1] ?? 0) / N;

        yield {
            stepNumber: step,
            entities: makeBars(counts, N),
            edges: [],
            description: `Generation ${generation}: allele frequency p = ${p.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: metaNow(generation, p, -1),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(counts, N),
            edges: [],
            description: `Begin generation ${generation} of ${generations}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: metaNow(generation, p, -1),
        };
        step += 1;

        let next = 0;
        for (let i = 0; i < N; i += 1) {
            if (rng() < p) {
                next += 1;
            }
        }

        counts.push(next);
        const frequency = next / N;

        yield {
            stepNumber: step,
            entities: makeBars(counts, N),
            edges: [],
            description: `Drew ${next} copies from a binomial with N = ${N} and p = ${p.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: metaNow(generation, p, next),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(counts, N),
            edges: [],
            description: `Record the new frequency ${frequency.toFixed(4)} in the path.`,
            codeLineNumber: 3,
            layout: "array",
            meta: metaNow(generation, p, next),
        };
        step += 1;

        const fixed = next === N;
        const lost = next === 0;

        yield {
            stepNumber: step,
            entities: makeBars(counts, N),
            edges: [],
            description: fixed
                ? `The allele reached ${N} copies and is fixed.`
                : lost
                  ? `The allele reached zero copies and is lost.`
                  : `Count ${next} is neither zero nor ${N}, so the allele persists.`,
            codeLineNumber: 3,
            layout: "array",
            meta: metaNow(generation, p, next),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(counts, N),
            edges: [],
            description:
                fixed || lost
                    ? `The state is absorbing; later draws stay at ${next}.`
                    : `Continue to the next generation with count ${next}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: metaNow(generation, p, next),
        };
        step += 1;
    }

    const last = counts[counts.length - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeBars(counts, N),
        edges: [],
        description: `Done after ${generations} generations: final frequency ${(last / N).toFixed(4)} (${last === N ? "fixed" : last === 0 ? "lost" : "still segregating"}).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...metaNow(generations, last / N, last), done: true },
    };
}

/** The Wright-Fisher drift module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In a small population, chance alone changes how common an allele is. Each generation is a fresh random sample of the parents, so the frequency wanders like a ball on a hill with no slope. Eventually it falls into one of the two absorbing ends: every copy is the allele, or none is.",
        invariants: [
            "The count stays between zero and the population size.",
            "Zero and N are absorbing: the binomial draw returns the same value at those frequencies.",
            "The expected frequency one generation ahead equals the current frequency.",
        ],
        correctness:
            "Sampling N individuals with replacement from a pool with frequency p gives exactly a binomial distribution for the next count, so the transition probabilities are correct by construction. The expected next count is N p, which makes the frequency a martingale. Bounded martingales converge, and the only reachable absorbing states are zero and N, so the allele eventually fixes or is lost with probabilities equal to its starting frequency and its complement.",
        complexityRationale:
            "Each generation performs N Bernoulli draws, so the run is O(generations times N). Storing the frequency path is O(generations).",
        uses: [
            "Teaching how genetic drift acts in small populations",
            "Estimating fixation times in population genetics",
            "Modeling neutral evolution and effective population size",
        ],
        references: [
            "Wright, Evolution in Mendelian Populations, 1931",
            "Fisher, The Genetical Theory of Natural Selection, 1930",
            "Ewens, Mathematical Population Genetics, Chapter 3",
        ],
        workedExample:
            "With N = 20 and five copies, the frequency is 0.25. A binomial draw of twenty individuals with success 0.25 might return six copies, moving the frequency to 0.30. If a later draw returns zero, the allele is lost and every following generation stays at zero.",
    },
    id: "wright-fisher-drift",
    name: "Wright-Fisher Genetic Drift",
    category: "statistics-probability",
    complexity: { time: "O(generations * N)", space: "O(generations)" },
    defaultInput: { population: 20, initialCount: 5, generations: 10, seed: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start with population size N and k copies of the allele",
        "compute the allele frequency p = k / N",
        "draw the next count from a binomial with N trials and success p",
        "if the count is 0 or N the allele is lost or fixed",
        "otherwise continue with the new count",
        "done: report the final frequency and fixation status",
    ],
};

export default module;
