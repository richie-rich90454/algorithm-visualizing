/**
 * nussinov-rna-folding.ts – Nussinov RNA secondary structure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RNA folds so that complementary bases pair without crossings. Nussinov's
 * algorithm maximizes the number of such pairs:
 *
 *   dp[i][j] = max pairs in s[i..j]
 *            = max(
 *                dp[i+1][j],                 skip base i,
 *                dp[i][j-1],                 skip base j,
 *                dp[i+1][j-1] + pair(i, j),   pair the endpoints,
 *                dp[i][k] + dp[k+1][j]        split into two loops
 *              )
 *
 * where pair(i, j) is 1 when the two bases are complementary (A-U, G-C) or a
 * wobble pair (G-U). Filling intervals by increasing length keeps every
 * subproblem final before it is read.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³)
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval cell being solved is YELLOW (comparing).
 *   - The inner interval used by a pair is PINK (highlight).
 *   - The final folded interval is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Pairs are non-crossing, which is exactly the shape of a context-free
 *     derivation.
 *   - The recurrence is a template for any weighted non-crossing matching.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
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
                label: String(value),
                value,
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

/** True when two RNA bases form a canonical or wobble pair. */
function canPair(a: string, b: string): boolean {
    const complement: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };
    if (complement[a] === b) {
        return true;
    }
    return (a === "G" && b === "U") || (a === "U" && b === "G");
}

/**
 * The Nussinov generator.
 *
 * @param input `{ sequence }` – the RNA strand.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: string } | null) ?? {};
    const sequence = (typeof task.sequence === "string" ? task.sequence : "GCACGU")
        .toUpperCase()
        .slice(0, 24);
    const n = sequence.length;
    let step = 0;

    // Edge case: an empty strand folds to nothing.
    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty strand – no bases to pair.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows: 1, cols: 1, pairs: 0 },
        };
        return;
    }

    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

    // Frame 0: the empty table.
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Fold "${sequence}" by maximizing non-crossing base pairs.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: n, cols: n },
    };
    step += 1;

    // Fill intervals by increasing length.
    for (let len = 2; len <= n; len += 1) {
        for (let i = 0; i + len - 1 < n; i += 1) {
            const j = i + len - 1;

            // Skip either endpoint.
            let best = Math.max(dp[i + 1]?.[j] ?? 0, dp[i]?.[j - 1] ?? 0);

            // Pair the endpoints when they are compatible.
            if (canPair(sequence[i] as string, sequence[j] as string)) {
                best = Math.max(best, (dp[i + 1]?.[j - 1] ?? 0) + 1);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    ),
                    edges: [],
                    description: `"${sequence[i]}" pairs with "${sequence[j]}": inner ${dp[i + 1]?.[j - 1] ?? 0} + 1 = ${best}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { rows: n, cols: n, i, j, best },
                };
                step += 1;
            }

            // Split the interval into two independent loops.
            for (let k = i + 1; k < j; k += 1) {
                best = Math.max(best, (dp[i]?.[k] ?? 0) + (dp[k + 1]?.[j] ?? 0));
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    ),
                    edges: [],
                    description: `Split ${k}: dp[${i}][${k}] + dp[${k + 1}][${j}] = ${best}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { rows: n, cols: n, i, j, k, best },
                };
                step += 1;
            }

            dp[i][j] = best;

            const states = new Map<string, EntityState>([
                [`${i},${j}`, "comparing"],
                [`${i + 1},${j - 1}`, "highlight"],
            ]);
            yield {
                stepNumber: step,
                entities: makeCells(dp, states),
                edges: [],
                description: `dp[${i}][${j}] over "${sequence.slice(i, j + 1)}" = ${best} pairs.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { rows: n, cols: n, best },
            };
            step += 1;
        }
    }

    const total = dp[0]?.[n - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([["0," + (n - 1), "sorted"]])),
        edges: [],
        description: `Maximum non-crossing pairs for "${sequence}" = ${total}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: n, cols: n, pairs: total },
    };
}

/** The Nussinov RNA folding module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "RNA folds back on itself and complementary bases stick together, but two pairs may never cross. Nussinov's algorithm fills a table over every substring. For a substring it either drops an endpoint, pairs the two endpoints, or splits the substring into two independent folded loops. Taking the best option over all splits gives the maximum number of pairs.",
        invariants: [
            "dp[i][j] is the maximum number of pairs in s[i..j] using only non-crossing matches.",
            "Every counted pair joins A-U, G-C, or the wobble G-U.",
            "Intervals are solved shortest first, so a split reads only final values.",
        ],
        correctness:
            "Consider an optimal structure on i..j. If i is unpaired, its value is at most dp[i+1][j]; if j is unpaired, at most dp[i][j-1]. If i pairs with j, the inside is an optimal structure on i+1..j-1 plus that pair. Otherwise i pairs with some k inside j, and the structure decomposes into independent parts on i..k and k+1..j. The recurrence takes the maximum over exactly these cases, so by induction every dp entry equals the optimum.",
        complexityRationale:
            "There are O(n²) intervals and each considers O(n) split points, giving O(n³) time. The table itself holds O(n²) entries, and the frame generator copies it per step.",
        uses: [
            "RNA secondary structure prediction",
            "Maximum non-crossing matching",
            "Context-free parsing with pair constraints",
        ],
        references: [
            "Nussinov, R. and Jacobson, A. B., 'Fast algorithm for predicting the secondary structure of single-stranded RNA', PNAS 77(11), 1980",
            "Eddy, S. R., 'How do RNA folding algorithms work?', Nature Biotechnology 22, 2004",
            "Gusfield, D., Algorithms on Strings, Trees, and Sequences, Cambridge University Press",
        ],
        workedExample:
            'For "GCACGU", pairing G0-C1 leaves "ACGU", whose best is A2-U5 = 2 pairs total. Pairing the endpoints G0-U5 encloses "CACG", where C1-G4 adds one more, again 2. No arrangement reaches 3 because the strand is short, so dp[0][5] = 2.',
    },
    id: "nussinov-rna-folding",
    name: "Nussinov RNA Folding",
    category: "dynamic-programming",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { sequence: "GCACGU" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[i][j] <- 0 for every interval of the strand",
        "dp[i][j] holds the maximum pairs folded inside s[i..j]; dp[i][j] <- max(dp[i+1][j], dp[i][j-1])",
        "if s[i] pairs with s[j]: dp[i][j] <- max(dp[i][j], dp[i+1][j-1] + 1)",
        "for each split k: dp[i][j] <- max(dp[i][j], dp[i][k] + dp[k+1][j])",
        "expand intervals by increasing length so subintervals are final; answer <- dp[0][n-1] as the maximum number of non-crossing pairs",
    ],
};

export default module;
