/**
 * glicko-rating.ts - Glicko Rating Update
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Glicko extends Elo by tracking not only a player's rating but also how sure
 * the system is about it, the rating deviation RD. A large RD means the rating
 * is uncertain and can move quickly; a small RD means it is stable. For each
 * rating period the player's wins, losses, and draws against opponents with
 * their own ratings and deviations update both numbers. The expected score of
 * an opponent is discounted by that opponent's own uncertainty, and the total
 * information from the games shrinks the player's deviation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k games in a rating period
 *   Space: O(k) for the per-game terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid has one row per opponent and columns for rating, deviation,
 *     g, expected score, actual score, and the surprise contribution.
 *   - The column being computed is highlighted; metadata carries the update.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const Q = Math.log(10) / 400;

interface Opponent {
    rating: number;
    rd: number;
    score: number;
}

/** The g factor that discounts an opponent by its rating deviation. */
export function gFactor(rd: number): number {
    return 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
}

/** Expected score against an opponent. */
export function expectedScore(rating: number, opponent: Opponent): number {
    return 1 / (1 + 10 ** ((-gFactor(opponent.rd) * (rating - opponent.rating)) / 400));
}

/** One Glicko update for a rating period. */
export function updateGlicko(
    rating: number,
    rd: number,
    opponents: Opponent[],
): { rating: number; rd: number; d2: number; information: number } {
    if (opponents.length === 0) {
        return { rating, rd, d2: Number.POSITIVE_INFINITY, information: 0 };
    }
    let information = 0;
    let surprise = 0;
    for (const opponent of opponents) {
        const g = gFactor(opponent.rd);
        const expected = expectedScore(rating, opponent);
        information += g * g * expected * (1 - expected);
        surprise += g * (opponent.score - expected);
    }
    const d2 = information > 0 ? 1 / (Q * Q * information) : Number.POSITIVE_INFINITY;
    const precision = 1 / (rd * rd) + (Number.isFinite(d2) ? 1 / d2 : 0);
    const newRating = rating + (Q / precision) * surprise;
    const newRd = Math.sqrt(1 / precision);
    return { rating: newRating, rd: newRd, d2, information };
}

/** Grid cells: one row per opponent and one column per quantity. */
function makeCells(
    opponents: Opponent[],
    gValues: number[],
    expected: number[],
    activeColumn: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    opponents.forEach((opponent, row) => {
        const columns: Array<[string, number]> = [
            ["rating", opponent.rating],
            ["rd", opponent.rd],
            ["g", gValues[row] ?? 0],
            ["expected", expected[row] ?? 0],
            ["score", opponent.score],
            ["surprise", (gValues[row] ?? 0) * (opponent.score - (expected[row] ?? 0))],
        ];
        columns.forEach(([kind, value], col) => {
            const state: EntityState = col === activeColumn ? "active" : "idle";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: kind === "score" ? value.toFixed(1) : value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind },
            });
        });
    });
    return cells;
}

