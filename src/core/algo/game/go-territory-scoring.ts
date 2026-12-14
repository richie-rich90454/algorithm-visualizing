/**
 * go-territory-scoring.ts - Go Area Scoring under Tromp-Taylor Rules
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Area scoring counts every stone still on the board plus the empty points a
 * player surrounds. After the stones are counted, the empty intersections are
 * split into connected regions by a flood fill. A region that touches stones
 * of exactly one color is that color's territory; a region that touches both
 * colors is neutral dame and scores for nobody. Komi is added to White to
 * compensate for moving second. This is the Tromp-Taylor formulation, the
 * compact rule set used by many computer Go programs and test suites.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(size^2) - every intersection is visited once by the scan and once
 *          by the flood fill
 *   Space: O(size^2) for the board, the marks, and the visited flags
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per intersection: a black stone, a white stone, or empty.
 *   - The empty region being flood filled is highlighted.
 *   - Settled territory is green for Black and purple for White; neutral
 *     regions stay idle and are labeled with an x.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GoInput {
    size?: number;
    board?: string[];
    komi?: number;
}

const DEFAULT_BOARD = [
    "BBBBBBB",
    "B.....B",
    "B.WWW.B",
    "B.W.W.B",
    "B.WWW.B",
    "B.....B",
    "BBBBBBB",
];

interface ParsedBoard {
    size: number;
    stones: string[][];
    komi: number;
}

/** Normalize the input into a square board of B, W, or . cells. */
function parseBoard(input: GoInput): ParsedBoard {
    const rows = Array.isArray(input.board) && input.board.length > 0 ? input.board : DEFAULT_BOARD;
    const size = rows.length;
    const stones = rows.map((row) =>
        Array.from({ length: size }, (_, col) => {
            const ch = (row[col] ?? ".").toUpperCase();
            return ch === "B" || ch === "W" ? ch : ".";
        }),
    );
    const komi =
        typeof input.komi === "number" && Number.isFinite(input.komi) ? input.komi : 5.5;
    return { size, stones, komi };
}

interface Region {
    points: number[];
    borders: Set<string>;
}

/** Flood fill one connected empty region and collect the stone colors around it. */
function floodRegion(
    stones: string[][],
    size: number,
    startRow: number,
    startCol: number,
    visited: boolean[][],
): Region {
    const points: number[] = [];
    const borders = new Set<string>();
    const stack: Array<[number, number]> = [[startRow, startCol]];
    visited[startRow]![startCol] = true;
    const dr = [-1, 1, 0, 0];
    const dc = [0, 0, -1, 1];
    while (stack.length > 0) {
        const [row, col] = stack.pop()!;
        points.push(row * size + col);
        for (let k = 0; k < 4; k += 1) {
            const nr = row + dr[k]!;
            const nc = col + dc[k]!;
            if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
            const cell = stones[nr]![nc]!;
            if (cell === ".") {
                if (!visited[nr]![nc]) {
                    visited[nr]![nc] = true;
                    stack.push([nr, nc]);
                }
            } else {
                borders.add(cell);
            }
        }
    }
    points.sort((a, b) => a - b);
    return { points, borders };
}

/** Build the board cells for one frame. */
function makeCells(
    stones: string[][],
    size: number,
    marks: Array<Array<string | null>>,
    active: Set<number>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const stone = stones[row]![col]!;
            const mark = marks[row]![col] ?? null;
            const index = row * size + col;
            let state: EntityState = "idle";
            let label = ".";
            if (stone !== ".") {
                label = stone;
                state = stone === "B" ? "active" : "comparing";
            } else if (mark === "B") {
                label = "B";
                state = "sorted";
            } else if (mark === "W") {
                label = "W";
                state = "visited";
            } else if (mark === "N") {
                label = "x";
                state = "idle";
            }
            if (active.has(index)) state = "highlight";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: stone === "." ? (mark ?? "empty") : stone,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, stone, mark: mark ?? "" },
            });
        }
    }
    return entities;
}

