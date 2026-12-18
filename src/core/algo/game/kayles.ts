/**
 * kayles.ts – Kayles (bowling-pin impartial game)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kayles is played on a row of pins; a move knocks down 1 pin or 2 adjacent
 * pins, splitting the row into independent segments. Simply: leave segments
 * whose Grundy xor is 0. Formally: Grundy numbers are memoized in code and a
 * move wins exactly when the xor of the resulting segments is 0; the default
 * row of 8 has G = 1 with the winning move removing pins 3 and 4.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) Grundy computation
 *   Space: O(n) memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Standing pins paint GREEN (sorted); knocked pins go idle.
 *   - The winning knockdown flashes YELLOW (comparing).
 *   - The remaining segments show the zero-xor P-position.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Last move wins; G(n) = 0 marks a P-position.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function grundy(n: number, memo: Map<number, number>): number {
    const hit = memo.get(n);
    if (hit !== undefined) return hit;
    const seen = new Set<number>();
    for (let i = 0; i < n; i += 1) {
        seen.add(grundy(i, memo) ^ grundy(n - 1 - i, memo));
        if (i + 1 < n) seen.add(grundy(i, memo) ^ grundy(n - 2 - i, memo));
    }
    let g = 0;
    while (seen.has(g)) g += 1;
    memo.set(n, g);
    return g;
}

function rowCells(present: boolean[], down: Set<number> = new Set()): VisualEntity[] {
    return present.map((up, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: up ? "●" : "",
        value: up ? 1 : 0,
        state: (!up ? "unvisited" : down.has(i) ? "comparing" : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pins?: number } | null) ?? {};
    const n =
        typeof task.pins === "number" && task.pins >= 0 ? Math.min(12, Math.floor(task.pins)) : 8;
    const memo = new Map<number, number>();
    const g = grundy(n, memo);
    let step = 0;
    const present = new Array<boolean>(n).fill(true);
    yield {
        stepNumber: step,
        entities: rowCells(present),
        edges: [],
        description: `Kayles row of ${n} pins with Grundy G(${n}) = ${g} – ${g !== 0 ? "winning N-position" : "losing P-position"} for the player to move.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { pins: n, grundy: g, winning: g !== 0, winner: g !== 0 ? "first" : "second" },
    };
    step += 1;
    const singles: number[] = [];
    for (let i = 0; i < n; i += 1) singles.push(grundy(i, memo) ^ grundy(n - 1 - i, memo));
    const singleWin = singles.findIndex((v) => v === 0);
    yield {
        stepNumber: step,
        entities: rowCells(present),
        edges: [],
        description:
            singleWin >= 0
                ? `Single-pin knockdown at pin ${singleWin} splits row ${n} into xor 0 segments.`
                : `Every single-pin knockdown on row ${n} leaves xor in {${[...new Set(singles)].join(", ")}} – no instant win there.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { pins: n, grundy: g, singles, singleWin },
    };
    step += 1;
    // ponytail: single-row demo; full split-position search when multi-row input exists.
    let move: number[] = singleWin >= 0 ? [singleWin] : [];
    if (move.length === 0) {
        for (let i = 0; i + 1 < n; i += 1) {
            if ((grundy(i, memo) ^ grundy(n - 2 - i, memo)) === 0) {
                move = [i, i + 1];
                break;
            }
        }
    }
    if (move.length === 0) {
        yield {
            stepNumber: step,
            entities: rowCells(present),
            edges: [],
            description:
                "No winning knockdown – a P-position, so the player to move loses with perfect play.",
            codeLineNumber: 2,
            layout: "grid",
            meta: { pins: n, grundy: g, winning: false },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: rowCells(present),
            edges: [],
            description: `Kayles(${n}) with Grundy G = ${g} is losing for the player to move.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { pins: n, grundy: g, winning: false },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: rowCells(present, new Set(move)),
        edges: [],
        description: `Winning move on Kayles(${n}): knock down pin${move.length > 1 ? "s" : ""} ${move.join(" and ")} (remaining segments xor to 0).`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { pins: n, grundy: g, move, winning: true },
    };
    step += 1;
    const after = present.map((up, i) => up && !move.includes(i));
    yield {
        stepNumber: step,
        entities: rowCells(after),
        edges: [],
        description: `After knocking down ${move.join(" and ")} the remaining segments of Kayles(${n}) form a P-position.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { pins: n, grundy: 0, move, winning: true },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: rowCells(after),
        edges: [],
        description: `First player wins Kayles(${n}) via the highlighted knockdown of ${move.join(" and ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { pins: n, grundy: g, move, winning: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Kayles is played on a row of pins. A move knocks down one pin or two adjacent pins, splitting the row into independent segments. The game is solved with Grundy numbers: the value of a move is the xor of the Grundy values of the segments it leaves.",
        invariants: [
            "A move removes either one pin or two neighboring pins.",
            "G(n) is the mex of the xor values of all resulting segment pairs.",
            "G(n) equal to zero identifies a losing P-position.",
        ],
        correctness:
            "Removing pins creates two independent subrows whose combined value is the xor of their Grundy numbers. Taking the mex over all moves implements the Sprague-Grundy recursion, so the computed G values correctly classify each row. A winning move is one whose leftover segments xor to zero.",
        complexityRationale:
            "Computing G up to n examines O(n) moves per value with constant-time lookups, for O(n^2) time and O(n) memo storage.",
        uses: [
            "A classic octal game with a periodic Grundy sequence",
            "Teaching mex and xor over split game components",
            "Verifying impartial game solvers against known values",
        ],
        references: [
            "Dudeney, Amusements in Mathematics (1917)",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "For a row of 8 pins the computed G(8) is nonzero, so the first player wins. The winning move knocks down pins 3 and 4; the two resulting segments have Grundy values that xor to zero, leaving the opponent a P-position.",
    },
    id: "kayles",
    name: "Kayles",
    category: "game",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { pins: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from a row of n standing pins with Grundy G(n)",
        "test each single-pin knockdown for split xor equal to 0",
        "test each adjacent-pair knockdown for split xor equal to 0; if a zero-xor knockdown exists: highlight it as winning move",
        "remove the pins and show segments forming a P-position",
        "winner is first player except G(n) = 0 where second wins",
    ],
};

export default module;
