/**
 * poker-hand-evaluator.ts - Five-Card Poker Hand Evaluator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Classifies a five-card poker hand into its category, from high card up to
 * straight flush, and builds a tiebreak key so two hands in the same category
 * can be ordered. The category dominates; within it the ranks of the
 * significant groups are compared in order, followed by kickers. This is the
 * core of every poker game, equity calculator, and training tool.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for a fixed five-card hand
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five card cells show the hand; they reorder by descending rank.
 *   - Cards in the detected flush or straight are yellow.
 *   - The final frame turns the winning group green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const RANK_TEXT = "23456789TJQKA";
const SUITS = "SHDC";
const DEFAULT_CARDS = ["KS", "KD", "KC", "4H", "4S"];

const CATEGORY_NAMES = [
    "High Card",
    "One Pair",
    "Two Pair",
    "Three of a Kind",
    "Straight",
    "Flush",
    "Full House",
    "Four of a Kind",
    "Straight Flush",
];

interface Card {
    rank: number;
    suit: string;
    label: string;
}

interface Group {
    rank: number;
    count: number;
}

/** Parse a card such as AS, 10H, or TD. */
function parseCard(text: unknown): Card | null {
    if (typeof text !== "string") return null;
    const token = text.trim().toUpperCase();
    if (token.length < 2) return null;
    const suit = token[token.length - 1] ?? "";
    if (!SUITS.includes(suit)) return null;
    const rankPart = token.slice(0, -1);
    let rank = -1;
    if (rankPart === "10") rank = 10;
    else if (rankPart.length === 1) {
        const index = RANK_TEXT.indexOf(rankPart);
        if (index >= 0) rank = index + 2;
    }
    if (rank < 2 || rank > 14) return null;
    return { rank, suit, label: `${rankPart}${suit}` };
}

/** Count equal ranks and order groups by count, then rank. */
function groupRanks(ranks: number[]): Group[] {
    const counts = new Map<number, number>();
    for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);
    return [...counts.entries()]
        .map(([rank, count]) => ({ rank, count }))
        .sort((a, b) => b.count - a.count || b.rank - a.rank);
}

/** Detect a straight and return its high card, or zero. */
function straightHigh(ranks: number[]): number {
    const unique = [...new Set(ranks)].sort((a, b) => b - a);
    if (unique.length !== 5) return 0;
    if ((unique[0] ?? 0) - (unique[4] ?? 0) === 4) return unique[0] ?? 0;
    if (
        unique[0] === 14 &&
        unique[1] === 5 &&
        unique[2] === 4 &&
        unique[3] === 3 &&
        unique[4] === 2
    )
        return 5;
    return 0;
}

interface Evaluation {
    category: number;
    categoryName: string;
    tiebreak: number[];
    flush: boolean;
    straight: number;
    groups: Group[];
}

/** Evaluate five parsed cards. */
function evaluate(cards: Card[]): Evaluation {
    const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
    const flush = cards.every((card) => card.suit === cards[0]?.suit);
    const straight = straightHigh(ranks);
    const groups = groupRanks(ranks);
    const first = groups[0];
    const second = groups[1];

    let category = 0;
    if (straight > 0 && flush) category = 8;
    else if (first?.count === 4) category = 7;
    else if (first?.count === 3 && second?.count === 2) category = 6;
    else if (flush) category = 5;
    else if (straight > 0) category = 4;
    else if (first?.count === 3) category = 3;
    else if (first?.count === 2 && second?.count === 2) category = 2;
    else if (first?.count === 2) category = 1;

    let tiebreak: number[] = [];
    if (category === 8 || category === 4) {
        tiebreak = [straight];
    } else if (category === 7) {
        tiebreak = [first?.rank ?? 0, second?.rank ?? 0];
    } else if (category === 6) {
        tiebreak = [first?.rank ?? 0, second?.rank ?? 0];
    } else if (category === 5 || category === 0) {
        tiebreak = [...ranks];
    } else if (category === 3) {
        tiebreak = [first?.rank ?? 0, ...groups.slice(1).map((group) => group.rank)];
    } else if (category === 2) {
        tiebreak = [first?.rank ?? 0, second?.rank ?? 0, groups[2]?.rank ?? 0];
    } else if (category === 1) {
        tiebreak = [first?.rank ?? 0, ...groups.slice(1).map((group) => group.rank)];
    }

    return {
        category,
        categoryName: CATEGORY_NAMES[category] ?? "High Card",
        tiebreak,
        flush,
        straight,
        groups,
    };
}

/** Card cells for a frame. */
function makeCells(
    cards: Card[],
    evaluation: Evaluation,
    highlight: Set<string>,
    finalState: boolean,
): VisualEntity[] {
    return cards.map((card, index) => {
        const group = evaluation.groups.find((entry) => entry.rank === card.rank);
        let state: EntityState = "idle";
        if (highlight.has(card.label)) state = finalState ? "sorted" : "comparing";
        else if (group && group.count > 1) state = "visited";
        return {
            id: `card-${card.label}`,
            type: "cell" as const,
            label: card.label,
            value: card.rank,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                rank: card.rank,
                suit: card.suit,
                count: group?.count ?? 1,
                position: index,
            },
        };
    });
}

