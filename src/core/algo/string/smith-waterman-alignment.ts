/**
 * smith-waterman-alignment.ts – Smith-Waterman.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(nm)", space: "O(nm)"
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(r: number, c: number, label: string, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell",
        label,
        value: 0,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    } as unknown as VisualEntity;
}
function grid(dp: number[][], done: number, hi: Array<[number, number]> = []): VisualEntity[] {
    const out: VisualEntity[] = [];
    const hs = new Map(hi.map(([r, c]) => [`${r},${c}`, true]));
    for (let r = 0; r < dp.length; r += 1)
        for (let c = 0; c < (dp[r] as number[]).length; c += 1)
            out.push(
                cell(
                    r,
                    c,
                    String((dp[r] as number[])[c]),
                    hs.has(`${r},${c}`) ? "comparing" : r + c <= done ? "sorted" : "idle",
                ),
            );
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { a?: string; b?: string } | null) ?? {};
    const a = t.a ?? "GATT",
        b = t.b ?? "GCAT";
    let step = 0;
    const F = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { comparisons: 0, matches: [], ...meta },
    });
    const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
        new Array(b.length + 1).fill(0),
    );
    let bi = 0,
        bj = 0,
        best = 0;
    for (let i = 1; i <= a.length; i += 1)
        for (let j = 1; j <= b.length; j += 1) {
            (dp[i] as number[])[j] = Math.max(
                0,
                ((dp[i - 1] as number[])[j] as number) - 2,
                ((dp[i] as number[])[j - 1] as number) - 2,
                ((dp[i - 1] as number[])[j - 1] as number) + (a[i - 1] === b[j - 1] ? 2 : -1),
            );
            if (((dp[i] as number[])[j] as number) > best) {
                best = (dp[i] as number[])[j] as number;
                bi = i;
                bj = j;
            }
        }
    yield F(grid(dp, -1), `Local align "${a}" vs "${b}" (match+2/mis-1/gap-2, floor 0).`, 0);
    step += 1;
    yield F(grid(dp, 1), `First row/col are zeros for local align of "${a}" vs "${b}".`, 1);
    step += 1;
    for (let r = 1; r <= Math.min(3, a.length); r += 1) {
        yield F(grid(dp, r + 1), `Row ${r}: [${(dp[r] as number[]).join(", ")}].`, 2);
        step += 1;
    }
    let x = "",
        y = "",
        i = bi,
        j = bj;
    const path: Array<[number, number]> = [[i, j]];
    while (i > 0 && j > 0 && ((dp[i] as number[])[j] as number) > 0) {
        const d = (dp[i] as number[])[j] as number,
            dg = (dp[i - 1] as number[])[j - 1] as number;
        if (d === dg + (a[i - 1] === b[j - 1] ? 2 : -1)) {
            x = (a[i - 1] as string) + x;
            y = (b[j - 1] as string) + y;
            i -= 1;
            j -= 1;
        } else if (d === ((dp[i - 1] as number[])[j] as number) - 2) {
            x = (a[i - 1] as string) + x;
            y = "-" + y;
            i -= 1;
        } else {
            x = "-" + x;
            y = (b[j - 1] as string) + y;
            j -= 1;
        }
        path.push([i, j]);
    }
    yield F(grid(dp, 999, path), `Traceback from max (${bi},${bj})=${best}: ${x}/${y}.`, 3, {
        x,
        y,
        score: best,
    });
    step += 1;
    yield F(grid(dp, 999, path), `Optimal local alignment, score ${best}.`, 4, {
        x,
        y,
        score: best,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Smith-Waterman finds the best matching subsequence anywhere inside two strings. It uses the Needleman-Wunsch recurrence but floors every cell at zero, so a poor preceding region is discarded; the maximum cell anywhere starts the traceback, which stops when it reaches zero.",
        invariants: [
            "dp[i][j] is the best local alignment score ending at position (i,j) and is never negative.",
            "The maximum over the whole table is the best local alignment score.",
        ],
        correctness:
            "Flooring at zero lets a new alignment start at any cell, so the DP considers all substring pairs. Taking the maximum as the traceback start and stopping at zero extracts the highest-scoring local alignment, which is optimal by the same induction as global alignment restricted to substrings.",
        complexityRationale:
            "The (n+1)(m+1) table is filled in O(1) per cell, giving O(nm) time and O(nm) space for the full table needed during traceback.",
        uses: [
            "Finding conserved domains in proteins",
            "Local similarity search underlying BLAST seeding concepts",
            "Identifying shared motifs between sequences",
        ],
        references: [
            "Smith and Waterman, Identification of Common Molecular Subsequences, 1981",
            "Durbin et al., Biological Sequence Analysis",
        ],
        workedExample:
            'For a="GATT", b="GCAT" with match +2, mismatch -1, gap -2, the best local alignment is "AT" / "AT" with score 4; the traceback starts at the table\'s maximum and stops at the first zero.',
    },
    id: "smith-waterman-alignment",
    name: "Smith-Waterman",
    category: "string",
    complexity: { time: "O(nm)", space: "O(nm)" },
    defaultInput: { a: "GATT", b: "GCAT" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize first row and column to zero scores",
        "score cell as max of zero and three moves",
        "fill table tracking maximum cell overall",
        "trace back from maximum until zero reached",
        "emit aligned substrings with gaps; compute optimal local score from traceback; report best local alignment and score",
    ],
};

export default module;
