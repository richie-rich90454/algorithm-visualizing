/**
 * harris-hawks-optimization.ts - Harris Hawks Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Models the cooperative hunting of Harris hawks around a rabbit (the best
 * position found). The energy
 *
 *     E = 2·E0·(1 - t/T),   E0 ∈ [-1, 1]
 *
 * decides the phase: explore while |E| ≥ 1, soft besiege while |E| ≥ 0.5, and
 * hard besiege otherwise, with a dive attempt inside the besiege phases.
 * Minimizes f(x) = (x - 3)² + 0.5 on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · hawks)
 *   Space: O(hawks) for the flock
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per hawk at its current position.
 *   - The rabbit is GREEN (sorted).
 *   - The hawk being updated is YELLOW (comparing).
 *   - A hawk that improves the rabbit flashes RED (swapped).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const LOW = 0;
const HIGH = 10;
const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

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
    const cfg = (input as { hawks?: number; iterations?: number; seed?: number } | null) ?? {};
    const hawks = clampInt(cfg.hawks, 8, 3, 14);
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const positions = Array.from({ length: hawks }, () => LOW + rnd() * (HIGH - LOW));
    let evaluations = hawks;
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

    let rabbit = positions[bestIndex()] as number;
    let rabbitValue = objective(rabbit);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(positions, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            rabbit: Math.round(rabbit * 100) / 100,
            rabbitObjective: Math.round(rabbitValue * 1000) / 1000,
            iteration,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), `Seed ${hawks} hawks in [${LOW}, ${HIGH}].`, 0, { hawks });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[bestIndex(), "sorted"]]),
        `Rabbit starts at x = ${rabbit.toFixed(2)} with f = ${rabbitValue.toFixed(3)}.`,
        1,
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const e0 = 2 * rnd() - 1;
        const energy = 2 * e0 * (1 - iteration / iterations);
        const mean = positions.reduce((sum, value) => sum + value, 0) / hawks;
        yield frame(
            new Map(),
            `E0 = ${e0.toFixed(3)}, so the energy E = ${energy.toFixed(3)}.`,
            2,
            {
                e0,
                energy,
            },
        );
        step += 1;

        for (let i = 0; i < hawks; i += 1) {
            const before = positions[i] as number;
            let candidate: number;

            if (Math.abs(energy) >= 1) {
                const j = Math.floor(rnd() * hawks);
                const other = positions[j] as number;
                const r1 = rnd();
                const r2 = rnd();
                const r3 = rnd();
                const r4 = rnd();
                candidate =
                    r1 >= 0.5
                        ? other - Math.abs(other - 2 * r2 * before)
                        : rabbit - mean - r3 * (LOW + r4 * (HIGH - LOW));
                yield frame(
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [j, "highlight"],
                        [bestIndex(), "sorted"],
                    ]),
                    r1 >= 0.5
                        ? `Explore: hawk ${i} jumps around random hawk ${j}.`
                        : `Explore: hawk ${i} moves relative to the rabbit and the flock mean.`,
                    2,
                    { hawk: i, randomHawk: j, r1 },
                );
                step += 1;
            } else {
                if (Math.abs(energy) >= 0.5) {
                    candidate = rabbit - energy * Math.abs(rabbit - before);
                    yield frame(
                        new Map<number, EntityState>([
                            [i, "comparing"],
                            [bestIndex(), "sorted"],
                        ]),
                        `Soft besiege: hawk ${i} circles the rabbit with |E| = ${Math.abs(energy).toFixed(3)}.`,
                        2,
                        { hawk: i, energy },
                    );
                } else {
                    candidate = rabbit - energy * Math.abs(rabbit - mean);
                    yield frame(
                        new Map<number, EntityState>([
                            [i, "comparing"],
                            [bestIndex(), "sorted"],
                        ]),
                        `Hard besiege: hawk ${i} closes in using the flock mean.`,
                        2,
                        { hawk: i, energy },
                    );
                }
                step += 1;

                const q = rnd();
                const y = rabbit - energy * Math.abs(rabbit - before);
                const dive = q >= 0.5 ? y + rnd() * (HIGH - LOW) * 0.1 : y;
                candidate = objective(y) < objective(before) ? y : dive;
                yield frame(
                    new Map<number, EntityState>([[i, "comparing"]]),
                    q >= 0.5
                        ? `Dive check (q = ${q.toFixed(3)}): try a perturbed leapfrog position.`
                        : `Dive check (q = ${q.toFixed(3)}): keep the direct besiege position.`,
                    3,
                    { hawk: i, q },
                );
                step += 1;
            }

            const clamped = Math.max(LOW, Math.min(HIGH, candidate));
            positions[i] = clamped;
            evaluations += 1;
            yield frame(
                new Map<number, EntityState>([[i, "active"]]),
                `Clamp and evaluate ${clamped.toFixed(2)}: f = ${objective(clamped).toFixed(3)}.`,
                4,
                { hawk: i, candidate: Math.round(clamped * 100) / 100 },
            );
            step += 1;

            const improved = objective(clamped) < rabbitValue;
            if (improved) {
                rabbit = clamped;
                rabbitValue = objective(clamped);
            }
            yield frame(
                new Map<number, EntityState>([[i, improved ? "swapped" : "idle"]]),
                improved
                    ? `Hawk ${i} improves the rabbit to x = ${rabbit.toFixed(2)}.`
                    : `Hawk ${i} does not beat the rabbit at x = ${rabbit.toFixed(2)}.`,
                5,
                { hawk: i, improved },
            );
            step += 1;
        }

        yield frame(
            new Map<number, EntityState>([[bestIndex(), "sorted"]]),
            `Flock updated; rabbit is x = ${rabbit.toFixed(2)}.`,
            5,
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Done after ${evaluations} evaluations: rabbit = ${rabbit.toFixed(2)}, f = ${rabbitValue.toFixed(3)}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Harris hawks surround a rabbit from several directions and switch between scanning widely and closing in. A single energy value drives that switch: large energy means explore, moderate energy means circle softly, small energy means tighten the siege. A short dive check lets a hawk try a sharper position before committing.",
        invariants: [
            "Every hawk position stays inside [0, 10] after clamping.",
            "The recorded rabbit objective never increases.",
            "The energy magnitude tends to shrink because (1 - t/T) decreases, although the random E0 can make one iteration larger than the last.",
        ],
        correctness:
            "The rabbit stores the best position evaluated so far, so it is the best solution returned at termination. Exploration keeps the flock from collapsing too early, and the besiege formulas are contractions toward the rabbit whose step size scales with the remaining energy, so the search refines as the budget runs out.",
        complexityRationale:
            "Each iteration updates n hawks with constant work per hawk plus a linear scan for the best index, so O(iterations · hawks). Only the flock and a few scalars are stored, O(hawks).",
        uses: [
            "Global optimization of multimodal benchmark functions",
            "Engineering design problems with black-box objectives",
            "Teaching phase-switching in nature-inspired search",
        ],
        references: [
            "Heidari, Mirjalili, Faris, Aljarah, Mafarja, and Chen, Harris hawks optimization: Algorithm and applications, Future Generation Computer Systems, 2019",
            "Yang, Nature-Inspired Optimization Algorithms, Elsevier, 2014",
        ],
        workedExample:
            "With rabbit at 3, hawk at 5, and E = 0.6, soft besiege gives 3 - 0.6·|3 - 5| = 1.8, moving the hawk past the rabbit to the other side. With E = 0.2 and mean 6, hard besiege gives 3 - 0.2·|3 - 6| = 2.4.",
    },
    id: "harris-hawks-optimization",
    name: "Harris Hawks Optimization",
    category: "searching",
    complexity: { time: "O(iterations · hawks)", space: "O(hawks)" },
    defaultInput: { hawks: 8, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize hawks at random positions in [lo, hi]",
        "rabbit ← position of the best hawk",
        "for each iteration: E0 ← 2·rand() - 1; E ← 2·E0·(1 - t/T); if |E| ≥ 1 explore around a random hawk and the flock mean, else if |E| ≥ 0.5 soft besiege around the rabbit, else hard besiege using the mean",
        "with probability q, check a dive (leapfrog) position",
        "clamp each candidate to [lo, hi] and evaluate it",
        "update the rabbit when a hawk improves on it; repeat until the iteration budget is spent",
        "done: return the rabbit position",
    ],
};

export default module;
