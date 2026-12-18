/**
 * two-dimensional-pattern-matching.ts – Two-Dimensional Pattern Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Searches a rectangular character grid for a smaller rectangular pattern.
 * The algorithm first filters text rows: every column where the pattern's
 * first row occurs becomes a candidate top-left corner. Each candidate is then
 * verified cell by cell against the remaining pattern rows. Filtering with one
 * row is cheap and throws away almost every alignment, so verification only
 * runs where the first row already matched.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R·C·n) for the row filter plus O(m·n) per candidate
 *   Space: O(R·C) for the displayed grid and O(1) auxiliary state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cells currently under comparison are YELLOW (comparing).
 *   - A failed cell flashes RED (error).
 *   - A verified occurrence turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: every reported corner is verified cell by cell.
 *   - Row filtering is sound: a real occurrence always matches the first row.
 *   - Works on rectangular grids of any character alphabet.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GridTask {
    text: string[];
    pattern: string[];
}

function normalize(rows: string[]): string[] {
    const width = Math.max(1, ...rows.map((row) => row.length));
    return rows.map((row) => row.padEnd(width, " "));
}

function makeCells(rows: string[], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        [...row].forEach((ch, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: ch,
                value: ch,
                state: states.get(`${r}-${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<GridTask> | null) ?? {};
    const text = normalize(
        Array.isArray(task.text) && task.text.length > 0
            ? task.text.map((row) => String(row))
            : ["AABAB", "ABABA", "BAABA", "ABABB"],
    );
    const pattern = normalize(
        Array.isArray(task.pattern) && task.pattern.length > 0
            ? task.pattern.map((row) => String(row))
            : ["AB", "BA"],
    );
    const rows = text.length;
    const cols = text[0]?.length ?? 0;
    const m = pattern.length;
    const n = pattern[0]?.length ?? 0;

    let step = 0;
    let comparisons = 0;
    let candidates = 0;
    const occurrences: Array<[number, number]> = [];
    const reported = new Set<string>();

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            comparisons,
            candidates,
            occurrences: occurrences.map(([r, c]) => `${r},${c}`),
            rows,
            cols,
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Text is ${rows}×${cols}; pattern is ${m}×${n}. Filter by the first pattern row, then verify.`,
        0,
    );

    if (rows === 0 || cols === 0 || m === 0 || n === 0 || m > rows || n > cols) {
        yield frame(
            new Map(),
            "Pattern does not fit inside the text, so there is nothing to verify.",
            6,
        );
        return;
    }

    const candidatesList: Array<[number, number]> = [];
    for (let i = 0; i + m <= rows; i += 1) {
        yield frame(
            new Map(),
            `Row ${i}: scanning columns for the pattern's first row "${pattern[0]}".`,
            1,
        );
        for (let j = 0; j <= cols - n; j += 1) {
            const scan = new Map<string, EntityState>();
            let ok = true;
            for (let k = 0; k < n; k += 1) {
                comparisons += 1;
                const key = `${i}-${j + k}`;
                const cell = text[i]?.[j + k] ?? " ";
                const want = pattern[0]?.[k] ?? " ";
                scan.set(key, cell === want ? "comparing" : "error");
                if (cell !== want) {
                    ok = false;
                    yield frame(
                        scan,
                        `Row ${i}, column ${j}: "${cell}" differs from "${want}", so this alignment is rejected.`,
                        1,
                        { row: i, col: j },
                    );
                    break;
                }
            }
            if (ok) {
                candidates += 1;
                candidatesList.push([i, j]);
                yield frame(
                    scan,
                    `Row ${i}, column ${j}: first row matches, candidate corner recorded.`,
                    2,
                    { row: i, col: j },
                );
            }
        }
    }

    for (const [i, j] of candidatesList) {
        const region = new Map<string, EntityState>();
        for (let r = 0; r < m; r += 1) {
            for (let c = 0; c < n; c += 1) region.set(`${i + r}-${j + c}`, "highlight");
        }
        yield frame(region, `Verifying candidate at (${i}, ${j}) against all pattern rows.`, 3, {
            corner: `${i},${j}`,
        });

        let verified = true;
        for (let pr = 1; pr < m && verified; pr += 1) {
            for (let pc = 0; pc < n; pc += 1) {
                comparisons += 1;
                const key = `${i + pr}-${j + pc}`;
                const cell = text[i + pr]?.[j + pc] ?? " ";
                const want = pattern[pr]?.[pc] ?? " ";
                if (cell !== want) {
                    yield frame(
                        new Map([[key, "error"]]),
                        `Candidate (${i}, ${j}) rejected: text "${cell}" differs from pattern "${want}".`,
                        4,
                        { corner: `${i},${j}` },
                    );
                    verified = false;
                    break;
                }
                yield frame(
                    new Map([[key, "comparing"]]),
                    `Candidate (${i}, ${j}): "${cell}" matches pattern "${want}".`,
                    3,
                    { corner: `${i},${j}` },
                );
            }
        }

        if (verified) {
            occurrences.push([i, j]);
            const done = new Map<string, EntityState>();
            for (let r = 0; r < m; r += 1) {
                for (let c = 0; c < n; c += 1) {
                    const key = `${i + r}-${j + c}`;
                    reported.add(key);
                    done.set(key, "sorted");
                }
            }
            yield frame(done, `Occurrence confirmed with top-left corner (${i}, ${j}).`, 5, {
                corner: `${i},${j}`,
            });
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (const key of reported) finalStates.set(key, "sorted");
    yield frame(
        finalStates,
        `Done: ${occurrences.length} occurrence(s) of the pattern after ${comparisons} comparisons.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "two-dimensional-pattern-matching",
    name: "Two-Dimensional Pattern Matching",
    category: "searching",
    complexity: { time: "O(R·C·n + k·m·n)", space: "O(R·C)" },
    defaultInput: {
        text: ["AABAB", "ABABA", "BAABA", "ABABB"],
        pattern: ["AB", "BA"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up rectangular text T (R × C) and pattern P (m × n)",
        "for each text row i, scan columns j for an occurrence of P[0]",
        "record (i, j) as a candidate top-left corner when P[0] matches",
        "for each candidate, compare P[k][l] with T[i+k][j+l]",
        "discard the candidate at the first mismatch",
        "report (i, j) when every pattern cell matches",
        "done: return all reported occurrences",
    ],
    education: {
        intuition:
            "A two-dimensional pattern can only occur where its first row occurs, so match that row first to obtain a short list of candidate corners. Each candidate is then checked against the remaining rows. The same filter-and-verify idea underlies Baker–Bird matching, where row matches are accumulated column by column.",
        invariants: [
            "Every recorded candidate has its first pattern row matching the text at that corner.",
            "A candidate is reported only after every one of its m·n cells matched.",
            "Row filtering never discards a real occurrence, because a real occurrence matches the first row too.",
        ],
        correctness:
            "The filter is sound by the first-row invariant, so the candidate list is a superset of the true occurrences. Verification compares each candidate cell by cell and rejects it on the first difference, so a candidate survives exactly when all m·n cells equal the pattern. Hence the reported set equals the set of true occurrences.",
        complexityRationale:
            "The row filter performs at most R·C·n character comparisons. Verification costs at most m·n comparisons per candidate, and there are at most R·C candidates, giving the stated bound. Only the displayed grid is stored; the search state is a few counters.",
        uses: [
            "Finding icons or glyphs inside bitmap and document images",
            "Locating a submatrix in sparse or dense matrices",
            "Screening screenshots and scanned pages for a template",
        ],
        references: [
            "Baker, A Theory of Pattern Matching in Two Dimensions, 1978",
            "Bird, Two-Dimensional Pattern Matching, Information Processing Letters, 1977",
            "Crochemore and Rytter, Text Algorithms, Chapter 7",
        ],
        workedExample:
            "In the text rows AABAB / ABABA / BAABA / ABABB with pattern AB / BA, the first row AB occurs at (0,1), (1,0), (1,2) and more. Candidate (0,1) verifies because text row 1 columns 1–2 read BA, and (1,0) verifies because row 2 columns 0–1 read BA. Candidate (1,2) fails since row 2 columns 2–3 read AB instead of BA.",
    },
};

export default module;