/** The poker hand evaluator generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cards?: unknown[] } | null) ?? {};
    const supplied = Array.isArray(task.cards)
        ? task.cards.map(parseCard).filter((card): card is Card => card !== null)
        : [];
    const cards =
        supplied.length === 5
            ? supplied
            : DEFAULT_CARDS.map(parseCard).filter((card): card is Card => card !== null);
    const evaluation = evaluate(cards);
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    const sortedEvaluation = evaluate(sorted);
    const base = {
        rows: 1,
        cols: 5,
        category: evaluation.category,
        categoryName: evaluation.categoryName,
        tiebreak: [...evaluation.tiebreak],
        flush: evaluation.flush,
        straight: evaluation.straight,
        groups: evaluation.groups.map((group) => `${group.rank}x${group.count}`),
    };

    yield {
        stepNumber: 0,
        entities: makeCells(cards, evaluation, new Set(), false),
        edges: [],
        description: `Reading the hand ${cards.map((card) => card.label).join(" ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, phase: "parse" },
    };

    yield {
        stepNumber: 1,
        entities: makeCells(sorted, sortedEvaluation, new Set(), false),
        edges: [],
        description: `Sorted by rank: ${sorted.map((card) => card.label).join(" ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, ranks: sorted.map((card) => card.rank), phase: "sort" },
    };

    yield {
        stepNumber: 2,
        entities: makeCells(sorted, sortedEvaluation, new Set(), false),
        edges: [],
        description: `Rank counts: ${evaluation.groups.map((group) => `${group.rank} appears ${group.count} time(s)`).join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, phase: "count" },
    };

    const flushCards = new Set(evaluation.flush ? sorted.map((card) => card.label) : []);
    yield {
        stepNumber: 3,
        entities: makeCells(sorted, sortedEvaluation, flushCards, false),
        edges: [],
        description: evaluation.flush
            ? `All five cards share the suit ${sorted[0]?.suit}, so this is a flush.`
            : "The suits differ, so there is no flush.",
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, phase: "flush" },
    };

    const straightCards = new Set(evaluation.straight > 0 ? sorted.map((card) => card.label) : []);
    yield {
        stepNumber: 4,
        entities: makeCells(sorted, sortedEvaluation, straightCards, false),
        edges: [],
        description:
            evaluation.straight > 0
                ? `Five consecutive ranks ending at ${evaluation.straight}, so this is a straight.`
                : "The ranks are not five consecutive values, so there is no straight.",
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, phase: "straight" },
    };

    yield {
        stepNumber: 5,
        entities: makeCells(
            sorted,
            sortedEvaluation,
            new Set(sorted.map((card) => card.label)),
            false,
        ),
        edges: [],
        description: `Category: ${evaluation.categoryName}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, phase: "category" },
    };

    yield {
        stepNumber: 6,
        entities: makeCells(
            sorted,
            sortedEvaluation,
            new Set(sorted.map((card) => card.label)),
            false,
        ),
        edges: [],
        description: `Tiebreak key: [${evaluation.tiebreak.join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, phase: "tiebreak" },
    };

    const winning = new Set(
        evaluation.groups
            .filter((group) => group.count > 1)
            .flatMap((group) =>
                sorted.filter((card) => card.rank === group.rank).map((card) => card.label),
            ),
    );
    yield {
        stepNumber: 7,
        entities: makeCells(
            sorted,
            sortedEvaluation,
            winning.size > 0 ? winning : new Set(sorted.map((card) => card.label)),
            true,
        ),
        edges: [],
        description: `Done: ${evaluation.categoryName} with key [${evaluation.tiebreak.join(", ")}].`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, phase: "done" },
    };
}

/** The poker hand evaluator module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A poker hand is decided first by its shape, such as a pair or a flush, and only then by the ranks inside that shape. Count equal ranks, check whether all suits match, check for five consecutive ranks, and the category falls out. A list of ranks in priority order breaks ties between hands of the same category.",
        invariants: [
            "The category is a single number from zero to eight and dominates the tiebreak.",
            "The tiebreak lists every card that matters, in decreasing significance.",
            "A wheel A-2-3-4-5 counts as a five-high straight.",
        ],
        correctness:
            "The checks are mutually exclusive in priority order: a straight flush is both a straight and a flush, so it is tested first, and a full house is a three plus a two, tested before a bare three. Within a category the tiebreak vector lists the group ranks and kickers in the order that decides the comparison, so lexicographic comparison of the vectors agrees with the rules of poker.",
        complexityRationale:
            "A five-card hand has constant size: counting ranks, testing the flush, and sorting five values all take constant time and constant space.",
        uses: [
            "Poker games and hand history analyzers",
            "Equity and odds calculators",
            "Teaching lexicographic tiebreaking",
        ],
        references: ["Sklansky, The Theory of Poker", "Wikipedia, Ranking of poker hands"],
        workedExample:
            "K-S, K-D, K-C, 4-H, 4-S is a full house: three kings and two fours, category six with key [13, 4]. Against K-H, K-C, K-D, 9-S, 9-H the second hand is also a full house, but its key [13, 9] is larger because the pair rank is compared before kickers, so it wins.",
    },
    id: "poker-hand-evaluator",
    name: "Poker Hand Evaluator",
    category: "game",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { cards: DEFAULT_CARDS },
    visualType: "grid",
    run,
    pseudocode: [
        "parse the five cards into ranks and suits",
        "sort the cards by descending rank",
        "count how often each rank appears",
        "test whether all five suits are equal",
        "test whether the distinct ranks are five consecutive values",
        "choose the highest matching category in priority order",
        "build the tiebreak list of group ranks and kickers",
        "done: report the category and the tiebreak key",
    ],
};

export default module;
