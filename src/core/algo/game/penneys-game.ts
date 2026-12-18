/**
 * penneys-game.ts - Penney's Game and Conway's Leading-Number Odds
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players each pick a binary pattern of length k, and a fair coin is
 * flipped until one of the patterns appears. The game is famously
 * non-transitive: for k = 3 every pattern loses to some other pattern, so the
 * second player can always choose a winner. The exact probability comes from
 * Conway's correlation numbers: for patterns X and Y the overlap X.Y is the
 * weighted sum of the lengths i for which the suffix of X of length i equals
 * the prefix of Y, with weight 2^(i-1). Then the odds that A appears before B
 * are (B.B - B.A) / (A.A - A.B).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^2) per pattern pair and O(4^k k^2) for the full dominance table
 *   Space: O(4^k) for the table of pattern pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two patterns are drawn as character cells.
 *   - Each correlation frame aligns a suffix of X with a prefix of Y, one row
 *     per shift, and marks matching characters green.
 *   - The dominance table colors a pattern green when it beats the column.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Weighted suffix-prefix overlap of two equal-length patterns. */
function correlation(x: string, y: string): number {
    const k = x.length;
    let total = 0;
    for (let i = 1; i <= k; i += 1) {
        if (x.slice(k - i) === y.slice(0, i)) total += 2 ** (i - 1);
    }
    return total;
}

/** Exact probability that pattern a appears before pattern b. */
function winProbability(a: string, b: string): number {
    if (a === b) return 0.5;
    const aa = correlation(a, a);
    const ab = correlation(a, b);
    const ba = correlation(b, a);
    const bb = correlation(b, b);
    const numerator = bb - ba;
    const denominator = numerator + (aa - ab);
    return denominator === 0 ? 0.5 : numerator / denominator;
}

/** Every binary pattern of length k in lexicographic order, H before T. */
function allPatterns(k: number): string[] {
    const total = 2 ** k;
    return Array.from({ length: total }, (_, index) =>
        index.toString(2).padStart(k, "0").replace(/0/g, "H").replace(/1/g, "T"),
    );
}

function cleanPattern(value: unknown, fallback: string): string {
    if (typeof value !== "string") return fallback;
    const cleaned = value.toUpperCase().replace(/[^HT]/g, "");
    return cleaned.length >= 2 && cleaned.length <= 4 ? cleaned : fallback;
}

