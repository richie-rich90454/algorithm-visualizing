/**
 * exact-multiple-sequence-alignment.ts - Exact three-way sequence alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Aligns three sequences at once by filling a three-dimensional table. Each
 * alignment column advances a nonempty subset of the sequences and leaves the
 * others as gaps, so there are 2^3 - 1 = 7 possible moves per cell. A column is
 * scored by summing every pairwise term: +1 for equal letters, -1 for a
 * mismatch, and -1 whenever one side of the pair is a gap. The cell value is
 * the best sum-of-pairs score for the three prefixes.
 *
 * The k-th layer of the table is the 2D slice dp[i][j] holding the best score
 * for prefixes seq1[0..i), seq2[0..j), seq3[0..k). Layers are filled in order,
 * so a move that consumes a letter of seq3 reads the finished previous layer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^k * n1 * n2 * n3) with k = 3 sequences here
 *   Space: O(n1 * n2 * n3) for the score table and the choice table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - Its predecessor cell in the current layer is BLUE (active).
 *   - The final traceback cell is GREEN (sorted).
 *   - Each frame shows one k-slice as a grid of cells.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Generalizes Needleman-Wunsch from a 2D table to a k-dimensional one.
 *   - Every alignment column advances at least one sequence, so no column is
 *     all gaps and the table never revisits a state.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NEG = Number.NEGATIVE_INFINITY;

interface MsaInput {
    sequences?: string[];
}

/** Render one k-slice of the score table as grid cells. */
function makeCells(
    layer: number[][],
    k: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i < layer.length; i += 1) {
        const row = layer[i];
        if (!row) continue;
        for (let j = 0; j < row.length; j += 1) {
            const value = row[j];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${i}-${j}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? String(value) : "-inf",
                value: Number.isFinite(value) ? value : -1,
                state: states.get(`${i},${j}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, layer: k },
            });
        }
    }
    return cells;
}

/** Sum-of-pairs score of one alignment column; null means a gap. */
function columnScore(chars: Array<string | null>): number {
    let score = 0;
    for (let a = 0; a < chars.length; a += 1) {
        for (let b = a + 1; b < chars.length; b += 1) {
            const x = chars[a] ?? null;
            const y = chars[b] ?? null;
            if (x === null && y === null) continue;
            if (x === null || y === null) {
                score -= 1;
            } else if (x === y) {
                score += 1;
            } else {
                score -= 1;
            }
        }
    }
    return score;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MsaInput | null) ?? {};
    const raw =
        Array.isArray(task.sequences) && task.sequences.length > 0
            ? task.sequences
            : ["ACGT", "AGT", "ACG"];
    const seqs: string[] = [0, 1, 2].map((index) =>
        String(raw[index] ?? "")
            .toUpperCase()
            .slice(0, 20),
    );
    const n = seqs.map((s) => s.length);
    const n0 = n[0] ?? 0;
    const n1 = n[1] ?? 0;
    const n2 = n[2] ?? 0;

    let step = 0;
    const layers: number[][][] = Array.from({ length: n2 + 1 }, () =>
        Array.from({ length: n0 + 1 }, () => new Array<number>(n1 + 1).fill(NEG)),
    );
    const choices: number[][][] = Array.from({ length: n2 + 1 }, () =>
        Array.from({ length: n0 + 1 }, () => new Array<number>(n1 + 1).fill(0)),
    );
    const first = layers[0];
    if (first?.[0]) first[0][0] = 0;

    yield {
        stepNumber: step,
        entities: makeCells(layers[0] ?? [], 0),
        edges: [],
        description: `Align [${seqs.join(" | ")}]: dp[0][0][0] = 0, every other prefix starts unreachable.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n0, n1, n2 },
    };
    step += 1;

    for (let k = 0; k <= n2; k += 1) {
        const layer = layers[k];
        if (!layer) continue;
        yield {
            stepNumber: step,
            entities: makeCells(layer, k),
            edges: [],
            description: `Layer k = ${k}: fill the slice for prefixes of "${seqs[2]}" seen so far.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { layer: k },
        };
        step += 1;

        for (let i = 0; i <= n0; i += 1) {
            const row = layer[i];
            if (!row) continue;
            for (let j = 0; j <= n1; j += 1) {
                yield {
                    stepNumber: step,
                    entities: makeCells(layer, k, new Map([[`${i},${j}`, "comparing"]])),
                    edges: [],
                    description: `Cell (${i}, ${j}, ${k}) reads prefixes of ${seqs.map((s, d) => `"${s.slice(0, [i, j, k][d] ?? 0)}"`).join(", ")}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { i, j, k },
                };
                step += 1;

                yield {
                    stepNumber: step,
                    entities: makeCells(layer, k, new Map([[`${i},${j}`, "comparing"]])),
                    edges: [],
                    description: `Enumerate the 7 nonempty subsets of sequences that may advance in this column.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { i, j, k, subsets: 7 },
                };
                step += 1;

                if (i === 0 && j === 0 && k === 0) {
                    yield {
                        stepNumber: step,
                        entities: makeCells(layer, k, new Map([["0,0", "sorted"]])),
                        edges: [],
                        description:
                            "At the origin no nonempty subset can advance, so the base case stands.",
                        codeLineNumber: 4,
                        layout: "grid",
                        meta: { i, j, k, mask: 0 },
                    };
                    step += 1;
                    yield {
                        stepNumber: step,
                        entities: makeCells(layer, k, new Map([["0,0", "sorted"]])),
                        edges: [],
                        description:
                            "dp[0][0][0] = 0 is the base case; all other prefixes remain unreachable.",
                        codeLineNumber: 5,
                        layout: "grid",
                        meta: { i, j, k, best: 0, mask: 0 },
                    };
                    step += 1;
                    continue;
                }

                let best = NEG;
                let bestMask = 0;
                for (let mask = 1; mask < 8; mask += 1) {
                    const chars: Array<string | null> = [null, null, null];
                    const prev = [i, j, k];
                    let valid = true;
                    for (let d = 0; d < 3; d += 1) {
                        if ((mask & (1 << d)) !== 0) {
                            const index = prev[d] ?? 0;
                            if (index < 1) {
                                valid = false;
                                break;
                            }
                            chars[d] = seqs[d]?.[index - 1] ?? "";
                            prev[d] = index - 1;
                        }
                    }
                    if (!valid) continue;
                    const predecessor = layers[prev[2] ?? 0]?.[prev[0] ?? 0]?.[prev[1] ?? 0] ?? NEG;
                    if (!Number.isFinite(predecessor)) continue;
                    const score = columnScore(chars);
                    const candidate = predecessor + score;
                    const states = new Map<string, EntityState>([[`${i},${j}`, "comparing"]]);
                    if ((prev[2] ?? 0) === k) {
                        states.set(`${prev[0]},${prev[1]}`, "active");
                    }
                    yield {
                        stepNumber: step,
                        entities: makeCells(layer, k, states),
                        edges: [],
                        description: `Subset ${mask}: column ${chars.map((c) => c ?? "-").join("")} scores ${score >= 0 ? "+" : ""}${score}, candidate ${candidate}.`,
                        codeLineNumber: 4,
                        layout: "grid",
                        meta: { i, j, k, mask, score, candidate },
                    };
                    step += 1;
                    if (candidate > best) {
                        best = candidate;
                        bestMask = mask;
                    }
                }
                row[j] = best;
                const choiceRow = choices[k]?.[i];
                if (choiceRow) choiceRow[j] = bestMask;
                yield {
                    stepNumber: step,
                    entities: makeCells(layer, k, new Map([[`${i},${j}`, "sorted"]])),
                    edges: [],
                    description: `dp[${i}][${j}][${k}] = ${Number.isFinite(best) ? best : "-inf"} from subset ${bestMask}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { i, j, k, best, mask: bestMask },
                };
                step += 1;
            }
        }
    }

    const answer = layers[n2]?.[n0]?.[n1] ?? NEG;
    const aligned: string[] = ["", "", ""];
    let i = n0;
    let j = n1;
    let k = n2;
    while (i > 0 || j > 0 || k > 0) {
        const mask = choices[k]?.[i]?.[j] ?? 0;
        const chars: Array<string | null> = [null, null, null];
        const prev = [i, j, k];
        for (let d = 0; d < 3; d += 1) {
            if ((mask & (1 << d)) !== 0) {
                const index = prev[d] ?? 0;
                chars[d] = seqs[d]?.[index - 1] ?? "";
                prev[d] = index - 1;
            }
        }
        for (let d = 0; d < 3; d += 1) {
            aligned[d] = `${chars[d] ?? "-"}${aligned[d] ?? ""}`;
        }
        i = prev[0] ?? 0;
        j = prev[1] ?? 0;
        k = prev[2] ?? 0;
        const layer = layers[k] ?? [];
        yield {
            stepNumber: step,
            entities: makeCells(layer, k, new Map([[`${i},${j}`, "path"]])),
            edges: [],
            description: `Traceback: take subset ${mask}, giving ${aligned.map((a) => `"${a}"`).join(", ")}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { i, j, k, mask },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(layers[0] ?? [], 0, new Map([["0,0", "path"]])),
        edges: [],
        description: `Traceback reached the origin after rebuilding ${aligned[0]?.length ?? 0} columns.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { i, j, k },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(layers[0] ?? [], 0, new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Best sum-of-pairs score ${Number.isFinite(answer) ? answer : 0}: ${aligned.map((a) => `"${a}"`).join(" vs ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { score: Number.isFinite(answer) ? answer : 0, alignment: aligned },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An alignment of several sequences is a table of columns, where each column may contain a letter from some sequences and a gap for the rest. The exact algorithm fills a multidimensional table indexed by how much of each sequence has been consumed. Every column advances a nonempty subset, so the cell (i, j, k) is the best sum-of-pairs score over all ways to align the three prefixes.",
        invariants: [
            "dp[i][j][k] is the best sum-of-pairs score for the prefixes of lengths i, j, and k.",
            "dp[0][0][0] is zero and every unreachable prefix stays at negative infinity.",
            "Each transition advances at least one index by exactly one, so the table is acyclic.",
        ],
        correctness:
            "Take any optimal alignment of the three prefixes. Its final column advances some nonempty subset S, and removing that column leaves an alignment of the corresponding shorter prefixes. By induction that remainder is no better than the stored predecessor, so the candidate for S is at least the optimum. Conversely every candidate is a real alignment, so the maximum over S equals the optimum. Storing the winning subset per cell makes traceback exact.",
        complexityRationale:
            "There are (n1+1)(n2+1)(n3+1) cells and each tries 2^3 - 1 subsets, so time is O(2^3 * n1 * n2 * n3) for three sequences, and O(2^k * product of lengths) in general. The score and choice tables each hold one entry per cell, giving O(n1 * n2 * n3) space; the frame stream adds a constant-size slice per step.",
        uses: [
            "Multiple sequence alignment in bioinformatics",
            "Comparing several versions of a document or code fragment",
            "Scoring conserved columns across related sequences",
        ],
        references: [
            "Needleman, S. B. and Wunsch, C. D., 'A general method applicable to the search for similarities in the amino acid sequences of two proteins', Journal of Molecular Biology 48, 1970",
            "Carrillo, H. and Lipski, W., 'The multiple sequence alignment problem in biology', SIAM Journal on Applied Mathematics 48(5), 1988",
            "Gusfield, D., Algorithms on Strings, Trees, and Sequences, Cambridge University Press, Chapter 14",
        ],
        workedExample:
            'For "AC", "AC", and "A": column 1 aligns A with A and A, scoring three equal pairs for +3. Column 2 aligns C with C and a gap, scoring +1 for the match and -1 for each gap pair, for -1. The total is +2, which is optimal.',
    },
    id: "exact-multiple-sequence-alignment",
    name: "Exact Multiple Sequence Alignment",
    category: "dynamic-programming",
    complexity: { time: "O(2^k · n₁n₂n₃)", space: "O(n₁n₂n₃)" },
    defaultInput: { sequences: ["ACGT", "AGT", "ACG"] },
    visualType: "grid",
    run,
    pseudocode: [
        "set dp[0][0][0] <- 0 and leave every other prefix at -infinity",
        "for each layer k over the third sequence: fill the 2D slice",
        "for each cell (i, j) in the slice: align the three prefixes",
        "for each nonempty subset S of sequences to advance in this column",
        "score the column by summing pairwise match, mismatch, and gap terms and add the predecessor",
        "dp[i][j][k] <- best candidate over S, remembering the winning subset",
        "trace back from dp[n1][n2][n3], taking the stored subset at each cell",
        "return the collected columns as the aligned sequences",
    ],
};

export default module;
