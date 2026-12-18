/**
 * waterman-smith-beyer-gap.ts - Sequence alignment with arbitrary gap costs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Waterman-Smith-Beyer algorithm aligns two sequences when the cost of a
 * gap is an arbitrary function g(k) of its length rather than the affine form
 * open + k * extend. For every cell it tries the diagonal substitution and,
 * separately, every place where a gap run in either sequence could have
 * started:
 *
 *   D[i][j] = min(
 *                D[i-1][j-1] + sub(a[i], b[j]),
 *                min over k < i of D[k][j] + g(i - k),
 *                min over k < j of D[i][k] + g(j - k)
 *              )
 *
 * Trying every k makes the algorithm cubic, which is the price of allowing a
 * general gap penalty such as a concave or piecewise function.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m * (n + m))
 *   Space: O(n * m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The predecessor under consideration is BLUE (active).
 *   - The final traceback path is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Affine gap costs are the special case g(k) = open + k * extend, which
 *     Gotoh solves in quadratic time.
 *   - A general gap function breaks the three-matrix optimization, so every
 *     possible run start must be examined.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GapInput {
    a?: string;
    b?: string;
    gapCosts?: number[];
}

interface Predecessor {
    kind: "diag" | "up" | "left";
    k: number;
}

function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const r = table[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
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
    const task = (input as GapInput | null) ?? {};
    const a = String(task.a ?? "AGCT")
        .toUpperCase()
        .slice(0, 20);
    const b = String(task.b ?? "GCTA")
        .toUpperCase()
        .slice(0, 20);
    const gapTable = (
        Array.isArray(task.gapCosts) && task.gapCosts.length > 0 ? task.gapCosts : [0, 2, 3, 5, 6]
    )
        .slice(0, 40)
        .map((v) => Math.max(0, Number(v) || 0));
    const maxKnown = gapTable.length - 1;
    const gap = (length: number): number => {
        if (length <= 0) return 0;
        if (length <= maxKnown) return gapTable[length] ?? 0;
        return (gapTable[maxKnown] ?? 0) + (length - maxKnown);
    };
    const sub = (x: string, y: string): number => (x === y ? 0 : 1);

    const n = a.length;
    const m = b.length;
    const D: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    const pred: Predecessor[][] = Array.from({ length: n + 1 }, () =>
        new Array<Predecessor>(m + 1).fill({ kind: "diag", k: 0 }),
    );
    for (let i = 1; i <= n; i += 1) {
        const row = D[i];
        if (row) row[0] = gap(i);
    }
    for (let j = 1; j <= m; j += 1) {
        const row = D[0];
        if (row) row[j] = gap(j);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(D, new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Align "${a}" with "${b}": D[0][0] = 0, borders hold single-gap costs.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m, gapCosts: gapTable },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(D, new Map([[`${i},0`, "comparing"]])),
            edges: [],
            description: `Row ${i}: extend the prefix "${a.slice(0, i)}" across every column.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i },
        };
        step += 1;
        for (let j = 1; j <= m; j += 1) {
            const diagonal = (D[i - 1]?.[j - 1] ?? 0) + sub(a[i - 1] ?? "", b[j - 1] ?? "");
            let best = diagonal;
            let bestPred: Predecessor = { kind: "diag", k: 0 };
            const row = D[i];
            if (row) row[j] = best;
            const predRow = pred[i];
            if (predRow) predRow[j] = bestPred;

            yield {
                stepNumber: step,
                entities: makeCells(
                    D,
                    new Map<string, EntityState>([
                        [`${i},${j}`, "comparing"],
                        [`${i - 1},${j - 1}`, "active"],
                    ]),
                ),
                edges: [],
                description: `Substitute "${a[i - 1]}" with "${b[j - 1]}": D[${i - 1}][${j - 1}] + ${sub(a[i - 1] ?? "", b[j - 1] ?? "")} = ${diagonal}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { i, j, diagonal },
            };
            step += 1;

            for (let k = 0; k < i; k += 1) {
                const candidate = (D[k]?.[j] ?? 0) + gap(i - k);
                const states = new Map<string, EntityState>([
                    [`${i},${j}`, "comparing"],
                    [`${k},${j}`, "active"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(D, states),
                    edges: [],
                    description: `Gap of ${i - k} in the first sequence after row ${k}: cost ${candidate}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { i, j, k, candidate },
                };
                step += 1;
                if (candidate < best) {
                    best = candidate;
                    bestPred = { kind: "up", k };
                }
            }

            for (let k = 0; k < j; k += 1) {
                const candidate = (D[i]?.[k] ?? 0) + gap(j - k);
                const states = new Map<string, EntityState>([
                    [`${i},${j}`, "comparing"],
                    [`${i},${k}`, "active"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(D, states),
                    edges: [],
                    description: `Gap of ${j - k} in the second sequence after column ${k}: cost ${candidate}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { i, j, k, candidate },
                };
                step += 1;
                if (candidate < best) {
                    best = candidate;
                    bestPred = { kind: "left", k };
                }
            }

            if (row) row[j] = best;
            if (predRow) predRow[j] = bestPred;
            yield {
                stepNumber: step,
                entities: makeCells(D, new Map([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `D[${i}][${j}] = ${best} via ${bestPred.kind}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { i, j, best, kind: bestPred.kind },
            };
            step += 1;
        }
    }

    const alignedA: string[] = [];
    const alignedB: string[] = [];
    let i = n;
    let j = m;
    while (i > 0 || j > 0) {
        if (i === 0) {
            for (let t = j - 1; t >= 0; t -= 1) {
                alignedA.unshift("-");
                alignedB.unshift(b[t] ?? "");
            }
            j = 0;
        } else if (j === 0) {
            for (let t = i - 1; t >= 0; t -= 1) {
                alignedA.unshift(a[t] ?? "");
                alignedB.unshift("-");
            }
            i = 0;
        } else {
            const choice = pred[i]?.[j] ?? { kind: "diag", k: 0 };
            if (choice.kind === "diag") {
                alignedA.unshift(a[i - 1] ?? "");
                alignedB.unshift(b[j - 1] ?? "");
                i -= 1;
                j -= 1;
            } else if (choice.kind === "up") {
                for (let t = i - 1; t >= choice.k; t -= 1) {
                    alignedA.unshift(a[t] ?? "");
                    alignedB.unshift("-");
                }
                i = choice.k;
            } else {
                for (let t = j - 1; t >= choice.k; t -= 1) {
                    alignedA.unshift("-");
                    alignedB.unshift(b[t] ?? "");
                }
                j = choice.k;
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(D, new Map([[`${i},${j}`, "path"]])),
            edges: [],
            description: `Traceback through D[${i}][${j}]: ${alignedA.join("")} over ${alignedB.join("")}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { i, j },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(D, new Map([["0,0", "path"]])),
        edges: [],
        description: "Traceback reached the origin; the alignment is complete.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { i, j },
    };
    step += 1;

    const answer = D[n]?.[m] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(D, new Map([[`${n},${m}`, "sorted"]])),
        edges: [],
        description: `Minimum cost ${answer}: ${alignedA.join("")} vs ${alignedB.join("")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { cost: answer, a: alignedA.join(""), b: alignedB.join("") },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When a gap may cost anything depending on its length, the alignment table can no longer be updated from just three neighboring states. Instead, for each cell the algorithm asks where the current gap run could have begun, and charges the whole run at once. The best answer over every run start and the diagonal match fills the cell.",
        invariants: [
            "D[i][j] is the minimum cost to align the prefixes a[0..i) and b[0..j).",
            "D[i][0] = g(i) and D[0][j] = g(j) because one run covers the whole prefix.",
            "Every candidate either matches the last letters or ends one gap run.",
        ],
        correctness:
            "Consider an optimal alignment of the two prefixes. Its last column is either a substitution of a[i] with b[j], leaving an optimal alignment of the shorter prefixes, or the end of a gap run of some length i-k in the first sequence, leaving an optimal alignment ending at row k. The same argument handles a run in the second sequence. The recurrence minimizes over exactly these cases, so induction on i+j proves each entry optimal.",
        complexityRationale:
            "There are O(n*m) cells, and each scans up to n rows plus m columns to place a gap run, giving O(n*m*(n+m)) time. The cost and predecessor tables are each O(n*m), and the frame stream copies one table per step.",
        uses: [
            "Alignment when gap penalties are concave or empirically measured",
            "Comparing sequences under nonstandard evolutionary models",
            "A baseline showing why affine-gap optimizations are worth it",
        ],
        references: [
            "Waterman, M. S., Smith, T. F., and Beyer, W. A., 'Some biological sequence metrics', Advances in Mathematics 20(3), 1976",
            "Gusfield, D., Algorithms on Strings, Trees, and Sequences, Cambridge University Press, Chapter 11",
            "Sung, W.-K., Algorithms in Bioinformatics: A Practical Introduction, CRC Press",
        ],
        workedExample:
            'With a = "AG", b = "A" and gap costs g(1) = 2, g(2) = 3, matching the first A costs 0 and then G must be gapped for 2, total 2. Gapping the G before the A would cost 3 for the two-letter run plus 0 for the A, total 3. The minimum is 2.',
    },
    id: "waterman-smith-beyer-gap",
    name: "Waterman-Smith-Beyer Alignment",
    category: "dynamic-programming",
    complexity: { time: "O(n · m · (n + m))", space: "O(n · m)" },
    defaultInput: { a: "AGCT", b: "GCTA", gapCosts: [0, 2, 3, 5, 6] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize D[0][0] <- 0 and fill each border with one whole-prefix gap cost",
        "for each row i from 1 to n over the first sequence",
        "for each column j: D[i][j] <- D[i-1][j-1] + substitution cost",
        "for each run start k < i: D[i][j] <- min(D[i][j], D[k][j] + g(i-k))",
        "for each run start k < j: D[i][j] <- min(D[i][j], D[i][k] + g(j-k))",
        "store D[i][j] together with the predecessor that produced it",
        "trace back from D[n][m] following the stored predecessors",
        "return the aligned pair and the minimum total cost",
    ],
};

export default module;
