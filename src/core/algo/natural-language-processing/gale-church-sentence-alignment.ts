/**
 * gale-church-sentence-alignment.ts - Gale-Church Sentence Alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given the sentences of a source text and its translation, find the cheapest
 * correspondence between them. Gale and Church observed that a translated
 * sentence has roughly the same amount of content, so lengths in the two
 * languages are related by a ratio c with Gaussian noise. The alignment is a
 * shortest path through a grid where a move from (i, j) consumes a few
 * sentences on each side:
 *
 *   (1,1), (1,2), (2,1), (2,2)   matched segments
 *   (1,0), (0,1)                 a sentence with no counterpart
 *
 * The cost of consuming source lengths a and target lengths b is the negative
 * log-likelihood of b under a normal centered at c·a with variance s^2·(a+b):
 *
 *   cost(a, b) = 1/2 ln(2 pi V) + (b - c·a)^2 / (2 V),  V = s^2 (a + b + 1)
 *
 * A dynamic program fills dp[i][j], the cheapest cost to align the first i
 * source and the first j target sentences, and keeps a backpointer per cell.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · m) for n source and m target sentences
 *   Space: O(n · m) for the cost table and the backpointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per (i, j) entry of the cost table.
 *   - The cell being filled is YELLOW (comparing); filled cells are GREEN.
 *   - Backtracked cells are BLUE (path) and stay highlighted at the end.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    source?: string[];
    target?: string[];
}

interface Segment {
    ds: number;
    dt: number;
    cost: number;
}

const DEFAULT_SOURCE = [
    "The cat sat on the mat.",
    "It was a sunny day.",
    "The dog barked loudly.",
    "Everyone went home.",
];
const DEFAULT_TARGET = [
    "Le chat était sur le tapis.",
    "C'était une journée ensoleillée.",
    "Le chien a aboyé fort.",
    "Tout le monde est rentré.",
];

const SIGMA2 = 6.8;
const NULL_PENALTY = 6;

function cleanSentences(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
        .slice(0, 8);
}

function normalize(input: unknown): { source: string[]; target: string[] } {
    const task = (input as Task | null) ?? {};
    const source = cleanSentences(task.source);
    const target = cleanSentences(task.target);
    return {
        source: source.length > 0 ? source : [...DEFAULT_SOURCE],
        target: target.length > 0 ? target : [...DEFAULT_TARGET],
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { source, target } = normalize(input);
    const sourceLengths = source.map((sentence) => sentence.length);
    const targetLengths = target.map((sentence) => sentence.length);
    const n = source.length;
    const m = target.length;
    const totalSource = sourceLengths.reduce((sum, length) => sum + length, 0);
    const totalTarget = targetLengths.reduce((sum, length) => sum + length, 0);
    const ratio = totalSource > 0 ? totalTarget / totalSource : 1;

    const pairCost = (a: number, b: number): number => {
        const variance = SIGMA2 * (a + b + 1);
        const diff = b - ratio * a;
        return 0.5 * Math.log(2 * Math.PI * variance) + (diff * diff) / (2 * variance);
    };
    const nullCost = (a: number, b: number): number => NULL_PENALTY + pairCost(a, b);

    const dp: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(m + 1).fill(Infinity),
    );
    const back: Array<Array<[number, number] | null>> = Array.from({ length: n + 1 }, () =>
        new Array<[number, number] | null>(m + 1).fill(null),
    );
    dp[0]![0] = 0;

    let currentRow = -1;
    let currentCol = -1;
    let path = new Set<string>();
    let allFilled = false;
    let step = 0;

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const frontier = allFilled ? Infinity : currentRow * (m + 1) + currentCol;
        for (let r = 0; r <= n; r += 1) {
            for (let c = 0; c <= m; c += 1) {
                const value = dp[r]?.[c] ?? Infinity;
                const index = r * (m + 1) + c;
                let state: EntityState = "idle";
                if (path.has(`${r},${c}`)) state = "path";
                else if (r === currentRow && c === currentCol) state = "comparing";
                else if (index < frontier && Number.isFinite(value)) state = "sorted";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: Number.isFinite(value) ? value.toFixed(2) : "∞",
                    value: Number.isFinite(value) ? round6(value) : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        return entities;
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: n + 1,
            cols: m + 1,
            sourceLengths: [...sourceLengths],
            targetLengths: [...targetLengths],
            ratio: round6(ratio),
            dp: dp.map((row) =>
                row.map((value) => (Number.isFinite(value) ? round6(value) : null)),
            ),
            ...extra,
        },
    });

    yield frame(`Read ${n} source and ${m} target sentence(s).`, 0);
    yield frame(
        `Total source length ${totalSource}, total target length ${totalTarget}; ratio c = ${round6(ratio)}.`,
        1,
    );

    currentRow = 0;
    currentCol = 0;
    yield frame("Initialize dp[0][0] = 0 and every other entry to infinity.", 2);

    for (let i = 0; i <= n; i += 1) {
        for (let j = 0; j <= m; j += 1) {
            currentRow = i;
            currentCol = j;
            if (i === 0 && j === 0) {
                yield frame("Cell (0, 0) is the empty prefix: cost 0, matched moves only.", 3, {
                    row: i,
                    col: j,
                });
                yield frame("No matched segment fits at (0, 0).", 4, { row: i, col: j });
                yield frame("No skip fits at (0, 0).", 5, { row: i, col: j });
                yield frame("Store dp[0][0] = 0 with no backpointer.", 6, { row: i, col: j });
                continue;
            }

            yield frame(`Fill cell (${i}, ${j}).`, 3, { row: i, col: j });
            let best = Infinity;
            let move: [number, number] | null = null;

            const matches: Array<[number, number]> = [
                [1, 1],
                [1, 2],
                [2, 1],
                [2, 2],
            ];
            for (const [di, dj] of matches) {
                if (i < di || j < dj) continue;
                const previous = dp[i - di]?.[j - dj] ?? Infinity;
                if (!Number.isFinite(previous)) continue;
                const a = sourceLengths.slice(i - di, i).reduce((sum, length) => sum + length, 0);
                const b = targetLengths.slice(j - dj, j).reduce((sum, length) => sum + length, 0);
                const candidate = previous + pairCost(a, b);
                if (candidate < best) {
                    best = candidate;
                    move = [di, dj];
                }
            }
            yield frame(
                Number.isFinite(best)
                    ? `Best matched move so far costs ${round6(best)} (consume ${move?.[0]} source, ${move?.[1]} target).`
                    : "No matched segment fits here.",
                4,
                { row: i, col: j, best: Number.isFinite(best) ? round6(best) : null },
            );

            const skips: Array<[number, number]> = [
                [1, 0],
                [0, 1],
            ];
            for (const [di, dj] of skips) {
                if (i < di || j < dj) continue;
                const previous = dp[i - di]?.[j - dj] ?? Infinity;
                if (!Number.isFinite(previous)) continue;
                const a = di === 1 ? (sourceLengths[i - 1] ?? 0) : 0;
                const b = dj === 1 ? (targetLengths[j - 1] ?? 0) : 0;
                const candidate = previous + nullCost(a, b);
                if (candidate < best) {
                    best = candidate;
                    move = [di, dj];
                }
            }
            yield frame(
                Number.isFinite(best)
                    ? `Best move including skips costs ${round6(best)} (consume ${move?.[0]} source, ${move?.[1]} target).`
                    : "No skip fits here either.",
                5,
                { row: i, col: j, best: Number.isFinite(best) ? round6(best) : null },
            );

            dp[i]![j] = best;
            back[i]![j] = move;
            yield frame(
                move
                    ? `Store dp[${i}][${j}] = ${round6(best)} from a (${move[0]}, ${move[1]}) move.`
                    : `Store dp[${i}][${j}] = infinity.`,
                6,
                { row: i, col: j, best: Number.isFinite(best) ? round6(best) : null },
            );
        }
    }

    allFilled = true;
    path = new Set<string>();
    const segments: Segment[] = [];
    let i = n;
    let j = m;
    path.add(`${i},${j}`);
    while (i > 0 || j > 0) {
        const move = back[i]?.[j] ?? null;
        if (!move) break;
        const [di, dj] = move;
        const a = sourceLengths.slice(i - di, i).reduce((sum, length) => sum + length, 0);
        const b = targetLengths.slice(j - dj, j).reduce((sum, length) => sum + length, 0);
        const cost = (di === 0 || dj === 0 ? NULL_PENALTY : 0) + pairCost(a, b);
        segments.unshift({ ds: di, dt: dj, cost });
        i -= di;
        j -= dj;
        path.add(`${i},${j}`);
        currentRow = i;
        currentCol = j;
        yield frame(
            `Backtrack to (${i}, ${j}) through a (${di}, ${dj}) move of cost ${round6(cost)}.`,
            7,
            { row: i, col: j, cost: round6(cost) },
        );
    }

    currentRow = -1;
    currentCol = -1;
    const totalCost = dp[n]?.[m] ?? Infinity;
    yield frame(
        `Done: ${segments.length} aligned segment(s) with total cost ${round6(totalCost)}.`,
        8,
        {
            alignment: segments.map((segment) => ({
                ds: segment.ds,
                dt: segment.dt,
                cost: round6(segment.cost),
            })),
            totalCost: Number.isFinite(totalCost) ? round6(totalCost) : null,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Translation preserves meaning, so a sentence and its translation take about the same number of characters, up to a language-specific ratio and some noise. Aligning two texts then becomes a shortest-path problem: walk the grid of sentence prefixes, pay the likelihood cost of each matched group, and pay a penalty whenever a sentence is left unmatched. The cheapest path is the most plausible alignment.",
        invariants: [
            "dp[i][j] is the minimum cost over all alignments of the first i source and j target sentences.",
            "Every dp cell is reached from a predecessor with smaller or equal indices, so the table fills in one pass.",
            "The backtracked segments consume exactly n source and m target sentences.",
            "The sum of the segment costs equals dp[n][m].",
        ],
        correctness:
            "Any alignment ending at (i, j) ends with one of the allowed moves, and removing that last move leaves an alignment ending at its predecessor. The recurrence takes the minimum over exactly these possibilities, so by induction on i + j each dp entry is the true optimum. Following backpointers from (n, m) reconstructs an alignment whose cost is dp[n][m], and since the optimum is attained, it is the best alignment.",
        complexityRationale:
            "There are (n + 1)(m + 1) cells and each examines a constant number of moves, so the time is O(n · m). The cost table and the backpointers each hold one entry per cell.",
        uses: [
            "Creating parallel corpora for machine translation",
            "Projecting annotations between bilingual documents",
            "Detecting omissions and insertions in translations",
            "Aligning subtitles and their transcripts",
        ],
        references: [
            "W. A. Gale and K. W. Church, A program for aligning sentences in bilingual corpora, Computational Linguistics, 1993",
            "P. F. Brown, J. C. Lai, and R. L. Mercer, Aligning sentences in parallel corpora, ACL, 1991",
            "S. Vogel, H. Ney, and C. Tillmann, HMM-based word alignment in statistical translation, COLING, 1996",
        ],
        workedExample:
            "For two source sentences of 20 and 40 characters and two target sentences of 22 and 38, the 1-1, 1-1 alignment has small residuals and wins over pairing them as 2-1 plus a skip, because the skip pays the null penalty for a long sentence.",
    },
    id: "gale-church-sentence-alignment",
    name: "Gale-Church Sentence Alignment",
    category: "natural-language-processing",
    complexity: { time: "O(n · m)", space: "O(n · m)" },
    defaultInput: { source: [...DEFAULT_SOURCE], target: [...DEFAULT_TARGET] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the source and target sentences",
        "compute the length ratio from the two totals",
        "initialize dp[0][0] = 0 and the other entries to infinity",
        "for every cell (i, j) in row-major order",
        "  relax the matched moves (1-1, 1-2, 2-1, 2-2)",
        "  relax the skipped moves (1-0, 0-1)",
        "  keep the cheapest predecessor and store its backpointer",
        "trace the backpointers from (n, m) back to (0, 0)",
        "done: report the alignment and its total cost",
    ],
};

export default module;