/** The Glicko generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rating?: number; rd?: number; opponents?: Opponent[] } | null) ?? {};
    const rating = typeof task.rating === "number" ? task.rating : 1500;
    const rd = typeof task.rd === "number" && task.rd > 0 ? task.rd : 200;
    const opponents: Opponent[] =
        Array.isArray(task.opponents)
            ? task.opponents.map((opponent) => ({
                  rating: Number(opponent.rating) || 1500,
                  rd: Math.max(1, Number(opponent.rd) || 100),
                  score: Math.max(0, Math.min(1, Number(opponent.score) || 0)),
              }))
            : [
                  { rating: 1400, rd: 30, score: 1 },
                  { rating: 1550, rd: 100, score: 0 },
                  { rating: 1700, rd: 300, score: 0.5 },
              ];
    const gValues: number[] = [];
    const expected: number[] = [];
    let information = 0;
    let step = 0;
    const meta = (extra: Record<string, number | string | number[]> = {}) => ({
        rows: opponents.length,
        cols: 6,
        rating,
        rd,
        gValues: gValues.slice(),
        expected: expected.slice(),
        information,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(opponents, gValues, expected, -1),
        edges: [],
        description: `Player rated ${rating} with deviation ${rd.toFixed(1)} plays ${opponents.length} game(s) this period.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    for (let row = 0; row < opponents.length; row += 1) {
        const opponent = opponents[row] as Opponent;
        const g = gFactor(opponent.rd);
        gValues.push(g);
        yield {
            stepNumber: step,
            entities: makeCells(opponents, gValues, expected, 2),
            edges: [],
            description: `Opponent ${row} has deviation ${opponent.rd.toFixed(1)}, so its result is weighted by g = ${g.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta({ row }),
        };
        step += 1;

        const e = expectedScore(rating, opponent);
        expected.push(e);
        yield {
            stepNumber: step,
            entities: makeCells(opponents, gValues, expected, 3),
            edges: [],
            description: `Expected score against ${opponent.rating} is ${e.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ row }),
        };
        step += 1;

        information += g * g * e * (1 - e);
        yield {
            stepNumber: step,
            entities: makeCells(opponents, gValues, expected, 5),
            edges: [],
            description: `Accumulate g^2 E (1-E) = ${(g * g * e * (1 - e)).toFixed(5)}; total information ${information.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ row }),
        };
        step += 1;
    }

    const d2 = information > 0 ? 1 / (Q * Q * information) : Number.POSITIVE_INFINITY;
    const precision = 1 / (rd * rd) + (Number.isFinite(d2) ? 1 / d2 : 0);
    let surprise = 0;
    for (let row = 0; row < opponents.length; row += 1) {
        surprise += (gValues[row] ?? 0) * ((opponents[row]?.score ?? 0) - (expected[row] ?? 0));
    }
    const newRating = rating + (Q / precision) * surprise;
    yield {
        stepNumber: step,
        entities: makeCells(opponents, gValues, expected, -1),
        edges: [],
        description: `The weighted surprise is ${surprise.toFixed(4)}, so the rating moves from ${rating} to ${newRating.toFixed(2)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta({ d2, surprise, newRating }),
    };
    step += 1;

    const newRd = Math.sqrt(1 / precision);
    yield {
        stepNumber: step,
        entities: makeCells(opponents, gValues, expected, -1),
        edges: [],
        description: `The extra information shrinks the deviation from ${rd.toFixed(1)} to ${newRd.toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta({ d2, surprise, newRating, newRd }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(opponents, gValues, expected, -1),
        edges: [],
        description: `Done: new rating ${newRating.toFixed(2)} with deviation ${newRd.toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ d2, surprise, newRating, newRd }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A rating is an estimate, and an estimate should carry an error bar. Glicko pairs the rating with a deviation. A new or inactive player has a wide deviation, so a few games move the rating a lot. A veteran has a narrow deviation, so the rating barely budges. Beating a strong, well-known opponent is strong evidence; beating an uncertain opponent is discounted.",
        invariants: [
            "The rating deviation is always positive.",
            "A larger opponent deviation gives a smaller g factor and a weaker update.",
            "The new deviation never exceeds the old one after at least one game.",
            "With no games the rating and deviation are unchanged.",
        ],
        correctness:
            "The expected score is the logistic function of the g-weighted rating difference, so it lies strictly between zero and one. The information sum g^2 E (1-E) is the Fisher information of each game, and its inverse gives the variance d^2 of the rating estimate. Combining the prior precision 1/RD^2 with the data precision 1/d^2 yields the posterior precision, whose inverse square root is the new deviation. The surprise-weighted sum moves the mean by the posterior variance times the score gradient, which is the Bayes update for a Gaussian posterior. The companion test recomputes every formula independently.",
        complexityRationale:
            "Each game contributes a constant number of arithmetic operations, so a rating period costs O(k) time and stores O(k) intermediate terms.",
        uses: [
            "Online game and chess rating systems",
            "Matchmaking services that need an uncertainty estimate",
            "Ranking contestants in tournaments with uneven schedules",
        ],
        references: [
            "Glickman, Parameter Estimation in Large Dynamic Paired Comparison Experiments, 1999",
            "Glickman, The Glicko System, explanatory notes",
        ],
        workedExample:
            "A 1500-rated player with deviation 200 beats a 1400-rated opponent whose deviation is 30. The opponent is well known, so g is near one, and the expected score is about 0.64. The win adds about 0.36 times the g factor to the surprise, and the large prior deviation lets the rating rise noticeably while the deviation shrinks.",
    },
    id: "glicko-rating",
    name: "Glicko Rating Update",
    category: "game",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: {
        rating: 1500,
        rd: 200,
        opponents: [
            { rating: 1400, rd: 30, score: 1 },
            { rating: 1550, rd: 100, score: 0 },
            { rating: 1700, rd: 300, score: 0.5 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the player rating, its deviation, and the opponent results",
        "for each opponent compute g(RD) from its rating deviation",
        "compute the expected score E from the rating difference",
        "accumulate the information sum g^2 E (1-E)",
        "set the new rating from the weighted score surprises",
        "shrink the rating deviation using the information sum",
        "done: report the new rating and deviation",
    ],
};

export default module;
