/**
 * flower-pollination.ts - Flower Pollination Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FPA models the two ways flowers exchange pollen. With probability p a flower
 * pollinates globally, jumping toward the best flower with a heavy-tailed
 * Lévy step; otherwise it pollinates locally by mixing two nearby flowers:
 *
 *     global: x_i ← x_i + L · (best - x_i)
 *     local:  x_i ← x_i + rand · (x_j - x_k)
 *
 * The Lévy step makes long jumps common enough to escape local minima while
 * most jumps stay short. Here each flower is a one-dimensional position
 * minimizing
 *
 *     f(x) = (x - 3)² + 0.5   on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · flowers)
 *   Space: O(flowers) for the population
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per flower, at its current position.
 *   - The best flower is GREEN (sorted).
 *   - The flower under update is YELLOW (comparing); local donors are PINK
 *     (highlight).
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
    const number = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
    return Math.max(low, Math.min(high, number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg =
        (input as { flowers?: number; iterations?: number; seed?: number } | null) ?? {};
    const flowers = clampInt(cfg.flowers, 8, 3, 14);
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const low = 0;
    const high = 10;
    const switchProbability = 0.8;
    const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

    // Uniform variates stand in for the Gaussian draws of Mantegna's step, and
    // the jump is capped so one flower cannot leap across the whole interval.
    const levy = (): number => {
        const u = rnd() - 0.5;
        const v = rnd() - 0.5;
        const raw = (0.01 * Math.abs(u)) / Math.pow(Math.abs(v) + 1e-6, 1 / 1.5);
        return Math.min(5, raw);
    };

    const positions = Array.from({ length: flowers }, () => low + rnd() * (high - low));
    let evaluations = flowers;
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

    let bestPosition = positions[bestIndex()] as number;
    let bestValue = objective(bestPosition);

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
            best: Math.round(bestPosition * 100) / 100,
            bestObjective: Math.round(bestValue * 1000) / 1000,
            iteration,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), `Seeded ${flowers} flowers in [0, 10].`, 0, { flowers });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[bestIndex(), "sorted"]]),
        `Best starts at x = ${bestPosition.toFixed(2)}; switch probability p = ${switchProbability}.`,
        1,
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        for (let i = 0; i < flowers; i += 1) {
            const roll = rnd();
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [bestIndex(), "sorted"],
                ]),
                `Flower #${i} draws r = ${roll.toFixed(3)} against p = ${switchProbability}.`,
                2,
                { flower: i },
            );
            step += 1;

            const before = positions[i] as number;
            let candidate: number;
            if (roll < switchProbability) {
                const jump = levy();
                candidate = before + jump * (bestPosition - before);
                yield frame(
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [bestIndex(), "sorted"],
                    ]),
                    `Global pollination of #${i} with Lévy step ${jump.toFixed(3)} toward the best.`,
                    3,
                    { flower: i, levy: Math.round(jump * 1000) / 1000 },
                );
            } else {
                let j = Math.floor(rnd() * flowers);
                if (j === i) {
                    j = (j + 1) % flowers;
                }
                let k = Math.floor(rnd() * flowers);
                while (k === i || k === j) {
                    k = (k + 1) % flowers;
                }
                candidate =
                    before + rnd() * ((positions[j] as number) - (positions[k] as number));
                yield frame(
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [j, "highlight"],
                        [k, "highlight"],
                    ]),
                    `Local pollination of #${i} mixing donors #${j} and #${k}.`,
                    4,
                    { flower: i, donorA: j, donorB: k },
                );
            }
            step += 1;

            const clamped = Math.max(low, Math.min(high, candidate));
            evaluations += 1;
            const accepted = objective(clamped) < objective(before);
            if (accepted) {
                positions[i] = clamped;
            }
            yield frame(
                new Map<number, EntityState>([[i, accepted ? "swapped" : "active"]]),
                accepted
                    ? `#${i} accepted ${clamped.toFixed(2)} over ${before.toFixed(2)}.`
                    : `#${i} rejected ${clamped.toFixed(2)} and keeps ${before.toFixed(2)}.`,
                5,
                { flower: i },
            );
            step += 1;
        }

        const roundBest = bestIndex();
        if (objective(positions[roundBest] as number) < bestValue) {
            bestValue = objective(positions[roundBest] as number);
            bestPosition = positions[roundBest] as number;
        }
        yield frame(
            new Map<number, EntityState>([[roundBest, "sorted"]]),
            `Iteration ${iteration} complete; best is x = ${bestPosition.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
            6,
        );
        step += 1;
    }

    iteration = iterations;
    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Finished after ${evaluations} evaluations; best is x = ${bestPosition.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pollinators sometimes travel far, carrying pollen to unrelated flowers, and sometimes stay local, mixing neighbors. Balancing those two moves keeps the population diverse early and focused later.",
        invariants: [
            "Every position stays inside the search interval after clamping.",
            "The recorded best objective never increases.",
            "A flower only changes when the candidate is strictly better.",
        ],
        correctness:
            "Global steps are biased toward the best flower, so they perform exploitation around the incumbent; local steps are symmetric differences of two donors, so they explore without a preferred direction. Because every accepted move lowers the objective and the best is tracked separately, the returned solution is the best visited, and the heavy-tailed step guarantees the search can leave any local basin.",
        complexityRationale:
            "Each iteration updates every flower once, and each update does O(1) work plus a scan for the best index, so O(iterations · flowers). The population and a handful of scalars are the only storage, O(flowers).",
        uses: [
            "Global optimization of multimodal benchmark functions",
            "Tuning controller gains in engineering models",
            "Choosing features or weights for a black-box predictor",
        ],
        references: [
            "Yang, Flower Pollination Algorithm for Global Optimization, Unconventional Computation and Natural Computation, 2012",
            "Yang, Nature-Inspired Optimization Algorithms, Elsevier, 2014",
        ],
        workedExample:
            "With flowers at 1, 5, and 9 and the best at 1, a global step for the flower at 9 with L = 0.4 becomes 9 + 0.4 · (1 - 9) = 5.8. A local step with donors at 1 and 5 and rand = 0.5 becomes 9 + 0.5 · (1 - 5) = 7, moving toward the better donor.",
    },
    id: "flower-pollination",
    name: "Flower Pollination Algorithm",
    category: "searching",
    complexity: { time: "O(iterations · flowers)", space: "O(flowers)" },
    defaultInput: { flowers: 8, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize one flower per candidate position in [lo, hi]",
        "best ← best flower; switch probability p ← 0.8",
        "for each flower i: draw r ← rand()",
        "if r < p: global pollination x_i ← x_i + L·(best - x_i) using a Lévy step L",
        "else: local pollination: pick j ≠ k and x_i ← x_i + rand·(x_j - x_k)",
        "clamp to [lo, hi]; keep the candidate when f improves",
        "refresh best; repeat until the iteration budget is spent",
        "done: return the best flower",
    ],
};

export default module;
