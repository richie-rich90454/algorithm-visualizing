/**
 * novelty-search.ts – Novelty Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Novelty search is a quality-diversity algorithm that ignores the objective
 * and rewards behaving differently. Every evaluated individual is archived by
 * its behavior descriptor, and an individual's score is the mean distance to
 * its k nearest archived behaviors. The most novel half of the population
 * survives, mutates, and refills the population. On deceptive problems this
 * keeps the search from collapsing onto a local optimum, because a new region
 * is rewarding even before it improves the objective.
 *
 * The demo searches the unit square, so the behavior descriptor is simply the
 * two coordinates of each individual.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(g · p · (a log a + k)) for g generations, population p, archive a
 *   Space: O(g · p) for the archive
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per individual, labeled with its novelty score.
 *   - Survivors are GREEN (sorted); the rest are idle.
 *   - Metadata carries the generation, archive size, best and mean novelty,
 *     and the flat coordinates of the population and archive.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic for a fixed seed.
 *   - The archive never shrinks, so novelty is measured against all history.
 *   - Selection pressure is diversity, not objective value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface NoveltyInput {
    seed?: number;
    generations?: number;
    population?: number;
    mutation?: number;
    neighbors?: number;
}

/** Small deterministic PRNG so runs can be replayed. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Standard normal sample via Box-Muller. */
function gaussian(random: () => number): number {
    const u = Math.max(random(), 1e-12);
    const v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Read and clamp the experiment parameters. */
function normalize(input: unknown): Required<NoveltyInput> {
    const task = (input as NoveltyInput | null) ?? {};
    const population = Math.max(4, Math.min(12, Math.floor(task.population ?? 8)));
    return {
        seed: Math.floor(task.seed ?? 7),
        generations: Math.max(1, Math.min(16, Math.floor(task.generations ?? 8))),
        population: population % 2 === 0 ? population : population + 1,
        mutation: Math.max(0.01, Math.min(0.5, task.mutation ?? 0.15)),
        neighbors: Math.max(1, Math.min(5, Math.floor(task.neighbors ?? 3))),
    };
}

/** Mean distance to the k nearest archived behaviors. */
function novelty(point: Point, archive: Point[], k: number): number {
    if (archive.length === 0) {
        return 1;
    }
    const distances = archive
        .map(([x, y]) => Math.hypot(point[0] - x, point[1] - y))
        .sort((a, b) => a - b);
    const count = Math.min(k, distances.length);
    let sum = 0;
    for (let i = 0; i < count; i += 1) {
        sum += distances[i] as number;
    }
    return sum / count;
}

/** Flatten points for the frame metadata. */
function flatten(points: Point[]): number[] {
    return points.flatMap(([x, y]) => [x, y]);
}

/** Bars for the population's novelty scores. */
function makeBars(scores: number[], selected: Set<number>): VisualEntity[] {
    return scores.map((score, index) => {
        const state: EntityState = selected.has(index) ? "sorted" : "idle";
        return {
            id: `individual-${index}`,
            type: "bar",
            label: score.toFixed(3),
            value: score,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, novelty: score, selected: selected.has(index) },
        };
    });
}

