/**
 * battleship-optimal-search-dp.ts - Battleship Targeting (Optimal Search DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One ship of known length is hidden on a small board. After each shot we know
 * only that the ship includes every hit cell and avoids every miss cell, so the
 * belief state is the set of placements still consistent with the board.
 *
 * Let E(hits, misses) be the minimum expected number of extra shots:
 *
 *   E = 0                                            if the ship is sunk
 *   E = min over unshot c of 1 + p(c)*E(hit c) + (1-p(c))*E(miss c)
 *
 * where p(c) is the share of consistent placements that cover c. The min is
 * over all unshot cells and the two successor beliefs are solved recursively.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states * cells * placements)
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Unknown cells show how many placements cover them.
 *   - HIT cells are BLUE (visited) and MISS cells are gray (idle).
 *   - The cell being evaluated is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Hits and misses only grow, so the belief graph is acyclic.
 *   - The optimal first shot balances hit probability against information.
 *   - A guaranteed hit is always preferred to a guaranteed miss.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Placement {
    cells: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number; cols?: number; shipLength?: number } | null) ?? {};
    const rows = Math.max(1, Math.min(4, Math.trunc(task.rows ?? 3)));
    const cols = Math.max(1, Math.min(4, Math.trunc(task.cols ?? 3)));
    const shipLength = Math.max(
        1,
        Math.min(Math.max(rows, cols), Math.trunc(task.shipLength ?? 2)),
    );
    const cellCount = rows * cols;
    let step = 0;

    const placements: Placement[] = [];
    const seenPlacements = new Set<string>();
    const addPlacement = (cells: number[]): void => {
        const key = cells.join(",");
        if (seenPlacements.has(key)) {
            return;
        }
        seenPlacements.add(key);
        placements.push({ cells });
    };
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            if (col + shipLength <= cols) {
                addPlacement(Array.from({ length: shipLength }, (_, k) => row * cols + col + k));
            }
            if (row + shipLength <= rows) {
                addPlacement(Array.from({ length: shipLength }, (_, k) => (row + k) * cols + col));
            }
        }
    }

    const consistent = (hitMask: number, missMask: number): Placement[] => {
        const hits: number[] = [];
        for (let cell = 0; cell < cellCount; cell += 1) {
            if (((hitMask >> cell) & 1) === 1) {
                hits.push(cell);
            }
        }
        return placements.filter(
            (placement) =>
                hits.every((cell) => placement.cells.includes(cell)) &&
                placement.cells.every((cell) => ((missMask >> cell) & 1) === 0),
        );
    };

    const isSunk = (list: Placement[], hitMask: number): boolean =>
        list.some((placement) => placement.cells.every((cell) => ((hitMask >> cell) & 1) === 1));

    const stateKey = (hitMask: number, missMask: number): string => `${hitMask}:${missMask}`;
    const memo = new Map<string, number>();
    const choices = new Map<string, number>();

    const expected = (hitMask: number, missMask: number): number => {
        const list = consistent(hitMask, missMask);
        if (list.length === 0 || isSunk(list, hitMask)) {
            return 0;
        }
        const key = stateKey(hitMask, missMask);
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        let best = Number.POSITIVE_INFINITY;
        let bestCell = -1;
        for (let cell = 0; cell < cellCount; cell += 1) {
            if (((hitMask | missMask) >> cell) & 1) {
                continue;
            }
            const covering = list.filter((placement) => placement.cells.includes(cell));
            const pHit = covering.length / list.length;
            let value = 1;
            if (covering.length > 0) {
                value += pHit * expected(hitMask | (1 << cell), missMask);
            }
            if (covering.length < list.length) {
                value += (1 - pHit) * expected(hitMask, missMask | (1 << cell));
            }
            if (value < best) {
                best = value;
                bestCell = cell;
            }
        }
        memo.set(key, best);
        choices.set(key, bestCell);
        return best;
    };

    const board = (
        hitMask: number,
        missMask: number,
        chosen: number,
        density: Map<number, number>,
    ): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let cell = 0; cell < cellCount; cell += 1) {
            const row = Math.floor(cell / cols);
            const col = cell % cols;
            const hit = ((hitMask >> cell) & 1) === 1;
            const miss = ((missMask >> cell) & 1) === 1;
            let state: EntityState = "unvisited";
            if (hit) {
                state = "visited";
            } else if (miss) {
                state = "idle";
            }
            if (cell === chosen) {
                state = "comparing";
            }
            const count = density.get(cell) ?? 0;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: hit ? "H" : miss ? "M" : String(count),
                value: count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, cell },
            });
        }
        return entities;
    };

    const frame = (
        line: number,
        description: string,
        hitMask: number,
        missMask: number,
        chosen = -1,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const list = consistent(hitMask, missMask);
        const density = new Map<number, number>();
        for (const placement of list) {
            for (const cell of placement.cells) {
                density.set(cell, (density.get(cell) ?? 0) + 1);
            }
        }
        return {
            stepNumber: step++,
            entities: board(hitMask, missMask, chosen, density),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { rows, cols, shipLength, hitMask, missMask, consistent: list.length, ...meta },
        };
    };

    yield frame(
        0,
        `${placements.length} legal placements for a ship of length ${shipLength} on ${rows}x${cols}.`,
        0,
        0,
    );
    yield frame(1, "Expected extra shots from the empty belief state.", 0, 0);
    yield frame(2, `All ${placements.length} placements are consistent.`, 0, 0);

    let hitMask = 0;
    let missMask = 0;
    let shots = 0;
    const rootValue = expected(0, 0);
    for (let guard = 0; guard <= cellCount; guard += 1) {
        const list = consistent(hitMask, missMask);
        if (list.length === 0 || isSunk(list, hitMask)) {
            yield frame(3, `Ship sunk after ${shots} shot(s).`, hitMask, missMask);
            break;
        }
        const chosen = choices.get(stateKey(hitMask, missMask)) ?? -1;
        for (let cell = 0; cell < cellCount; cell += 1) {
            if (((hitMask | missMask) >> cell) & 1) {
                continue;
            }
            const covering = list.filter((placement) => placement.cells.includes(cell));
            const pHit = covering.length / list.length;
            let value = 1;
            if (covering.length > 0) {
                value += pHit * expected(hitMask | (1 << cell), missMask);
            }
            if (covering.length < list.length) {
                value += (1 - pHit) * expected(hitMask, missMask | (1 << cell));
            }
            const shown = Math.round(value * 1000) / 1000;
            yield frame(
                4,
                `Cell ${cell}: hit chance ${Math.round(pHit * 100)}%, expected ${shown.toFixed(3)} more shots.`,
                hitMask,
                missMask,
                cell,
                { cell, pHit, candidate: value },
            );
        }
        const bestValue = expected(hitMask, missMask);
        yield frame(
            5,
            `Shoot cell ${chosen}; expected ${(Math.round(bestValue * 1000) / 1000).toFixed(3)} more shots.`,
            hitMask,
            missMask,
            chosen,
            {
                cell: chosen,
                expected: bestValue,
            },
        );
        shots += 1;
        const covering = list.filter((placement) => placement.cells.includes(chosen));
        const pHit = list.length === 0 ? 0 : covering.length / list.length;
        if (pHit >= 0.5) {
            hitMask |= 1 << chosen;
            yield frame(
                5,
                `Hit at cell ${chosen}; ${consistent(hitMask, missMask).length} placements remain.`,
                hitMask,
                missMask,
            );
        } else {
            missMask |= 1 << chosen;
            yield frame(
                5,
                `Miss at cell ${chosen}; ${consistent(hitMask, missMask).length} placements remain.`,
                hitMask,
                missMask,
            );
        }
    }

    const answer = rootValue;
    yield frame(
        6,
        `Answer: optimal play needs ${(Math.round(answer * 1000) / 1000).toFixed(3)} expected shots.`,
        0,
        0,
        -1,
        { answer },
    );
}

const module: AlgorithmModule = {
    id: "battleship-optimal-search-dp",
    name: "Battleship Targeting (Optimal Search DP)",
    category: "dynamic-programming",
    complexity: { time: "O(states * cells * placements)", space: "O(states)" },
    defaultInput: { rows: 3, cols: 3, shipLength: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the board and ship length; enumerate every legal placement",
        "memo(state) <- expected extra shots, where state = (hit cells, miss cells)",
        "consistent <- placements that include every hit and avoid every miss",
        "if a consistent placement is fully hit: return 0 (the ship is sunk)",
        "for each unshot cell c: p <- share of consistent placements covering c; expected(c) <- 1 + p*memo(hit c) + (1-p)*memo(miss c)",
        "keep the cell with the smallest expected value",
        "answer <- memo(no hits, no misses)",
    ],
    education: {
        intuition:
            "Every shot gives information. A cell covered by many remaining placements is likely to hit, but hitting it also removes the placements that avoided it. The DP weighs both effects by comparing the expected number of extra shots for every possible next cell.",
        invariants: [
            "Every consistent placement includes all hit cells and excludes all miss cells.",
            "The ship is sunk exactly when one consistent placement is fully hit.",
            "Hit and miss sets only grow, so each belief state is solved once.",
        ],
        correctness:
            "Condition on the next shot. With probability p the ship covers that cell and the belief becomes the placements that cover it; with probability 1-p the shot misses and those placements are removed. The expected cost is one plus the weighted cost of the two successor beliefs, and taking the minimum over legal shots is exactly the Bellman equation for this decision process. Induction on the number of unshot cells proves each memoized value optimal.",
        complexityRationale:
            "Each state is a pair of hit and miss masks. For each state the algorithm scans the unshot cells and filters the placements, so a state costs O(cells * placements). Only reachable states are stored, and the memo table holds one number per state.",
        uses: [
            "Teaching expectimax search under uncertainty",
            "Targeting logic for search games with hidden objects",
            "A small model of active information gathering",
        ],
        references: [
            "Bellman, Dynamic Programming (1957)",
            "Frost, Optimal Battleship Targeting (online analyses of the game)",
            "Sutton and Barto, Reinforcement Learning: An Introduction, Chapter 3",
        ],
        workedExample:
            "On a 1x2 board with a one-cell ship, shooting one cell hits with probability 1/2 and ends the game, or misses and forces one more shot. The expected total is 1 + 0.5*0 + 0.5*1 = 1.5 shots.",
    },
};

export default module;
