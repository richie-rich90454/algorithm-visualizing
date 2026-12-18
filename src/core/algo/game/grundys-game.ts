/**
 * grundys-game.ts - Grundy's Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Grundy's game starts with one heap of stones. A move splits a heap into two
 * unequal heaps. The last player able to move wins, so it is an impartial game
 * and each heap size has a Grundy number (nim-value) equal to the mex of the
 * xor of the values reachable by splitting. A heap is a win for the player to
 * move exactly when its Grundy number is nonzero.
 *
 * The module computes Grundy numbers bottom-up, shows the candidate splits for
 * one heap with their xor values, and takes the mex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) to tabulate Grundy numbers up to n
 *   Space: O(n) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A row of cells lists the split pairs (i, n-i) and their xor values.
 *   - The reached xor values are marked; the smallest missing one is the mex.
 *   - A final frame reports whether the heap is a win or a loss.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

/** Grundy numbers for Grundy's game up to n. */
function grundyTable(n: number): number[] {
    const g = new Array<number>(n + 1).fill(0);
    for (let heap = 3; heap <= n; heap += 1) {
        const reachable = new Set<number>();
        for (let i = 1; i <= Math.floor((heap - 1) / 2); i += 1) {
            const j = heap - i;
            if (i !== j) reachable.add(g[i]! ^ g[j]!);
        }
        let mex = 0;
        while (reachable.has(mex)) mex += 1;
        g[heap] = mex;
    }
    return g;
}

function makeCells(
    n: number,
    g: number[],
    split: number,
    reachable: Set<number>,
    mex: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 1; i <= Math.floor((n - 1) / 2); i += 1) {
        const j = n - i;
        const x = g[i]! ^ g[j]!;
        const state: EntityState = i === split ? "comparing" : x === mex ? "active" : "idle";
        cells.push({
            id: `split-${i}`,
            type: "cell" as const,
            label: `${i}+${j}→${x}`,
            value: x,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { i, j, xor: x },
        });
    }
    for (let v = 0; v <= mex + 1; v += 1) {
        cells.push({
            id: `mex-${v}`,
            type: "cell" as const,
            label: String(v),
            value: v,
            state: v === mex ? "sorted" : reachable.has(v) ? "visited" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { mexValue: v, reached: reachable.has(v) },
        });
    }
    return cells;
}

/** Grundy's game generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { heap?: number } | null) ?? {};
    const heap = clampInt(task.heap ?? 8, 1, 24, 8);
    const g = grundyTable(heap);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        entities: VisualEntity[],
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { heap, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Heap of ${heap}; a move splits it into two unequal heaps.`,
        0,
        makeCells(heap, g, 0, new Set(), 0),
        { table: g.slice(0, heap + 1) },
    );

    const reachable = new Set<number>();
    let runningMex = 0;
    for (let i = 1; i <= Math.floor((heap - 1) / 2); i += 1) {
        const j = heap - i;
        if (i === j) continue;
        const x = g[i]! ^ g[j]!;
        reachable.add(x);
        while (reachable.has(runningMex)) runningMex += 1;
        yield emit(
            `Split ${heap} = ${i} + ${j}: Grundy(${i}) xor Grundy(${j}) = ${g[i]} xor ${g[j]} = ${x}.`,
            1,
            makeCells(heap, g, i, reachable, runningMex),
            { i, j, xor: x, reachable: [...reachable].sort((p, q) => p - q), mex: runningMex },
        );
    }

    const mex = g[heap]!;
    const winning = mex !== 0;
    yield emit(
        `Smallest nonnegative value not reached is mex = ${mex}; the heap is ${winning ? "a win" : "a loss"} for the player to move.`,
        2,
        makeCells(heap, g, 0, reachable, mex),
        { mex, winning, reachable: [...reachable].sort((p, q) => p - q) },
    );

    yield emit(
        `Grundy numbers 0..${heap}: [${g.join(", ")}].`,
        3,
        makeCells(heap, g, 0, reachable, mex),
        { table: g.slice(0, heap + 1), mex, winning },
    );

    yield emit(
        `Done: a nonzero Grundy number means the heap is ${winning ? "a win" : "a loss"} for the player to move.`,
        4,
        makeCells(heap, g, 0, reachable, mex),
        {
            table: g.slice(0, heap + 1),
            mex,
            winning,
            reachable: [...reachable].sort((p, q) => p - q),
        },
    );
}

const module: AlgorithmModule = {
    id: "grundys-game",
    name: "Grundy's Game",
    category: "game",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { heap: 8 },
    visualType: "grid",
    run,
    education: {
        intuition:
            "Splitting a heap creates two independent subgames, and the combined value of independent games is the xor of their Grundy numbers. So the moves available from a heap of size n produce a set of xor values; the Grundy number is the smallest nonnegative integer missing from that set, the mex. A zero Grundy number means every split leaves a nonzero position, so the player to move loses.",
        invariants: [
            "A position is losing for the player to move exactly when its Grundy number is zero.",
            "The Grundy number of a sum of heaps is the xor of the individual numbers.",
            "The mex is the smallest nonnegative value not produced by any legal split.",
        ],
        correctness:
            "By induction on heap size, assume all smaller heaps have the correct Grundy numbers. Every legal split reaches xor value g(i) xor g(j); the mex is by construction different from all reachable values yet every smaller value is reachable. This is exactly the definition of a Grundy number, so it characterizes the win or loss status of every position.",
        complexityRationale:
            "Tabulating up to n costs about n squared divided by two split evaluations, each an xor and a set insertion, so O(n^2) time. The table and the per-heap reachable set need O(n) space.",
        uses: [
            "Analyzing impartial combinatorial games",
            "Computing nim-values for octal games",
            "Teaching the Sprague-Grundy theorem",
        ],
        references: [
            "Grundy, Mathematics and Games, 1939",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "Heaps 0, 1, 2 have no legal split, so their Grundy numbers are 0. Heap 3 splits only into 1 + 2, giving xor 0, so the mex is 1. Heap 4 splits into 1 + 3, giving 0 xor 1 = 1, so its mex is 0: a heap of 4 is a loss for the player to move.",
    },
    pseudocode: [
        "start with one heap and the Grundy table of smaller heaps",
        "for each unequal split i + j of the heap: reachable xor = g[i] xor g[j]",
        "take mex: the smallest nonnegative value no split reaches",
        "tabulate bottom-up: g[n] uses only g[i] for i < n",
        "done: a nonzero Grundy number is a win for the player to move",
    ],
};

export default module;
