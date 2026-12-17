/**
 * shuffled-frog-leaping.ts - Shuffled Frog Leaping Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Keeps a population of frogs, groups them into memeplexes, and lets the worst
 * frog in each memeplex leap toward that memeplex's best frog. If the leap
 * fails it aims at the global best, and if that also fails the frog is replaced
 * at random. The memeplexes are reshuffled after every round so information
 * spreads. Minimizes f(x) = (x - 3)² + 0.5 on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · frogs · log frogs) - the sort dominates each round
 *   Space: O(frogs) for the population
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per frog at its current position.
 *   - The global best frog is GREEN (sorted).
 *   - The worst frog of the active memeplex is YELLOW (comparing).
 *   - The memeplex best is PINK (highlight).
 *   - A successful leap flashes RED (swapped).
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
    const cfg =
        (input as {
            frogs?: number;
            memeplexes?: number;
            iterations?: number;
            seed?: number;
        } | null) ?? {};
    const frogs = clampInt(cfg.frogs, 8, 4, 16);
    const groups = clampInt(cfg.memeplexes, 2, 1, Math.floor(frogs / 2));
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);
    const dMax = (HIGH - LOW) * 0.5;

    const positions = Array.from({ length: frogs }, () => LOW + rnd() * (HIGH - LOW));
    let evaluations = frogs;
    let iteration = 0;
    let step = 0;
    let memeplex = 0;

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
        extra: Record<string, MetaValue> = {},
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
            memeplex,
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Seed ${frogs} frogs in [${LOW}, ${HIGH}] and form ${groups} memeplex(es).`,
        0,
        {
            frogs,
            groups,
        },
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const order = positions
            .map((_, index) => index)
            .sort((a, b) => {
                const diff = objective(positions[a] as number) - objective(positions[b] as number);
                return diff !== 0 ? diff : a - b;
            });
        yield frame(
            new Map(
                order.map(
                    (index, rank) =>
                        [index, rank === 0 ? "sorted" : "idle"] as [number, EntityState],
                ),
            ),
            `Sort the frogs by objective; the best is at x = ${(positions[order[0] as number] as number).toFixed(2)}.`,
            1,
        );
        step += 1;

        const memeplexes: number[][] = Array.from({ length: groups }, () => []);
        order.forEach((index, rank) => {
            (memeplexes[rank % groups] as number[]).push(index);
        });
        yield frame(
            new Map<number, EntityState>(
                memeplexes.map(
                    (group, g) =>
                        [group[0] as number, g === 0 ? "highlight" : "idle"] as [
                            number,
                            EntityState,
                        ],
                ),
            ),
            `Split the sorted frogs round-robin into ${groups} memeplex(es).`,
            2,
        );
        step += 1;

        for (let g = 0; g < groups; g += 1) {
            memeplex = g;
            const group = memeplexes[g] as number[];
            if (group.length === 0) continue;

            let localBest = group[0] as number;
            let localWorst = group[0] as number;
            for (const index of group) {
                if (
                    objective(positions[index] as number) <
                    objective(positions[localBest] as number)
                )
                    localBest = index;
                if (
                    objective(positions[index] as number) >
                    objective(positions[localWorst] as number)
                )
                    localWorst = index;
            }

            yield frame(
                new Map<number, EntityState>([
                    [localBest, "highlight"],
                    [localWorst, "comparing"],
                ]),
                `Memeplex ${g}: best frog ${localBest} at ${(positions[localBest] as number).toFixed(2)}, worst frog ${localWorst} at ${(positions[localWorst] as number).toFixed(2)}.`,
                3,
                { localBest, localWorst },
            );
            step += 1;

            const worstBefore = positions[localWorst] as number;
            const d = Math.max(
                -dMax,
                Math.min(dMax, rnd() * ((positions[localBest] as number) - worstBefore)),
            );
            yield frame(
                new Map<number, EntityState>([[localWorst, "comparing"]]),
                `Leap vector D = ${d.toFixed(3)} (clamped to ±${dMax}).`,
                3,
                { d },
            );
            step += 1;

            let candidate = Math.max(LOW, Math.min(HIGH, worstBefore + d));
            let improved = objective(candidate) < objective(worstBefore);
            evaluations += 1;
            yield frame(
                new Map<number, EntityState>([[localWorst, improved ? "swapped" : "active"]]),
                `Local leap to ${candidate.toFixed(2)}: f = ${objective(candidate).toFixed(3)} ${improved ? "improves" : "does not improve"}.`,
                3,
                { candidate: Math.round(candidate * 100) / 100, improved },
            );
            step += 1;

            if (improved) {
                positions[localWorst] = candidate;
                yield frame(
                    new Map<number, EntityState>([[localWorst, "swapped"]]),
                    "The local leap succeeded, so the global-best fallback is skipped.",
                    3,
                    { usedGlobal: false },
                );
                step += 1;
            } else {
                const dGlobal = Math.max(
                    -dMax,
                    Math.min(dMax, rnd() * (bestPosition - worstBefore)),
                );
                candidate = Math.max(LOW, Math.min(HIGH, worstBefore + dGlobal));
                improved = objective(candidate) < objective(worstBefore);
                evaluations += 1;
                yield frame(
                    new Map<number, EntityState>([[localWorst, improved ? "swapped" : "active"]]),
                    `Global-best leap by ${dGlobal.toFixed(3)} to ${candidate.toFixed(2)}: ${improved ? "improves" : "still no gain"}.`,
                    3,
                    {
                        dGlobal,
                        candidate: Math.round(candidate * 100) / 100,
                        usedGlobal: true,
                        improved,
                    },
                );
                step += 1;
                if (improved) positions[localWorst] = candidate;
            }

            if (!improved) {
                const randomPosition = LOW + rnd() * (HIGH - LOW);
                positions[localWorst] = randomPosition;
                evaluations += 1;
                yield frame(
                    new Map<number, EntityState>([[localWorst, "error"]]),
                    `Both leaps failed: replace the worst frog with a random one at ${randomPosition.toFixed(2)}.`,
                    3,
                    { randomPosition: Math.round(randomPosition * 100) / 100, replaced: true },
                );
                step += 1;
            } else {
                yield frame(
                    new Map<number, EntityState>([[localWorst, "swapped"]]),
                    "A leap succeeded, so no random replacement is needed.",
                    3,
                    { replaced: false },
                );
                step += 1;
            }

            const finalValue = objective(positions[localWorst] as number);
            if (finalValue < bestValue) {
                bestValue = finalValue;
                bestPosition = positions[localWorst] as number;
            }
        }

        for (let index = positions.length - 1; index > 0; index -= 1) {
            const other = Math.floor(rnd() * (index + 1));
            const tmp = positions[index] as number;
            positions[index] = positions[other] as number;
            positions[other] = tmp;
        }
        yield frame(new Map(), "Shuffle all frogs together to mix the memeplexes.", 4);
        step += 1;

        yield frame(
            new Map<number, EntityState>([[bestIndex(), "sorted"]]),
            `Round ${iteration} complete; best is x = ${bestPosition.toFixed(2)}.`,
            4,
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Done after ${evaluations} evaluations: best = ${bestPosition.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
        5,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Frogs in a pond exchange information within small groups and then mix globally. Each memeplex lets its weakest frog jump toward its strongest, and occasional failed jumps are rescued by aiming at the pond-wide best or by starting over at random. The reshuffle after each round is what turns local improvements into global progress.",
        invariants: [
            "Every frog position stays inside [0, 10] after clamping.",
            "The recorded global best objective never increases.",
            "Each leap is bounded by Dmax, so a frog cannot cross the whole interval in one jump.",
        ],
        correctness:
            "The global best is updated only when a frog's objective decreases, so the final value is the best seen. Within a memeplex the worst frog is replaced by a no-worse frog whenever a leap succeeds; when both leaps fail a random frog is injected, which keeps the population from freezing. Reshuffling guarantees every frog can influence every memeplex over time.",
        complexityRationale:
            "Each round sorts n frogs in O(n log n), then performs O(n) leap work, so the total is O(iterations · n log n). The population and a few scalars take O(n) space.",
        uses: [
            "Global optimization of multimodal benchmark functions",
            "Water-resource and scheduling models where the original method was applied",
            "Teaching memetic hybrids of local search and population mixing",
        ],
        references: [
            "Eusuff, Lansey, and Pasha, Shuffled frog-leaping algorithm: a memetic meta-heuristic for discrete optimization, Engineering Optimization, 2006",
            "Yang, Nature-Inspired Optimization Algorithms, Elsevier, 2014",
        ],
        workedExample:
            "With a memeplex whose best frog is at 3 and worst at 8, and Dmax = 5, a draw of rand = 0.4 gives D = 0.4·(3 - 8) = -2, so the worst frog leaps to 6. If that does not improve, it aims at the global best instead, and if that fails too it is replaced at random.",
    },
    id: "shuffled-frog-leaping",
    name: "Shuffled Frog Leaping Algorithm",
    category: "searching",
    complexity: { time: "O(iterations · frogs · log frogs)", space: "O(frogs)" },
    defaultInput: { frogs: 8, memeplexes: 2, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize frogs at random positions in [lo, hi]",
        "for each iteration: sort the frogs by objective",
        "split the sorted population into memeplexes",
        "for each memeplex: take Xb and Xw; D ← rand()·(Xb - Xw) clamped to Dmax; move the worst frog to Xw + D; if that fails aim at the global best frog, and if that also fails replace the worst frog at random",
        "shuffle all frogs together again and repeat until the iteration budget is spent",
        "done: return the best frog",
    ],
};

export default module;
