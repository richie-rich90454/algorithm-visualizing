/**
 * frame-stewart-tower-of-hanoi.ts - Reve's Puzzle (Frame-Stewart DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * With more than three pegs the classic Hanoi recursion is no longer the best
 * strategy. Frame and Stewart observed that the optimal move count T[p][n] for
 * n disks on p pegs can be split at some k:
 *
 *   T[p][n] = min over 1 <= k < n of  2*T[p][k] + T[p-1][n-k]
 *
 * Move the top k disks onto a spare peg using all p pegs, move the remaining
 * n-k disks to the target using the other p-1 pegs, then put the k disks back
 * on top. With three pegs the answer is fixed: T[3][n] = 2^n - 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(pegs * disks^2)
 *   Space: O(pegs * disks)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The entry being computed is YELLOW (comparing).
 *   - The two subproblems it reads are BLUE (active).
 *   - A new best split is PINK (highlight) and a finished entry is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - More pegs never hurt: T[p][n] <= T[p-1][n].
 *   - T[p][0] = 0 for every p.
 *   - The Frame-Stewart split is a longstanding conjecture in general; it
 *     matches exhaustive search on small boards.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = Number.POSITIVE_INFINITY;

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? String(value) : "-",
                value: Number.isFinite(value) ? value : 0,
                state: states.get(`${row},${col}`) ?? "unvisited",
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { disks?: number; pegs?: number } | null) ?? {};
    const disks = Math.max(1, Math.min(12, Math.trunc(task.disks ?? 8)));
    const pegs = Math.max(3, Math.min(6, Math.trunc(task.pegs ?? 4)));
    let step = 0;

    const table: number[][] = Array.from({ length: pegs + 1 }, () =>
        new Array<number>(disks + 1).fill(INF),
    );
    for (let p = 3; p <= pegs; p += 1) {
        table[p]![0] = 0;
    }
    for (let n = 1; n <= disks; n += 1) {
        table[3]![n] = 2 ** n - 1;
    }

    const snapshot = (): number[][] =>
        Array.from({ length: pegs - 2 }, (_, row) => {
            const p = row + 3;
            const values: number[] = [];
            for (let n = 0; n <= disks; n += 1) {
                values.push(table[p]?.[n] ?? INF);
            }
            return values;
        });

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(snapshot(), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    const baseStates = new Map<string, EntityState>();
    for (let n = 1; n <= disks; n += 1) {
        baseStates.set(`0,${n}`, "visited");
    }
    baseStates.set("0,0", "visited");
    yield frame(0, `Base cases: T[3][n] = 2^n - 1 and T[p][0] = 0.`, baseStates, { disks, pegs });

    for (let p = 4; p <= pegs; p += 1) {
        yield frame(
            1,
            `Allow ${p} pegs: the extra peg can only reduce the move count.`,
            new Map<string, EntityState>([[`${p - 3},0`, "active"]]),
            {
                p,
            },
        );
        for (let n = 1; n <= disks; n += 1) {
            const current = new Map<string, EntityState>([[`${p - 3},${n}`, "comparing"]]);
            yield frame(2, `Solve ${n} disk(s) on ${p} pegs.`, current, { p, n });
            if (n === 1) {
                yield frame(3, "One disk needs exactly one move.", current, { p, n });
                table[p]![n] = 1;
                yield frame(
                    2,
                    `T[${p}][1] = 1.`,
                    new Map<string, EntityState>([[`${p - 3},${n}`, "sorted"]]),
                    { p, n, best: 1 },
                );
                continue;
            }
            yield frame(3, `Try every split k = 1..${n - 1}.`, current, { p, n });
            let best = INF;
            let bestK = 0;
            for (let k = 1; k < n; k += 1) {
                const aside = table[p]?.[k] ?? INF;
                const rest = table[p - 1]?.[n - k] ?? INF;
                const candidate = 2 * aside + rest;
                const split = new Map<string, EntityState>([
                    [`${p - 3},${n}`, "comparing"],
                    [`${p - 3},${k}`, "active"],
                    [`${p - 4},${n - k}`, "active"],
                ]);
                yield frame(
                    4,
                    `k = ${k}: 2*T[${p}][${k}] + T[${p - 1}][${n - k}] = 2*${aside} + ${rest} = ${candidate}.`,
                    split,
                    { p, n, k, candidate },
                );
                if (candidate < best) {
                    best = candidate;
                    bestK = k;
                    yield frame(
                        5,
                        `New best ${best} with split k = ${k}.`,
                        new Map<string, EntityState>([[`${p - 3},${n}`, "highlight"]]),
                        {
                            p,
                            n,
                            k,
                            best,
                        },
                    );
                }
            }
            table[p]![n] = best;
            yield frame(
                2,
                `T[${p}][${n}] = ${best} (best split k = ${bestK}).`,
                new Map<string, EntityState>([[`${p - 3},${n}`, "sorted"]]),
                {
                    p,
                    n,
                    best,
                    bestK,
                },
            );
        }
    }

    const answer = table[pegs]?.[disks] ?? INF;
    yield frame(
        6,
        `Answer: ${answer} moves for ${disks} disks on ${pegs} pegs.`,
        new Map<string, EntityState>([[`${pegs - 3},${disks}`, "pivot"]]),
        {
            answer,
            disks,
            pegs,
        },
    );
}

const module: AlgorithmModule = {
    id: "frame-stewart-tower-of-hanoi",
    name: "Reve's Puzzle (Frame-Stewart DP)",
    category: "dynamic-programming",
    complexity: { time: "O(pegs * disks^2)", space: "O(pegs * disks)" },
    defaultInput: { disks: 8, pegs: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "set T[p][0] <- 0 and T[3][n] <- 2^n - 1",
        "for p <- 4 to pegs",
        "for n <- 1 to disks, then T[p][n] <- best",
        "if n = 1 then T[p][1] <- 1 else try every split k <- 1 to n-1",
        "candidate <- 2*T[p][k] + T[p-1][n-k]",
        "if candidate < best then best <- candidate and bestSplit <- k",
        "answer <- T[pegs][disks]",
    ],
    education: {
        intuition:
            "Extra pegs are useful as temporary storage. Move a block of the smallest disks aside, solve the remaining tower with one fewer peg, then put the block back. The split point k trades a larger temporary block against a larger residual tower, and the DP tries every trade-off.",
        invariants: [
            "T[p][n] is the move count of the best Frame-Stewart split for n disks on p pegs.",
            "T[p][0] is 0 and T[3][n] is 2^n - 1.",
            "T[p][n] never exceeds T[p-1][n] because an extra peg cannot hurt.",
        ],
        correctness:
            "Every split k describes a legal strategy: move k disks aside, move n-k disks without the spare peg, then move the k disks onto them. The DP takes the cheapest such strategy, and each subproblem is computed before it is used. The resulting value is therefore optimal among Frame-Stewart strategies. Whether that strategy is optimal in general is a longstanding conjecture; it matches exhaustive search on the small boards verified here.",
        complexityRationale:
            "There are O(pegs * disks) table entries and each entry scans up to disks split points, giving O(pegs * disks^2) time. The table stores O(pegs * disks) entries.",
        uses: [
            "Teaching recursion, memoization, and DP on a recurrence",
            "Benchmarking recursive algorithms with many base cases",
            "Modeling transfer problems where extra buffers reduce cost",
        ],
        references: [
            "Frame, Solution to Advanced Problem 3918 (1941)",
            "Stewart, Advanced Problem 3918 (1941)",
            "Bousch, La Tour de Hanoi (2014)",
        ],
        workedExample:
            "For 4 disks on 4 pegs, k = 1 gives 2*1 + T[3][3] = 2 + 7 = 9, and k = 2 gives 2*3 + T[3][2] = 6 + 3 = 9. The minimum is 9 moves, versus 15 with only three pegs.",
    },
};

export default module;
