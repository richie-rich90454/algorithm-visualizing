/**
 * bridge-single-suit-dp.ts - Bridge Single-Suit Ending.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This is a double-dummy bridge ending with one suit left. Every hand is
 * visible, so the best line of play is a minimax DP:
 *
 *   value(state) = max over legal cards of value(next)   for North or South
 *   value(state) = min over legal cards of value(next)   for East or West
 *
 * The player who wins a trick (the highest rank played) leads the next one.
 * The value returned is the number of tricks North/South take from that state
 * with optimal play by both sides. States are memoized by the remaining hands,
 * the trick leader, and the cards already played to the trick.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * C) - S reachable states, C legal cards at each
 *   Space: O(S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..3 are North, East, South, West; row 4 is the trick in progress.
 *   - The side to play is GREEN (active).
 *   - The card chosen is PINK (path); losing trick cards are YELLOW.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const RANKS = "23456789TJQKA";
const PLAYERS = ["North", "East", "South", "West"];

/** Ranks as numbers, high card first in value. */
function parseHand(text: string): number[] {
    return [...String(text).toUpperCase()]
        .map((ch) => RANKS.indexOf(ch) + 2)
        .filter((rank) => rank >= 2 && rank <= 14);
}

function rankLabel(rank: number): string {
    return RANKS[rank - 2] ?? "?";
}

/** A card belongs to the declaring side when its player is North or South. */
function declaringSide(player: number): boolean {
    return player === 0 || player === 2;
}

/**
 * Build the table cells.
 *
 * @param hands Remaining ranks per player.
 * @param columns Original column of every remaining rank.
 * @param trick Cards played to the current trick, in order.
 * @param current Player to move, or -1 between tricks.
 * @param winner Player who won the trick being displayed, or -1.
 * @param states Optional id -> state overrides.
 */
function makeCells(
    hands: number[][],
    columns: Map<number, number>[],
    trick: number[],
    current: number,
    states: Map<string, EntityState>,
    score: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let player = 0; player < 4; player += 1) {
        for (const rank of hands[player] ?? []) {
            const id = `card-${player}-${rank}`;
            cells.push({
                id,
                type: "cell" as const,
                label: rankLabel(rank),
                value: rank,
                state: states.get(id) ?? (player === current ? "active" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: player, col: columns[player]?.get(rank) ?? 0, rank },
            });
        }
    }
    trick.forEach((rank, index) => {
        const id = `trick-${index}`;
        cells.push({
            id,
            type: "cell" as const,
            label: rankLabel(rank),
            value: rank,
            state: states.get(id) ?? "comparing",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 4, col: index, rank },
        });
    });
    cells.push({
        id: "scoreboard",
        type: "cell" as const,
        label: `N/S ${score}`,
        value: score,
        state: "sorted" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 5, col: 0 },
    });
    return cells;
}

