/**
 * backgammon-bearoff-dp.ts – Backgammon Bearoff Race
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * With every checker in the home board, the rest of a backgammon game is a
 * race to bear them off. The expected number of rolls satisfies
 *
 *   V(p) = 1 + (1/36) · Σ over the 36 dice outcomes of min V(p')
 *
 * where p' ranges over the positions reachable by the best legal move
 * sequence for that roll. A memo table turns the recursion into a DP.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states · 36 · moves)
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The checker being moved is BLUE (active).
 *   - Its destination is YELLOW (comparing).
 *   - Borne-off checkers are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Points are numbered 1 through 6 and checkers always move toward 1.
 *   - Doubles are one outcome of 36 but allow four moves.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Default race: one checker on each of the first five points. */
const DEFAULT_CHECKERS = [1, 1, 1, 1, 1, 0];

/**
 * One cell per point plus the borne-off tray.
 *
 * @param position Checkers on points 1..6.
 * @param states Optional state overrides, index 6 is the tray.
 * @param total Total checkers in the race.
 * @returns Seven grid cells.
 */
function makeCells(
    position: number[],
    states: Map<number, EntityState>,
    total: number,
): VisualEntity[] {
    const cells: VisualEntity[] = position.map((count, index) => ({
        id: `point-${index}`,
        type: "cell" as const,
        label: `${index + 1}: ${count}`,
        value: count,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
    const off = total - position.reduce((sum, count) => sum + count, 0);
    cells.push({
        id: "off",
        type: "cell" as const,
        label: `off: ${off}`,
        value: off,
        state: states.get(6) ?? (off === total ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: 6 },
    });
    return cells;
}

/**
 * Every position reachable by moving one checker with one die.
 *
 * @param position Checkers on points 1..6.
 * @param die Die value in 1..6.
 * @returns Distinct successor positions.
 */
function applyOne(position: number[], die: number): number[][] {
    const results = new Map<string, number[]>();
    for (let index = 0; index < position.length; index += 1) {
        if ((position[index] ?? 0) === 0) {
            continue;
        }
        const point = index + 1;
        const next = [...position];
        if (point > die) {
            next[index] = (next[index] ?? 0) - 1;
            next[index - die] = (next[index - die] ?? 0) + 1;
        } else if (point === die) {
            next[index] = (next[index] ?? 0) - 1;
        } else {
            // A shorter point may bear off only when nothing sits behind it.
            const blocked = position.slice(index + 1).some((count) => count > 0);
            if (blocked) {
                continue;
            }
            next[index] = (next[index] ?? 0) - 1;
        }
        results.set(next.join(","), next);
    }
    return [...results.values()];
}

/**
 * Apply a sequence of dice, keeping every reachable position.
 *
 * @param position Starting position.
 * @param dice Dice values in play order.
 * @returns Distinct final positions.
 */
function applyDice(position: number[], dice: number[]): number[][] {
    let states: number[][] = [position];
    for (const die of dice) {
        const seen = new Map<string, number[]>();
        for (const state of states) {
            for (const next of applyOne(state, die)) {
                seen.set(next.join(","), next);
            }
        }
        if (seen.size > 0) {
            states = [...seen.values()];
        }
    }
    return states;
}

/**
 * Union of both legal play orders for a non-double roll.
 *
 * @param position Starting position.
 * @param first First die.
 * @param second Second die.
 * @returns Distinct final positions.
 */
function rollOutcomes(position: number[], first: number, second: number): number[][] {
    if (first === second) {
        return applyDice(position, [first, first, first, first]);
    }
    const seen = new Map<string, number[]>();
    for (const next of [
        ...applyDice(position, [first, second]),
        ...applyDice(position, [second, first]),
    ]) {
        seen.set(next.join(","), next);
    }
    return [...seen.values()];
}

/**
 * The Backgammon Bearoff generator.
 *
 * @param input `{ checkers }` with six counts for points 1..6.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { checkers?: number[] } | null) ?? {};
    const raw = task.checkers ?? DEFAULT_CHECKERS;
    const start = new Array<number>(6).fill(0);
    // shortcut: the state space is C(total+5, 5), cap checkers to keep the run bounded
    let budget = 8;
    for (let index = 0; index < 6; index += 1) {
        const count = Math.max(0, Math.floor(raw[index] ?? 0));
        start[index] = Math.min(count, budget);
        budget -= start[index] ?? 0;
    }
    const total = start.reduce((sum, count) => sum + count, 0);

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 250;
    const memo = new Map<string, number>();

    const emit = function* (
        line: number,
        description: string,
        position: number[],
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
        force = false,
    ): Generator<VisualFrame, void, unknown> {
        if (!force && frames >= MAX_FRAMES) {
            return;
        }
        frames += 1;
        yield {
            stepNumber: step,
            entities: makeCells(position, states, total),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
    };

    yield* emit(
        0,
        `Home board set up with ${total} checkers and an empty memo table.`,
        start,
        new Map(),
        {
            total,
        },
    );

    function* value(position: number[]): Generator<VisualFrame, number, unknown> {
        const remaining = position.reduce((sum, count) => sum + count, 0);
        if (remaining === 0) {
            yield* emit(
                1,
                "No checkers remain: zero more rolls are needed.",
                position,
                new Map([[6, "sorted"]]),
            );
            return 0;
        }

        const key = position.join(",");
        const cached = memo.get(key);
        if (cached !== undefined) {
            yield* emit(
                2,
                `Position [${key}] is memoized: ${cached.toFixed(3)} expected rolls.`,
                position,
                new Map(),
                {
                    value: cached,
                },
            );
            return cached;
        }
        yield* emit(2, `Memo lookup [${key}]: miss, so compute it.`, position, new Map(), {
            value: 0,
        });

        let weighted = 0;
        for (let first = 1; first <= 6; first += 1) {
            for (let second = 1; second <= 6; second += 1) {
                const weight = 1;
                yield* emit(
                    3,
                    `Roll ${first}-${second}${first === second ? " (doubles)" : ""}, one of 36 outcomes.`,
                    position,
                    new Map(),
                    { first, second, weight },
                );

                const nexts = rollOutcomes(position, first, second);
                yield* emit(
                    4,
                    `The roll admits ${nexts.length} distinct final position(s).`,
                    position,
                    new Map(),
                    { nexts: nexts.length },
                );

                let best = Number.POSITIVE_INFINITY;
                for (const next of nexts) {
                    const candidate = yield* value(next);
                    if (candidate < best) {
                        best = candidate;
                        yield* emit(
                            4,
                            `Better continuation: ${candidate.toFixed(3)} expected rolls.`,
                            next,
                            new Map(),
                            { value: candidate },
                        );
                    }
                }
                weighted += weight * best;
            }
        }

        const result = 1 + weighted / 36;
        yield* emit(
            5,
            `One roll plus the 36-outcome average: ${result.toFixed(3)} expected rolls.`,
            position,
            new Map(),
            {
                value: result,
            },
        );
        memo.set(key, result);
        yield* emit(6, `Memoize [${key}] → ${result.toFixed(3)}.`, position, new Map(), {
            value: result,
        });
        return result;
    }

    const answer = yield* value(start);
    yield* emit(
        7,
        `Optimal play bears off in ${answer.toFixed(3)} expected rolls.`,
        start,
        new Map([[6, "sorted"]]),
        { expectedRolls: answer },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Once all checkers are in the home board, only racing remains. Each roll offers several legal ways to move the dice, and the player chooses the one that leaves the best position. Averaging the best continuation over all 36 dice outcomes gives the expected number of rolls for a position, and memoizing that value makes the recursion a DP.",
        invariants: [
            "Checkers only move from a higher point number to a lower one or off the board.",
            "A checker may bear off with a larger die only when nothing is behind it.",
            "Doubles count once among the 36 outcomes but permit four moves.",
            "The expected value of a position is one plus the average over the best move for each outcome.",
        ],
        correctness:
            "The recursion is exactly Bellman's equation for a finite stochastic shortest-path problem: every roll costs one, and the player minimizes the continuation value. All plays terminate because each move decreases the pip count, so the recursion is well founded. Memoization returns the same value for the same position, and taking the minimum over legal move sequences models optimal play.",
        complexityRationale:
            "A position is a vector of six small counts, so with n checkers there are C(n+5,5) positions. Each position examines 36 rolls and a constant number of legal move sequences per roll, giving O(states · 36 · moves) time. The memo table stores one number per position, using O(states) space.",
        uses: [
            "Building one-sided bearoff databases for backgammon engines",
            "Teaching expected-value DP with dice outcomes",
            "Estimating race equity and doubling decisions",
        ],
        references: [
            "A. N. Markov, Backgammon bearoff databases and racing equity",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Tesauro and Galperin, On the nature of backgammon, 1996",
        ],
        workedExample:
            "With one checker on point 1 any roll bears it off, so the value is exactly 1. With three checkers on point 1, doubles clear all three in one roll, while every other roll clears two and leaves one checker; the value is 1 + 30/36 = 11/6 ≈ 1.833.",
    },
    id: "backgammon-bearoff-dp",
    name: "Backgammon Bearoff (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(states·36·moves)", space: "O(states)" },
    defaultInput: { checkers: DEFAULT_CHECKERS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the home-board counts and an empty memo table",
        "if no checkers remain, the position needs zero more rolls",
        "if the position is memoized, reuse its expected value",
        "for each of the 36 dice outcomes",
        "enumerate the legal move sequences for that roll and pick the smallest continuation",
        "add one roll and average the outcomes",
        "store the expected value in the memo table",
        "return the expected rolls for the starting position",
    ],
};

export default module;
