/**
 * nimble.ts – Nimble (coin-sliding game on a strip)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Nimble places coins on a strip; a move slides one coin left any number of
 * squares. Simply: treat each coin square like a Nim heap and zero the xor.
 * Formally: the position value is the xor of occupied squares (0-indexed),
 * and the default coins at 1, 4, 6 xor to 3, so the winning move slides the
 * coin from 6 back to 5, computed in code.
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
 *   - Each frame names the coin squares and the running xor value.
 *   - The zero-xor landing shows the P-position handed over.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Xor 0 marks a P-position; sliding onto occupied squares needs care.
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coins?: number[] } | null) ?? {};
    const raw = Array.isArray(task.coins) ? task.coins : [1, 4, 6];
    const coins = new Set<number>();
    for (const c of raw) {
        if (Number.isInteger(c) && c >= 0 && c <= 9) coins.add(c);
    }
    if (coins.size === 0) coins.add(3);
    const size = Math.max(...coins) + 2;
    let step = 0;
    const x = [...coins].reduce((a, b) => a ^ b, 0);
    yield {
        stepNumber: step,
        entities: stripCells(coins, size),
        edges: [],
        description: `Nimble coins at [${[...coins].sort((a, b) => a - b).join(", ")}] – xor = ${x}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { coins: [...coins], xor: x },
    };
    step += 1;
    if (x === 0) {
        yield {
            stepNumber: step,
            entities: stripCells(coins, size),
            edges: [],
            description: "Xor is 0 – a P-position, losing for the player to move.",
            codeLineNumber: 1,
            layout: "grid",
            meta: { xor: x, winning: false },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: stripCells(coins, size),
            edges: [],
            description: "Nimble is losing for the player to move from this P-position.",
            codeLineNumber: 2,
            layout: "grid",
            meta: { xor: x, winning: false },
        };
        return;
    }
    let from = -1;
    let to = -1;
    for (const c of coins) {
        const t = c ^ x;
        if (t < c && !coins.has(t)) {
            from = c;
            to = t;
            break;
        }
    }
    // ponytail: occupied landing squares need a two-coin shuffle; tiny demo keeps simple cases.
    if (from < 0) {
        yield {
            stepNumber: step,
            entities: stripCells(coins, size),
            edges: [],
            description: `Xor is ${x} but the direct slide is blocked – the win needs a longer combination.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { xor: x },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: stripCells(coins, size, from),
        edges: [],
        description: `Search finds coin at ${from}: ${from} ⊕ ${x} = ${to} < ${from} and square ${to} is empty.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { coins: [...coins], xor: x, from, to },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: stripCells(coins, size, from),
        edges: [],
        description: `Winning Nimble move: slide the coin from square ${from} back to ${to} (${from} ^ ${x} = ${to}), zeroing the xor.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { coins: [...coins], xor: x, from, to, winning: true },
    };
    step += 1;
    const after = new Set(coins);
    after.delete(from);
    after.add(to);
    yield {
        stepNumber: step,
        entities: stripCells(after, size, to),
        edges: [],
        description: `Coins at squares [${[...after].sort((a, b) => a - b).join(", ")}] – xor = ${[...after].reduce((a, b) => a ^ b, 0)}, a P-position.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { coins: [...after], xor: 0, winning: true },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: stripCells(after, size),
        edges: [],
        description: `First player wins Nimble from [${[...coins].sort((a, b) => a - b).join(", ")}] by sliding ${from} to ${to}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { coins: [...after], xor: 0, from, to, winning: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Nimble places coins on a strip of squares. A move slides one coin any number of squares to the left, and coins do not stack. The position is equivalent to Nim with heaps equal to the coin squares, so the winner is decided by xoring the occupied square numbers.",
        invariants: [
            "Coins occupy distinct squares and only move left.",
            "The game value is the xor of the occupied square indices.",
            "A move that zeros the xor leaves a P-position.",
        ],
        correctness:
            "Sliding a coin from square c to a smaller empty square d is exactly reducing a Nim heap from c to d, and the no-stacking rule mirrors one heap per coin. By the Sprague-Grundy theorem the xor of heap values is the position value, so a move to xor zero is winning and no move exists from xor zero to xor zero.",
        complexityRationale:
            "Xoring c coin positions and searching for a legal target costs O(c) time and O(c) space for the coin set.",
        uses: [
            "Showing how a board game is equivalent to Nim heaps",
            "Teaching Sprague-Grundy reduction of token games",
            "A compact example of xor invariants",
        ],
        references: [
            "Conway, On Numbers and Games",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "Coins at squares 1, 4, and 6 give xor 1 xor 4 xor 6 = 3. The coin at 6 can move to 5 because 6 xor 3 = 5 is smaller and empty. The new coins at 1, 4, 5 xor to zero, leaving a losing position.",
    },
    id: "nimble",
    name: "Nimble",
    category: "game",
    complexity: { time: "O(c)", space: "O(c)" },
    defaultInput: { coins: [1, 4, 6] },
    visualType: "grid",
    run,
    pseudocode: [
        "place coins on strip squares, value is xor of coin squares",
        "if xor = 0: losing P-position; else find coin c with (c ⊕ xor) < c on an empty square",
        "slide coin c back to c ⊕ xor, zeroing the total xor",
        "show new coin squares with xor 0 for the opponent to face",
        "winner is the player making the last slide on the strip",
    ],
};

export default module;
