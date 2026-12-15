/**
 * splitting-method.ts - Subset Simulation for a Rare Event
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Crude Monte Carlo needs about one over the event probability samples to see
 * a rare event once. Splitting turns one rare event into a sequence of not so
 * rare conditional events. Starting from a sample of the input distribution,
 * it sets an intermediate level at a fixed quantile, keeps the samples above
 * that level, clones them back up to full population size, and perturbs each
 * clone with a Markov move that preserves the conditional distribution. Each
 * level contributes a factor p0, and the last level contributes the fraction
 * that actually crossed the target.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(stages * particles * sweeps * dimensions)
 *   Space: O(particles * dimensions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each bar is a histogram bin of particle scores.
 *   - Bins above the current level are sorted, the level bin is comparing,
 *     and the rest stay idle.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SplittingInput {
    dimensions?: number;
    threshold?: number;
    particles?: number;
    p0?: number;
    sweeps?: number;
    bins?: number;
    seed?: number;
}

function nextUniform(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

function score(vector: number[]): number {
    return vector.reduce((sum, value) => sum + value, 0);
}

function histogram(scores: number[], dimensions: number, bins: number): number[] {
    const counts = new Array<number>(bins).fill(0);
    for (const value of scores) {
        const bin = Math.min(bins - 1, Math.max(0, Math.floor((value / dimensions) * bins)));
        counts[bin] = (counts[bin] ?? 0) + 1;
    }
    return counts;
}

function makeBars(counts: number[], dimensions: number, level: number): VisualEntity[] {
    const bins = counts.length;
    return counts.map((count, i) => {
        const low = (i / bins) * dimensions;
        const high = ((i + 1) / bins) * dimensions;
        const state: EntityState = high <= level ? "sorted" : low <= level ? "comparing" : "idle";
        return {
            id: `bin-${i}`,
            type: "bar",
            label: `${low.toFixed(1)}-${high.toFixed(1)}: ${count}`,
            value: count,
            state,
            x: i,
            y: 0,
            width: 0.8,
            height: count,
            metadata: { bin: i, low, high, count },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SplittingInput | null) ?? {};
    const dimensions = Math.max(2, Math.min(12, Math.floor(Number(task.dimensions ?? 8)) || 8));
    const threshold = Math.max(0.5, Math.min(dimensions - 0.01, Number(task.threshold ?? 7.2) || 7.2));
    const particles = Math.max(50, Math.min(2000, Math.floor(Number(task.particles ?? 400)) || 400));
    const p0 = Math.max(0.05, Math.min(0.5, Number(task.p0 ?? 0.2) || 0.2));
    const sweeps = Math.max(1, Math.min(20, Math.floor(Number(task.sweeps ?? 3)) || 3));
    const bins = Math.max(4, Math.min(30, Math.floor(Number(task.bins ?? 12)) || 12));
    const rng = { s: Math.max(1, Math.floor(Number(task.seed ?? 99)) || 99) >>> 0 };

    let population: number[][] = Array.from({ length: particles }, () =>
        Array.from({ length: dimensions }, () => nextUniform(rng)),
    );
    const levels: number[] = [];
    let stage = 0;
    let estimate = 0;
    let finalFraction = 0;
    let step = 0;
    let scores = population.map(score);

    yield {
        stepNumber: step,
        entities: makeBars(histogram(scores, dimensions, bins), dimensions, -1),
        edges: [],
        description: `Draw ${particles} independent vectors in ${dimensions} dimensions and score each by its sum.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { stage: 0, level: -1, survivors: particles, estimate: 0, threshold, p0, counts: histogram(scores, dimensions, bins) },
    };
    step += 1;

    for (let guard = 0; guard < 60; guard += 1) {
        const sorted = [...scores].sort((a, b) => a - b);
        const index = Math.min(sorted.length - 1, Math.floor((1 - p0) * sorted.length));
        const level = sorted[index] ?? 0;
        levels.push(level);

        yield {
            stepNumber: step,
            entities: makeBars(histogram(scores, dimensions, bins), dimensions, level),
            edges: [],
            description: `Stage ${stage}: repeat while the target ${threshold.toFixed(2)} is not reached; the ${(1 - p0).toFixed(2)} quantile of the scores is the new level ${level.toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { stage, level, survivors: 0, estimate, threshold, p0, counts: histogram(scores, dimensions, bins) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(histogram(scores, dimensions, bins), dimensions, level),
            edges: [],
            description: `Sort the scores and take the p0 quantile: level ${level.toFixed(3)} leaves about ${Math.round(p0 * particles)} particles above it.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { stage, level, survivors: scores.filter((s) => s > level).length, estimate, threshold, p0, counts: histogram(scores, dimensions, bins) },
        };
        step += 1;

        if (level >= threshold) {
            finalFraction = scores.filter((s) => s >= threshold).length / particles;
            estimate = Math.pow(p0, stage) * finalFraction;
            break;
        }

        const survivors = population.filter((_, i) => scores[i]! > level);
        const pool = survivors.length > 0 ? survivors : [population[sorted.length - 1] ?? population[0]!];
        population = Array.from({ length: particles }, () => [...pool[Math.floor(nextUniform(rng) * pool.length)]!]);

        yield {
            stepNumber: step,
            entities: makeBars(histogram(scores, dimensions, bins), dimensions, level),
            edges: [],
            description: `Clone the ${survivors.length} survivors uniformly to refill all ${particles} slots.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { stage, level, survivors: survivors.length, estimate, threshold, p0, counts: histogram(scores, dimensions, bins) },
        };
        step += 1;

        for (const particle of population) {
            for (let sweep = 0; sweep < sweeps; sweep += 1) {
                const coordinate = Math.floor(nextUniform(rng) * dimensions);
                const proposal = nextUniform(rng);
                const previous = particle[coordinate] ?? 0;
                particle[coordinate] = proposal;
                if (score(particle) <= level) particle[coordinate] = previous;
            }
        }
        scores = population.map(score);
        stage += 1;
        estimate = Math.pow(p0, stage);

        yield {
            stepNumber: step,
            entities: makeBars(histogram(scores, dimensions, bins), dimensions, level),
            edges: [],
            description: `Move each clone with ${sweeps} coordinate Metropolis updates, accepting only proposals that stay above ${level.toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { stage, level, survivors: particles, estimate, threshold, p0, counts: histogram(scores, dimensions, bins) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(histogram(scores, dimensions, bins), dimensions, threshold),
        edges: [],
        description: `The level passed the target, so stop and count the final survivors: ${(finalFraction * particles).toFixed(0)} of ${particles} crossed ${threshold.toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { stage, level: threshold, survivors: Math.round(finalFraction * particles), estimate, threshold, p0, counts: histogram(scores, dimensions, bins) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(histogram(scores, dimensions, bins), dimensions, threshold),
        edges: [],
        description: `Multiply the conditional probabilities: ${p0.toFixed(2)} to the ${stage} times ${finalFraction.toFixed(5)} gives ${estimate.toExponential(3)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { stage, level: threshold, estimate, finalFraction, threshold, p0, levels: [...levels], counts: histogram(scores, dimensions, bins) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(histogram(scores, dimensions, bins), dimensions, threshold),
        edges: [],
        description: `Done: estimated P(sum > ${threshold.toFixed(2)}) = ${estimate.toExponential(3)} after ${levels.length} levels.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { stage, level: threshold, estimate, finalFraction, threshold, p0, levels: [...levels], counts: histogram(scores, dimensions, bins) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If an event happens once in a million tries, a million samples usually see it zero or one times. Splitting avoids that by lowering the bar: first estimate how often the score exceeds a modest level, then, among those samples only, how often it exceeds a higher level, and so on. Each conditional probability is a reasonable fraction like one fifth, so a few hundred samples per level are enough, and multiplying the conditional fractions gives the tiny overall probability.",
        invariants: [
            "Every stage estimates a conditional probability given the previous level.",
            "The Markov move leaves the uniform distribution conditioned on score above the level invariant.",
            "The final estimate equals p0 raised to the number of completed levels times the final crossing fraction.",
        ],
        correctness:
            "Write the target event as the intersection of nested sets defined by increasing levels. By the chain rule the target probability is the product of the conditional probabilities of each set given the previous one. At each level the fraction of samples above it estimates the next conditional probability because the clones are distributed according to the previous conditional distribution. The coordinate update is a Metropolis-Hastings step whose target is uniform on the level set and whose proposal is symmetric, so it has acceptance probability one whenever the proposal stays in the set and zero otherwise.",
        complexityRationale:
            "Each stage scans the particles, performs a resampling pass, and runs sweeps times dimensions coordinate updates per particle, so a stage costs O(particles * sweeps * dimensions). The number of stages grows only logarithmically in the inverse event probability. Storing the population takes O(particles * dimensions) space.",
        uses: [
            "Rare-event probability estimation in reliability and risk analysis",
            "Failure probability of engineering systems with many random inputs",
            "Rare-event simulation in finance and queueing networks",
        ],
        references: [
            "Au and Beck, Estimation of Small Failure Probabilities in High Dimensions by Subset Simulation, Probabilistic Engineering Mechanics 2001",
            "Kahn and Harris, Estimation of Particle Transmission by Random Sampling, National Bureau of Standards Applied Mathematics Series 1951",
            "Rubino and Tuffin (editors), Rare Event Simulation using Monte Carlo Methods, Wiley 2009",
        ],
        workedExample:
            "For eight independent uniforms the exact probability that the sum exceeds 7.2 is about 4.2 times ten to the minus six. With 400 particles and p0 = 0.2 the method needs roughly six levels, each estimated from the fraction above the previous level, and then counts how many of the final particles cross 7.2. The product of the six factors is the reported estimate.",
    },
    id: "splitting-method",
    name: "Splitting Method (Subset Simulation)",
    category: "statistics-probability",
    complexity: { time: "O(stages * particles * sweeps * dimensions)", space: "O(particles * dimensions)" },
    defaultInput: { dimensions: 8, threshold: 7.2, particles: 400, p0: 0.2, sweeps: 3, bins: 12, seed: 99 },
    visualType: "array",
    run,
    pseudocode: [
        "draw N independent samples and score them",
        "repeat until the target threshold is reached",
        "sort the scores and take the p0 quantile as the next level",
        "clone surviving samples uniformly to refill the population",
        "move each clone with a coordinate Metropolis update that stays above the level",
        "if the level passes the target, stop and count the final survivors",
        "multiply the conditional probabilities to estimate the rare probability",
        "done: report the estimate and the level sequence",
    ],
};

export default module;
