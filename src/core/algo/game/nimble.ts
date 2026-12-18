/**
 * nimble.ts – Nimble (coin-sliding game on a strip)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Nimble places coins on a strip; a move slides one coin left any number of
 * squares without jumping another coin. This is the Silver Dollar game, so the
 * position value is not the xor of the coin squares: pair the coins from the
 * right and xor the empty gaps inside each pair (an unpaired leftmost coin
 * pairs with the wall at -1). With coins at 1, 4, 7 the gaps are 1 and 2, the
 * value is 3, and the winning move slides the coin from 7 back to 6.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c) over the coins
 *   Space: O(c) coin set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Coins show as marked squares; the sliding coin flashes YELLOW.
 *   - Each frame names the coin squares, the paired gaps, and their xor.
 *   - The zero-xor landing shows the P-position handed over.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Xor 0 marks a P-position; coins never stack and only move left.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function stripCells(coins: Set<number>, size: number, hot = -1): VisualEntity[] {
    return Array.from({ length: size }, (_, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: coins.has(i) ? "●" : String(i),
        value: coins.has(i) ? 1 : 0,
        state: (i === hot ? "comparing" : coins.has(i) ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}

interface Pair {
    gap: number;
    left: number;
    right: number;
}

function pairGaps(coins: number[]): Pair[] {
    const pairs: Pair[] = [];
    const n = coins.length;
    if (n % 2 === 1) pairs.push({ gap: coins[0]!, left: -1, right: coins[0]! });
    for (let i = n % 2 === 1 ? 1 : 0; i + 1 < n; i += 2) {
        pairs.push({
            gap: coins[i + 1]! - coins[i]! - 1,
            left: coins[i]!,
            right: coins[i + 1]!,
        });
    }
    return pairs;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coins?: number[] } | null) ?? {};
    const raw = Array.isArray(task.coins) ? task.coins : [1, 4, 7];
    const coins = new Set<number>();
    for (const c of raw) {
        if (Number.isInteger(c) && c >= 0 && c <= 9) coins.add(c);
    }
    if (coins.size === 0) coins.add(3);
    const size = Math.max(...coins) + 2;
    // The demo strip is bounded at square 9, so a fixed scan orders the coins in O(1) passes.
    const ordered = (set: Set<number>): number[] =>
        Array.from({ length: 10 }, (_, i) => i).filter((i) => set.has(i));
    const sorted = ordered(coins);
    const pairs = pairGaps(sorted);
    const value = pairs.reduce((acc, p) => acc ^ p.gap, 0);
    let step = 0;
    const F = (
        shown: Set<number>,
        hot: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step,
        entities: stripCells(shown, size, hot),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta,
    });
    const gapText = pairs
        .map((p) => (p.left < 0 ? `wall→${p.right}:${p.gap}` : `${p.left}→${p.right}:${p.gap}`))
        .join(", ");
    const list = sorted.join(", ");

    yield F(coins, -1, `Nimble coins at [${list}] – pair them from the right.`, 0, {
        coins: sorted,
        pairs: pairs.map((p) => p.gap),
        xor: value,
    });
    step += 1;
    yield F(coins, -1, `Paired gaps ${gapText} xor to ${value}.`, 1, {
        gaps: pairs.map((p) => p.gap),
        xor: value,
    });
    step += 1;

    if (value === 0) {
        yield F(coins, -1, "Xor is 0 – a P-position, losing for the player to move.", 2, {
            xor: value,
            winning: false,
        });
        step += 1;
        yield F(coins, -1, "Nimble is losing for the player to move from this P-position.", 4, {
            xor: value,
            winning: false,
        });
        return;
    }

    const win = pairs.find((p) => (p.gap ^ value) < p.gap);
    if (!win) {
        yield F(coins, -1, `Xor is ${value} but no single gap can be reduced.`, 2, { xor: value });
        return;
    }
    const target = win.left < 0 ? win.gap ^ value : win.left + 1 + (win.gap ^ value);
    yield F(
        coins,
        win.right,
        `Gap ${win.gap} has ${win.gap} ⊕ ${value} = ${win.gap ^ value} < ${win.gap} – reduce it.`,
        2,
        { xor: value, gap: win.gap, next: win.gap ^ value },
    );
    step += 1;
    yield F(coins, win.right, `Winning move: slide the coin from ${win.right} to ${target}.`, 3, {
        from: win.right,
        to: target,
    });
    step += 1;
    const after = new Set(coins);
    after.delete(win.right);
    after.add(target);
    const afterList = ordered(after);
    const afterValue = pairGaps(afterList).reduce((acc, p) => acc ^ p.gap, 0);
    yield F(
        after,
        target,
        `Coins at [${afterList.join(", ")}] – paired gaps xor to ${afterValue}, a P-position.`,
        3,
        { coins: [...after], xor: afterValue },
    );
    step += 1;
    yield F(
        after,
        -1,
        `First player wins Nimble from [${list}] by sliding ${win.right} to ${target}.`,
        4,
        { coins: [...after], xor: 0, from: win.right, to: target, winning: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Nimble places coins on a strip of squares. A move slides one coin any number of squares left without jumping another coin, and coins never stack. This is the Silver Dollar game: pair the coins from the right, treat the empty gap inside each pair as a Nim heap, and pair an unpaired leftmost coin with the wall. The xor of those gaps decides the winner.",
        invariants: [
            "Coins occupy distinct squares and only move left.",
            "The game value is the xor of the gaps inside coin pairs taken from the right.",
            "A move that zeros the gap xor leaves a P-position.",
        ],
        correctness:
            "Moving the right coin of a pair shrinks that pair's gap and grows the gap to its left, which belongs to another pair, so it is a reversible Nim transfer. Moving the left coin of a pair shrinks its gap, exactly a Nim move. Pairing from the right therefore maps the game onto Nim with heap sizes equal to the internal gaps, and by Sprague-Grundy the xor decides the winner; a move to xor zero is winning and no move exists from xor zero to xor zero.",
        complexityRationale:
            "Pairing the ordered coins and xoring the c/2 gaps is O(c) over the coins, and the coin set uses O(c) space.",
        uses: [
            "Showing how a coin-sliding game reduces to Nim heaps",
            "Teaching the Silver Dollar pairing argument",
            "A compact example of xor invariants",
        ],
        references: [
            "Conway, On Numbers and Games",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "Coins at squares 1, 4, and 7 pair as wall-1 (gap 1) and 4-7 (gap 2), so the value is 1 xor 2 = 3. The coin at 7 can move to 6 because 2 xor 3 = 1 is smaller than 2. The new coins at 1, 4, 6 have gaps 1 and 1, xor zero, leaving a losing position.",
    },
    id: "nimble",
    name: "Nimble",
    category: "game",
    complexity: { time: "O(c)", space: "O(c)" },
    defaultInput: { coins: [1, 4, 7] },
    visualType: "grid",
    run,
    pseudocode: [
        "place coins on the strip and pair them from the right",
        "xor the gaps inside each pair; an odd leftmost coin pairs with the wall",
        "if xor = 0 the position is losing; else pick a gap with (gap ⊕ xor) < gap",
        "slide the right coin of that pair left to shrink the gap, zeroing the xor",
        "done: the player who makes the last slide wins from the zero position",
    ],
};

export default module;
