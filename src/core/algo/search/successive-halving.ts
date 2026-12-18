/**
 * successive-halving.ts – Successive Halving
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Successive halving is a budgeted best-arm search. It starts with every arm,
 * gives each survivor an equal share of the remaining budget, estimates each
 * arm's mean reward, and keeps the better half. The next round has fewer arms,
 * so each survivor gets more pulls. After a logarithmic number of rounds one
 * arm remains. In this deterministic visualizer the reward of an arm is fixed,
 * so the estimate is exact; the halving rule is the part being shown.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k log k) comparisons for k arms (sorting each shrinking half)
 *   Space: O(k) for the survivor and estimate arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Survivors are PINK (highlight); the current leader is GREEN (sorted).
 *   - Eliminated arms flash RED (error).
 *   - Arms being measured are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The best arm is never eliminated, because it is always in the top half.
 *   - Ties are broken by the smaller arm index.
 *   - Budget-aware: the pull count per arm grows as survivors shrink.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the arm bars for a frame.
 *
 * @param arms The arm reward values.
 * @param states Optional index → state overrides.
 * @param estimates Optional index → estimated mean to show in the label.
 */
function makeArmBars(
    arms: number[],
    states: Map<number, EntityState> = new Map(),
    estimates: Map<number, number> = new Map(),
): VisualEntity[] {
    return arms.map((value, index) => ({
        id: `arm-${index}`,
        type: "bar" as const,
        label: estimates.has(index)
            ? `#${index}: ${(estimates.get(index) as number).toFixed(2)}`
            : `#${index}`,
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Successive Halving generator.
 *
 * @param input `{ arms: number[], budget?: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { arms?: number[]; budget?: number } | null) ?? {};
    const arms = Array.isArray(task.arms)
        ? [...(task.arms as number[])]
        : [0.62, 0.81, 0.43, 0.74, 0.55, 0.91, 0.37, 0.68];
    const budget =
        typeof task.budget === "number" && task.budget > 0 ? Math.floor(task.budget) : 32;

    let step = 0;
    let round = 0;
    let survivors = arms.map((_, index) => index);
    const eliminated = new Set<number>();

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        estimates: Map<number, number> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeArmBars(arms, states, estimates),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { round, survivors: survivors.length, ...extra },
    });

    yield frame(new Map(), `Start with ${arms.length} arms and a budget of ${budget} pulls.`, 0);

    while (survivors.length > 1) {
        const survivorStates = new Map<number, EntityState>();
        for (const index of survivors) {
            survivorStates.set(index, "highlight");
        }
        yield frame(survivorStates, `Round ${round + 1}: ${survivors.length} arms remain.`, 1);

        const pulls = Math.max(1, Math.floor(budget / survivors.length));
        yield frame(
            new Map<number, EntityState>(survivors.map((index) => [index, "comparing"])),
            `Give each survivor ${pulls} pull(s).`,
            2,
            new Map(),
            { pulls },
        );

        // Deterministic rewards: the estimate is the arm's true mean.
        const estimates = new Map<number, number>();
        for (const index of survivors) {
            estimates.set(index, arms[index] ?? 0);
        }
        yield frame(
            new Map<number, EntityState>(survivors.map((index) => [index, "comparing"])),
            "Estimate every survivor from its pulls.",
            3,
            estimates,
        );

        const ranked = [...survivors].sort((a, b) => {
            const diff = (arms[b] ?? 0) - (arms[a] ?? 0);
            return diff !== 0 ? diff : a - b;
        });
        const keepCount = Math.ceil(survivors.length / 2);
        const kept = ranked.slice(0, keepCount);
        const dropped = ranked.slice(keepCount);
        for (const index of dropped) {
            eliminated.add(index);
        }

        const afterStates = new Map<number, EntityState>();
        for (const index of kept) {
            afterStates.set(index, index === ranked[0] ? "sorted" : "highlight");
        }
        for (const index of dropped) {
            afterStates.set(index, "error");
        }
        yield frame(
            afterStates,
            `Keep the best ${keepCount}: [${kept.join(", ")}]; eliminate [${dropped.join(", ")}].`,
            4,
            estimates,
            { eliminated: dropped.join(",") },
        );

        survivors = [...kept].sort((a, b) => a - b);
        round += 1;
        yield frame(
            new Map<number, EntityState>(survivors.map((index) => [index, "highlight"])),
            `Round ${round} done: ${survivors.length} arm(s) advance.`,
            5,
        );
    }

    const best = survivors[0] ?? -1;
    yield frame(
        best >= 0 ? new Map<number, EntityState>([[best, "sorted"]]) : new Map(),
        best >= 0
            ? `Done: arm ${best} wins with reward ${(arms[best] ?? 0).toFixed(2)}.`
            : "Done: no arms.",
        6,
        new Map(),
        { best },
    );
}

/** The Successive Halving module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Do not spend the whole budget on every arm. Give all arms a small equal share, throw away the worse half, and give the survivors a larger share. Repeating this concentrates the budget on the arms that still look good.",
        invariants: [
            "Survivors are a subset of the previous round's survivors.",
            "The arm with the highest estimate is never eliminated.",
            "The per-arm pull count is nondecreasing as the survivor set shrinks.",
        ],
        correctness:
            "The keep rule retains the top half by estimate, so the best arm is always in the kept set while the true ranking is preserved. Each round strictly reduces the survivor count, so the loop ends with one arm. With exact estimates that arm is a maximum-reward arm.",
        complexityRationale:
            "Sorting k arms, then k/2, then k/4, … costs O(k log k) comparisons in total. Pulls per round are simulated in O(k) time. The survivor list, estimates, and eliminated set each hold O(k) entries.",
        uses: [
            "Hyperparameter search under a fixed evaluation budget",
            "Multi-armed bandit best-arm identification",
            "Resource allocation in large experiment sweeps",
        ],
        references: [
            "Karnin, Koren, and Somekh, Almost optimal exploration in multi-armed bandits, 2013",
            "Jamieson and Talwalkar, Non-stochastic best arm identification and hyperparameter optimization, 2016",
        ],
        workedExample:
            "With arms [0.6, 0.8, 0.4, 0.7] and budget 8, round 1 gives each arm 2 pulls, keeps [0.8, 0.7], round 2 gives each survivor 4 pulls and keeps [0.8]. Arm 1 wins.",
    },
    id: "successive-halving",
    name: "Successive Halving",
    category: "searching",
    complexity: { time: "O(k log k)", space: "O(k)" },
    defaultInput: { arms: [0.62, 0.81, 0.43, 0.74, 0.55, 0.91, 0.37, 0.68], budget: 32 },
    visualType: "array",
    run,
    pseudocode: [
        "start: survivors ← all arms; budget B; round ← 0",
        "while more than one survivor remains:",
        "allocate pulls ← max(1, ⌊B / |survivors|⌋) to each survivor",
        "estimate each survivor's mean reward from its pulls",
        "keep the best half (ceil) by estimated mean; eliminate the rest",
        "round ← round + 1 and repeat with the smaller set",
        "done: return the last surviving arm",
    ],
};

export default module;
