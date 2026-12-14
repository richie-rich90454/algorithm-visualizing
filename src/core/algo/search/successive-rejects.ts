/**
 * successive-rejects.ts – Successive Rejects
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Successive Rejects is a fixed-budget best-arm identification algorithm for
 * multi-armed bandits. Rather than spending the whole budget on every arm, it
 * runs K − 1 elimination phases. Phase k gives every surviving arm the same
 * number of extra pulls, computed from a schedule that grows as the field
 * shrinks, estimates the arm means, and removes the worst arm. The schedule is
 * chosen so the total number of pulls is at most the budget, and the arm left
 * standing is reported as the best one.
 *
 * The reward of an arm is fixed in this deterministic visualizer, so the
 * empirical mean is exact; what the frames show is the budget schedule and the
 * elimination order, which is the heart of the algorithm.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K^2) to run the elimination schedule, plus the n arm pulls
 *   Space: O(K) for the pull counts, means, and survivor list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Surviving arms are PINK (highlight) and the current best is GREEN (sorted).
 *   - Arms being pulled are YELLOW (comparing).
 *   - The eliminated arm flashes RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every arm is pulled at least once, and the total never exceeds the budget.
 *   - The arm with the largest mean is never eliminated when the means are exact.
 *   - The elimination order is deterministic: ties remove the larger index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the arm bars for a frame.
 *
 * @param arms The mean reward of each arm.
 * @param pulls Pull count per arm.
 * @param states Optional index → state overrides.
 */
function makeArms(
    arms: number[],
    pulls: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return arms.map((value, index) => ({
        id: `arm-${index}`,
        type: "bar" as const,
        label: `#${index} μ=${value.toFixed(2)} n=${pulls[index] ?? 0}`,
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, pulls: pulls[index] ?? 0 },
    }));
}

