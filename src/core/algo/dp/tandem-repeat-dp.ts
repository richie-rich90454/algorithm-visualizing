/**
 * tandem-repeat-dp.ts - Longest Tandem Repeat.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tandem repeat is two or more adjacent copies of a block. For a fixed
 * period p let match[i] be the length of the longest common prefix of the
 * suffixes starting at i and at i + p. Then
 *
 *   match[i] = match[i+1] + 1   when text[i] = text[i+p]
 *   match[i] = 0               otherwise
 *
 * and a run of match[i] characters supports floor(match[i] / p) + 1 copies
 * starting at i. The DP scans i downward for every period, which makes each
 * match value O(1) to compute, and keeps the repeat with the most copies.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the text.
 *   - Row 1 is match[i] for the current period.
 *   - The best repeat found so far is PINK, the candidate being checked is YELLOW.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Repeat {
    copies: number;
    start: number;
    period: number;
    span: number;
}

/** True when the repeat a beats the repeat b under the documented tie-break. */
function better(a: Repeat, b: Repeat): boolean {
    if (a.copies !== b.copies) return a.copies > b.copies;
    if (a.span !== b.span) return a.span > b.span;
    if (a.start !== b.start) return a.start < b.start;
    return a.period < b.period;
}

/**
 * Build the display cells.
 *
 * @param text Source string.
 * @param match Current match row; -1 marks an entry not yet computed.
 * @param period Current period.
 * @param best Best repeat so far.
 * @param candidate Repeat being checked, if any.
 */
function makeCells(
    text: string[],
    match: number[],
    period: number,
    best: Repeat | null,
    candidate: Repeat | null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const inRange = (repeat: Repeat | null, index: number): boolean =>
        repeat !== null && index >= repeat.start && index < repeat.start + repeat.span;

    text.forEach((character, index) => {
        let state: EntityState = "idle";
        if (inRange(candidate, index)) state = "comparing";
        else if (inRange(best, index)) state = "path";
        else if (candidate !== null && index === candidate.start) state = "active";
        cells.push({
            id: `char-${index}`,
            type: "character" as const,
            label: character,
            value: character,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    });
    match.forEach((value, index) => {
        const filled = value >= 0;
        cells.push({
            id: `match-${index}`,
            type: "cell" as const,
            label: filled ? String(value) : "?",
            value: filled ? value : "?",
            state: index === candidate?.start ? "active" : filled ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, period },
        });
    });
    return cells;
}

/**
 * The tandem repeat generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const source =
        typeof task.text === "string" && task.text.length > 0
            ? task.text.slice(0, 100)
            : "ATATATCGATAT";
    const text = [...source];
    const n = text.length;
    const match = new Array<number>(n).fill(-1);
    let best: Repeat | null = null;
    let step = 0;

    const frame = (
        line: number,
        period: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        candidate: Repeat | null = null,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(text, match, period, best, candidate),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            length: n,
            period,
            bestCopies: best?.copies ?? 0,
            bestSpan: best?.span ?? 0,
            ...meta,
        },
    });

    yield frame(0, 0, `Text ${source}: try every period from 1 to ${Math.floor(n / 2)}.`);

    for (let period = 1; period <= Math.floor(n / 2); period += 1) {
        for (let index = 0; index < n; index += 1) match[index] = 0;
        yield frame(
            1,
            period,
            `Period ${period}: suffixes shorter than ${period} cannot match, so their entries start at 0.`,
        );

        yield frame(
            2,
            period,
            `Scan i from ${n - period - 1} down to 0 comparing text[i] with text[i+${period}].`,
        );
        for (let i = n - period - 1; i >= 0; i -= 1) {
            match[i] = text[i] === text[i + period] ? (match[i + 1] ?? 0) + 1 : 0;
            yield frame(
                3,
                period,
                `i=${i}: ${text[i]} vs ${text[i + period]} gives match[${i}] = ${match[i]}.`,
                { i, match: match[i] },
            );

            const copies = Math.floor((match[i] ?? 0) / period) + 1;
            if (copies >= 2) {
                const candidate: Repeat = { copies, start: i, period, span: copies * period };
                yield frame(
                    4,
                    period,
                    `match[${i}] = ${match[i]} supports ${copies} copies of "${text.slice(i, i + period).join("")}" at ${i}.`,
                    { copies, start: i, span: candidate.span },
                    candidate,
                );
                if (best === null || better(candidate, best)) {
                    best = candidate;
                    yield frame(
                        5,
                        period,
                        `New best: ${copies} copies, span ${candidate.span}, at ${i} with period ${period}.`,
                        { copies, start: i, span: candidate.span },
                        candidate,
                    );
                }
            }
        }
    }

    yield frame(
        6,
        best?.period ?? 0,
        best === null
            ? "No tandem repeat of two or more copies was found."
            : `Done: best repeat is "${text.slice(best.start, best.start + best.period).join("")}" x${best.copies} at ${best.start}.`,
        {
            answer: best === null ? 0 : best.copies,
            bestStart: best?.start ?? 0,
            bestPeriod: best?.period ?? 0,
        },
        best,
    );
}

/** The tandem repeat module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tandem-repeat-dp",
    name: "Longest Tandem Repeat",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { text: "ATATATCGATAT" },
    visualType: "grid",
    run,
    pseudocode: [
        "for each period p from 1 to floor(n/2)",
        "set match entries of the last p positions to 0",
        "for i from n-p-1 down to 0",
        "match[i] <- match[i+1] + 1 if text[i] = text[i+p], otherwise 0",
        "copies <- floor(match[i] / p) + 1; record the repeat at i when copies >= 2",
        "keep the repeat with the most copies, then the longest span",
        "done: report the best tandem repeat",
    ],
    education: {
        intuition:
            "Comparing every pair of blocks directly is cubic. The key observation is that the match between positions i and i+p continues exactly where the match between i+1 and i+1+p left off, so one backward scan per period reuses all the work of the next position.",
        invariants: [
            "After index i is processed, match[i] is the common prefix length of suffixes i and i+p.",
            "match entries never exceed n - (i + p).",
            "The recorded best repeat is the best over all periods and starts processed so far.",
        ],
        correctness:
            "If text[i] equals text[i+p], then one matching character is followed by the common prefix of i+1 and i+1+p, which is match[i+1]. Otherwise the common prefix is empty. Induction from the tail proves each match entry. A block of p characters repeated k times starting at i is exactly a common prefix of at least (k-1)*p between i and i+p, so the largest k is floor(match[i]/p)+1. Enumerating every period and start therefore considers every tandem repeat.",
        complexityRationale:
            "There are at most n/2 periods and each scans O(n) positions with constant work, giving O(n^2) time. One match array of n entries suffices, so space is O(n). Suffix-array or LCP structures can speed this up but are not needed here.",
        uses: [
            "Detecting microsatellites and short tandem repeats in DNA",
            "Finding periodic patterns in logs and time series",
            "A warm-up for runs and Lempel-Ziv factorization",
        ],
        references: [
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Cambridge University Press",
            "Kolpakov and Kucherov, Finding maximal repetitions in a string in linear time, FOCS 1999",
        ],
        workedExample:
            "For ATATATCGATAT with period 2, the match at 0 is 4, so floor(4/2)+1 = 3 copies of AT span six characters. The repeat AT at position 8 only reaches two copies, so the three-copy repeat wins.",
    },
};

export default module;
