/**
 * blackjack-optimal-strategy-dp.ts - Optimal Blackjack Strategy.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Against an infinite deck, the dealer reveals one upcard and draws to 17
 * (standing on soft 17). For each dealer upcard we compute the exact
 * distribution of final totals and busts by memoized recursion. Then for each
 * player hand (total, soft) we compare three expected values:
 *
 *   stand = P(win) - P(loss)
 *   hit   = average over the next card of the value after drawing
 *   double = twice the value of drawing exactly one card and standing
 *
 * Taking the best action per hand yields the basic-strategy table.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(hands * cards * depth)
 *   Space: O(hands + dealer totals)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being decided is YELLOW (comparing).
 *   - Dealer outcomes that decide it are BLUE (active).
 *   - The chosen actions are GREEN (sorted) in the final table.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Player totals strictly increase on every hit, so the recursion ends.
 *   - A hand never doubles after it has already hit.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const CARD_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const CARD_PROBS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 4].map((w) => w / 13);

/** The bust bucket sits above every legal total. */
const BUST = 22;

export type Action = "hit" | "stand" | "double";

export interface HandAnalysis {
    stand: number;
    hit: number;
    double: number;
    action: Action;
    ev: number;
}

function addCard(total: number, soft: boolean, value: number): { total: number; soft: boolean } {
    if (value === 1) {
        if (soft && total + 11 <= 21) return { total: total + 11, soft: true };
        return { total: total + 1, soft };
    }
    let next = total + value;
    let nextSoft = soft;
    if (next > 21 && soft) {
        next -= 10;
        nextSoft = false;
    }
    return { total: next, soft: nextSoft };
}

/** Exact dealer final-total distribution from an upcard (11 means ace). */
export function dealerDistribution(upcard: number): Map<number, number> {
    const memo = new Map<string, Map<number, number>>();
    const rec = (total: number, soft: boolean): Map<number, number> => {
        const key = `${total},${soft}`;
        const cached = memo.get(key);
        if (cached) return cached;
        let out: Map<number, number>;
        if (total > 21) {
            out = new Map([[BUST, 1]]);
        } else if (total >= 17) {
            out = new Map([[total, 1]]);
        } else {
            out = new Map<number, number>();
            for (let k = 0; k < CARD_VALUES.length; k += 1) {
                const { total: next, soft: nextSoft } = addCard(total, soft, CARD_VALUES[k] ?? 1);
                const prob = CARD_PROBS[k] ?? 0;
                for (const [finalTotal, p] of rec(next, nextSoft)) {
                    out.set(finalTotal, (out.get(finalTotal) ?? 0) + prob * p);
                }
            }
        }
        memo.set(key, out);
        return out;
    };
    return rec(upcard, upcard === 11);
}

function standValue(total: number, dealer: Map<number, number>): number {
    let ev = 0;
    for (const [t, p] of dealer) {
        if (t > 21) ev += p;
        else if (t > total) ev -= p;
        else if (t < total) ev += p;
    }
    return ev;
}

