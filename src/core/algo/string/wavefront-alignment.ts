/**
 * wavefront-alignment.ts – Wavefront Alignment (WFA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * WFA computes the unit-cost edit distance between two strings by exploring
 * diagonals of the DP table in increasing score order. On diagonal k = i - j it
 * stores only the furthest row offset(k, s) reachable with score s. A new
 * wavefront is built from the previous one by taking the best neighbor –
 * insertion, deletion, or substitution – and then sliding along matches. Since
 * offsets are monotone in s, each cell is touched a number of times bounded by
 * the edit distance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * s) worst case, where s is the edit distance
 *   Space: O(s^2) for the wavefronts (plus the grid shown here)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The alignment grid is drawn as cells (grid layout).
 *   - The cell being extended is YELLOW (active).
 *   - Cells matched on the current diagonal are GREEN (sorted).
 *   - Cells reached by an earlier wavefront are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With unit costs the score of the final wavefront is exactly the edit
 *     distance.
 *   - The algorithm is exact; it prunes only cells that cannot improve.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * The Wavefront Alignment generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = task.text ?? "GATTACA";
    const pattern = task.pattern ?? "GCATGCU";
    const n = text.length;
    const m = pattern.length;

    const offsets = new Map<string, number>();
    const get = (k: number, s: number): number => offsets.get(`${k},${s}`) ?? -1;
    const put = (k: number, s: number, value: number): void => {
        offsets.set(`${k},${s}`, value);
    };

    const reach: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(-1));
    reach[0]![0] = 0;

    let step = 0;
    let comparisons = 0;
    let distance = -1;

    const frame = (
        line: number,
        description: string,
        currentRow: number,
        currentCol: number,
        pathStartRow: number,
        pathStartCol: number,
        score: number,
        diagonal: number,
        offset: number,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r <= n; r += 1) {
            for (let c = 0; c <= m; c += 1) {
                const best = reach[r]![c] as number;
                let state: EntityState = best >= 0 ? "visited" : "idle";
                if (r === currentRow && c === currentCol) state = "active";
                if (
                    r >= pathStartRow &&
                    c >= pathStartCol &&
                    r - pathStartRow === c - pathStartCol &&
                    r <= currentRow &&
                    c <= currentCol
                ) {
                    state = "sorted";
                }
                if (r === currentRow && c === currentCol) state = "active";
                entities.push(cell(r, c, best >= 0 ? `${best}` : "", best, state));
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                score,
                diagonal,
                offset,
                comparisons,
                distance,
                text,
                pattern,
            },
        };
    };

    yield frame(0, "Initialize offset(0, 0) = 0; the other diagonals are unreachable.", 0, 0, 0, 0, 0, 0, 0);
    step += 1;

    const limit = n + m;
    for (let s = 0; s <= limit && distance < 0; s += 1) {
        yield frame(1, `Score ${s}: build the wavefront for diagonals -${s} to ${s}.`, -1, -1, -1, -1, s, 0, -1);
        step += 1;

        for (let k = -s; k <= s; k += 1) {
            let i: number;
            if (s === 0) {
                i = 0;
            } else {
                const same = get(k, s - 1);
                const deletion = get(k - 1, s - 1);
                const insertion = get(k + 1, s - 1);
                i = -1;
                if (same >= 0) i = Math.max(i, same + 1);
                if (deletion >= 0) i = Math.max(i, deletion + 1);
                if (insertion >= 0) i = Math.max(i, insertion);
            }

            if (i < 0 || i > n) {
                put(k, s, -1);
                continue;
            }
            let j = i - k;
            if (j < 0 || j > m) {
                put(k, s, -1);
                continue;
            }

            const startI = i;
            const startJ = j;
            yield frame(2, `Diagonal ${k}: start from row ${startI}, column ${startJ}.`, startI, startJ, startI, startJ, s, k, startI);
            step += 1;

            while (i < n && j < m && text[i] === pattern[j]) {
                i += 1;
                j += 1;
                comparisons += 1;
            }

            put(k, s, i);
            if ((reach[i]![j] as number) < 0) reach[i]![j] = s;

            if (i >= n && j >= m) distance = s;
            yield frame(
                3,
                `Diagonal ${k} reaches row ${i}, column ${j} with score ${s}${i >= n && j >= m ? " – both strings consumed." : "."}`,
                i,
                j,
                startI,
                startJ,
                s,
                k,
                i,
            );
            step += 1;
        }
    }

    yield frame(4, `Edit distance = ${distance} after ${comparisons} matching character comparisons.`, n, m, n, m, distance, n - m, n);
}

/** The Wavefront Alignment module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Think of the edit-distance table organized by diagonals instead of rows. WFA asks, for each score s, how far down each diagonal it can get. A higher score can only push an offset further, so the previous wavefront is a complete summary of the past: extend it by one edit, slide through matching characters, and keep the furthest cell. The first score that reaches the bottom-right corner is the answer.",
        invariants: [
            "offset(k, s) is the furthest row reachable on diagonal k using exactly s edits followed by matches.",
            "For a fixed diagonal, offsets are nondecreasing in s.",
            "No alignment of score below s reaches further than the wavefront at s."
        ],
        correctness: "Every alignment of score s ends on some diagonal k and comes from a score s - 1 alignment on k - 1, k, or k + 1. Taking the maximum offset among those neighbors and extending by the appropriate edit covers every possibility, and sliding through matches captures all free progress. By induction on s the wavefront is exact, so the first s that reaches (n, m) is the minimum edit distance.",
        complexityRationale: "There are 2s + 1 diagonals at score s, and each is processed in constant time plus the matches it slides through. Matches advance the offset monotonically, which bounds the total sliding by O(n) per score level and gives O(n * s) worst-case time. Storing the wavefronts costs O(s^2) space.",
        uses: [
            "Read alignment in genomics (GATK and minimap2-style pipelines)",
            "Diffing large documents and source files",
            "Approximate string search with unit-cost edits",
            "Spell checking and fuzzy matching"
        ],
        references: [
            "Marco-Sola, Moure, Moreto, and Espinosa, 'Fast gap-affine pairwise alignment using the wavefront algorithm', Bioinformatics, 2021",
            "Ukkonen, 'Algorithms for Approximate String Matching', Information and Control, 1985",
            "Myers, 'An O(ND) Difference Algorithm and Its Variations', Algorithmica, 1986"
        ],
        workedExample: "Aligning \"GATTACA\" with \"GCATGCU\": score 0 matches the leading G. Score 1 explores insertion and substitution diagonals. By score 4 the wavefront reaches the corner, and the DP table confirms an edit distance of 4."
    },
    id: "wavefront-alignment",
    name: "Wavefront Alignment (WFA)",
    category: "string",
    complexity: { time: "O(ns)", space: "O(s^2)" },
    defaultInput: { text: "GATTACA", pattern: "GCATGCU" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize offset(0, 0) = 0 and every other offset to -1",
        "for each score s, visit diagonals k = -s, -s + 2, ..., s",
        "extend the best neighbor by one edit, then slide while characters match",
        "store the furthest offset for (k, s)",
        "stop when the offset reaches (n, m); s is the edit distance",
    ],
};

export default module;