/** The novelty search generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { seed, generations, population: size, mutation, neighbors } = normalize(input);
    const random = mulberry32(seed);

    let population: Point[] = Array.from({ length: size }, () => [random(), random()] as Point);
    const archive: Point[] = [];
    let scores: number[] = population.map(() => 0);
    let selected = new Set<number>();
    let generation = 0;
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const best = scores.length > 0 ? Math.max(...scores) : 0;
        const mean =
            scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0;
        return {
            stepNumber: step++,
            entities: makeBars(scores, selected),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                generation,
                generations,
                archiveSize: archive.length,
                bestNovelty: best,
                meanNovelty: mean,
                selected: selected.size,
                neighbors,
                population: flatten(population),
                archive: flatten(archive),
                ...extra,
            },
        };
    };

    yield frame(0, `Random population of ${size} individuals; the archive starts empty.`);

    for (let g = 0; g < generations; g += 1) {
        generation = g + 1;
        yield frame(
            1,
            `Generation ${generation}: evaluating ${size} individuals in the unit square.`,
        );

        const snapshot = [...archive];
        scores = population.map((point) => novelty(point, snapshot, neighbors));
        selected = new Set<number>();
        yield frame(2, `Novelty scored against ${snapshot.length} archived behavior(s).`);

        const ranking = scores
            .map((score, index) => ({ score, index }))
            .sort((a, b) => b.score - a.score || a.index - b.index);
        const survivors = ranking.slice(0, Math.floor(size / 2)).map((entry) => entry.index);
        selected = new Set(survivors);
        yield frame(3, `Keeping the ${survivors.length} most novel individual(s).`);

        archive.push(...population);
        const nextPopulation: Point[] = survivors.map((index) => {
            const [x, y] = population[index] as Point;
            return [
                Math.max(0, Math.min(1, x + mutation * gaussian(random))),
                Math.max(0, Math.min(1, y + mutation * gaussian(random))),
            ];
        });
        while (nextPopulation.length < size) {
            nextPopulation.push([random(), random()]);
        }
        population = nextPopulation;
        scores = population.map((point) => novelty(point, archive, neighbors));
        yield frame(4, `Mutated the survivors and archived ${size} new behavior(s).`);
    }

    selected = new Set(population.map((_, index) => index));
    yield frame(
        5,
        `Done after ${generations} generation(s) with ${archive.length} archived behavior(s).`,
    );
}

/** The novelty search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If the objective is deceptive, following it can trap the search in a bad region. Novelty search instead rewards points that are far from everything already tried, so the population keeps exploring. Once a genuinely new region is found, other algorithms can exploit it, but the exploration itself never needs the objective.",
        invariants: [
            "The archive only grows, so a behavior is never forgotten.",
            "An individual's novelty is nonnegative and at most the diameter of the search space.",
            "Selection keeps exactly half of the population before mutation.",
        ],
        correctness:
            "Novelty is a well-defined function of the population and the archive, and the archive is a set of previously evaluated behaviors. Because selection is deterministic given the scores, and mutation is driven by a seeded generator, the whole run is reproducible. The algorithm is a heuristic, so correctness means that it faithfully implements the diversity pressure, not that it finds a global optimum.",
        complexityRationale:
            "For each of p individuals we compute a distances to the archive and sort them, costing O(a log a) per individual, then average k of them. Across g generations with an archive of up to g · p points this is O(g · p · (a log a + k)) time. The archive stores g · p points, giving O(g · p) space.",
        uses: [
            "Escaping deceptive local optima in reinforcement learning",
            "Exploring design spaces where the objective is expensive or misleading",
            "Generating diverse behaviors for games and robotics",
        ],
        references: [
            "J. Lehman and K. O. Stanley, Abandoning Objectives: Evolution Through the Search for Novelty Alone, Evolutionary Computation, 2011",
            "J.-B. Mouret and S. Doncieux, Encouraging Behavioral Diversity in Evolutionary Robotics, Evolutionary Computation, 2012",
            "J. Lehman and K. O. Stanley, Exploiting Open-Endedness to Solve Problems Through the Search for Novelty, ALIFE 2008",
        ],
        workedExample:
            "With an empty archive every individual scores 1, so the first generation selects by index tie-breaking and mutates half of the population. After that, an individual in an empty corner of the unit square has large distances to the archive and scores high, while a cluster of similar points scores low. The archive therefore fills the space instead of concentrating around one peak.",
    },
    id: "novelty-search",
    name: "Novelty Search",
    category: "searching",
    complexity: { time: "O(g · p · a log a)", space: "O(g · p)" },
    defaultInput: { seed: 7, generations: 8, population: 8, mutation: 0.15, neighbors: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a random population and an empty archive",
        "for each generation: evaluate every individual in the search space",
        "score novelty as the mean distance to its k nearest archived behaviors",
        "keep the most novel half of the population",
        "mutate the survivors to refill the population and archive the old behaviors",
        "done: the archive and the final population summarize the search",
    ],
};

export default module;
