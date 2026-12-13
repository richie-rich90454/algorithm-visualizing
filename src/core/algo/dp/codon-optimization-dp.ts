/**
 * codon-optimization-dp.ts - Codon Optimization.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A protein is a sequence of amino acids, and most amino acids are encoded by
 * several synonymous codons. Choosing one codon per position is a chain DP:
 * the score of a choice depends on the codon itself and on the codon directly
 * before it, because repeating the same triplet is penalized.
 *
 *   dp[i][c] = weight(c) + max over c' of ( dp[i-1][c'] - penalty if c' = c )
 *
 * The best final score and the codon sequence that achieves it are recovered
 * by storing the winning predecessor of every cell and backtracking.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k^2) - n amino acids, at most k synonyms each
 *   Space: O(n * k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are amino acid positions, columns are synonymous codons.
 *   - The cell being filled is GREEN (active).
 *   - Cells of the previous row being compared are YELLOW (comparing).
 *   - The backtracked optimal path is PINK (path).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** Default protein used when the input says nothing. */
const DEFAULT_PROTEIN = ["M", "K", "L", "A", "G", "S", "K"];

/** Synonymous codons for the default protein's amino acids. */
const DEFAULT_TABLE: Record<string, string[]> = {
    M: ["ATG"],
    K: ["AAA", "AAG"],
    L: ["TTA", "TTG", "CTT", "CTG", "CTA", "CTC"],
    A: ["GCT", "GCC", "GCA", "GCG"],
    G: ["GGT", "GGC", "GGA", "GGG"],
    S: ["TCT", "TCC", "TCA", "TCG", "AGT", "AGC"],
};

/** Illustrative relative adaptiveness values, between 0 and 1. */
const DEFAULT_WEIGHTS: Record<string, number> = {
    ATG: 1,
    AAA: 0.8,
    AAG: 0.6,
    TTA: 0.3,
    TTG: 0.5,
    CTT: 0.6,
    CTG: 1,
    CTA: 0.3,
    CTC: 0.7,
    GCT: 0.7,
    GCC: 0.9,
    GCA: 0.5,
    GCG: 0.4,
    GGT: 0.8,
    GGC: 0.9,
    GGA: 0.4,
    GGG: 0.3,
    TCT: 0.6,
    TCC: 0.8,
    TCA: 0.4,
    TCG: 0.3,
    AGT: 0.5,
    AGC: 0.7,
};

/**
 * Build the DP table cells.
 *
 * @param options Codon options per position.
 * @param dp Filled scores; a missing entry is drawn as an empty slot.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities in row-major order.
 */
function makeCells(
    options: string[][],
    dp: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < options.length; row += 1) {
        const codons = options[row] ?? [];
        for (let col = 0; col < codons.length; col += 1) {
            const score = dp[row]?.[col];
            const filled = typeof score === "number" && Number.isFinite(score);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: filled ? `${codons[col]}: ${(score as number).toFixed(2)}` : String(codons[col]),
                value: filled ? (score as number) : String(codons[col]),
                state: states.get(`${row},${col}`) ?? (filled ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, codon: codons[col] ?? "" },
            });
        }
    }
    return cells;
}

