/**
 * sine-cosine-algorithm.ts - Sine Cosine Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Moves each agent around the best position using either a sine or a cosine
 * oscillation:
 *
 *     x ← x + r1·sin(r2)·|r3·best - x|
 *     x ← x + r1·cos(r2)·|r3·best - x|
 *
 * r1 shrinks linearly from 2 to 0, so the oscillation changes from wide
 * exploration to fine exploitation. Minimizes f(x) = (x - 3)² + 0.5 on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · agents)
 *   Space: O(agents) for the population
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per agent at its current position.
 *   - The best agent is GREEN (sorted).
 *   - The agent being updated is YELLOW (comparing).
 *   - An agent that improves the best flashes RED (swapped).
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
    const number = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
    return Math.max(low, Math.min(high, number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { agents?: number; iterations?: number; seed?: number } | null) ?? {};
    const agents = clampInt(cfg.agents, 8, 3, 14);
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const positions = Array.from({ length: agents }, () => LOW + rnd() * (HIGH - LOW));
    let evaluations = agents;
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

    let best = positions[bestIndex()] as number;
    let bestValue = objective(best);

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
            best: Math.round(best * 100) / 100,
            bestObjective: Math.round(bestValue * 1000) / 1000,
            iteration,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), `Seed ${agents} agents in [${LOW}, ${HIGH}].`, 0, { agents });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[bestIndex(), "sorted"]]),
        `Best starts at x = ${best.toFixed(2)} with f = ${bestValue.toFixed(3)}.`,
        1,
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const a = 2 - (2 * iteration) / iterations;
        yield frame(new Map(), `Iteration ${iteration}: a = 2 - 2t/T = ${a.toFixed(3)}.`, 2, { a });
        step += 1;

        for (let i = 0; i < agents; i += 1) {
            const before = positions[i] as number;
            const r1 = a * rnd();
            const r2 = 2 * Math.PI * rnd();
            const r3 = 2 * rnd();
            const r4 = rnd();
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [bestIndex(), "sorted"],
                ]),
                `Agent ${i}: r1 = ${r1.toFixed(3)}, r2 = ${r2.toFixed(3)}, r3 = ${r3.toFixed(3)}, r4 = ${r4.toFixed(3)}.`,
                3,
                { agent: i, r1, r2, r3, r4 },
            );
            step += 1;

            let candidate: number;
            if (r4 < 0.5) {
                candidate = before + r1 * Math.sin(r2) * Math.abs(r3 * best - before);
                yield frame(
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [bestIndex(), "sorted"],
                    ]),
                    `Sine move toward the best: ${candidate.toFixed(2)}.`,
                    4,
                    { agent: i },
                );
            } else {
                candidate = before + r1 * Math.cos(r2) * Math.abs(r3 * best - before);
                yield frame(
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [bestIndex(), "sorted"],
                    ]),
                    `Cosine move toward the best: ${candidate.toFixed(2)}.`,
                    5,
                    { agent: i },
                );
            }
            step += 1;

            const clamped = Math.max(LOW, Math.min(HIGH, candidate));
            positions[i] = clamped;
            evaluations += 1;
            const improved = objective(clamped) < objective(before);
            if (!improved) {
                positions[i] = before;
            }
            yield frame(
                new Map<number, EntityState>([[i, improved ? "swapped" : "active"]]),
                improved
                    ? `Keep ${clamped.toFixed(2)}: f improves to ${objective(clamped).toFixed(3)}.`
                    : `Discard ${clamped.toFixed(2)} and keep ${before.toFixed(2)}.`,
                6,
                { agent: i, improved },
            );
            step += 1;
        }

        const roundBest = bestIndex();
        if (objective(positions[roundBest] as number) < bestValue) {
            bestValue = objective(positions[roundBest] as number);
            best = positions[roundBest] as number;
        }
        yield frame(
            new Map<number, EntityState>([[roundBest, "sorted"]]),
            `Refresh the best: x = ${best.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
            7,
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Done after ${evaluations} evaluations: best = ${best.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sine and cosine curves sweep back and forth around a center. Using the best position as that center, each agent jumps to a point on the curve, sometimes before the best and sometimes past it. A shrinking amplitude turns a broad sweep into a narrow wobble.",
        invariants: [
            "Every agent position stays inside [0, 10] after clamping.",
            "The recorded best objective never increases.",
            "The amplitude r1 is bounded by a, which decreases linearly to zero.",
        ],
        correctness:
            "The best position is updated from all evaluated agents, so the value returned at termination is the best seen. The r1 factor multiplies every move, so as a approaches zero the updates become arbitrarily small and the population concentrates around the incumbent; the sine and cosine signs let it approach from either side.",
        complexityRationale:
            "Each iteration updates n agents with constant work per agent plus a linear scan for the best, giving O(iterations · agents). The population and a few scalars are the only storage, O(agents).",
        uses: [
            "Global optimization of multimodal benchmark functions",
            "Tuning continuous parameters of simulations",
            "Teaching oscillatory update rules",
        ],
        references: [
            "Mirjalili, SCA: A Sine Cosine Algorithm for solving optimization problems, Knowledge-Based Systems, 2016",
            "Yang, Nature-Inspired Optimization Algorithms, Elsevier, 2014",
        ],
        workedExample:
            "With best at 3, agent at 6, a = 1, r1 = 0.8, r2 = π/2, r3 = 1, r4 = 0.2, the sine move is 6 + 0.8·1·|3 - 6| = 8.4. A cosine move with the same draws would give 6 + 0.8·0·|3 - 6| = 6.",
    },
    id: "sine-cosine-algorithm",
    name: "Sine Cosine Algorithm",
    category: "searching",
    complexity: { time: "O(iterations · agents)", space: "O(agents)" },
    defaultInput: { agents: 8, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize agents at random positions in [lo, hi]",
        "best ← position of the best agent",
        "for each iteration: a ← 2 - 2·t/T",
        "for each agent: r1 ← a·rand(); draw r2, r3, r4",
        "if r4 < 0.5: x ← x + r1·sin(r2)·|r3·best - x|",
        "else: x ← x + r1·cos(r2)·|r3·best - x|",
        "clamp to [lo, hi] and keep the move when f improves",
        "refresh best; repeat until the budget is spent",
        "done: return the best position",
    ],
};

export default module;
