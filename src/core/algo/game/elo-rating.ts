/**
 * elo-rating.ts - The Elo Rating System
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Elo keeps a numeric rating for every player. Before a match it predicts the
 * chance each side wins from the rating gap; after the match each rating moves
 * by a fixed step size times the surprise, the difference between the actual
 * score and the predicted one. Winners of upsets gain a lot, favorites who win
 * gain little, and the total rating in a match is preserved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) for m matches
 *   Space: O(p) for p player ratings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per player, height equal to the current rating.
 *   - The two players in the current match are yellow.
 *   - The final frame ranks the players by rating.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EloMatch {
    a: number;
    b: number;
    scoreA: number;
}

interface EloInput {
    k?: number;
    ratings?: number[];
    matches?: EloMatch[];
}

const defaultRatings = [1600, 1500, 1400, 1300];
const defaultMatches: EloMatch[] = [
    { a: 0, b: 1, scoreA: 1 },
    { a: 2, b: 3, scoreA: 0 },
    { a: 0, b: 2, scoreA: 0.5 },
    { a: 1, b: 3, scoreA: 1 },
    { a: 1, b: 2, scoreA: 0.5 },
];

/** Probability that the player rated `ratingA` beats the one rated `ratingB`. */
function expectedScore(ratingA: number, ratingB: number): number {
    return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

/** Build rating bars, highlighting the pair that is currently playing. */
function makeBars(ratings: number[], active: Set<number>, ranked: number[] = []): VisualEntity[] {
    return ratings.map((rating, index) => {
        let state: EntityState = "idle";
        if (active.has(index)) {
            state = "comparing";
        } else if (ranked.length > 0) {
            state = "sorted";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `P${index} ${rating.toFixed(1)}`,
            value: rating,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { player: index, rank: ranked.indexOf(index) },
        };
    });
}

/** Index order of players from highest to lowest rating. */
function ranking(ratings: number[]): number[] {
    return ratings
        .map((rating, index) => ({ rating, index }))
        .sort((left, right) => right.rating - left.rating || left.index - right.index)
        .map((entry) => entry.index);
}

/** The Elo rating generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EloInput | null) ?? {};
    const k = typeof task.k === "number" && task.k > 0 ? task.k : 32;
    const ratings: number[] =
        Array.isArray(task.ratings) && task.ratings.length >= 2
            ? task.ratings.map((rating) => Number(rating) || 0)
            : [...defaultRatings];
    const matches: EloMatch[] =
        Array.isArray(task.matches) && task.matches.length > 0
            ? task.matches
                  .filter(
                      (match) => match && Number.isInteger(match.a) && Number.isInteger(match.b),
                  )
                  .map((match) => ({
                      a: match.a,
                      b: match.b,
                      scoreA: match.scoreA === 1 ? 1 : match.scoreA === 0 ? 0 : 0.5,
                  }))
            : defaultMatches.map((match) => ({ ...match }));

    const working = [...ratings];
    const total = working.reduce((sum, rating) => sum + rating, 0);
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeBars(working, new Set()),
        edges: [],
        description: `Elo pool of ${working.length} players starting at [${working.join(", ")}] with K = ${k}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            matches: matches.length,
            k,
            ratings: [...working],
            total,
            expectedA: 0,
            expectedB: 0,
            match: -1,
            ranking: ranking(working).join(","),
            done: false,
        },
    };

    for (let index = 0; index < matches.length; index += 1) {
        const match = matches[index]!;
        const a = match.a % working.length;
        const b = match.b % working.length;
        if (a === b) {
            continue;
        }
        const ratingA = working[a]!;
        const ratingB = working[b]!;
        const expectedA = expectedScore(ratingA, ratingB);
        const expectedB = 1 - expectedA;
        const scoreA = match.scoreA;
        const scoreB = 1 - scoreA;

        yield {
            stepNumber: step++,
            entities: makeBars(working, new Set([a, b])),
            edges: [],
            description: `Match ${index + 1} begins: P${a} vs P${b}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                matches: matches.length,
                k,
                ratings: [...working],
                total,
                expectedA: 0,
                expectedB: 0,
                match: index,
                scoreA,
                ranking: ranking(working).join(","),
                done: false,
            },
        };

        yield {
            stepNumber: step++,
            entities: makeBars(working, new Set([a, b])),
            edges: [],
            description: `Match ${index + 1}: P${a} (${ratingA.toFixed(0)}) vs P${b} (${ratingB.toFixed(0)}) predicts ${expectedA.toFixed(3)} and ${expectedB.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                matches: matches.length,
                k,
                ratings: [...working],
                total,
                expectedA,
                expectedB,
                match: index,
                scoreA,
                ranking: ranking(working).join(","),
                done: false,
            },
        };

        working[a] = ratingA + k * (scoreA - expectedA);
        yield {
            stepNumber: step++,
            entities: makeBars(working, new Set([a])),
            edges: [],
            description: `P${a} scored ${scoreA}; rating moves ${(k * (scoreA - expectedA)).toFixed(1)} to ${working[a]!.toFixed(1)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                matches: matches.length,
                k,
                ratings: [...working],
                total,
                expectedA,
                expectedB,
                match: index,
                scoreA,
                ranking: ranking(working).join(","),
                done: false,
            },
        };

        working[b] = ratingB + k * (scoreB - expectedB);
        yield {
            stepNumber: step++,
            entities: makeBars(working, new Set([b])),
            edges: [],
            description: `P${b} scored ${scoreB}; rating moves ${(k * (scoreB - expectedB)).toFixed(1)} to ${working[b]!.toFixed(1)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                matches: matches.length,
                k,
                ratings: [...working],
                total,
                expectedA,
                expectedB,
                match: index,
                scoreA,
                ranking: ranking(working).join(","),
                done: false,
            },
        };

        yield {
            stepNumber: step++,
            entities: makeBars(working, new Set([a, b])),
            edges: [],
            description: `Total rating is still ${working.reduce((sum, rating) => sum + rating, 0).toFixed(1)}; carrying both ratings forward.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                matches: matches.length,
                k,
                ratings: [...working],
                total,
                expectedA,
                expectedB,
                match: index,
                scoreA,
                ranking: ranking(working).join(","),
                done: false,
            },
        };
    }

    const order = ranking(working);
    yield {
        stepNumber: step,
        entities: makeBars(working, new Set(), order),
        edges: [],
        description: `Final ranking: ${order.map((player) => `P${player} (${working[player]!.toFixed(1)})`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            matches: matches.length,
            k,
            ratings: [...working],
            total,
            expectedA: 0,
            expectedB: 0,
            match: matches.length,
            ranking: order.join(","),
            leader: order[0] ?? -1,
            done: true,
        },
    };
}

/** The Elo rating module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Each player carries a single number that summarizes past results. Comparing two numbers gives a predicted win chance: a 400-point lead means about a ten-to-one chance. After the game, move each rating toward the result by a fixed fraction of the prediction error, so upsets move ratings more than expected wins.",
        invariants: [
            "The two expected scores of a match sum to one.",
            "The two rating changes of a match sum to zero.",
            "A player's rating only changes by K times the prediction error.",
        ],
        correctness:
            "For a match with actual scores sA and sB summing to one and expected scores eA and eB also summing to one, the combined change is K(sA - eA) + K(sB - eB) = K(1 - 1) = 0, so the total rating is conserved. Repeating this update over any match sequence therefore preserves the pool total, and the expected-score formula is exactly the logistic curve 1 / (1 + 10^(gap/400)) that Elo defined.",
        complexityRationale:
            "Each match performs a constant number of arithmetic operations on two ratings, so m matches cost O(m) time. The p ratings are the only state, giving O(p) space.",
        uses: [
            "Ranking chess and other competitive players",
            "Matchmaking in online games",
            "Teaching pair comparison and online estimation",
        ],
        references: [
            "Elo, The Rating of Chessplayers, Past and Present, 1978",
            "Glickman, A Comprehensive Guide to Chess Ratings, 1995",
        ],
        workedExample:
            "With K = 32, a 1600-rated player facing 1500 expects about 0.64. A win moves the rating by 32 times (1 - 0.64), about 11.5 points, while the opponent loses the same 11.5. A loss would move the favorite down by 32 times 0.64, about 20.5 points, and the underdog up by the same amount.",
    },
    id: "elo-rating",
    name: "Elo Rating System",
    category: "game",
    complexity: { time: "O(m)", space: "O(p)" },
    defaultInput: { k: 32, ratings: defaultRatings, matches: defaultMatches },
    visualType: "array",
    run,
    pseudocode: [
        "start from each player's initial rating",
        "for each match result in order",
        "compute expected A and expected B from the rating gap",
        "update A by K times actual minus expected",
        "update B by K times actual minus expected",
        "carry both ratings into the next match",
        "done: report final ratings in ranked order",
    ],
};

export default module;