/**
 * The codon optimization generator.
 *
 * @param input `{ protein, codonTable, codonWeights, repeatPenalty }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            protein?: string[];
            codonTable?: Record<string, string[]>;
            codonWeights?: Record<string, number>;
            repeatPenalty?: number;
        } | null) ?? {};

    const protein =
        Array.isArray(task.protein) && task.protein.length > 0
            ? task.protein.map((aa) => String(aa))
            : DEFAULT_PROTEIN;
    const table = task.codonTable ?? DEFAULT_TABLE;
    const weights = task.codonWeights ?? DEFAULT_WEIGHTS;
    const penalty =
        typeof task.repeatPenalty === "number" && Number.isFinite(task.repeatPenalty)
            ? Math.max(0, task.repeatPenalty)
            : 0.5;

    const options = protein.map((aa) => {
        const list = table[aa];
        return list && list.length > 0 ? list.map((codon) => String(codon)) : [aa];
    });
    const n = protein.length;
    const width = Math.max(1, ...options.map((list) => list.length));
    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(width).fill(Number.NaN));
    const choice: number[][] = Array.from({ length: n }, () => new Array<number>(width).fill(-1));
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(options, dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { protein: protein.join(""), repeatPenalty: penalty, ...meta },
    });

    const weight = (codon: string): number => weights[codon] ?? 0;

    yield frame(
        0,
        new Map(),
        `Protein ${protein.join("")}: each row lists the synonymous codons for one amino acid.`,
    );

    for (let c = 0; c < (options[0]?.length ?? 0); c += 1) {
        const codon = options[0]?.[c] ?? "";
        dp[0]![c] = weight(codon);
        yield frame(
            1,
            new Map([[`0,${c}`, "active"]]),
            `First amino acid ${protein[0]}: dp[0][${codon}] = weight ${weight(codon).toFixed(2)}.`,
            { position: 0, codon },
        );
    }

    for (let i = 1; i < n; i += 1) {
        const current = options[i] ?? [];
        const previous = options[i - 1] ?? [];
        yield frame(
            2,
            new Map(),
            `Extend to position ${i} (${protein[i]}): every codon compares itself with row ${i - 1}.`,
            { position: i },
        );
        for (let c = 0; c < current.length; c += 1) {
            const codon = current[c] ?? "";
            const compare = new Map<string, EntityState>([[`${i},${c}`, "active"]]);
            for (let pc = 0; pc < previous.length; pc += 1) compare.set(`${i - 1},${pc}`, "comparing");
            yield frame(
                3,
                compare,
                `Codon ${codon}: compare against every codon in the row above.`,
                { position: i, codon },
            );

            let best = Number.NEGATIVE_INFINITY;
            let bestPrev = 0;
            for (let pc = 0; pc < previous.length; pc += 1) {
                const prevScore = dp[i - 1]?.[pc] ?? Number.NEGATIVE_INFINITY;
                const repeated = previous[pc] === codon ? penalty : 0;
                if (prevScore - repeated > best) {
                    best = prevScore - repeated;
                    bestPrev = pc;
                }
            }
            dp[i]![c] = best + weight(codon);
            choice[i]![c] = bestPrev;
            yield frame(
                4,
                new Map([
                    [`${i},${c}`, "active"],
                    [`${i - 1},${bestPrev}`, "highlight"],
                ]),
                `dp[${i}][${codon}] = ${weight(codon).toFixed(2)} + ${best.toFixed(2)} = ${(dp[i]![c] ?? 0).toFixed(2)} via ${previous[bestPrev] ?? "none"}.`,
                { position: i, codon, score: dp[i]?.[c] ?? 0 },
            );
        }
    }

    let bestLast = 0;
    for (let c = 1; c < (options[n - 1]?.length ?? 0); c += 1) {
        if ((dp[n - 1]?.[c] ?? Number.NEGATIVE_INFINITY) > (dp[n - 1]?.[bestLast] ?? Number.NEGATIVE_INFINITY)) {
            bestLast = c;
        }
    }
    const chosen = new Array<string>(n);
    chosen[n - 1] = options[n - 1]?.[bestLast] ?? "";
    for (let i = n - 1; i >= 1; i -= 1) {
        const prev = choice[i]?.[bestLast] ?? 0;
        chosen[i - 1] = options[i - 1]?.[prev] ?? "";
        yield frame(
            5,
            new Map([
                [`${i},${bestLast}`, "path"],
                [`${i - 1},${prev}`, "path"],
            ]),
            `Backtrack: ${chosen[i]} at position ${i} came from ${chosen[i - 1]} at position ${i - 1}.`,
            { position: i },
        );
        bestLast = prev;
    }

    const finalScore = Math.max(...(dp[n - 1] ?? []).filter((v) => Number.isFinite(v)));
    yield frame(
        6,
        new Map(chosen.map((_, i) => [`${i},${options[i]?.indexOf(chosen[i] ?? "") ?? 0}`, "path"] as [string, EntityState])),
        `Done: ${chosen.join(" ")} scores ${finalScore.toFixed(2)} after repeat penalties.`,
        { score: finalScore, codons: chosen },
    );
}

/** The codon optimization module, registered with the engine. */
const module: AlgorithmModule = {
    id: "codon-optimization-dp",
    name: "Codon Optimization",
    category: "dynamic-programming",
    complexity: { time: "O(n * k^2)", space: "O(n * k)" },
    defaultInput: { protein: DEFAULT_PROTEIN },
    visualType: "grid",
    run,
    pseudocode: [
        "read the protein, the codon options per amino acid, and the codon weights",
        "for each codon c of the first amino acid: dp[0][c] <- weight(c)",
        "for i <- 1 to n-1: extend the table one amino acid at a time",
        "for each codon c of amino acid i: compare c against every codon c' in row i-1",
        "dp[i][c] <- weight(c) + max over c' of (dp[i-1][c'] - penalty if c' = c)",
        "backtrack from the best codon in the last row, recording each choice",
        "done: the chosen codon sequence maximizes total weight minus repeat penalties",
    ],
    education: {
        intuition:
            "Because a codon only interacts with its immediate neighbor through the repeat penalty, the best prefix ending in a given codon is all the information the next position needs. That is optimal substructure, so each cell keeps one number and one back-pointer instead of every possible sequence.",
        invariants: [
            "After row i is filled, dp[i][c] is the best score of any codon sequence for the first i+1 amino acids that ends in codon c.",
            "Every filled cell stores the predecessor that achieved its score.",
            "Unfilled cells never influence a transition.",
        ],
        correctness:
            "For the first amino acid the only contribution is the codon weight. For later positions, any sequence ending in c is a sequence ending in some c' followed by c, so its score is the c' score minus the repeat penalty when the codons match, plus the weight of c. Maximizing over c' enumerates every sequence exactly once, hence by induction each cell is optimal for its ending codon. Taking the best cell of the last row gives the optimal sequence, and following the stored predecessors recovers it.",
        complexityRationale:
            "Each of the n rows has at most k cells, and each cell scans at most k predecessors, so time is O(n * k^2). The table and the predecessor table each hold n * k entries, so space is O(n * k).",
        uses: [
            "Designing synthetic genes with balanced codon usage",
            "Avoiding repeated triplets that can cause replication slippage",
            "Teaching chain dynamic programming with back-pointer reconstruction",
        ],
        references: [
            "Sharp and Li, The codon adaptation index, Nucleic Acids Research, 1987",
            "Gustafsson, Govindarajan, and Minshull, Codon bias and heterologous protein expression, Trends in Biotechnology, 2004",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "For the protein MK with weights AAA = 0.8, AAG = 0.6, and ATG = 1, and a repeat penalty of 0.5: the first row is ATG = 1. The second row tries AAA from ATG (1 + 0.8 = 1.8) and AAG from ATG (1 + 0.6 = 1.6), so the best sequence is ATG AAA with score 1.8.",
    },
};

export default module;