/** Compare stand, hit, and double for one player hand against one upcard. */
export function analyzeHand(
    total: number,
    soft: boolean,
    upcard: number,
    dealer: Map<number, number> = dealerDistribution(upcard),
): HandAnalysis {
    const memo = new Map<string, { ev: number; action: Action }>();
    const rec = (t: number, s: boolean, canDouble: boolean): { ev: number; action: Action } => {
        const key = `${t},${s},${canDouble}`;
        const cached = memo.get(key);
        if (cached) return cached;
        const stand = standValue(t, dealer);
        let hit = 0;
        for (let k = 0; k < CARD_VALUES.length; k += 1) {
            const prob = CARD_PROBS[k] ?? 0;
            const { total: next, soft: nextSoft } = addCard(t, s, CARD_VALUES[k] ?? 1);
            hit += prob * (next > 21 ? -1 : rec(next, nextSoft, false).ev);
        }
        let best = stand;
        let action: Action = "stand";
        if (hit > best) {
            best = hit;
            action = "hit";
        }
        if (canDouble) {
            let one = 0;
            for (let k = 0; k < CARD_VALUES.length; k += 1) {
                const prob = CARD_PROBS[k] ?? 0;
                const { total: next, soft: nextSoft } = addCard(t, s, CARD_VALUES[k] ?? 1);
                one += prob * (next > 21 ? -1 : standValue(next, dealer));
            }
            if (2 * one > best) {
                best = 2 * one;
                action = "double";
            }
        }
        const result = { ev: best, action };
        memo.set(key, result);
        return result;
    };
    const root = rec(total, soft, true);
    let hit = 0;
    for (let k = 0; k < CARD_VALUES.length; k += 1) {
        const prob = CARD_PROBS[k] ?? 0;
        const { total: next, soft: nextSoft } = addCard(total, soft, CARD_VALUES[k] ?? 1);
        hit += prob * (next > 21 ? -1 : rec(next, nextSoft, false).ev);
    }
    let one = 0;
    for (let k = 0; k < CARD_VALUES.length; k += 1) {
        const prob = CARD_PROBS[k] ?? 0;
        const { total: next, soft: nextSoft } = addCard(total, soft, CARD_VALUES[k] ?? 1);
        one += prob * (next > 21 ? -1 : standValue(next, dealer));
    }
    return {
        stand: standValue(total, dealer),
        hit,
        double: 2 * one,
        action: root.action,
        ev: root.ev,
    };
}

interface Row {
    total: number;
    soft: boolean;
}

function rows(): Row[] {
    const out: Row[] = [];
    for (let t = 4; t <= 21; t += 1) out.push({ total: t, soft: false });
    for (let t = 12; t <= 21; t += 1) out.push({ total: t, soft: true });
    return out;
}

