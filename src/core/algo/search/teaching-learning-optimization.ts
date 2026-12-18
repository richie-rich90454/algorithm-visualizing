/**
 * teaching-learning-optimization.ts - Teaching-Learning-Based Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TLBO models a classroom with no algorithm-specific parameters. Each learner
 * is a candidate solution. In the teacher phase the best learner (the teacher)
 * pulls the class mean toward itself:
 *
 *     difference = rand · (teacher - TF · mean),   TF ∈ {1, 2}
 *     x_i ← x_i + difference   (kept only if it improves)
 *
 * In the learner phase every learner also exchanges knowledge with a random
 * peer, moving toward a better peer or away from a worse one. Here each
 * learner is a one-dimensional position minimizing
 *
 *     f(x) = (x - 3)² + 0.5   on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · learners) per phase, so O(iterations · learners)
 *   Space: O(learners) for the population
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per learner, at its current position.
 *   - The teacher is GREEN (sorted), the learner under change YELLOW
 *     (comparing), and a peer PINK (highlight).
 *   - An accepted candidate flashes RED (swapped).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value: Math.round(value * 100) / 100,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** A tiny deterministic linear congruential generator. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function clampInt(value: unknown, fallback: number, low: number, high: number): number {
    const number =
        typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
    return Math.max(low, Math.min(high, number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { learners?: number; iterations?: number; seed?: number } | null) ?? {};
    const learners = clampInt(cfg.learners, 6, 3, 12);
    const iterations = clampInt(cfg.iterations, 20, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const low = 0;
    const high = 10;
    const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

    const positions = Array.from({ length: learners }, () => low + rnd() * (high - low));
    let evaluations = learners;
    let iteration = 0;
    let step = 0;

    const bestIndex = (): number => {
        let best = 0;
        for (let index = 1; index < positions.length; index += 1) {
            if (objective(positions[index] as number) < objective(positions[best] as number)) {
                best = index;
            }
        }
        return best;
    };
    const mean = (): number =>
        positions.reduce((total, value) => total + value, 0) / positions.length;

    let bestValue = objective(positions[bestIndex()] as number);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(positions, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            best: Math.round((positions[bestIndex()] as number) * 100) / 100,
            bestObjective: Math.round(bestValue * 1000) / 1000,
            iteration,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), `Seeded ${learners} learners in [0, 10].`, 0, { learners });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[bestIndex(), "sorted"]]),
        `Class mean is ${mean().toFixed(2)}; the teacher starts at x = ${(positions[bestIndex()] as number).toFixed(2)}.`,
        1,
        { teacher: bestIndex() },
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const teacherIndex = bestIndex();
        const teacher = positions[teacherIndex] as number;
        const classMean = mean();
        const teachingFactor = rnd() < 0.5 ? 1 : 2;
        yield frame(
            new Map<number, EntityState>([[teacherIndex, "sorted"]]),
            `Iteration ${iteration}: teacher = ${teacher.toFixed(2)}, mean = ${classMean.toFixed(2)}, TF = ${teachingFactor}.`,
            2,
            { teachingFactor },
        );
        step += 1;

        for (let i = 0; i < learners; i += 1) {
            const difference = rnd() * (teacher - teachingFactor * classMean);
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [teacherIndex, "sorted"],
                ]),
                `Learner #${i} computes a difference of ${difference.toFixed(3)} from the teacher.`,
                3,
                { learner: i },
            );
            step += 1;

            const before = positions[i] as number;
            const candidate = Math.max(low, Math.min(high, before + difference));
            evaluations += 1;
            const improved = objective(candidate) < objective(before);
            if (improved) {
                positions[i] = candidate;
                bestValue = Math.min(bestValue, objective(candidate));
            }
            yield frame(
                new Map<number, EntityState>([[i, improved ? "swapped" : "active"]]),
                improved
                    ? `Learner #${i} improved from ${before.toFixed(2)} to ${candidate.toFixed(2)}.`
                    : `Learner #${i} rejected ${candidate.toFixed(2)} and stays at ${before.toFixed(2)}.`,
                4,
                { learner: i },
            );
            step += 1;
        }

        for (let i = 0; i < learners; i += 1) {
            let j = Math.floor(rnd() * learners);
            if (j === i) {
                j = (j + 1) % learners;
            }
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [j, "highlight"],
                ]),
                `Learner #${i} compares notes with peer #${j}.`,
                5,
                { learner: i, peer: j },
            );
            step += 1;

            const base = positions[i] as number;
            const other = positions[j] as number;
            const candidate =
                objective(base) < objective(other)
                    ? base + rnd() * (base - other)
                    : base + rnd() * (other - base);
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [j, "highlight"],
                ]),
                `Candidate ${candidate.toFixed(2)} is ${objective(base) < objective(other) ? "away from the weaker peer" : "toward the stronger peer"}.`,
                5,
                { learner: i, peer: j },
            );
            step += 1;

            const clamped = Math.max(low, Math.min(high, candidate));
            evaluations += 1;
            const accepted = objective(clamped) < objective(base);
            if (accepted) {
                positions[i] = clamped;
            }
            const newBest = bestIndex();
            bestValue = Math.min(bestValue, objective(positions[newBest] as number));
            yield frame(
                new Map<number, EntityState>([
                    [i, accepted ? "swapped" : "active"],
                    [newBest, "sorted"],
                ]),
                accepted
                    ? `Learner #${i} moved to ${clamped.toFixed(2)}; best is now f = ${bestValue.toFixed(3)}.`
                    : `Learner #${i} keeps ${base.toFixed(2)}; best is still f = ${bestValue.toFixed(3)}.`,
                5,
                { learner: i },
            );
            step += 1;
        }
    }

    iteration = iterations;
    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Finished after ${evaluations} evaluations; best is x = ${(positions[bestIndex()] as number).toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A class improves in two ways. The teacher raises everyone toward a better average, and then students compare with each other so the weaker one copies the stronger. No tuning constants are needed beyond the teaching factor.",
        invariants: [
            "A learner changes only when the candidate has a strictly better objective.",
            "Every position remains inside the search interval.",
            "The recorded best objective never increases.",
        ],
        correctness:
            "Both phases accept only strict improvements, so each learner's objective is non-increasing and the best learner can only get better. On a unimodal function the teacher moves the mean toward the optimum while peer comparisons spread the class around it; the sequence of best values therefore converges to the minimum.",
        complexityRationale:
            "The teacher phase touches each learner once and the learner phase touches each learner once, both O(learners) per iteration, giving O(iterations · learners). The population, mean, and a few scalars are the only storage, O(learners).",
        uses: [
            "Mechanical and structural design with continuous variables",
            "Hyperparameter tuning when a gradient-free, parameter-light method is wanted",
            "Teaching a class of small solvers that share information",
        ],
        references: [
            "Rao, Savsani, and Vakharia, Teaching-Learning-Based Optimization: A Novel Method for Constrained Mechanical Design Optimization Problems, Computer-Aided Design, 2011",
            "Rao, Review of Applications of TLBO Algorithm, Scientia Iranica, 2016",
        ],
        workedExample:
            "With three learners at 1, 5, and 9 the teacher is 1 (the best, since the target is 3) and the mean is 5. With TF = 1 and rand = 0.5 the difference is 0.5 · (1 - 5) = -2, pulling the mean down. The learner at 9 becomes 7, then compares with the learner at 1 and moves further left.",
    },
    id: "teaching-learning-optimization",
    name: "Teaching-Learning-Based Optimization",
    category: "searching",
    complexity: { time: "O(iterations · learners)", space: "O(learners)" },
    defaultInput: { learners: 6, iterations: 20, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize each learner with a random position in [lo, hi]",
        "evaluate f(x_i); teacher ← best learner; mean ← average position",
        "teaching factor TF ← 1 or 2 at random",
        "for each learner i: difference ← rand·(teacher - TF·mean)",
        "candidate ← clamp(x_i + difference); replace x_i if f(candidate) < f(x_i)",
        "for each learner i: pick a different learner j, form the candidate x_i + rand·(x_i - x_j) if i is better or x_i + rand·(x_j - x_i) otherwise, replace x_i if it improves, and recompute teacher and mean",
        "done: return the teacher (best learner)",
    ],
};

export default module;
