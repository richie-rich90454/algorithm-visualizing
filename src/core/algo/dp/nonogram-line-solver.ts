/**
 * nonogram-line-solver.ts - Nonogram line solving by dynamic programming.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A nonogram row gives run clues such as [2, 1]: the row must contain a run
 * of two filled cells, later a run of one filled cell, and consecutive runs
 * must be separated by at least one empty cell. Counting the legal rows is a
 * DP over a prefix length i and the number of runs j already finished:
 *
 *   dp[i][j] = number of ways to fill cells 0..i-1 with j runs finished,
 *              where cell i-1 is empty (or i = 0).
 *
 * From a state we either leave cell i empty or start run j at i, occupy
 * clues[j] cells, and consume one mandatory empty cell after it. The answer
 * dp[n][k] counts every legal row, and parent pointers rebuild one of them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k)
 *   Space: O(n * k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the nonogram line itself, drawn as cells labeled # or .
 *   - Row 1 holds the clues, one cell per run length.
 *   - Rows 2..n+2 are the DP table dp[i][j].
 *   - The cell being expanded is YELLOW (comparing), its source is BLUE
 *     (active), and the state it writes is PINK (highlight).
 *   - Backtracked states and the final line are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every legal line is counted exactly once: a run is always followed by
 *     the gap cell the transition consumes.
 *   - Empty clue lists allow exactly one line, the all-empty row.
 *   - The count is bounded by 2^n, so small rows stay exact.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    clues?: number[];
    length?: number;
}

interface Parent {
    pi: number;
    pj: number;
    run: boolean;
}

interface Marks {
    line?: Map<number, EntityState>;
    clue?: Map<number, EntityState>;
    dp?: Map<string, EntityState>;
}

/**
 * Build the composite grid: the line, the clues, and the DP table.
 *
 * @param dp The DP table indexed by prefix length and finished runs.
 * @param line The current line, one character per cell.
 * @param clues The run clues.
 * @param n The line length.
 * @param k The number of clues.
 * @param marks Optional state overrides keyed by entity position.
 * @returns Cell entities carrying row/col metadata for GridLayout.
 */
function makeEntities(
    dp: number[][],
    line: string[],
    clues: number[],
    n: number,
    k: number,
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];

    for (let c = 0; c < n; c += 1) {
        const ch = line[c] ?? ".";
        entities.push({
            id: `line-${c}`,
            type: "cell",
            label: ch,
            value: ch,
            state: marks.line?.get(c) ?? (ch === "#" ? "sorted" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: c, kind: "line" },
        });
    }

    for (let j = 0; j < k; j += 1) {
        const clue = clues[j] ?? 0;
        entities.push({
            id: `clue-${j}`,
            type: "cell",
            label: String(clue),
            value: clue,
            state: marks.clue?.get(j) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: j, kind: "clue" },
        });
    }

    for (let i = 0; i <= n; i += 1) {
        const row = dp[i];
        if (!row) {
            continue;
        }
        for (let j = 0; j <= k; j += 1) {
            const value = row[j] ?? 0;
            entities.push({
                id: `dp-${i}-${j}`,
                type: "cell",
                label: String(value),
                value,
                state: marks.dp?.get(`${i},${j}`) ?? (value > 0 ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i + 2, col: j, kind: "dp" },
            });
        }
    }

    return entities;
}