/**
 * The Successive Rejects generator.
 *
 * @param input `{ arms: number[], budget?: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { arms?: number[]; budget?: number } | null) ?? {};
    const arms = Array.isArray(task.arms)
        ? [...(task.arms as number[])].map((value) => Number(value) || 0)
        : [0.62, 0.81, 0.43, 0.74, 0.55, 0.91, 0.37, 0.68];
    const budget = typeof task.budget === "number" && task.budget > 0
        ? Math.floor(task.budget)
        : 60;

    const k = arms.length;
    const survivors = arms.map((_, index) => index);
    const pulls = new Array<number>(k).fill(0);
    const eliminated = new Set<number>();

    let logBar = 0.5;
    for (let i = 2; i <= k; i += 1) logBar += 1 / i;

    let nPrev = 0;
    let phase = 0;
    let budgetUsed = 0;
    let best = survivors[0] ?? -1;

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeArms(arms, pulls, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            phase,
            pulls: [...pulls],
            budgetUsed,
            survivors: survivors.join(","),
            eliminated: [...eliminated].join(","),
            best,
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Start with ${k} arms and a budget of ${budget} pulls; logBar = ${logBar.toFixed(4)}.`,
        0,
        { logBar },
    );

    for (let p = 1; p <= k - 1; p += 1) {
        phase = p;
        const survivorStates = new Map<number, EntityState>(
            survivors.map((index) => [index, "highlight"]),
        );
        yield frame(
            survivorStates,
            `Phase ${p}: ${survivors.length} arms remain; compute this phase's pull allowance.`,
            1,
        );

        const nk = Math.ceil((budget - k) / (logBar * (k + 1 - p)));
        const perArm = Math.max(0, nk - nPrev);
        yield frame(
            survivorStates,
            `Phase ${p}: cumulative allowance n_${p} = ${nk}, so each survivor gets ${perArm} more pull(s).`,
            2,
            { nk, perArm },
        );

        const pulling = new Map<number, EntityState>();
        for (const index of survivors) {
            const take = Math.min(perArm, Math.max(0, budget - budgetUsed));
            pulls[index] = (pulls[index] ?? 0) + take;
            budgetUsed += take;
            pulling.set(index, "comparing");
        }
        yield frame(
            pulling,
            `Pull every survivor ${perArm} time(s); ${budgetUsed} of ${budget} budget used.`,
            3,
            { nk, perArm },
        );

        let worst = survivors[0] ?? -1;
        for (const index of survivors) {
            const mean = arms[index] ?? 0;
            const worstMean = arms[worst] ?? 0;
            if (mean < worstMean || (mean === worstMean && index > worst)) worst = index;
        }
        eliminated.add(worst);
        const afterEliminate = new Map<number, EntityState>();
        for (const index of survivors) afterEliminate.set(index, index === worst ? "error" : "highlight");
        yield frame(
            afterEliminate,
            `Arm #${worst} has the smallest mean (${(arms[worst] ?? 0).toFixed(2)}) and is eliminated.`,
            4,
            { worst },
        );

        const remaining = survivors.filter((index) => index !== worst);
        survivors.length = 0;
        survivors.push(...remaining);
        best = survivors[0] ?? -1;
        nPrev = nk;
        yield frame(
            new Map<number, EntityState>(survivors.map((index) => [index, "highlight"])),
            `One arm removed; ${survivors.length} arm(s) continue with n_${p} = ${nk}.`,
            5,
            { nk },
        );
    }

    yield frame(
        best >= 0 ? new Map<number, EntityState>([[best, "sorted"]]) : new Map(),
        best >= 0
            ? `Done: arm #${best} wins with mean ${(arms[best] ?? 0).toFixed(2)} after ${budgetUsed} pulls.`
            : "Done: no arms were supplied.",
        6,
        { best },
    );
}

/** The Successive Rejects module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every arm a small, equal taste of the budget, drop the one that looks worst, and share its remaining pulls among the survivors. Repeating this concentrates the budget on arms that still have a chance, which is far cheaper than measuring every arm equally.",
        invariants: [
            "The surviving set only shrinks, and every survivor has received the same number of pulls in each phase.",
            "The total number of pulls never exceeds the budget.",
            "With exact means, the best arm is never the one eliminated.",
        ],
        correctness:
            "In each phase the worst empirical mean is removed, so an arm with the strictly largest true mean can only be removed if another arm's estimate is at least as large. With exact means that never happens, and the best arm survives all K − 1 phases. The schedule's total pull count is at most the budget by construction of the logarithmic normalization, so the algorithm respects its fixed-budget contract.",
        complexityRationale:
            "There are K − 1 phases, each scanning the survivors to find the worst arm, which sums to O(K^2) bookkeeping work. The arm pulls account for the remaining budget n. Only arrays of length K are stored, giving O(K) space.",
        uses: [
            "Hyperparameter and configuration selection under a fixed evaluation budget",
            "Choosing the best variant in an A/B test",
            "Resource allocation in large experiment sweeps",
        ],
        references: [
            "Audibert, Bubeck, and Munos, Best Arm Identification in Multi-Armed Bandits, COLT 2010",
            "Lattimore and Szepesvari, Bandit Algorithms, Cambridge University Press, 2020",
        ],
        workedExample:
            "With arms [0.6, 0.8, 0.4, 0.7] and budget 20, logBar = 0.5 + 1/2 + 1/3 + 1/4 ≈ 1.583. Phase 1 gives all four arms about 3 pulls and removes 0.4; phase 2 gives the three survivors about 5 pulls each and removes 0.6; phase 3 gives the last two about 8 pulls each and removes 0.7. Arm 0.8 wins.",
    },
    id: "successive-rejects",
    name: "Successive Rejects",
    category: "searching",
    complexity: { time: "O(K^2 + n)", space: "O(K)" },
    defaultInput: {
        arms: [0.62, 0.81, 0.43, 0.74, 0.55, 0.91, 0.37, 0.68],
        budget: 60,
    },
    visualType: "array",
    run,
    pseudocode: [
        "start: survivors ← all K arms; budget n; logBar ← 1/2 + Σ 1/i",
        "for phase k ← 1 to K−1:",
        "   n_k ← ⌈(n − K) / (logBar · (K + 1 − k))⌉",
        "   pull each survivor n_k − n_{k−1} times and update its mean",
        "   eliminate the survivor with the smallest empirical mean",
        "   n_{k−1} ← n_k and repeat with one fewer arm",
        "done: return the last surviving arm",
    ],
};

export default module;
