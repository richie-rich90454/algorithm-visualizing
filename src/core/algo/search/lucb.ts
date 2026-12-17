/**
 * lucb.ts – LUCB Best-Arm Identification
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LUCB searches for the best of several arms using confidence bounds instead of
 * pulling every arm equally. Each arm keeps a pull count and an empirical mean,
 * which give an upper and a lower confidence bound. Every round it looks at the
 * arm with the highest empirical mean (the leader h) and the arm with the
 * highest upper bound among the rest (the challenger l). If even the optimistic
 * value of l is close to the pessimistic value of h, h is declared best.
 * Otherwise it pulls exactly h and l, shrinking their intervals, and repeats.
 *
 * In this deterministic visualizer the rewards of an arm are fixed, so the
 * empirical mean is exact; what the frames show is the exploration logic – how
 * the bounds shrink and which arms get pulled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K) per round plus one pull per selected arm
 *   Space: O(K) for the pull counts and means
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The leader is PINK (highlight) and the challenger is YELLOW (comparing).
 *   - Arms being pulled are RED (active).
 *   - The arm returned at the end turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Anytime: it can stop at any round and report the current leader.
 *   - Pulls are concentrated on the arms that could still be best.
 *   - The confidence radius shrinks like 1/√n as an arm is pulled.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the arm bars for a frame.
 *
 * @param arms The true mean reward of each arm.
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
        label: `#${index} n=${pulls[index] ?? 0}`,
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
 * The LUCB generator.
 *
 * @param input `{ arms, epsilon?, delta?, maxRounds? }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            arms?: number[];
            epsilon?: number;
            delta?: number;
            maxRounds?: number;
        } | null) ?? {};
    const arms =
        Array.isArray(task.arms) && task.arms.length > 0
            ? (task.arms as number[]).map((value) => Number(value) || 0)
            : [0.9, 0.7, 0.55, 0.35];
    const epsilon = typeof task.epsilon === "number" && task.epsilon > 0 ? task.epsilon : 0.6;
    const delta =
        typeof task.delta === "number" && task.delta > 0 && task.delta < 1 ? task.delta : 0.5;
    const maxRounds =
        typeof task.maxRounds === "number" && task.maxRounds > 0 ? Math.floor(task.maxRounds) : 40;

    const k = arms.length;
    const pulls = new Array<number>(k).fill(1);
    let totalPulls = k;
    let round = 0;
    let leader = 0;
    let challenger = k > 1 ? 1 : 0;
    let bound = Number.POSITIVE_INFINITY;

    const round4 = (value: number): number => Math.round(value * 10000) / 10000;
    // Hoeffding-style radius for rewards in [0, 1].
    const radius = (count: number): number =>
        Math.sqrt(Math.log(2 / delta) / (2 * Math.max(1, count)));
    const upper = (index: number): number =>
        (arms[index] as number) + radius(pulls[index] as number);
    const lower = (index: number): number =>
        (arms[index] as number) - radius(pulls[index] as number);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeArms(arms, pulls, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            pulls: totalPulls,
            rounds: round,
            leader,
            challenger,
            bound: Number.isFinite(bound) ? round4(bound) : 0,
            best: leader,
        },
    });

    // Frame 0: one pull per arm.
    yield frame(
        new Map(),
        `Pulled each of the ${k} arms once; the confidence intervals are still wide.`,
        0,
    );
    step += 1;

    if (k === 1) {
        bound = 0;
        yield frame(
            new Map<number, EntityState>([[0, "sorted"]]),
            "A single arm is trivially the best.",
            4,
        );
        step += 1;
        yield frame(
            new Map<number, EntityState>([[0, "sorted"]]),
            "Done: arm 0 is the best arm.",
            7,
        );
        return;
    }

    for (;;) {
        // Line 1: refresh every arm's bounds.
        leader = 0;
        for (let i = 1; i < k; i += 1) {
            if ((arms[i] as number) > (arms[leader] as number)) {
                leader = i;
            }
        }
        challenger = leader === 0 ? 1 : 0;
        for (let i = 0; i < k; i += 1) {
            if (i !== leader && upper(i) > upper(challenger)) {
                challenger = i;
            }
        }
        bound = upper(challenger) - lower(leader);

        yield frame(
            new Map(),
            `Bounds refreshed: leader #${leader} at ${round4(lower(leader))}..${round4(upper(leader))}, challenger #${challenger} up to ${round4(upper(challenger))}.`,
            1,
        );
        step += 1;

        // Line 2: the empirically best arm.
        yield frame(
            new Map<number, EntityState>([[leader, "highlight"]]),
            `Leader #${leader} has the largest estimated mean ${round4(arms[leader] as number)}.`,
            2,
        );
        step += 1;

        // Line 3: the most optimistic challenger.
        yield frame(
            new Map<number, EntityState>([
                [leader, "highlight"],
                [challenger, "comparing"],
            ]),
            `Challenger #${challenger} has the largest upper bound ${round4(upper(challenger))} among the rest.`,
            3,
        );
        step += 1;

        // Line 4: stop when the optimistic leader and pessimistic challenger meet.
        if (bound <= epsilon || round >= maxRounds) {
            yield frame(
                new Map<number, EntityState>([[leader, "sorted"]]),
                bound <= epsilon
                    ? `Gap ${round4(bound)} ≤ ε = ${epsilon}: declare #${leader} the best arm.`
                    : `Round budget exhausted with gap ${round4(bound)}: return #${leader}.`,
                4,
            );
            step += 1;
            break;
        }

        // Line 5: pull exactly the leader and the challenger.
        yield frame(
            new Map<number, EntityState>([
                [leader, "active"],
                [challenger, "active"],
            ]),
            `Pulling #${leader} and #${challenger} to shrink their intervals.`,
            5,
        );
        step += 1;

        pulls[leader] = (pulls[leader] as number) + 1;
        pulls[challenger] = (pulls[challenger] as number) + 1;
        totalPulls += 2;
        round += 1;

        // Line 6: the new counts feed the next round.
        yield frame(
            new Map<number, EntityState>([
                [leader, "highlight"],
                [challenger, "comparing"],
            ]),
            `Updated counts: #${leader} has ${pulls[leader]} pulls, #${challenger} has ${pulls[challenger]} pulls.`,
            6,
        );
        step += 1;
    }

    // Line 7: final report.
    yield frame(
        new Map<number, EntityState>([[leader, "sorted"]]),
        `Done: arm #${leader} is reported as the best arm after ${totalPulls} pulls.`,
        7,
    );
}

/** The LUCB module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep a confidence interval around every arm's mean. The arm to return is the one with the best estimate. The only real threat is the other arm with the highest upper bound, so pull that challenger together with the leader until even its optimistic value is within epsilon of the leader's pessimistic value.",
        invariants: [
            "Every arm's interval contains its true mean with probability at least 1 - delta.",
            "Pull counts only grow, so intervals only shrink and the leader's evidence only improves.",
        ],
        correctness:
            "Let h be the empirical leader and l the arm with the largest UCB besides h. When UCB(l) - LCB(h) ≤ epsilon, every other arm i satisfies mu_i ≤ UCB(i) ≤ UCB(l) ≤ LCB(h) + epsilon ≤ mu_h + epsilon, so h is epsilon-optimal. The confidence intervals hold simultaneously with probability at least 1 - delta, which bounds the error.",
        complexityRationale:
            "Each round scans the K arms to find the leader and challenger, so a round costs O(K) plus the two pulls. The number of rounds grows like (log(1/delta)) / (epsilon - gap)² for a gap between the best and second best. Only pull counts and means are stored, O(K) space.",
        uses: [
            "Choosing the winning variant in A/B tests",
            "Hyperparameter and configuration selection",
            "Adaptive allocation across clinical trial arms",
        ],
        references: [
            "Kalyanakrishnan, Tewari, Auer, and Stone, PAC Subset Selection in Stochastic Multi-armed Bandits, ICML 2012",
            "Auer, Cesa-Bianchi, and Fischer, Finite-time Analysis of the Multiarmed Bandit Problem, Machine Learning 2002",
        ],
        workedExample:
            "With means 0.9, 0.7, 0.55, 0.35 and ε = 0.6, the leader is arm 0 and the challenger starts as arm 1. Each round pulls both, so their radii shrink together. Once the upper bound of arm 1 is within 0.6 of the lower bound of arm 0, arm 0 is declared best.",
    },
    id: "lucb",
    name: "LUCB Best-Arm Identification",
    category: "searching",
    complexity: { time: "O(K) per round plus pulls", space: "O(K)" },
    defaultInput: { arms: [0.9, 0.7, 0.55, 0.35], epsilon: 0.6, delta: 0.5, maxRounds: 40 },
    visualType: "array",
    run,
    pseudocode: [
        "start: pull every arm once and record its mean estimate",
        "each round: compute UCB and LCB for every arm from its pull count",
        "let h be the arm with the largest empirical mean (the leader)",
        "let l be the arm with the largest UCB among the other arms",
        "if UCB(l) − LCB(h) ≤ ε: stop and declare h the best arm",
        "otherwise pull h and l so both confidence intervals shrink",
        "update the pull counts and the empirical means, then repeat",
        "done: report h as the identified best arm",
    ],
};

export default module;
