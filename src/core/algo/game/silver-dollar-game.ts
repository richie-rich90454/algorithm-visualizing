/**
 * silver-dollar-game.ts - Silver Dollar Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Coins sit on distinct squares of a strip. On a turn a player slides one coin
 * any number of empty squares to the left without jumping over another coin.
 * Normal play applies: the last player to move wins. Pairing the coins from
 * the right turns each gap inside a pair into a Nim heap, so the Grundy value
 * is the xor of those gaps. When the xor is nonzero, sliding the right coin of
 * a suitable pair left by the right amount makes the xor zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(coins) to analyze a position
 *   Space: O(strip) for the displayed board
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per square of the strip; occupied squares show their coin.
 *   - The pair being examined and the moved coin are highlighted.
 *   - The final frame reports the xor and the winning move.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Task {
    coins?: number[];
    strip?: number;
}

/** A Nim heap and the coin whose leftward slide reduces it. */
interface Heap {
    size: number;
    coin: number;
}

/** Nim heaps obtained by pairing coins from the right, pairing an odd leftmost coin with the wall. */
function heapList(coins: number[]): Heap[] {
    const heaps: Heap[] = [];
    for (let i = coins.length - 1; i >= 1; i -= 2)
        heaps.push({ size: coins[i]! - coins[i - 1]! - 1, coin: i });
    if (coins.length % 2 === 1) heaps.push({ size: coins[0]!, coin: 0 });
    return heaps;
}

/** Heap sizes in pairing order. */
function heapsOf(coins: number[]): number[] {
    return heapList(coins).map((heap) => heap.size);
}

/** Xor of all heaps. */
function nimValue(heaps: number[]): number {
    return heaps.reduce((value, heap) => value ^ heap, 0);
}

/** Build the strip cells, marking the moved coin and the examined pair. */
function makeCells(strip: number, coins: number[], active: number[], moved = -1): VisualEntity[] {
    const activeSet = new Set(active);
    return Array.from({ length: strip }, (_, square) => {
        const coinIndex = coins.indexOf(square);
        const occupied = coinIndex >= 0;
        let state: "idle" | "sorted" | "comparing" | "active" = occupied ? "sorted" : "idle";
        if (occupied && cashActive(activeSet, coinIndex)) state = "comparing";
        if (coinIndex === moved) state = "active";
        return {
            id: `square-${square}`,
            type: "cell" as const,
            label: occupied ? `c${coinIndex}` : ".",
            value: occupied ? coinIndex : -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: square, coin: coinIndex },
        };
    });
}

/** Small helper so the cell builder reads clearly. */
function cashActive(active: Set<number>, coinIndex: number): boolean {
    return active.has(coinIndex);
}

