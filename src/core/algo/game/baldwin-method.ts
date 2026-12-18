/**
 * baldwin-method.ts - Baldwin's Iterated Borda Elimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Baldwin's method is a Condorcet-friendlier version of Borda count. Every
 * round it assigns Borda points to the candidates still in the race, drops the
 * candidate with the lowest total, and repeats until one remains. Because a
 * weak candidate disappears early, its supporters transfer their preferences
 * to their next choices, so a candidate who can beat everyone head to head is
 * rarely eliminated by a spoiler effect.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * voters * candidates) for the recounts
 *   Space: O(candidates) for the scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per candidate shows its current Borda score.
 *   - The candidate about to be eliminated is yellow, eliminated ones are red,
 *     and the winner is green.
 *   - meta carries the survivors, the elimination order, and the winner.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BaldwinInput {
    rankings?: number[][];
}

const DEFAULT_RANKINGS: number[][] = [
    [0, 1, 2, 3],
    [1, 2, 0, 3],
    [2, 0, 1, 3],
    [0, 2, 1, 3],
    [1, 0, 2, 3],
];

function bordaScores(rankings: number[][], survivors: Set<number>, candidates: number): number[] {
    const scores = new Array<number>(candidates).fill(0);
    for (const ballot of rankings) {
        const filtered = [...new Set(ballot)].filter((candidate) => survivors.has(candidate));
        filtered.forEach((candidate, position) => {
            scores[candidate] = (scores[candidate] ?? 0) + filtered.length - 1 - position;
        });
    }
    return scores;
}

function makeBars(
    scores: number[],
    eliminated: Set<number>,
    winner: number | null,
    lowest: number | null,
): VisualEntity[] {
    return scores.map((score, index) => {
        let state: EntityState = "idle";
        if (eliminated.has(index)) state = "swapped";
        else if (index === winner) state = "sorted";
        else if (index === lowest) state = "comparing";
        else state = "visited";
        return {
            id: `candidate-${index}`,
            type: "bar",
            label: eliminated.has(index) ? `C${index} out` : `C${index}:${score}`,
            value: score,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { candidate: index, score, eliminated: eliminated.has(index) },
        };
    });
}

/** The Baldwin method generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BaldwinInput | null) ?? {};
    const rawRankings = Array.isArray(task.rankings)
        ? task.rankings.map((ballot) => ballot.map(Number))
        : DEFAULT_RANKINGS.map((ballot) => [...ballot]);
    // Renumber candidate ids to 0..k-1: a sparse id (say 1000) would otherwise
    // size the score arrays and the round loop by the largest id, not the count.
    const ids = [...new Set(rawRankings.flat())].sort((a, b) => a - b);
    const rank = new Map(ids.map((id, position) => [id, position] as const));
    const rankings = rawRankings.map((ballot) => ballot.map((id) => rank.get(id) ?? 0));
    const candidates = Math.max(1, ...rankings.flat().map((candidate) => candidate + 1));
    const survivors = new Set<number>(Array.from({ length: candidates }, (_, index) => index));
    const eliminated = new Set<number>();
    const eliminationOrder: number[] = [];
    let scores = new Array<number>(candidates).fill(0);
    let lowest: number | null = null;
    let winner: number | null = null;
    let round = 0;
    let step = 0;

    const emit = (description: string, codeLine: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(scores, eliminated, winner, lowest),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                candidates,
                voters: rankings.length,
                round,
                scores: [...scores],
                survivors: [...survivors].sort((a, b) => a - b),
                eliminated: [...eliminationOrder],
                winner: winner ?? -1,
                rankings: rankings.flat(),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Read ${rankings.length} ballots over ${candidates} candidates.`, 0);
    scores = bordaScores(rankings, survivors, candidates);
    yield emit("Assign Borda points by position on every ballot.", 1);

    while (survivors.size > 1) {
        round += 1;
        yield emit(`Round ${round}: ${survivors.size} candidates remain.`, 2);
        let lowestScore = Number.POSITIVE_INFINITY;
        lowest = null;
        for (const candidate of [...survivors].sort((a, b) => a - b)) {
            const score = scores[candidate] ?? 0;
            if (score < lowestScore) {
                lowestScore = score;
                lowest = candidate;
            }
        }
        yield emit(`Candidate ${lowest} has the lowest Borda total ${lowestScore}.`, 3);
        if (lowest !== null) {
            survivors.delete(lowest);
            eliminated.add(lowest);
            eliminationOrder.push(lowest);
        }
        yield emit(`Eliminate candidate ${lowest} from the race.`, 4);
        scores = bordaScores(rankings, survivors, candidates);
        yield emit("Recount Borda points using only the survivors.", 5);
    }

    winner = [...survivors][0] ?? null;
    yield emit(`Candidate ${winner} is the last one standing and wins.`, 6);
    yield emit(
        `Done: winner ${winner} after eliminating ${eliminationOrder.join(", ") || "nobody"}.`,
        7,
    );
}

/** The Baldwin method module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Plain Borda count can elect a candidate who loses every head-to-head matchup because a spoiler splits the field. Baldwin fixes this by repeating the count: the weakest Borda candidate is removed, its voters' next preferences become active, and the scores are recomputed. Strong candidates survive each round while weak ones drain away, so the final survivor tends to be broadly acceptable rather than merely the least disliked.",
        invariants: [
            "Exactly one candidate is eliminated per round, so the survivor set shrinks by one each time.",
            "Borda points are always recomputed over the current survivors only.",
            "An eliminated candidate never returns.",
        ],
        correctness:
            "The procedure terminates because the survivor set strictly decreases each round. The final survivor is the candidate who was never the lowest Borda score in any of the rounds it contested, which is the defining outcome of iterated Borda elimination. Ties in the Borda total are broken by the lowest candidate index, which makes the result deterministic.",
        complexityRationale:
            "There are at most c minus one rounds. Each round scans all v ballots of length at most c and then scans the survivors, so a round costs O(v c) and the whole method costs O(v c^2). Storing the scores needs O(c) space.",
        uses: [
            "Committee and club elections that want a Condorcet-like outcome",
            "Preference aggregation in recommendation and ranking systems",
            "Any setting where a Borda count is vulnerable to a spoiler",
        ],
        references: [
            "Baldwin, Innes and Sanders, The Technique of the Nanson Preferential Majority System, 1926",
            "Tideman, Collective Decisions and Voting, Chapter 8",
            "Fishburn, The Theory of Social Choice, 1973",
        ],
        workedExample:
            "With ballots 0123, 1203, 2013, 0213, 1023 the first Borda totals are 11, 10, 9, 0, so candidate 3 is eliminated. Among 0, 1, 2 the totals become 6, 5, 4, so 2 goes. Between 0 and 1 the totals are 3 and 2, so 1 goes and candidate 0 wins.",
    },
    id: "baldwin-method",
    name: "Baldwin's Method",
    category: "game",
    complexity: { time: "O(voters * candidates^2)", space: "O(candidates)" },
    defaultInput: { rankings: DEFAULT_RANKINGS.map((ballot) => [...ballot]) },
    visualType: "array",
    run,
    pseudocode: [
        "read the ballots and the candidate list",
        "assign Borda points by position on every ballot",
        "while more than one candidate remains",
        "find the candidate with the lowest total",
        "eliminate that candidate",
        "recount Borda points using only the survivors",
        "the last surviving candidate is the Baldwin winner",
        "done: report the elimination order and the winner",
    ],
};

export default module;
