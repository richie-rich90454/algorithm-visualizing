/**
 * mancala-kalah.ts - Kalah (Mancala)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kalah is a sowing game. Each player owns a row of pits and one store. On a
 * turn the player lifts every stone from one of their pits and drops one stone
 * into each following pit, skipping the opponent's store. Landing the last
 * stone in your own store earns another turn; landing in an empty own pit
 * captures that stone together with the opposite pit. Play ends when one side
 * is empty, and the larger store wins. This module plays a full deterministic
 * game with a fixed move rule.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * s) for m moves sowing at most s stones each
 *   Space: O(p) for the pits and stores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two grid rows are the players' pits; the last column holds stores.
 *   - The pit that received the last stone is highlighted.
 *   - meta records stores, captures, free turns, and the winner.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface MancalaInput {
    pitsPerPlayer?: number;
    stonesPerPit?: number;
    maxMoves?: number;
}

interface Position {
    pits: number[];
    stores: [number, number];
}

function makeCells(
    position: Position,
    p: number,
    current: number,
    lastPos: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col <= p; col += 1) {
            const isStore = col === p;
            let label: string;
            let value: number;
            let active = false;
            if (row === 0) {
                if (isStore) {
                    label = `S1:${position.stores[1]}`;
                    value = position.stores[1];
                    active = lastPos === 2 * p + 1;
                } else {
                    const index = 2 * p - 1 - col;
                    label = String(position.pits[index] ?? 0);
                    value = position.pits[index] ?? 0;
                    active = lastPos === index;
                }
            } else if (isStore) {
                label = `S0:${position.stores[0]}`;
                value = position.stores[0];
                active = lastPos === 2 * p;
            } else {
                label = String(position.pits[col] ?? 0);
                value = position.pits[col] ?? 0;
                active = lastPos === col;
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value,
                state: active
                    ? "active"
                    : isStore
                      ? row === 0
                          ? current === 1
                              ? "highlight"
                              : "sorted"
                          : current === 0
                            ? "highlight"
                            : "sorted"
                      : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, store: isStore, player: row === 0 ? 1 : 0 },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MancalaInput | null) ?? {};
    const p = Math.max(2, Math.min(8, Math.floor(Number(task.pitsPerPlayer ?? 6)) || 6));
    const stones = Math.max(1, Math.min(6, Math.floor(Number(task.stonesPerPit ?? 4)) || 4));
    const maxMoves = Math.max(1, Math.min(400, Math.floor(Number(task.maxMoves ?? 120)) || 120));

    const position: Position = { pits: new Array(2 * p).fill(stones), stores: [0, 0] };
    const ring = 2 * p + 2;
    let current = 0;
    let lastPos = -1;
    let moves = 0;
    let captures = 0;
    let freeTurns = 0;
    let hand = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(position, p, current, lastPos),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: p + 1,
            pitsPerPlayer: p,
            pits: [...position.pits],
            stores: [...position.stores],
            current,
            moves,
            captures,
            freeTurns,
            lastPos,
            hand,
            gameOver: false,
            winner: -1,
            ...extra,
        },
    });

    yield frame(`Kalah board: ${p} pits per player with ${stones} stones each and two stores.`, 0);

    while (
        moves < maxMoves &&
        position.pits.some((s, i) => (i < p ? s > 0 : false)) &&
        position.pits.some((s, i) => (i >= p ? s > 0 : false))
    ) {
        yield frame(`Player ${current} to move.`, 1);
        const own =
            current === 0
                ? Array.from({ length: p }, (_, i) => i)
                : Array.from({ length: p }, (_, i) => p + i);
        let chosen = -1;
        let best = -1;
        for (const i of own) {
            const count = position.pits[i] ?? 0;
            if (count > best) {
                best = count;
                chosen = i;
            }
        }
        if (chosen < 0) break;
        let stones = position.pits[chosen] ?? 0;
        position.pits[chosen] = 0;
        hand = stones;
        yield frame(`Player ${current} lifts ${hand} stone(s) from pit ${chosen}.`, 1);

        const ownStore = current === 0 ? 2 * p : 2 * p + 1;
        const oppStore = current === 0 ? 2 * p + 1 : 2 * p;
        let pos = chosen;
        while (hand > 0) {
            pos = (pos + 1) % ring;
            if (pos === oppStore) continue;
            if (pos === ownStore) position.stores[current] += 1;
            else position.pits[pos] = (position.pits[pos] ?? 0) + 1;
            hand -= 1;
            lastPos = pos;
            yield frame(
                `Sow one stone into ${pos === ownStore ? "own store" : `pit ${pos}`}; ${hand} left.`,
                2,
            );
        }

        const inStore = pos === ownStore;
        if (inStore) freeTurns += 1;
        yield frame(
            inStore
                ? "The last stone landed in the player's store, so the player moves again."
                : "The last stone landed in a pit, so the turn will pass.",
            3,
        );

        const isOwnPit = current === 0 ? pos < p : pos >= p && pos < 2 * p;
        const captured = !inStore && isOwnPit && position.pits[pos] === 1;
        if (captured) {
            const opposite = 2 * p - 1 - pos;
            const gained = (position.pits[pos] ?? 0) + (position.pits[opposite] ?? 0);
            position.pits[pos] = 0;
            position.pits[opposite] = 0;
            position.stores[current] += gained;
            captures += gained;
            yield frame(
                `Capture: pit ${pos} and opposite pit ${opposite} add ${gained} stone(s) to the store.`,
                4,
            );
        } else {
            yield frame("No capture: the last pit was not an empty pit of the mover.", 4);
        }

        moves += 1;
        if (!inStore) current = 1 - current;
    }

    for (let i = 0; i < 2 * p; i += 1) {
        const owner = i < p ? 0 : 1;
        const remaining = position.pits[i] ?? 0;
        if (remaining > 0) {
            position.stores[owner] += remaining;
            position.pits[i] = 0;
        }
    }
    yield frame("One side is empty, so every remaining stone is swept into its owner's store.", 5);

    const winner =
        position.stores[0] === position.stores[1]
            ? -1
            : position.stores[0] > position.stores[1]
              ? 0
              : 1;
    yield frame(
        winner === -1
            ? `Done: the stores tie at ${position.stores[0]} each.`
            : `Done: player ${winner} wins with stores ${position.stores[0]} to ${position.stores[1]}.`,
        6,
        { gameOver: true, winner },
    );
}

const module: AlgorithmModule = {
    id: "mancala-kalah",
    name: "Kalah (Mancala)",
    category: "game",
    complexity: { time: "O(m * s)", space: "O(p)" },
    defaultInput: { pitsPerPlayer: 6, stonesPerPit: 4, maxMoves: 120 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up two rows of pits and a store for each player",
        "while both players still have stones: take a non-empty pit and lift its stones",
        "sow one stone into each following pit, skipping the opponent store",
        "if the last stone lands in the player's own store, take another turn",
        "if it lands in an empty own pit, capture it with the opposite pit",
        "if a player's pits are empty, sweep the rest into the other store",
        "done: the larger store wins",
    ],
    education: {
        intuition:
            "A turn is a walk around the board dropping stones. Where the last stone falls decides everything: your own store gives you a bonus turn, an empty pit on your side lets you scoop up the other side, and anything else simply passes the turn. The board is a small enough state that a full game can be played out move by move.",
        invariants: [
            "The total number of stones on the board and in stores is constant.",
            "Sowing always skips the opponent's store.",
            "A capture removes both the landing pit and its opposite into one store.",
        ],
        correctness:
            "Every stone is lifted once and dropped once, so the stone total is preserved. The last-stone rules match the standard Kalah definitions: landing in the store grants another turn, and landing in an empty own pit captures because the opposite stones are unprotected. When one side is empty the game cannot continue, so sweeping the remaining stones into their owners' stores leaves only the final comparison of stores.",
        complexityRationale:
            "Each move sows at most the number of stones in one pit, and the total work over the game is bounded by moves times stones per move. The board stores 2p pits and two stores, so the state is O(p).",
        uses: [
            "Teaching turn-based game simulation and endgame rules",
            "A benchmark for minimax and reinforcement learning",
            "A classic example of a combinatorial board game",
        ],
        references: [
            "Murray, A History of Board-Games Other Than Chess, 1952",
            "Bell, Board and Table Games from Many Civilizations",
        ],
        workedExample:
            "From the opening board, a player lifts four stones and drops them into the next four spaces. If the last one lands in the store, the same player moves again; if it lands in an empty own pit, that stone plus the opposite pit's stones go to the store.",
    },
};

export default module;