/** The area-scoring generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GoInput | null) ?? {};
    const { size, stones, komi } = parseBoard(task);
    const marks: Array<Array<string | null>> = Array.from({ length: size }, () =>
        Array<string | null>(size).fill(null),
    );
    let blackStones = 0;
    let whiteStones = 0;
    for (const row of stones) {
        for (const cell of row) {
            if (cell === "B") blackStones += 1;
            else if (cell === "W") whiteStones += 1;
        }
    }
    const summary = (extra: Record<string, number | string | boolean> = {}) => ({
        size,
        komi,
        blackStones,
        whiteStones,
        blackTerritory: 0,
        whiteTerritory: 0,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells(stones, size, marks, new Set()),
        edges: [],
        description: `Scoring a ${size} by ${size} position under Tromp-Taylor area rules with komi ${komi} for White.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: summary({ phase: "setup" }),
    };

    yield {
        stepNumber: step++,
        entities: makeCells(stones, size, marks, new Set()),
        edges: [],
        description: `Counted ${blackStones} black stones and ${whiteStones} white stones; every stone counts as one point of area.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: summary({ phase: "stones" }),
    };

    const visited: boolean[][] = Array.from({ length: size }, () =>
        Array<boolean>(size).fill(false),
    );
    let blackTerritory = 0;
    let whiteTerritory = 0;
    let regionIndex = 0;

    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            if (stones[row]![col] !== "." || visited[row]![col]) continue;
            regionIndex += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(stones, size, marks, new Set([row * size + col])),
                edges: [],
                description: `Empty intersection (${row}, ${col}) starts region ${regionIndex}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: summary({ phase: "region-start", region: regionIndex }),
            };

            const region = floodRegion(stones, size, row, col, visited);
            const active = new Set(region.points);
            const borderText = [...region.borders].sort().join(" and ") || "no stones";
            yield {
                stepNumber: step++,
                entities: makeCells(stones, size, marks, active),
                edges: [],
                description: `Flood fill reaches ${region.points.length} empty point(s); the border touches ${borderText}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: summary({
                    phase: "flood",
                    region: regionIndex,
                    points: region.points.length,
                    borders: [...region.borders].sort().join(""),
                }),
            };

            const owner = region.borders.size === 1 ? [...region.borders][0]! : "N";
            for (const index of region.points) {
                const r = Math.floor(index / size);
                const c = index % size;
                marks[r]![c] = owner;
            }
            if (owner === "B") blackTerritory += region.points.length;
            else if (owner === "W") whiteTerritory += region.points.length;

            yield {
                stepNumber: step++,
                entities: makeCells(stones, size, marks, active),
                edges: [],
                description:
                    owner === "N"
                        ? `Region ${regionIndex} borders both colors, so it is neutral dame and scores for nobody.`
                        : `Region ${regionIndex} borders only ${owner}, so it is ${owner === "B" ? "Black" : "White"} territory worth ${region.points.length} point(s).`,
                codeLineNumber: owner === "N" ? 5 : 4,
                layout: "grid",
                meta: summary({
                    phase: "verdict",
                    region: regionIndex,
                    owner,
                    points: region.points.length,
                }),
            };
        }
    }

    const blackScore = blackStones + blackTerritory;
    const whiteScore = whiteStones + whiteTerritory + komi;
    yield {
        stepNumber: step,
        entities: makeCells(stones, size, marks, new Set()),
        edges: [],
        description: `Final area score: Black ${blackScore} versus White ${whiteScore} (komi ${komi} included); ${blackScore > whiteScore ? "Black" : "White"} leads by ${Math.abs(blackScore - whiteScore)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: summary({
            phase: "done",
            blackTerritory,
            whiteTerritory,
            blackScore,
            whiteScore,
            winner: blackScore > whiteScore ? "Black" : "White",
        }),
    };
}

/** The Go area-scoring module. */
const module: AlgorithmModule = {
    id: "go-territory-scoring",
    name: "Go Territory Scoring",
    category: "game",
    complexity: { time: "O(size^2)", space: "O(size^2)" },
    defaultInput: { board: DEFAULT_BOARD, komi: 5.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the board size, komi, and the stones from the input",
        "count each stone as one point of area for its color",
        "for each empty intersection not yet in a region",
        "flood fill its connected empty area and collect the colors on its border",
        "if exactly one color borders the area, award it as that color's territory",
        "if both colors border it, leave it neutral",
        "done: area score is stones plus territory, komi added to White",
    ],
    education: {
        intuition:
            "In area scoring a player owns the stones left on the board and the empty space sealed off by those stones. Scan the empty points, group them into connected regions, and look at which colors surround each region. A region touched by one color is that color's territory; a region touched by both is shared dame and belongs to neither. Adding komi to White's total balances the advantage of moving first.",
        invariants: [
            "Every intersection is counted at most once, either as a stone or as part of one empty region.",
            "A region's territory is awarded only when exactly one stone color borders it.",
            "The final area score equals stones plus territory for each color, with komi added to White.",
        ],
        correctness:
            "The board partitions into stones and maximal connected empty regions, so the flood fill enumerates every empty point exactly once. Tromp-Taylor rules define an empty point as a player's territory when every stone bordering its region has that player's color, which is exactly the size-one border test. Summing stones and awarded regions therefore reproduces the rule set's area score, and adding komi gives the final result.",
        complexityRationale:
            "The scan visits each of the size squared intersections a constant number of times, and each empty point enters exactly one flood fill, so the total work is linear in the number of intersections. The board, marks, and visited flags each hold size squared entries.",
        uses: [
            "Scoring finished games in computer Go engines",
            "Validating rule implementations with the simple Tromp-Taylor rule set",
            "Teaching the difference between area scoring and territory scoring",
        ],
        references: [
            "Tromp and Taylor, The Game of Go: Rules, 1996",
            "Muller, Playing It Safe: Recognizing Secure Territories in Computer Go (1997)",
        ],
        workedExample:
            "A black border surrounds a white ring, and the ring surrounds one empty point. The empty moat between border and ring touches both colors, so it is neutral. The center point touches only white stones, so it is White territory. With 24 black stones, 8 white stones, that 1 point, and komi 5.5, the score is Black 24 to White 14.5.",
    },
};

export default module;
