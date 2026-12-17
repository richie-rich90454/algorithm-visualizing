/**
 * smith-search.ts – Smith String Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Smith combines two bad-character heuristics. Horspool looks at the last
 * character of the current window; Quick Search looks at the character just
 * after it. After a failed window Smith takes the larger of the two proposed
 * shifts, and after a successful window it uses the Quick Search shift. The
 * pattern itself is compared from left to right.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·m) worst case, sublinear on average
 *   Space: O(σ + m) for the two shift tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character being compared is YELLOW.
 *   - The two characters that drive the shift are PINK.
 *   - A recorded occurrence turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on unsorted text.
 *   - The shift is never smaller than either heuristic alone would give.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "../string/string-util";

function makeText(
    text: string,
    states: Map<number, EntityState> = new Map(),
    matched: Set<number> = new Set(),
): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: matched.has(index) ? "sorted" : (states.get(index) ?? "idle") };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "vczvczvcvcxzvczvcz";
    const pattern = typeof task.pattern === "string" ? task.pattern : "vczvc";
    const n = text.length;
    const m = pattern.length;

    const matches: number[] = [];
    const matched = new Set<number>();
    let comparisons = 0;
    let step = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeText(text, states, matched),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { comparisons, matches: [...matches], matchCount: matches.length, ...extra },
    });

    yield frame(new Map(), `Smith search for "${pattern}" in a text of length ${n}.`, 0);

    const hb = new Map<string, number>();
    for (let i = 0; i < m - 1; i += 1) hb.set(pattern[i] as string, m - 1 - i);
    const qs = new Map<string, number>();
    for (let i = 0; i < m; i += 1) qs.set(pattern[i] as string, m - i);
    yield frame(
        new Map(),
        `Built Horspool (${hb.size} entries) and Quick Search (${qs.size} entries) tables.`,
        1,
    );

    if (m === 0 || m > n) {
        yield frame(
            new Map(),
            m === 0
                ? "Empty pattern: nothing to search for."
                : "Pattern is longer than the text: no match is possible.",
            7,
        );
        return;
    }

    let s = 0;
    while (s <= n - m) {
        yield frame(new Map(), `Align the pattern at text position ${s}.`, 2);

        let j = 0;
        while (j < m) {
            comparisons += 1;
            if (text[s + j] !== pattern[j]) break;
            j += 1;
        }

        const probe = new Map<number, EntityState>();
        for (let k = 0; k < j; k += 1) probe.set(s + k, "sorted");
        if (j < m) probe.set(s + j, "error");
        yield frame(
            probe,
            j === m
                ? `All ${m} characters match at position ${s}.`
                : `Mismatch at pattern index ${j}.`,
            3,
        );

        let delta: number;
        if (j === m) {
            matches.push(s);
            for (let k = 0; k < m; k += 1) matched.add(s + k);
            const qsShift = s + m < n ? (qs.get(text[s + m] as string) ?? m + 1) : m + 1;
            yield frame(
                new Map(),
                `Recorded an occurrence at ${s}; Quick Search shift is ${qsShift}.`,
                5,
            );
            delta = qsShift;
        } else {
            const lastChar = text[s + m - 1] as string;
            const nextChar = s + m < n ? (text[s + m] as string) : "\u0001";
            const hbShift = hb.get(lastChar) ?? m;
            const qsShift = qs.get(nextChar) ?? m + 1;
            delta = Math.max(hbShift, qsShift);
            const pairStates = new Map<number, EntityState>();
            pairStates.set(s + m - 1, "pivot");
            if (s + m < n) pairStates.set(s + m, "pivot");
            yield frame(
                pairStates,
                `Shift decision: Horspool ${hbShift} for "${lastChar}", Quick Search ${qsShift} for ${
                    nextChar === "\u0001" ? "sentinel" : `"${nextChar}"`
                } → ${delta}.`,
                4,
            );
        }

        s += delta;
        yield frame(new Map(), `Advance the alignment to ${s}.`, 6);
    }

    yield frame(
        new Map(),
        matches.length === 0
            ? `Done: "${pattern}" does not occur in the text.`
            : `Done: "${pattern}" occurs at ${matches.join(", ")}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "smith-search",
    name: "Smith Search",
    category: "searching",
    complexity: { time: "O(n·m)", space: "O(σ + m)" },
    defaultInput: { text: "vczvczvcvcxzvczvcz", pattern: "vczvc" },
    visualType: "text",
    run,
    pseudocode: [
        "start with text T and pattern P of length m",
        "build the Horspool shift hb and the Quick Search shift qs for P",
        "align P at position s ← 0",
        "compare P with T[s .. s+m−1] left to right",
        "on a mismatch, shift by max(hb[T[s+m−1]], qs[T[s+m]])",
        "on a full match, record s and shift by qs[T[s+m]]",
        "s ← s + shift and repeat while s ≤ n − m",
        "done: report every recorded occurrence",
    ],
    education: {
        intuition:
            "Two cheap heuristics look at different characters: Horspool uses the window's last character, Quick Search uses the character after the window. Instead of picking one, Smith takes whichever suggests the longer shift. When the window matches, only the Quick Search lookahead is safe to use as the next shift.",
        invariants: [
            "The shift is at least one, so the alignment strictly increases.",
            "A recorded position passed a full left-to-right comparison.",
            "The chosen shift is never smaller than either component heuristic.",
        ],
        correctness:
            "Each component heuristic is individually safe: no occurrence can start inside the range it skips. The maximum of two safe shifts is still safe because it skips only positions both heuristics agree cannot start a match. A verified occurrence is recorded directly. Thus the scan reports exactly the true occurrences.",
        complexityRationale:
            "Both tables are built in O(m + σ). Each attempt costs up to m comparisons, and the shifts keep the number of attempts at O(n), so the worst case is O(n·m). In practice the maximum of two bad-character shifts makes the average shift larger than either alone.",
        uses: [
            "General-purpose substring search with a small alphabet",
            "Text editors that want a simple but fast fallback matcher",
            "Comparing combined bad-character heuristics in a classroom",
        ],
        references: [
            "Smith, P. D., Experiments with a Very Fast Substring Search Algorithm, Software: Practice and Experience 21 (1991)",
            "Charras, C. and Lecroq, T., Exact String Matching Algorithms, University of Rouen",
        ],
        workedExample:
            'For pattern "vczvc" in "vczvczvcvcxzvczvcz", a window ending before another "v" can use the Quick Search shift for "v", while the Horspool table may suggest a smaller value; Smith takes the larger of the two and lands on the next real candidate.',
    },
};

export default module;
