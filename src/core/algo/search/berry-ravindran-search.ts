/**
 * berry-ravindran-search.ts – Berry-Ravindran String Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Berry-Ravindran extends the Quick Search bad-character rule from one
 * character to the two characters immediately to the right of the current
 * window. Preprocessing records the rightmost occurrence of every consecutive
 * pair inside the pattern. After an attempt, the pair just past the window
 * selects the shift, so most failed windows skip farther than Horspool or
 * Sunday would allow.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·m) worst case, sublinear on average
 *   Space: O(m + σ²) for the pair table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Characters checked inside the window are YELLOW.
 *   - Matched characters of a recorded occurrence turn GREEN.
 *   - The pair that drives the next shift is PINK.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on unsorted text.
 *   - Every shift is at least one, so the alignment always advances.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "../string/string-util";

const SENTINEL = "\u0001";

function pairKey(a: string, b: string): string {
    return `${a}\u0000${b}`;
}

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
    const text = typeof task.text === "string" ? task.text : "abbaabaabddbabadbb";
    const pattern = typeof task.pattern === "string" ? task.pattern : "abddb";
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

    yield frame(new Map(), `Berry-Ravindran search for "${pattern}" in a text of length ${n}.`, 0);

    const table = new Map<string, number>();
    for (let i = 0; i < m - 1; i += 1) {
        table.set(pairKey(pattern[i] as string, pattern[i + 1] as string), m - i);
    }
    const shiftFor = (a: string, b: string): number => {
        if (m > 0 && a === pattern[m - 1]) return 1;
        const explicit = table.get(pairKey(a, b));
        if (explicit !== undefined) return explicit;
        if (m > 0 && b === pattern[0]) return m + 1;
        return m + 2;
    };
    yield frame(new Map(), `Built the pair table: ${table.size} consecutive pair(s) recorded.`, 1);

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
        const window = new Map<number, EntityState>();
        for (let k = 0; k < m; k += 1) window.set(s + k, "comparing");
        yield frame(window, `Align the pattern at text position ${s}.`, 2);

        let j = 0;
        while (j < m) {
            comparisons += 1;
            if (text[s + j] !== pattern[j]) break;
            j += 1;
        }

        const after = new Map<number, EntityState>();
        for (let k = 0; k < j; k += 1) after.set(s + k, "sorted");
        if (j < m) after.set(s + j, "error");
        yield frame(
            after,
            j === m
                ? `All ${m} characters match at position ${s}.`
                : `Mismatch at pattern index ${j}: text "${text[s + j]}" versus pattern "${pattern[j]}".`,
            3,
        );

        if (j === m) {
            matches.push(s);
            for (let k = 0; k < m; k += 1) matched.add(s + k);
            yield frame(new Map(), `Recorded an occurrence at index ${s}.`, 4);
        }

        const a = s + m < n ? text[s + m] : SENTINEL;
        const b = s + m + 1 < n ? text[s + m + 1] : SENTINEL;
        const delta = shiftFor(a, b);
        const pairStates = new Map<number, EntityState>();
        if (s + m < n) pairStates.set(s + m, "pivot");
        if (s + m + 1 < n) pairStates.set(s + m + 1, "pivot");
        yield frame(
            pairStates,
            `Pair after the window (${a === SENTINEL ? "sentinel" : `"${a}"`}, ${
                b === SENTINEL ? "sentinel" : `"${b}"`
            }) gives shift ${delta}.`,
            5,
        );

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
    id: "berry-ravindran-search",
    name: "Berry-Ravindran Search",
    category: "searching",
    complexity: { time: "O(n·m)", space: "O(m + σ²)" },
    defaultInput: { text: "abbaabaabddbabadbb", pattern: "abddb" },
    visualType: "text",
    run,
    pseudocode: [
        "start with text T, pattern P of length m",
        "build the pair table for every two consecutive pattern characters",
        "align P at text position s ← 0",
        "compare P with T[s .. s+m−1] from left to right",
        "if the whole window matches, record the occurrence at s",
        "look up the shift for the pair T[s+m], T[s+m+1] (sentinel past the end)",
        "s ← s + shift and repeat while s ≤ n − m",
        "done: report every recorded occurrence",
    ],
    education: {
        intuition:
            "Quick Search looks at the single character just after the window to decide the next shift. Berry-Ravindran looks at the next two characters instead. A longer lookahead gives a more specific key, so the table usually returns a larger shift. The pattern is still compared left to right, and any full match is recorded before shifting.",
        invariants: [
            "Every shift is at least one, so the alignment strictly increases.",
            "The pair table never proposes a shift that would skip a true occurrence.",
            "An occurrence is recorded only after all m characters of the window matched.",
        ],
        correctness:
            "Suppose the next occurrence starts d positions to the right. If the two lookahead characters fall inside that occurrence, they form a consecutive pattern pair whose stored shift is at most d. If they fall on the pattern boundary, the boundary defaults (last pattern character gives 1, first pattern character gives m+1) are also at most d. Otherwise d exceeds the pattern length and the m+2 default cannot overshoot. Each shift therefore stays at or before the next occurrence, and matches are verified directly.",
        complexityRationale:
            "Preprocessing touches every consecutive pattern pair once, costing O(m) time and O(m) entries in a table indexed by two characters, hence O(σ²) worst-case space. A window costs up to m comparisons, and there are O(n) windows, giving O(n·m) worst-case time; the larger average shift is what makes it fast in practice.",
        uses: [
            "Substring search in text editors and command-line tools",
            "Scanning DNA and protein sequences with small alphabets",
            "A teaching example of extending the bad-character heuristic",
        ],
        references: [
            "Berry, T. and Ravindran, S., A Fast String Matching Algorithm and Experimental Results, Proceedings of the Prague Stringology Club Workshop 1999",
            "Charras, C. and Lecroq, T., Exact String Matching Algorithms, University of Rouen",
        ],
        workedExample:
            'For pattern "abddb" in "abbaabaabddbabadbb", the pair table maps "ab" to 4, "bd" to 3, "dd" to 2, and "db" to 1. A mismatch at position 6 is followed by the pair "ba"; since the first character is the pattern\'s last character, the shift is 1, landing on the real occurrence at index 7.',
    },
};

export default module;
