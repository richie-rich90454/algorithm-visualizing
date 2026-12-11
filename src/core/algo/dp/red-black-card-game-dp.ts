/**
 * red-black-card-game-dp.ts - Optimal stopping in the red-black card game.
 *
 * A deck holds r red and b black cards. Each red card drawn pays +1, each black
 * card pays -1, and you may stop after any draw. The value of a position is:
 *
 *   V(r, b) = max( 0,
 *                  r/(r+b) * ( 1 + V(r-1, b)) +
 *                  b/(r+b) * (-1 + V(r, b-1)) )
 *
 * The zero is the option to stop. Filling by increasing r + b makes every
 * smaller deck final before it is used. The answer is V(R, B), and the policy
 * stops exactly when the draw value drops to zero or below.
 *
 * Time O(R·B), space O(R·B) for the value table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    red?: number;
    black?: number;
}

function cells(
    table: number[][],
    red: number,
    black: number,
    computed: boolean[][],
    current: [number, number] | null,
    answer: boolean,
): VisualEntity[] {
    const out: VisualEntity[] = [];
    for (let b = 0; b <= black; b += 1) {
        for (let r = 0; r <= red; r += 1) {
            const value = table[r]?.[b] ?? 0;
            let state: EntityState = "idle";
            if (answer && r === red && b === black) state = "sorted";
            else if (current && current[0] === r && current[1] === b) state = "comparing";
            else if (computed[r]?.[b]) state = "visited";
            out.push({
                id: `cell-${b}-${r}`,
                type: "cell" as const,
                label: value.toFixed(2),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b, col: r, red: r, black: b },
            });
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const red = Math.max(0, Math.min(12, Math.floor(Number.isFinite(task.red) ? Number(task.red) : 3)));
    const black = Math.max(0, Math.min(12, Math.floor(Number.isFinite(task.black) ? Number(task.black) : 2)));

    const table: number[][] = Array.from({ length: red + 1 }, () => new Array<number>(black + 1).fill(0));
    const computed: boolean[][] = Array.from({ length: red + 1 }, () => new Array<boolean>(black + 1).fill(false));

    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        current: [number, number] | null,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(table, red, black, computed, current, false),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { red, black, ...meta },
    });

    yield snapshot(0, `Deck with ${red} red and ${black} black cards.`, null, {});
    const base = table[0];
    if (base) base[0] = 0;
    const baseFlags = computed[0];
    if (baseFlags) baseFlags[0] = true;
    yield snapshot(2, "An empty deck is worth zero; stopping is always allowed.", [0, 0], { value: 0 });

    for (let total = 1; total <= red + black; total += 1) {
        yield snapshot(1, `${total} cards remaining: solve every split of red and black.`, null, { total });
        const low = Math.max(0, total - black);
        const high = Math.min(red, total);
        for (let r = low; r <= high; r += 1) {
            const b = total - r;
            const redChance = r / total;
            const blackChance = b / total;
            const redAfter = r > 0 ? table[r - 1]?.[b] ?? 0 : 0;
            const blackAfter = b > 0 ? table[r]?.[b - 1] ?? 0 : 0;
            const draw = redChance * (1 + redAfter) + blackChance * (-1 + blackAfter);
            yield snapshot(3, `V(${r},${b}): drawing averages ${draw.toFixed(3)}.`, [r, b], {
                redLeft: r, blackLeft: b, draw,
            });
            const value = Math.max(0, draw);
            yield snapshot(4, `Compare drawing ${draw.toFixed(3)} with stopping at 0.`, [r, b], {
                redLeft: r, blackLeft: b, draw, stop: draw <= 0,
            });
            const row = table[r];
            if (row) row[b] = value;
            const flags = computed[r];
            if (flags) flags[b] = true;
            yield snapshot(5, `V(${r},${b}) = ${value.toFixed(3)} by ${draw > 0 ? "drawing" : "stopping"}.`, [r, b], {
                redLeft: r, blackLeft: b, value, stop: draw <= 0,
            });
        }
    }

    const answer = table[red]?.[black] ?? 0;
    yield {
        stepNumber: step,
        entities: cells(table, red, black, computed, null, true),
        edges: [],
        description: `Best expected payoff from ${red} red and ${black} black is ${answer.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { red, black, answer },
    };
}

const module: AlgorithmModule = {
    id: "red-black-card-game-dp",
    name: "Red-Black Card Game (Optimal Stopping)",
    category: "dynamic-programming",
    complexity: { time: "O(R·B)", space: "O(R·B)" },
    defaultInput: { red: 3, black: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the value table for every pair of red and black cards remaining",
        "fill states in increasing total cards so smaller decks are known",
        "with no cards left the payoff is zero",
        "drawing averages one plus the red branch and minus one plus the black branch",
        "compare the draw value with stopping now for zero",
        "keep the larger value and record whether to stop",
        "report the starting value for the full deck",
    ],
    education: {
        intuition:
            "You hold a deck with a known mix of red and black cards. Drawing a red card pays one and a black card costs one, and you may walk away at any time. The value of a position balances the expected value of one more draw against the guaranteed zero from stopping. Because a draw only shrinks the deck, the value of every smaller deck is enough to decide the current one.",
        invariants: [
            "V(r, b) is the maximum expected payoff with r red and b black cards left.",
            "V(0, 0) is zero and V(r, 0) equals r because every remaining card is red.",
            "V(0, b) is zero because drawing is never profitable when only black cards remain.",
            "V is never negative thanks to the option to stop.",
        ],
        correctness:
            "At a position you either stop for zero or draw. Drawing wins one with probability r/(r+b) and then faces V(r-1, b), or loses one with probability b/(r+b) and then faces V(r, b-1). The recurrence takes the better of stopping and this exact average, so it represents every strategy. By induction on r + b, each V is the optimal value, and choosing draw only when the average is positive gives an optimal policy.",
        complexityRationale:
            "There are (R+1)(B+1) positions and each does constant work from already-computed smaller decks, so time and space are O(R*B).",
        uses: [
            "Optimal stopping and exercise decisions under uncertainty",
            "Teaching backward induction on a stochastic process",
            "Toy models of trading, betting, and sequential resource allocation",
        ],
        references: [
            "Ross, Introduction to Probability Models, Chapter 4 (optimal stopping)",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1",
        ],
        workedExample:
            "With 1 red and 1 black: drawing gives 0.5*(1+0) + 0.5*(-1+1) = 0.5, so V = 0.5. With 1 red and 2 black: drawing gives 1/3*(1+0) + 2/3*(-1+0.5) = -1/3, so V = 0 and the policy stops. With 3 red and 2 black the DP reports V = 1.5.",
    },
};

export default module;