function charCell(
    id: string,
    char: string,
    row: number,
    col: number,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "character",
        label: char,
        value: char,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function textCell(
    id: string,
    label: string,
    row: number,
    col: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/** Triangular alignment of every suffix-prefix shift for one correlation. */
function correlationCells(x: string, y: string): VisualEntity[] {
    const k = x.length;
    const cells: VisualEntity[] = [];
    for (let shift = 1; shift <= k; shift += 1) {
        const matched = x.slice(k - shift) === y.slice(0, shift);
        for (let t = 0; t < shift; t += 1) {
            const left = x[k - shift + t] as string;
            const right = y[t] as string;
            cells.push(
                charCell(
                    `corr-${shift}-${t}`,
                    `${left}${right}`,
                    shift - 1,
                    t,
                    left === right ? "sorted" : "idle",
                ),
            );
        }
        cells.push(
            textCell(
                `corr-${shift}-w`,
                matched ? `+${2 ** (shift - 1)}` : "+0",
                shift - 1,
                shift,
                matched ? "sorted" : "unvisited",
            ),
        );
    }
    return cells;
}

/** The Penney's game generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { patternA?: string; patternB?: string } | null) ?? {};
    let patternA = cleanPattern(task.patternA, "HHH");
    let patternB = cleanPattern(task.patternB, "THH");
    const k = Math.max(2, Math.min(4, Math.min(patternA.length, patternB.length)));
    patternA = patternA.slice(0, k);
    patternB = patternB.slice(0, k);

    let step = 0;
    yield {
        stepNumber: step++,
        entities: [
            ...[...patternA].map((char, i) => charCell(`a-${i}`, char, 0, i, "idle")),
            ...[...patternB].map((char, i) => charCell(`b-${i}`, char, 1, i, "idle")),
        ],
        edges: [],
        description: `Player A chose ${patternA} and player B chose ${patternB}; a fair coin is flipped until one appears.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 2, cols: k, patternA, patternB, length: k },
    };

    const pairs: Array<[string, string]> = [
        [patternA, patternA],
        [patternA, patternB],
        [patternB, patternA],
        [patternB, patternB],
    ];
    const scores = new Map<string, number>();
    for (const [x, y] of pairs) {
        const value = correlation(x, y);
        scores.set(`${x}.${y}`, value);
        const shifts = Array.from({ length: k }, (_, index) =>
            x.slice(k - (index + 1)) === y.slice(0, index + 1) ? 2 ** index : 0,
        );
        yield {
            stepNumber: step++,
            entities: correlationCells(x, y),
            edges: [],
            description: `Overlap ${x}.${y}: shifts contribute ${shifts.map((value) => (value === 0 ? "0" : String(value))).join(" + ")} for a total of ${value}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: k, cols: k + 1, x, y, shifts, correlation: value },
        };
    }

    const aa = scores.get(`${patternA}.${patternA}`) ?? 0;
    const ab = scores.get(`${patternA}.${patternB}`) ?? 0;
    const ba = scores.get(`${patternB}.${patternA}`) ?? 0;
    const bb = scores.get(`${patternB}.${patternB}`) ?? 0;
    const numerator = bb - ba;
    const denominator = aa - ab;
    const odds = denominator === 0 ? 1 : numerator / denominator;

    yield {
        stepNumber: step++,
        entities: [
            textCell("aa", `A.A=${aa}`, 0, 0),
            textCell("ab", `A.B=${ab}`, 0, 1),
            textCell("ba", `B.A=${ba}`, 0, 2),
            textCell("bb", `B.B=${bb}`, 0, 3),
            textCell("num", `num=${numerator}`, 0, 4, "comparing"),
            textCell("den", `den=${denominator}`, 0, 5, "comparing"),
            textCell("odds", `odds=${numerator}/${denominator}`, 0, 6, "sorted"),
        ],
        edges: [],
        description: `The odds that ${patternA} appears first are (B.B - B.A) / (A.A - A.B) = ${numerator}/${denominator}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: 1, cols: 7, aa, ab, ba, bb, numerator, denominator, odds },
    };

    const probability = winProbability(patternA, patternB);
    yield {
        stepNumber: step++,
        entities: [
            textCell("pa", `P(A first)=${probability.toFixed(4)}`, 0, 0, "sorted"),
            textCell("pb", `P(B first)=${(1 - probability).toFixed(4)}`, 0, 1),
            textCell("sum", `sum=${(probability + (1 - probability)).toFixed(4)}`, 0, 2),
        ],
        edges: [],
        description: `Converting the odds gives P(${patternA} first) = ${odds.toFixed(4)} / (1 + ${odds.toFixed(4)}) = ${probability.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { rows: 1, cols: 3, probability, complement: 1 - probability },
    };

    const swapped = winProbability(patternB, patternA);
    yield {
        stepNumber: step++,
        entities: [
            textCell("swap", `P(B before A)=${swapped.toFixed(4)}`, 0, 0, "sorted"),
            textCell("comp", `1 - P(A before B)=${(1 - probability).toFixed(4)}`, 0, 1),
            textCell(
                "equal",
                swapped === 1 - probability || Math.abs(swapped - (1 - probability)) < 1e-12
                    ? "equal=yes"
                    : "equal=no",
                0,
                2,
            ),
        ],
        edges: [],
        description: `Swapping the two patterns gives the complementary probability; the two players' chances add to one.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: 1, cols: 3, swapped, complement: 1 - probability },
    };

    const patterns = allPatterns(k);
    const matrix = patterns.map((row) => patterns.map((col) => winProbability(row, col)));
    const cells: VisualEntity[] = [];
    for (let i = 0; i < patterns.length; i += 1) {
        for (let j = 0; j < patterns.length; j += 1) {
            const value = matrix[i]?.[j] ?? 0.5;
            cells.push(
                textCell(
                    `m-${i}-${j}`,
                    i === j ? "-" : value.toFixed(2),
                    i,
                    j,
                    i === j ? "unvisited" : value > 0.5 ? "sorted" : "idle",
                ),
            );
        }
    }
    const everyPatternBeat = patterns.every((_, i) =>
        patterns.some((_, j) => j !== i && (matrix[j]?.[i] ?? 0) > 0.5),
    );
    yield {
        stepNumber: step++,
        entities: cells,
        edges: [],
        description: `Dominance table for all ${patterns.length} patterns: a green entry means the row pattern appears first more often than the column pattern.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: patterns.length, cols: patterns.length, patterns, matrix },
    };

    yield {
        stepNumber: step,
        entities: [
            textCell("a", `${patternA} first: ${probability.toFixed(4)}`, 0, 0, "sorted"),
            textCell("b", `${patternB} first: ${(1 - probability).toFixed(4)}`, 0, 1),
            textCell(
                "cycle",
                `every pattern has a counter: ${everyPatternBeat ? "yes" : "no"}`,
                0,
                2,
            ),
        ],
        edges: [],
        description: `Done: ${
            probability > 0.5
                ? `${patternA} beats ${patternB}`
                : probability < 0.5
                  ? `${patternB} beats ${patternA}`
                  : `${patternA} and ${patternB} are evenly matched`
        }; ${everyPatternBeat ? "every pattern has a counter" : "no universal counter at this length"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: 1, cols: 3, probability, everyPatternBeat, done: true },
    };
}

/** The Penney's game module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When one pattern has just appeared partially, the overlapping part makes some patterns much likelier to complete first. Count, for every way a suffix of X lines up with a prefix of Y, a weight that doubles with the overlap length. Those four numbers turn the race between two patterns into a simple ratio of odds, and the ratio explains why the second chooser can always pick a stronger pattern.",
        invariants: [
            "The overlap X.Y includes the full-pattern match i = k with weight 2^(k-1).",
            "The denominators A.A - A.B and B.B - B.A are always positive for distinct patterns.",
            "P(A before B) plus P(B before A) equals one.",
            "For k = 3 every pattern is beaten by at least one other pattern.",
        ],
        correctness:
            "Model the race as a Markov chain whose states are the proper prefixes of A and B. Solving the absorption probabilities gives P(A before B) = (B.B - B.A) / ((B.B - B.A) + (A.A - A.B)); the correlation numbers are exactly the expected waiting-time terms of that system, which Conway derived with generating functions. Because the chain is finite and absorbing, the probabilities are unique and sum to one across the two outcomes.",
        complexityRationale:
            "Each correlation compares at most k suffixes with prefixes, costing O(k^2) character comparisons for a pair. The full dominance table has 2^k rows and columns, so it needs O(4^k k^2) time and O(4^k) stored probabilities.",
        uses: [
            "Teaching non-transitive probabilities and pattern waiting times",
            "Analyzing run and streak detectors in signal processing",
            "Explaining why a fair coin game can still be biased between two choices",
        ],
        references: [
            "Penney, Problem 95: Penney's Game, Journal of Recreational Mathematics, 1969",
            "Conway, Leading Numbers, in Winning Ways for Your Mathematical Plays, 1982",
            "Gardner, Mathematical Games, Scientific American, 1974",
        ],
        workedExample:
            "For A = HHH and B = THH, A.A = 7, A.B = 0, B.A = 3, and B.B = 4. The odds that HHH appears first are (4 - 3) / (7 - 0) = 1/7, so HHH wins only one time in eight even though both patterns have length three.",
    },
    id: "penneys-game",
    name: "Penney's Game",
    category: "game",
    complexity: { time: "O(4^k k^2)", space: "O(4^k)" },
    defaultInput: { patternA: "HHH", patternB: "THH" },
    visualType: "grid",
    run,
    pseudocode: [
        "let A and B be binary patterns of the same length k",
        "for each ordered pair compute the correlation as the weighted sum of matching suffix-prefix overlaps",
        "set the odds that A appears first to (B.B - B.A) over (A.A - A.B)",
        "convert the odds to a probability",
        "swap the patterns to get the probability that B appears first",
        "the two probabilities sum to one and no pattern is universally best",
        "done: report both probabilities",
    ],
};

export default module;
