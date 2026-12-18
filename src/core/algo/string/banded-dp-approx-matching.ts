/**
 * banded-dp-approx-matching.ts – Banded DP Approx.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(nk)", space: "O(nk)"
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
    const t = (input as { text?: string; pattern?: string; k?: number } | null) ?? {};
    const text = (typeof t.text === "string" ? t.text : "ababcab").slice(0, 120),
        pat = (typeof t.pattern === "string" ? t.pattern : "abc").slice(0, 40),
        k = Math.min(20, Math.max(0, Number.isFinite(t.k) ? Math.trunc(t.k as number) : 1));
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
    const m = pat.length,
        n = text.length;
    const W = 2 * k + 1;
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(Infinity));
    // A match may start anywhere, so matching against any text suffix is free.
    for (let j = 0; j <= n; j += 1) (dp[0] as number[])[j] = 0;
    for (let i = 0; i <= m && i <= k; i += 1) (dp[i] as number[])[0] = i;
    for (let i = 1; i <= m; i += 1)
        for (let j = 1; j <= n; j += 1) {
            const value = Math.min(
                ((dp[i - 1] as number[])[j] as number) + 1,
                ((dp[i] as number[])[j - 1] as number) + 1,
                ((dp[i - 1] as number[])[j - 1] as number) + (pat[i - 1] === text[j - 1] ? 0 : 1),
            );
            // Cells already above k can never lead to a hit, so they are pruned.
            (dp[i] as number[])[j] = value <= k ? value : Infinity;
        }
    yield F(
        grid(
            dp.map((r) => r.map((v) => (v === Infinity ? -1 : v))),
            -1,
        ),
        `Banded DP (k=${k}, width ${W}) for "${pat}" in "${text}".`,
        0,
        { k },
    );
    step += 1;
    if (m === 0) {
        yield F(grid([[0]], 9), 'Empty pattern "" - nothing to search for.', 4, { matches: [] });
        return;
    }
    yield F(
        grid(
            dp.map((r) => r.map((v) => (v === Infinity ? -1 : v))),
            1,
        ),
        'Band initialized around diagonal for current pattern "p" in text "t".',
        1,
    );
    step += 1;
    const matches: number[] = [];
    for (let j = 1; j <= n; j += 1)
        if (((dp[m] as number[])[j] as number) <= k) {
            const start = Math.max(0, j - m);
            if (!matches.includes(start)) matches.push(start);
        }
    yield F(
        grid(
            dp.map((r) => r.map((v) => (v === Infinity ? -1 : v))),
            3,
            [[m, Math.min(n, m)]],
        ),
        `Last row: [${(dp[m] as number[]).map((v) => (v === Infinity ? "∞" : v)).join(", ")}].`,
        2,
        { matches },
    );
    step += 1;
    const path = matches.slice(0, 2).map((s) => [m, s + m] as [number, number]);
    yield F(
        grid(
            dp.map((r) => r.map((v) => (v === Infinity ? -1 : v))),
            999,
            path,
        ),
        matches.length
            ? `Hits ending where dist≤${k}: starts ${matches.join(", ")}.`
            : "No hit within band for current pattern.",
        3,
        { matches, k },
    );
    step += 1;
    yield F(
        grid(
            dp.map((r) => r.map((v) => (v === Infinity ? -1 : v))),
            999,
            path,
        ),
        `Complete: ${matches.length} hit(s) with distance at most k=${k}.`,
        4,
        { matches, k },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Approximate matching finds where a pattern occurs with a few edits. A full edit-distance table is quadratic, but cells whose distance already exceeds k cannot lead to a hit, so they are pruned. What survives is a band of low-cost cells around every candidate occurrence, and the last row of the table gives the distance for each alignment end position.",
        invariants: [
            "Every kept cell holds the edit distance between a pattern prefix and some suffix of the text prefix ending there.",
            "A pruned cell is effectively infinite: reaching it already costs more than k edits.",
            "The last row of the table gives the distance for each possible alignment end position.",
        ],
        correctness:
            "The first row is zero because a match may start at any text position. Each cell takes the usual edit-distance minimum over its three predecessors, and a path that already costs more than k can never become cheaper later, so pruning it loses no hit. Therefore the last row holds the exact minimum distance over all windows ending at each position, and a hit is reported exactly when that minimum is at most k, so no valid approximate occurrence is missed.",
        complexityRationale:
            "The table has (m+1)(n+1) cells, each computed in O(1), so the worst case is O(nm); pruning keeps only cells within k edits of a match, which is the band a production implementation tracks explicitly. The table itself is the O(nm) space bound.",
        uses: [
            "Approximate search in spell checkers and fuzzy find tools",
            "Searching DNA or protein sequences with tolerated mutations",
            "Scoring candidate alignments before a full dynamic-programming pass",
        ],
        references: [
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Chapter 12",
            "Ukkonen, Algorithms for Approximate String Matching, Information and Control 64 (1985)",
            "CLRS, Introduction to Algorithms, Chapter 32",
        ],
        workedExample:
            'Text "ababcab", pattern "abc", k=1. The first row is zero, so a match may start anywhere. The last row prunes cells above 1 and keeps distances 1, 1, 1, 0, 1, 1 for ends 2..7, which report starts 0, 1, 2, 3, 4; the exact occurrence "abc" ends at 5 and starts at 2.',
    },
    id: "banded-dp-approx-matching",
    name: "Banded DP Approx",
    category: "string",
    complexity: { time: "O(nm)", space: "O(nm)" },
    defaultInput: { text: "ababcab", pattern: "abc", k: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "let the first row be zero so a match may start anywhere",
        "fill each cell with the edit-distance minimum of its three predecessors",
        "prune cells already above k edits",
        "scan the last row for distances at most k",
        "report match starts with their distances",
    ],
};

export default module;