const UPCARDS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function makeCells(
    table: number[][],
    actions: string[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const r = table[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: actions[row]?.[col] ?? "-",
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(_input: unknown): Generator<VisualFrame, void, unknown> {
    // shortcut: infinite deck with no splits or naturals, upgrade when modeling a real shoe.
    const tableRows = rows();
    const table: number[][] = tableRows.map(() => UPCARDS.map(() => 0));
    const actions: string[][] = tableRows.map(() => UPCARDS.map(() => "-"));
    const dealer = new Map<number, Map<number, number>>();
    for (const upcard of UPCARDS) dealer.set(upcard, dealerDistribution(upcard));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, actions),
        edges: [],
        description: "Infinite deck: ranks 2-9 once, ten-value cards four times, ace once.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: tableRows.length, cols: UPCARDS.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table, actions),
        edges: [],
        description: "Dealer hits below 17 and stands on all 17s, including soft 17.",
        codeLineNumber: 1,
        layout: "grid",
        meta: {},
    };
    step += 1;

    for (const upcard of UPCARDS) {
        const dist = dealer.get(upcard) ?? new Map<number, number>();
        const bust = dist.get(BUST) ?? 0;
        const states = new Map<string, EntityState>();
        tableRows.forEach((_, r) => states.set(`${r},${UPCARDS.indexOf(upcard)}`, "active"));
        yield {
            stepNumber: step,
            entities: makeCells(table, actions, states),
            edges: [],
            description: `Upcard ${upcard === 11 ? "A" : upcard}: dealer busts ${(bust * 100).toFixed(1)}% of the time.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { upcard, bust },
        };
        step += 1;
    }

    for (let r = 0; r < tableRows.length; r += 1) {
        const hand = tableRows[r];
        if (!hand) continue;
        const analyses = UPCARDS.map((upcard) =>
            analyzeHand(hand.total, hand.soft, upcard, dealer.get(upcard)),
        );
        const rowStates = new Map<string, EntityState>();
        UPCARDS.forEach((_, c) => rowStates.set(`${r},${c}`, "comparing"));

        analyses.forEach((a, c) => {
            table[r]![c] = a.stand;
            actions[r]![c] = "S";
        });
        yield {
            stepNumber: step,
            entities: makeCells(table, actions, rowStates),
            edges: [],
            description: `${hand.soft ? "Soft" : "Hard"} ${hand.total}: value of standing.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { total: hand.total, soft: hand.soft },
        };
        step += 1;

        analyses.forEach((a, c) => {
            table[r]![c] = a.hit;
            actions[r]![c] = "H";
        });
        yield {
            stepNumber: step,
            entities: makeCells(table, actions, rowStates),
            edges: [],
            description: `${hand.soft ? "Soft" : "Hard"} ${hand.total}: value of hitting.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { total: hand.total, soft: hand.soft },
        };
        step += 1;

        analyses.forEach((a, c) => {
            table[r]![c] = a.double;
            actions[r]![c] = "D";
        });
        yield {
            stepNumber: step,
            entities: makeCells(table, actions, rowStates),
            edges: [],
            description: `${hand.soft ? "Soft" : "Hard"} ${hand.total}: value of doubling.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { total: hand.total, soft: hand.soft },
        };
        step += 1;

        analyses.forEach((a, c) => {
            table[r]![c] = a.ev;
            actions[r]![c] = a.action === "hit" ? "H" : a.action === "stand" ? "S" : "D";
        });
        yield {
            stepNumber: step,
            entities: makeCells(
                table,
                actions,
                new Map(UPCARDS.map((_, c) => [`${r},${c}`, "sorted"] as [string, EntityState])),
            ),
            edges: [],
            description: `${hand.soft ? "Soft" : "Hard"} ${hand.total}: best action per upcard.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { total: hand.total, soft: hand.soft },
        };
        step += 1;
    }

    const bustSix = dealer.get(6)?.get(BUST) ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(
            table,
            actions,
            new Map(
                tableRows.flatMap((_, r) =>
                    UPCARDS.map((_, c) => [`${r},${c}`, "sorted"] as [string, EntityState]),
                ),
            ),
        ),
        edges: [],
        description: `Strategy table complete. Dealer busts ${(bustSix * 100).toFixed(1)}% from a 6.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer: bustSix, rows: tableRows.length, cols: UPCARDS.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Blackjack is a finite stochastic game against a dealer who follows fixed rules. If the dealer's final distribution is known, each player hand is a small decision problem: stand and compare totals, hit and average over the next card, or double and multiply the one-card value by two.",
        invariants: [
            "The dealer distribution sums to one for every upcard.",
            "Player totals strictly increase with every hit, so the recursion terminates.",
            "Doubling is only considered before any hit has been taken.",
        ],
        correctness:
            "Conditional on the dealer's upcard, the dealer's play is independent of the player, so its final distribution can be computed once. For a player hand, the optimal value satisfies the Bellman equation over stand, hit, and double. Because hitting always raises the total, backward induction over totals is well founded, and the argmax gives an optimal action.",
        complexityRationale:
            "Dealer distributions touch each (total, soft) state once, and player analysis touches O(hands) states with a constant 10-card average. The table stores one entry per hand and upcard.",
        uses: [
            "Basic-strategy charts and blackjack trainers",
            "Teaching expectimax with a stochastic opponent",
            "A template for card-game value iteration under an infinite-deck model",
        ],
        references: [
            "Thorp, Beat the Dealer (1962)",
            "Bellman, Dynamic Programming (1957)",
        ],
        workedExample:
            "A hard 16 against a dealer 10 stands to lose often, so the table compares standing, hitting, and doubling. Hitting wins more often than standing because only 17-21 help while the dealer frequently makes 17-21, and the recorded argmax reflects the exact expectations.",
    },
    id: "blackjack-optimal-strategy-dp",
    name: "Optimal Blackjack Strategy",
    category: "dynamic-programming",
    complexity: { time: "O(hands·cards·depth)", space: "O(hands + dealer totals)" },
    defaultInput: {},
    visualType: "grid",
    run,
    pseudocode: [
        "set up card probabilities and the dealer upcard table",
        "dealer draws until 17 or more, standing on soft 17",
        "dealerDistribution[u] <- probability of each final total or bust from upcard u",
        "for every player total and soft flag, value standing against each dealer total",
        "value hitting by averaging the next card, with a bust worth -1",
        "doubling is twice the value of drawing one card and standing",
        "choose the best action for every hand and record it",
        "answer <- the action table and the dealer bust probabilities",
    ],
};

export default module;
