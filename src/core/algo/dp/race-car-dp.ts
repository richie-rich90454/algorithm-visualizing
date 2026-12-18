/**
 * race-car-dp.ts - Race Car
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A car starts at position 0 with speed 1 and only knows two instructions:
 * A (accelerate: position += speed, speed *= 2) and R (reverse: speed = -1
 * when it was positive, otherwise speed = 1). The task is the fewest
 * instructions that land exactly on a target distance.
 *
 * The DP is indexed by distance. For distance i let m be the smallest number
 * of accelerations that reaches or passes i, so 2^m - 1 >= i.
 *
 *   exact hit:  dp[i] = m
 *   overshoot:  dp[i] = m + 1 + dp[(2^m - 1) - i]
 *   undershoot: dp[i] = min over q of
 *               m + q + 1 + dp[i - (2^(m-1) - 1) + (2^q - 1)]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(target log target)
 *   Space: O(target)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per distance 0..target holding the current dp value.
 *   - The distance being solved is YELLOW (comparing).
 *   - Distances used by the recurrence are BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[i] only reads dp values at strictly smaller distances, so one
 *     ascending pass finalizes every entry.
 *   - Reversing is only useful right after an overshoot or undershoot, which
 *     is why the recurrence alternates accelerate and reverse blocks.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build bars for an array of dp values.
 *
 * @param values Dp values, possibly infinite.
 * @param states Optional index -> state overrides.
 * @returns Bar entities.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: Number.isFinite(value) ? String(value) : "inf",
        value: Number.isFinite(value) ? value : 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The race car solver.
 *
 * @param input `{ target }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { target?: number } | null) ?? {};
    const raw = Math.trunc(task.target ?? 10);
    const target = Number.isFinite(raw) ? Math.max(0, Math.min(40, raw)) : 10;
    const inf = Number.POSITIVE_INFINITY;
    const dp = new Array<number>(target + 1).fill(inf);
    dp[0] = 0;
    let step = 0;

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(
        0,
        new Map([[0, "sorted"]]),
        "Set up dp[0] = 0: the car already sits at distance 0.",
        {
            target,
        },
    );

    for (let i = 1; i <= target; i += 1) {
        let m = 0;
        while (2 ** m - 1 < i) m += 1;
        const reach = 2 ** m - 1;
        yield frame(
            2,
            new Map([[i, "comparing"]]),
            `Distance ${i}: ${m} accelerations reach ${reach}, the first position at or past it.`,
            { i, m, reach },
        );

        if (reach === i) {
            dp[i] = m;
            yield frame(1, new Map([[i, "sorted"]]), `Exact hit: dp[${i}] = ${m}.`, { i, dp: m });
        } else {
            const excess = reach - i;
            dp[i] = m + 1 + (dp[excess] ?? 0);
            yield frame(
                3,
                new Map([
                    [i, "comparing"],
                    [excess, "active"],
                ]),
                `Overshoot to ${reach}, reverse, and solve the ${excess} excess: dp[${i}] = ${dp[i]}.`,
                { i, excess, dp: dp[i] ?? 0 },
            );
        }

        const base = 2 ** (m - 1) - 1;
        for (let q = 0; q <= m - 2; q += 1) {
            yield frame(
                4,
                new Map([
                    [i, "comparing"],
                    [base, "active"],
                ]),
                `Try ${m - 1} accelerations to ${base}, reverse, ${q} accelerations, reverse.`,
                { i, base, q },
            );
            const rest = i - base + (2 ** q - 1);
            const candidate = m + q + 1 + (dp[rest] ?? 0);
            if (candidate < (dp[i] ?? inf)) dp[i] = candidate;
            yield frame(
                5,
                new Map([
                    [i, "comparing"],
                    [rest, "active"],
                ]),
                `Candidate ${candidate} from remaining distance ${rest}; dp[${i}] = ${dp[i]}.`,
                { i, q, rest, candidate, dp: dp[i] ?? 0 },
            );
        }
    }

    const answer = dp[target] ?? 0;
    const done = new Map<number, EntityState>();
    for (let k = 0; k <= target; k += 1) done.set(k, "sorted");
    yield frame(6, done, `Done: ${answer} instructions reach distance ${target}.`, {
        target,
        answer,
        dp: [...dp],
    });
}

/** The race car module, registered with the engine. */
const module: AlgorithmModule = {
    id: "race-car-dp",
    name: "Race Car",
    category: "dynamic-programming",
    complexity: { time: "O(target log target)", space: "O(target)" },
    defaultInput: { target: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "set up dp[0] <- 0 for the car already at distance 0",
        "if 2^m - 1 = i: dp[i] <- m, an exact landing",
        "for i <- 1 to target: let m be the least accelerations with 2^m - 1 >= i",
        "else dp[i] <- m + 1 + dp[(2^m - 1) - i], overshoot once and reverse",
        "for q <- 0 to m-2: try m-1 accelerations, reverse, q accelerations, reverse",
        "dp[i] <- min(dp[i], m + q + 1 + dp[i - (2^(m-1) - 1) + (2^q - 1)])",
        "done: dp[target] is the fewest instructions to reach target",
    ],
    education: {
        intuition:
            "Any optimal instruction sequence alternates blocks of accelerations with reversals, because reversing twice in a row cancels out. Between two reversals the car covers a block of the form 2^q - 1. The first block either lands exactly on the target or passes it; after an overshoot the car reverses and solves the excess distance; after an undershoot it reverses, backs up a little, reverses again, and solves what remains. The DP tries every such split, each of which refers to a strictly smaller distance.",
        invariants: [
            "dp[i] is finalized before any larger distance is solved.",
            "Every candidate for dp[i] is a complete instruction sequence ending exactly at i.",
            "The best candidate seen so far never increases during the q loop.",
        ],
        correctness:
            "Consider an optimal sequence for distance i. Look at its first reversal. Before it the car accelerated m' times, covering 2^m' - 1. If that equals i the sequence is m' accelerations. If it passed i, the remaining part must solve the excess after one reversal, costing 1 + dp[excess]. If it fell short, the sequence reverses, accelerates q times, reverses again, and then must solve the leftover distance, which the q loop enumerates. Taking the minimum over all these cases therefore finds the optimum, and induction on i proves each dp entry correct.",
        complexityRationale:
            "For each distance i the algorithm tries O(log i) values of q and does constant work per candidate, giving O(target log target) time. The dp table holds one number per distance, so space is O(target).",
        uses: [
            "Teaching state-space DP where the state hides in the physics",
            "Motion planning with acceleration and direction changes",
            "A compact example of a recurrence that mixes overshoot and undershoot",
        ],
        references: [
            "LeetCode problem 818, Race Car",
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
        ],
        workedExample:
            "For target 10 the first reach is 15 after 4 accelerations, so dp[10] starts at 4 + 1 + dp[5] = 7. Trying an undershoot with 3 accelerations to 7, a reverse, 2 accelerations, and a reverse leaves 10 - 7 + 3 = 6, costing 4 + 2 + 1 + dp[6] = 7 as well. The minimum is 7 instructions.",
    },
};

export default module;