/** The silver dollar game generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw =
        Array.isArray(task.coins) && task.coins.length > 0
            ? task.coins.map((c) => Math.floor(c)).filter((c) => c >= 0)
            : [0, 2, 5, 8];
    const strip = Math.max(Math.floor(task.strip ?? 12), raw.length, ...raw.map((c) => c + 1));
    const coins = [...new Set(raw)]
        .filter((c) => c < strip)
        .sort((a, b) => a - b)
        .slice(0, 6);
    const heapsNow = heapList(coins);
    const heaps = heapsNow.map((heap) => heap.size);
    const nim = nimValue(heaps);

    let step = 0;
    const meta = (extra: Record<string, number | string | boolean | number[] | null> = {}) => ({
        coins: [...coins],
        heaps: [...heaps],
        nim,
        strip,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(strip, coins, []),
        edges: [],
        description: `${coins.length} coin(s) on a strip of ${strip} squares: ${coins.join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ rows: 1, cols: strip }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            strip,
            coins,
            coins.map((_, i) => i),
        ),
        edges: [],
        description: `Sort the coins left to right: ${coins.join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ rows: 1, cols: strip }),
    };
    step += 1;

    const pairCoins: number[] = [];
    for (let i = coins.length - 1; i >= 1; i -= 2) pairCoins.push(i - 1, i);
    if (coins.length % 2 === 1) pairCoins.push(0);
    yield {
        stepNumber: step,
        entities: makeCells(strip, coins, pairCoins),
        edges: [],
        description: `Pair from the right: ${Math.floor(coins.length / 2)} pair(s)${coins.length % 2 === 1 ? "; the leftmost coin pairs with the wall" : ""}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta({ rows: 1, cols: strip, pairs: pairCoins }),
    };
    step += 1;

    for (let h = 0; h < heaps.length; h += 1) {
        const coin = heapsNow[h]!.coin;
        const isWall = coin === 0 && coins.length % 2 === 1 && h === heaps.length - 1;
        yield {
            stepNumber: step,
            entities: makeCells(strip, coins, isWall ? [0] : [coin - 1, coin]),
            edges: [],
            description: isWall
                ? `Heap ${h} is the leftmost coin ${coins[0]} square(s) from the wall.`
                : `Pair ${h} has a gap of ${heaps[h]} empty square(s), a Nim heap of size ${heaps[h]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ rows: 1, cols: strip, heap: h, gap: heaps[h] }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(strip, coins, []),
        edges: [],
        description: `Xor of heaps [${heaps.join(", ")}] is ${nim}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta({ rows: 1, cols: strip }),
    };
    step += 1;

    let movedCoin = -1;
    let from = -1;
    let to = -1;
    let newHeap = -1;
    let chosenIndex = -1;
    if (nim !== 0) {
        for (let h = 0; h < heaps.length; h += 1) {
            const heap = heaps[h]!;
            const reduced = heap ^ nim;
            if (reduced >= heap) continue;
            const coin = heapsNow[h]!.coin;
            const delta = heap - reduced;
            const target = coins[coin]! - delta;
            const leftLimit = coin === 0 ? 0 : coins[coin - 1]! + 1;
            if (target < leftLimit) continue;
            movedCoin = coin;
            from = coins[coin]!;
            to = target;
            newHeap = reduced;
            chosenIndex = h;
            break;
        }
    }

    if (nim !== 0 && movedCoin >= 0) {
        yield {
            stepNumber: step,
            entities: makeCells(strip, coins, [movedCoin - 1, movedCoin]),
            edges: [],
            description: `Heap ${chosenIndex} can shrink to ${newHeap}; its highest bit is set in ${nim}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ rows: 1, cols: strip, chosenHeap: newHeap }),
        };
        step += 1;

        coins[movedCoin] = to;
        coins.sort((a, b) => a - b);
        yield {
            stepNumber: step,
            entities: makeCells(strip, coins, [], coins.indexOf(to)),
            edges: [],
            description: `Slide the coin from square ${from} to ${to}, leaving xor ${nimValue(heapsOf(coins))}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta({ coins: [...coins], from, to, rows: 1, cols: strip }),
        };
        step += 1;
    } else {
        yield {
            stepNumber: step,
            entities: makeCells(strip, coins, []),
            edges: [],
            description:
                "The xor is zero, so no move can set it to zero; the position is losing for the player to move.",
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ rows: 1, cols: strip }),
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeCells(strip, coins, []),
            edges: [],
            description: "Any move breaks a pair gap and makes the xor nonzero.",
            codeLineNumber: 6,
            layout: "grid",
            meta: meta({ rows: 1, cols: strip }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(strip, coins, []),
        edges: [],
        description: `Done: ${nim !== 0 ? "winning" : "losing"} position; final coins ${coins.join(", ")} with xor ${nimValue(heapsOf(coins))}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({
            coins: [...coins],
            heaps: heapsOf(coins),
            nim: nimValue(heapsOf(coins)),
            winner: nim !== 0,
            rows: 1,
            cols: strip,
        }),
    };
}

/** The silver dollar game module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Only the empty squares between paired coins matter. Ignore the leftmost coin when there is an odd number, then pair the rest from the right. Sliding the right coin of a pair is like removing tokens from a Nim heap, while sliding the left coin of a pair just enlarges the heap to its right. That is why the position behaves exactly like Nim on the pair gaps.",
        invariants: [
            "Coins stay on distinct squares and keep their left-to-right order.",
            "Pairing from the right leaves at most one unpaired coin, always the leftmost.",
            "The Grundy value is the xor of the gaps inside the pairs.",
        ],
        correctness:
            "A move of a pair's right coin decreases that pair's gap, exactly a Nim move. A move of a pair's left coin increases the gap to its right by the same amount and decreases the gap to its left, which is the standard Silver Dollar equivalence to Nim. By the Sprague-Grundy theorem the position is a previous-player win exactly when the xor is zero, and when it is nonzero there is always a heap whose reduction clears the highest set bit, producing a zero xor.",
        complexityRationale:
            "One pass pairs the coins and xors the gaps, so analysis is linear in the number of coins. Displaying the board needs one cell per square, giving O(strip) space.",
        uses: [
            "Teaching combinatorial game equivalence",
            "Illustrating the Sprague-Grundy theorem",
            "Exercises in pairing arguments and invariants",
        ],
        references: [
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays, Chapter 4",
            "Conway, On Numbers and Games, 1976",
        ],
        workedExample:
            "Coins at 0, 2, 5, and 8 pair as (8,5) and (2,0), giving heaps 2 and 1 and xor 3. Reducing heap 2 to 1 slides the coin from 8 to 7, leaving heaps 1 and 1 with xor 0, a losing position for the opponent.",
    },
    id: "silver-dollar-game",
    name: "Silver Dollar Game",
    category: "game",
    complexity: { time: "O(coins)", space: "O(strip)" },
    defaultInput: { coins: [0, 2, 5, 8], strip: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "place the coins on distinct squares of the strip",
        "sort the coin positions from left to right",
        "pair the coins from the right, leaving the leftmost alone if needed",
        "treat the empty squares in each pair as a Nim heap",
        "xor all the heap sizes to get the Grundy value",
        "if the xor is nonzero pick a heap with its highest bit set",
        "slide the right coin of that pair left to make the heap smaller",
        "done: the mover wins, and the move leaves a zero xor",
    ],
};

export default module;