/**
 * The bridge single-suit generator.
 *
 * @param input `{ hands: { north, east, south, west } }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { hands?: { north?: string; east?: string; south?: string; west?: string } } | null) ??
        {};
    const defaults = { north: "A73", east: "KJ6", south: "Q95", west: "T84" };
    let hands = [
        parseHand(task.hands?.north ?? defaults.north),
        parseHand(task.hands?.east ?? defaults.east),
        parseHand(task.hands?.south ?? defaults.south),
        parseHand(task.hands?.west ?? defaults.west),
    ];
    const lengths = new Set(hands.map((hand) => hand.length));
    const allRanks = hands.flat();
    const valid =
        lengths.size === 1 &&
        (hands[0]?.length ?? 0) >= 1 &&
        (hands[0]?.length ?? 0) <= 4 &&
        new Set(allRanks).size === allRanks.length;
    if (!valid) {
        hands = [
            parseHand(defaults.north),
            parseHand(defaults.east),
            parseHand(defaults.south),
            parseHand(defaults.west),
        ];
    }

    const columns = hands.map((hand) => new Map(hand.map((rank, index) => [rank, index])));
    const memo = new Map<string, number>();

    const keyOf = (state: number[][], trickLeader: number, trick: number[]): string =>
        `${state.map((hand) => [...hand].sort((a, b) => a - b).join(".")).join("|")}#${trickLeader}#${trick.join(".")}`;

    const winnerOf = (trickLeader: number, trick: number[]): number => {
        let best = -1;
        let bestPlayer = trickLeader;
        trick.forEach((rank, index) => {
            if (rank > best) {
                best = rank;
                bestPlayer = (trickLeader + index) % 4;
            }
        });
        return bestPlayer;
    };

    const solve = (state: number[][], trickLeader: number, trick: number[]): number => {
        if (trick.length === 0 && state.every((hand) => hand.length === 0)) return 0;
        const key = keyOf(state, trickLeader, trick);
        const cached = memo.get(key);
        if (cached !== undefined) return cached;

        if (trick.length === 4) {
            const winner = winnerOf(trickLeader, trick);
            const result = (declaringSide(winner) ? 1 : 0) + solve(state, winner, []);
            memo.set(key, result);
            return result;
        }

        const player = (trickLeader + trick.length) % 4;
        const legal = state[player] ?? [];
        const maximizing = declaringSide(player);
        let best = maximizing ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
        for (const card of legal) {
            const next = state.map((hand, index) =>
                index === player ? hand.filter((rank) => rank !== card) : [...hand],
            );
            const value = solve(next, trickLeader, [...trick, card]);
            best = maximizing ? Math.max(best, value) : Math.min(best, value);
        }
        memo.set(key, best);
        return best;
    };

    const answer = solve(hands, 0, []);
    let step = 0;

    const frame = (
        line: number,
        state: number[][],
        trick: number[],
        current: number,
        winner: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(state, columns, trick, current, states, answer),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            tricksNS: answer,
            leader: current >= 0 ? PLAYERS[current] ?? "" : "",
            trickWinner: winner >= 0 ? PLAYERS[winner] ?? "" : "",
            ...meta,
        },
    });

    yield frame(
        0,
        hands,
        [],
        0,
        -1,
        `Deal ${hands.map((hand) => hand.map(rankLabel).join("")).join(" / ")}; North leads the first trick.`,
    );

    yield frame(
        6,
        hands,
        [],
        0,
        -1,
        `Memoized minimax solved ${memo.size} distinct states before replaying the best line.`,
        { memoStates: memo.size },
    );

    // Replay the optimal line so the frames stay short and readable.
    let state = hands.map((hand) => [...hand]);
    let trickLeader = 0;
    let trick: number[] = [];
    let tricksNS = 0;

    while (!(trick.length === 0 && state.every((hand) => hand.length === 0))) {
        if (trick.length === 4) {
            const winner = winnerOf(trickLeader, trick);
            if (declaringSide(winner)) tricksNS += 1;
            yield frame(
                5,
                state,
                trick,
                -1,
                winner,
                `Highest card ${rankLabel(Math.max(...trick))} wins the trick for ${PLAYERS[winner]}; ${declaringSide(winner) ? "North/South" : "East/West"} takes it.`,
                { trickWinner: PLAYERS[winner] ?? "", tricksNS },
                new Map(trick.map((_, index) => [`trick-${index}`, "path" as EntityState])),
            );
            trick = [];
            trickLeader = winner;
            continue;
        }

        const player = (trickLeader + trick.length) % 4;
        const legal = state[player] ?? [];
        const maximizing = declaringSide(player);
        const candidates = legal.map((card) => {
            const next = state.map((hand, index) =>
                index === player ? hand.filter((rank) => rank !== card) : [...hand],
            );
            return { card, value: solve(next, trickLeader, [...trick, card]) };
        });
        let chosen = candidates[0];
        for (const candidate of candidates) {
            if (chosen === undefined) chosen = candidate;
            else if (
                maximizing ? candidate.value > chosen.value : candidate.value < chosen.value
            ) {
                chosen = candidate;
            }
        }
        const line = maximizing ? 2 : 3;
        yield frame(
            line,
            state,
            trick,
            player,
            -1,
            `${PLAYERS[player]} to play: ${maximizing ? "maximize" : "minimize"} over ${candidates.map((c) => `${rankLabel(c.card)}=${c.value}`).join(", ")}; choose ${rankLabel(chosen?.card ?? 0)}.`,
            { candidates: candidates.map((c) => `${rankLabel(c.card)}:${c.value}`) },
            new Map([[`card-${player}-${chosen?.card ?? 0}`, "path" as EntityState]]),
        );

        const card = chosen?.card ?? 0;
        state = state.map((hand, index) =>
            index === player ? hand.filter((rank) => rank !== card) : hand,
        );
        trick = [...trick, card];
        yield frame(
            4,
            state,
            trick,
            -1,
            -1,
            `${PLAYERS[player]} plays ${rankLabel(card)}; the trick now holds ${trick.map(rankLabel).join(" ")}.`,
            { played: rankLabel(card) },
            new Map([[`trick-${trick.length - 1}`, "highlight" as EntityState]]),
        );
    }

    yield frame(1, state, [], -1, -1, "Every hand is empty: the base case contributes zero more tricks.");

    yield frame(
        7,
        hands,
        [],
        -1,
        -1,
        `With optimal play North/South take ${answer} of ${hands[0]?.length ?? 0} tricks.`,
        { tricksNS: answer },
    );
}

/** The bridge single-suit module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bridge-single-suit-dp",
    name: "Bridge Single-Suit Ending",
    category: "dynamic-programming",
    complexity: { time: "O(S * C)", space: "O(S)" },
    defaultInput: { hands: { north: "A73", east: "KJ6", south: "Q95", west: "T84" } },
    visualType: "grid",
    run,
    pseudocode: [
        "parse the four hands and let North lead the first trick",
        "value(state) <- 0 when no cards remain and no trick is in progress",
        "if North or South is to play: value <- max over legal cards of value(next)",
        "if East or West is to play: value <- min over legal cards of value(next)",
        "recurse with the chosen card removed and appended to the trick",
        "when four cards are down, the highest rank wins and leads; add one trick for North/South if won",
        "memoize (hands, trick leader, trick) so each state is solved once",
        "done: value(deal) is the number of tricks North/South take with optimal play",
    ],
    education: {
        intuition:
            "With every hand visible the ending has no hidden information, so it is a perfect-information game. North and South share one goal and East and West share the opposite goal, which makes each decision either a maximum or a minimum over the cards that can be played. The trick structure makes the game acyclic, so backward induction from empty hands solves it exactly.",
        invariants: [
            "Each state keeps the same number of cards in every hand.",
            "The value of a state counts only future North/South tricks, never past ones.",
            "The memo key distinguishes states by remaining cards, trick leader, and cards already played.",
        ],
        correctness:
            "By induction on the number of cards left: the empty base case is zero. At a decision node the player chooses a card, the next state is fully determined, and the choosing side takes the best available continuation, which is exactly max for North/South and min for East/West because the two sides have opposite objectives. When a trick completes, its winner is the highest rank and the trick's one-trick payoff is added before solving the rest. Every line of play appears in exactly one branch, so the computed value is the game-theoretic value.",
        complexityRationale:
            "Each distinct (hands, leader, trick) state is solved once and stored. A state tries at most four cards, so the work is proportional to the number of reachable states times the branching factor. With four cards per hand the state space is small, but it grows exponentially with hand size, which is why double-dummy solvers rely on memoization and alpha-beta style pruning.",
        uses: [
            "Double-dummy analysis of bridge endings",
            "Teaching minimax with partial tricks and shared partnerships",
            "A template for perfect-information card games such as hearts or spades endings",
        ],
        references: [
            "Emile Borel and Andre Cheron, Theorie mathematique du bridge, 1940",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, adversarial search chapter",
        ],
        workedExample:
            "North holds A 7 3, East K J 6, South Q 9 5, and West T 8 4, with North leading. North can cash the ace, but East-West hold enough middle cards that the optimal line splits the tricks: the solver reports the exact split instead of assuming all three go to North/South.",
    },
};

export default module;