/**
 * The nonogram line generator.
 *
 * @param input `{ clues, length }` - run lengths and the row width.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const clues = (Array.isArray(task.clues) ? task.clues : [2, 1])
        .slice(0, 10)
        .map((c) => Math.max(0, Math.floor(Number(c)) || 0))
        .filter((c) => c > 0);
    const n = Number.isFinite(task.length)
        ? Math.max(0, Math.min(16, Math.floor(task.length as number)))
        : 5;
    const k = clues.length;
    const rows = n + 3;
    const cols = Math.max(n, k, 1);

    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(k + 1).fill(0));
    const parent: Array<Array<Parent | null>> = Array.from({ length: n + 1 }, () =>
        new Array<Parent | null>(k + 1).fill(null),
    );
    dp[0]![0] = 1;

    const line: string[] = new Array<string>(n).fill(".");
    let step = 0;

    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(dp, line, clues, n, k, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, clues: clues.join(","), ...meta },
    });

    yield frame(
        0,
        `Line of ${n} cells with clues [${clues.join(", ")}]. dp[0][0] = 1 seeds the count.`,
        {
            dp: new Map<string, EntityState>([["0,0", "highlight"]]),
            clue: k > 0 ? new Map<number, EntityState>([[0, "active"]]) : new Map(),
        },
        { ways: 1, position: 0, clueIndex: 0 },
    );

    for (let i = 0; i <= n; i += 1) {
        yield frame(
            4,
            `Position ${i}: expand every reachable run count j.`,
            {
                dp: new Map<string, EntityState>([[`${i},0`, "comparing"]]),
            },
            { position: i },
        );

        for (let j = 0; j <= k; j += 1) {
            const ways = dp[i]?.[j] ?? 0;
            if (ways === 0) {
                continue;
            }

            yield frame(
                1,
                `dp[${i}][${j}] = ${ways}: cell ${i - 1} is empty and ${j} run(s) are done.`,
                {
                    dp: new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    clue: j < k ? new Map<number, EntityState>([[j, "active"]]) : new Map(),
                },
                { position: i, clueIndex: j, ways },
            );

            if (i < n) {
                const before = dp[i + 1]?.[j] ?? 0;
                dp[i + 1]![j] = before + ways;
                if (parent[i + 1]?.[j] == null) {
                    parent[i + 1]![j] = { pi: i, pj: j, run: false };
                }
                yield frame(
                    2,
                    `Leave cell ${i} empty: dp[${i + 1}][${j}] = ${before} + ${ways} = ${before + ways}.`,
                    {
                        dp: new Map<string, EntityState>([
                            [`${i},${j}`, "active"],
                            [`${i + 1},${j}`, "highlight"],
                        ]),
                    },
                    { position: i, clueIndex: j, target: `${i + 1},${j}` },
                );
            }

            if (j < k) {
                const c = clues[j] ?? 0;
                const end = i + c;
                if (end <= n) {
                    const ni = end < n ? end + 1 : n;
                    const before = dp[ni]?.[j + 1] ?? 0;
                    dp[ni]![j + 1] = before + ways;
                    if (parent[ni]?.[j + 1] == null) {
                        parent[ni]![j + 1] = { pi: i, pj: j, run: true };
                    }
                    yield frame(
                        3,
                        `Place run ${j} (${c} cells) at ${i}: dp[${ni}][${j + 1}] = ${before} + ${ways} = ${before + ways}.`,
                        {
                            dp: new Map<string, EntityState>([
                                [`${i},${j}`, "active"],
                                [`${ni},${j + 1}`, "highlight"],
                            ]),
                            clue: new Map<number, EntityState>([[j, "comparing"]]),
                        },
                        { position: i, clueIndex: j, target: `${ni},${j + 1}` },
                    );
                }
            }
        }
    }

    const answer = dp[n]?.[k] ?? 0;

    const steps: Array<{ ci: number; cj: number; p: Parent }> = [];
    let i = n;
    let j = k;
    while (i > 0 || j > 0) {
        const p = parent[i]?.[j] ?? null;
        if (!p) {
            break;
        }
        steps.push({ ci: i, cj: j, p });
        i = p.pi;
        j = p.pj;
    }

    const lineMarks = new Map<number, EntityState>();
    const dpMarks = new Map<string, EntityState>();
    for (let s = steps.length - 1; s >= 0; s -= 1) {
        const entry = steps[s];
        if (!entry) {
            continue;
        }
        const { ci, cj, p } = entry;
        if (p.run) {
            const c = clues[p.pj] ?? 0;
            for (let t = p.pi; t < p.pi + c; t += 1) {
                line[t] = "#";
                lineMarks.set(t, "sorted");
            }
        } else if (p.pi < n) {
            line[p.pi] = ".";
            lineMarks.set(p.pi, "highlight");
        }
        dpMarks.set(`${p.pi},${p.pj}`, "sorted");
        dpMarks.set(`${ci},${cj}`, "highlight");
        yield frame(
            5,
            `Backtrack through dp[${ci}][${cj}] to dp[${p.pi}][${p.pj}]; the line so far is ${line.join("")}.`,
            { line: new Map(lineMarks), dp: new Map(dpMarks) },
            { position: p.pi, clueIndex: p.pj, ways: answer, line: line.join("") },
        );
    }

    yield frame(
        5,
        answer > 0
            ? `dp[${n}][${k}] = ${answer}; one legal line is ${line.join("")}.`
            : `dp[${n}][${k}] = 0; no line of length ${n} fits clues [${clues.join(", ")}].`,
        {
            line: new Map(
                line.map((ch, c) => [c, ch === "#" ? "sorted" : "idle"] as [number, EntityState]),
            ),
            dp: new Map<string, EntityState>([[`${n},${k}`, answer > 0 ? "sorted" : "error"]]),
        },
        { ways: answer, line: line.join("") },
    );
}

const module: AlgorithmModule = {
    id: "nonogram-line-solver",
    name: "Nonogram Line Solver (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n·k)", space: "O(n·k)" },
    defaultInput: { clues: [2, 1], length: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][0] <- 1: no cells placed and no runs finished",
        "dp[i][j] counts prefixes of length i with j runs done and cell i-1 empty",
        "leave cell i empty: dp[i+1][j] <- dp[i+1][j] + dp[i][j]",
        "place run j of length c at i: dp[i+c+1][j+1] <- dp[i+c+1][j+1] + dp[i][j] when it fits",
        "process positions i from 0 to n and run counts j from 0 to k in order",
        "answer <- dp[n][k]; rebuild one line by following the recorded transitions backward",
    ],
    education: {
        intuition:
            "A nonogram row is a sequence of fixed-length filled runs separated by gaps. Instead of guessing cells, the DP walks the row left to right and remembers how many runs are finished. At each position it either writes an empty cell or starts the next run, writes its cells, and consumes the mandatory gap. Every legal row corresponds to exactly one such sequence of choices, so counting paths counts rows.",
        invariants: [
            "dp[i][j] counts prefixes of length i in which j runs are complete and cell i-1 is empty (or i = 0).",
            "Every placed run is followed by one consumed empty cell unless it ends at the row boundary.",
            "A state with dp[i][j] = 0 contributes nothing and is skipped.",
            "The final answer is dp[n][k]; states with j < k are incomplete prefixes.",
        ],
        correctness:
            "Take any legal row. Read it left to right: each maximal filled block is exactly one clue, and the empty cell after it is the gap consumed by the transition. This gives a unique path from dp[0][0] to dp[n][k]. Conversely, every path places non-overlapping runs in clue order with gaps between them, so it produces a legal row. The path-to-row map is a bijection, hence the count is exact, and following parent pointers yields a legal row whenever the count is positive.",
        complexityRationale:
            "There are (n+1)(k+1) states and each has at most two outgoing transitions, so the table fills in O(n*k) time. The table and parent pointers each use O(n*k) space; the rendered board copies them once per frame.",
        uses: [
            "Nonogram and picross line propagation",
            "Counting binary strings with prescribed run lengths",
            "Test-pattern generation under run constraints",
            "Scheduling on/off intervals with minimum gap requirements",
        ],
        references: [
            "Cormen, T. H. et al., Introduction to Algorithms, 4th ed., MIT Press, Chapter 14 (Dynamic Programming)",
            "Knuth, D. E., The Art of Computer Programming, Vol. 4A: Combinatorial Algorithms, Section 7.1.3",
            "Ueda, N. and Nagao, T., 'NP-completeness results for NONOGRAM via parsimonious reductions', Technical Report, 1996",
        ],
        workedExample:
            "For clues [2, 1] and length 5 the legal rows are ##.#., ##..#, and .##.#, so dp[5][2] = 3. The DP reaches this by placing the 2-run at 0 (leaving room for the 1-run at 3 or 4) or at 1 (leaving room at 4), counting the leading and trailing empty cells as separate empty transitions.",
    },
};

export default module;
