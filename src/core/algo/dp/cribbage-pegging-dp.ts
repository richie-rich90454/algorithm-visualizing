/**
 * cribbage-pegging-dp.ts - Cribbage Pegging (Optimal Play)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pegging is the part of cribbage where players alternate cards, keeping a
 * running count at or below 31 and scoring for 15, 31, pairs, and runs. With
 * both hands face up, the game is a finite perfect-information game, so the
 * best play is a memoized minimax over:
 *
 *   state = (count, remaining hands, turn, recent cards, last player)
 *
 * The value is the final score difference (player 0 minus player 1). A play
 * adds its own points, then hands the turn to the opponent. If nobody can play,
 * the last player scores 1 for the go and the count resets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states * hand size)
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Remaining cards sit in the two hand rows.
 *   - Cards already played form the pegging pile.
 *   - The running count and both pegging scores sit in the status row.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The count is always between 0 and 31.
 *   - Each card is played at most once per hand.
 *   - Memoization turns an exponential game tree into a small table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PEG_LIMIT = 31;
const HAND_LIMIT = 4;

const cardValue = (rank: number): number => Math.min(rank, 10);

const rankLabel = (rank: number): string => {
    if (rank === 1) return "A";
    if (rank === 11) return "J";
    if (rank === 12) return "Q";
    if (rank === 13) return "K";
    return String(rank);
};

function playPoints(history: number[], total: number, rank: number): number {
    let points = 0;
    if (total === 15) points += 2;
    if (total === PEG_LIMIT) points += 2;
    let same = 1;
    for (let i = history.length - 1; i >= 0 && history[i] === rank; i -= 1) {
        same += 1;
    }
    if (same === 2) points += 2;
    else if (same === 3) points += 6;
    else if (same >= 4) points += 12;
    const sequence = [...history, rank];
    for (let len = sequence.length; len >= 3; len -= 1) {
        const suffix = sequence.slice(sequence.length - len);
        if (new Set(suffix).size !== len) {
            continue;
        }
        if (Math.max(...suffix) - Math.min(...suffix) === len - 1) {
            points += len;
            break;
        }
    }
    return points;
}

interface PegState {
    total: number;
    masks: [number, number];
    turn: 0 | 1;
    history: number[];
    lastPlayer: number;
}

type Move =
    | { kind: "play"; rank: number; points: number; next: PegState }
    | { kind: "pass"; next: PegState }
    | { kind: "go"; points: number; next: PegState };

function stateKey(state: PegState): string {
    return `${state.total}|${state.masks[0]}|${state.masks[1]}|${state.turn}|${state.history.join(",")}|${state.lastPlayer}`;
}

function canPlay(hand: number[], mask: number, total: number): boolean {
    for (let bit = 0; bit < hand.length; bit += 1) {
        if (((mask >> bit) & 1) === 0) {
            continue;
        }
        if (total + cardValue(hand[bit] ?? 0) <= PEG_LIMIT) {
            return true;
        }
    }
    return false;
}

function solve(state: PegState, hands: [number[], number[]], memo: Map<string, number>, choices: Map<string, Move>): number {
    const key = stateKey(state);
    const cached = memo.get(key);
    if (cached !== undefined) {
        return cached;
    }
    if (state.masks[0] === 0 && state.masks[1] === 0) {
        const points = state.total > 0 && state.lastPlayer >= 0 ? (state.lastPlayer === 0 ? 1 : -1) : 0;
        memo.set(key, points);
        return points;
    }

    const player = state.turn;
    const opponent = (1 - player) as 0 | 1;
    const hand = hands[player] ?? [];
    const mask = state.masks[player] ?? 0;
    const opponentHand = hands[opponent] ?? [];
    const opponentMask = state.masks[opponent] ?? 0;
    const legal: number[] = [];
    for (let bit = 0; bit < hand.length; bit += 1) {
        if (((mask >> bit) & 1) === 1 && state.total + cardValue(hand[bit] ?? 0) <= PEG_LIMIT) {
            legal.push(bit);
        }
    }

    let best = player === 0 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    let bestMove: Move | undefined;

    if (legal.length > 0) {
        for (const bit of legal) {
            const rank = hand[bit] ?? 0;
            const newTotal = state.total + cardValue(rank);
            const points = playPoints(state.history, newTotal, rank);
            const nextMasks: [number, number] = [state.masks[0], state.masks[1]];
            nextMasks[player] = mask & ~(1 << bit);
            const next: PegState =
                newTotal === PEG_LIMIT
                    ? { total: 0, masks: nextMasks, turn: opponent, history: [], lastPlayer: -1 }
                    : { total: newTotal, masks: nextMasks, turn: opponent, history: [...state.history, rank], lastPlayer: player };
            const signed = player === 0 ? points : -points;
            const value = signed + solve(next, hands, memo, choices);
            if ((player === 0 && value > best) || (player === 1 && value < best)) {
                best = value;
                bestMove = { kind: "play", rank, points, next };
            }
        }
    } else if (canPlay(opponentHand, opponentMask, state.total)) {
        const next: PegState = { ...state, turn: opponent };
        best = solve(next, hands, memo, choices);
        bestMove = { kind: "pass", next };
    } else {
        const points = state.total > 0 && state.lastPlayer >= 0 ? 1 : 0;
        const signed = state.lastPlayer === 0 ? points : -points;
        const nextTurn = (state.lastPlayer >= 0 ? 1 - state.lastPlayer : state.turn) as 0 | 1;
        const next: PegState = { total: 0, masks: state.masks, turn: nextTurn, history: [], lastPlayer: -1 };
        best = signed + solve(next, hands, memo, choices);
        bestMove = { kind: "go", points, next };
    }

    memo.set(key, best);
    if (bestMove) {
        choices.set(key, bestMove);
    }
    return best;
}

function sanitize(cards: number[] | undefined, fallback: number[]): number[] {
    const source = Array.isArray(cards) && cards.length > 0 ? cards : fallback;
    return source
        .slice(0, HAND_LIMIT)
        .map((card) => {
            const rank = Math.trunc(Number(card));
            return Number.isFinite(rank) ? Math.max(1, Math.min(13, rank)) : 1;
        });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hand?: number[]; opponent?: number[] } | null) ?? {};
    const hands: [number[], number[]] = [sanitize(task.hand, [5, 10, 7, 3]), sanitize(task.opponent, [6, 8, 2, 4])];
    let step = 0;
    const scores: [number, number] = [0, 0];

    const frame = (
        line: number,
        description: string,
        state: PegState,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const push = (row: number, col: number, label: string, entityState: EntityState, kind: string): void => {
            entities.push({
                id: `${kind}-${row}-${col}`,
                type: "cell" as const,
                label,
                value: label,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind },
            });
        };
        hands[1].forEach((rank, index) => {
            if (((state.masks[1] >> index) & 1) === 1) {
                push(0, index, rankLabel(rank), "idle", "opponent");
            }
        });
        state.history.forEach((rank, index) => push(1, index, rankLabel(rank), "visited", "pile"));
        hands[0].forEach((rank, index) => {
            if (((state.masks[0] >> index) & 1) === 1) {
                push(2, index, rankLabel(rank), "idle", "you");
            }
        });
        push(3, 0, `Count ${state.total}`, "comparing", "count");
        push(3, 1, `You ${scores[0]}`, "sorted", "score");
        push(3, 2, `Opp ${scores[1]}`, "active", "score");
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { total: state.total, score0: scores[0], score1: scores[1], ...meta },
        };
    };

    const fullMask = (hand: number[]): number => (1 << hand.length) - 1;
    const start: PegState = { total: 0, masks: [fullMask(hands[0]), fullMask(hands[1])], turn: 0, history: [], lastPlayer: -1 };
    const memo = new Map<string, number>();
    const choices = new Map<string, Move>();
    const answer = solve(start, hands, memo, choices);

    let state = start;
    yield frame(0, "Both hands are dealt; you lead with a count of 0.", state, { hand: hands[0].slice(), opponent: hands[1].slice() });

    for (let guard = 0; guard <= 2 * (hands[0].length + hands[1].length) + 4; guard += 1) {
        if (state.masks[0] === 0 && state.masks[1] === 0) {
            if (state.total > 0 && state.lastPlayer >= 0) {
                scores[state.lastPlayer === 0 ? 0 : 1] += 1;
            }
            yield frame(2, `All cards played; pegging ends at ${scores[0]}-${scores[1]}.`, state);
            break;
        }
        const move = choices.get(stateKey(state));
        yield frame(1, `Best play at count ${state.total} is being chosen.`, state);
        if (!move) {
            break;
        }
        if (move.kind === "play") {
            scores[state.turn] += move.points;
            state = move.next;
            yield frame(3, `Player ${state.turn === 0 ? 1 : 0} plays ${rankLabel(move.rank)} for ${move.points} point(s).`, state, {
                rank: move.rank,
                points: move.points,
            });
            yield frame(4, `Count is ${state.total}; the turn passes.`, state);
        } else if (move.kind === "pass") {
            state = move.next;
            yield frame(5, "No legal card; the turn passes without scoring.", state);
        } else {
            if (move.points > 0 && state.lastPlayer >= 0) {
                scores[state.lastPlayer] += 1;
            }
            state = move.next;
            yield frame(5, "Neither player can play; the last player scores 1 and the count resets.", state);
        }
    }

    yield frame(6, `Answer: optimal pegging difference for player 0 is ${answer}.`, start, { answer });
}

const module: AlgorithmModule = {
    id: "cribbage-pegging-dp",
    name: "Cribbage Pegging (Optimal Play)",
    category: "dynamic-programming",
    complexity: { time: "O(states * hand size)", space: "O(states)" },
    defaultInput: { hand: [5, 10, 7, 3], opponent: [6, 8, 2, 4] },
    visualType: "grid",
    run,
    pseudocode: [
        "read both hands; count <- 0; turn <- the player who leads",
        "memoized solve(state): best signed score from this state",
        "if both hands are empty: the last player scores 1 unless the count is 31",
        "for each legal card: points <- 15 or 31 (+2), pairs, and runs; play it",
        "after a play, swap the turn; a count of 31 resets to 0 and the opponent leads",
        "if the turn player cannot play: pass; if neither can play, award 1 for go and reset",
        "keep the best signed value; answer <- solve(start) and replay the chosen line",
    ],
    education: {
        intuition:
            "Pegging is a small perfect-information game once both hands are known. The count, the cards left, and the last few ranks determine every future score, so the same position is reached by many play orders and should be solved once. The DP scores each play immediately and then asks the opponent's best reply.",
        invariants: [
            "The count stays between 0 and 31.",
            "Each card is removed from a hand exactly once.",
            "The memoized value of a state is the exact final score difference with optimal play from there.",
        ],
        correctness:
            "The game is finite: every play removes a card or resets the count after a go, and no card returns. For a terminal state the only remaining point is the last-card point, which the code adds directly. For any other state, every legal action leads to a successor whose value is already correct by induction. The current player picks the action that maximizes or minimizes the signed value according to whose turn it is, which is exactly the minimax recurrence. Memoization returns the same value for repeated states, so the root value is optimal.",
        complexityRationale:
            "A state is fixed by the two hand masks, the count, the turn, the recent-card history, and the last player. There are at most 2^8 mask pairs, 32 counts, 2 turns, and histories bounded by the eight played cards, so the reachable state count is small. Each state scans at most four legal cards, giving linear work per state.",
        uses: [
            "Card-game AI and pegging trainers",
            "Teaching minimax with memoization on a real game",
            "Comparing greedy play with exact play in small games",
        ],
        references: [
            "American Cribbage Congress, Official Rules of Cribbage",
            "Parlett, The Penguin Book of Card Games (2008)",
            "Bellman, Dynamic Programming (1957)",
        ],
        workedExample:
            "With one card each, you hold 5 and the opponent holds 5. You play 5 for a count of 5 and no points; the opponent plays 5 for a pair worth 2 plus 1 for the last card. Your final difference is -3.",
    },
};

export default module;
