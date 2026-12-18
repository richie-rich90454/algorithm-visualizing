/**
 * knuth-morris-pratt.ts – Knuth-Morris-Pratt (KMP) Pattern Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * KMP finds all occurrences of a pattern in a text in linear time. Its key
 * idea is a *prefix function* (failure function) that records, for each prefix
 * of the pattern, the length of its longest proper prefix that is also a
 * suffix. When a character mismatch occurs, instead of restarting the search
 * at the next text position, KMP falls back to the best previously-matched
 * prefix, never re-scanning text characters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) where n = |text|, m = |pattern|
 *   Space: O(m) for the prefix function
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The text is a row of character boxes.
 *   - The character currently compared is YELLOW (comparing).
 *   - A matched run is GREEN (sorted); a full match is highlighted.
 *   - On mismatch, the failed position is RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The failure function is the conceptual heart to teach.
 *   - No backtracking over the text – the reason it is linear.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text string.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The KMP generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "ababcabababcab").slice(0, 400);
    const pattern = (typeof task.pattern === "string" ? task.pattern : "ababcab").slice(0, 200);

    let step = 0;
    const matches: number[] = [];
    let comparisons = 0;

    // Frame 0: the untouched text.
    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Searching for "${pattern}" in "${text}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { comparisons: 0, matches: 0 },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Phase 1: build the prefix (failure) function of the pattern.
    // pi[i] = length of the longest proper prefix of pattern[0..i] that is
    // also a suffix of pattern[0..i].
    // ------------------------------------------------------------------
    const m = pattern.length;
    const pi = new Array<number>(m).fill(0);

    for (let i = 1; i < m; i += 1) {
        let j = pi[i - 1] ?? 0;
        // Fall back while the current prefix cannot be extended.
        while (j > 0 && pattern[i] !== pattern[j]) {
            j = pi[j - 1] ?? 0;
        }
        // Extend the matched prefix by one.
        if (pattern[i] === pattern[j]) {
            j += 1;
        }
        pi[i] = j;
    }

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Prefix function built: [${pi.join(", ")}].`,
        codeLineNumber: 1,
        layout: "text",
        meta: { comparisons: 0, matches: 0 },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Phase 2: scan the text using the failure function to skip ahead.
    // ------------------------------------------------------------------
    let j = 0;

    // An empty pattern has no span to highlight; report it without searching.
    if (m === 0) {
        yield {
            stepNumber: step,
            entities: makeText(text),
            edges: [],
            description: `Empty pattern "" – nothing to search for in "${text}".`,
            codeLineNumber: 5,
            layout: "text",
            meta: { comparisons, matches: 0 },
        };
        return;
    }

    for (let i = 0; i < text.length; i += 1) {
        // While characters mismatch, fall back along the failure function.
        while (j > 0 && text[i] !== pattern[j]) {
            comparisons += 1;
            j = pi[j - 1] ?? 0;

            // Show the mismatch and the fallback.
            const failStates = new Map<number, EntityState>([[i, "swapped"]]);
            yield {
                stepNumber: step,
                entities: makeText(text, failStates),
                edges: [],
                description: `Mismatch: text[${i}]="${text[i]}" breaks the run; falling back to prefix length ${j}.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { comparisons, matches: matches.length },
            };
            step += 1;
        }

        // A matching character extends the current matched prefix.
        comparisons += 1;
        if (text[i] === pattern[j]) {
            j += 1;
        }

        // Highlight the matched region so far.
        const matchStates = new Map<number, EntityState>();
        for (let k = i - j + 1; k <= i; k += 1) {
            matchStates.set(k, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeText(text, matchStates),
            edges: [],
            description: `text[${i}]="${text[i]}" extends the run; matched prefix length ${j} ends at ${i}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { comparisons, matches: matches.length },
        };
        step += 1;

        // A full match was found.
        if (j === m) {
            const start = i - m + 1;
            matches.push(start);

            const foundStates = new Map<number, EntityState>();
            for (let k = start; k <= i; k += 1) {
                foundStates.set(k, "path");
            }
            yield {
                stepNumber: step,
                entities: makeText(text, foundStates),
                edges: [],
                description: `Pattern found at index ${start}!`,
                codeLineNumber: 4,
                layout: "text",
                meta: { comparisons, matches: matches.length },
            };
            step += 1;

            // Continue searching using the failure function.
            j = pi[j - 1] ?? 0;
        }
    }

    // Keep every full match highlighted in the final frame.
    const finalStates = new Map<number, EntityState>();
    for (const start of matches) {
        for (let k = start; k < start + m; k += 1) {
            finalStates.set(k, "sorted");
        }
    }

    yield {
        stepNumber: step,
        entities: makeText(text, finalStates),
        edges: [],
        description:
            matches.length === 0
                ? `"${pattern}" does not occur in the text.`
                : `"${pattern}" occurs at ${matches.join(", ")}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { comparisons, matches: matches.length },
    };
}

/** The KMP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When a mismatch occurs, use the pattern's prefix function to skip comparisons that cannot match. The prefix table records, for each position, the length of the longest proper prefix that is also a suffix.",
        invariants: [
            "The matched prefix length before reading text character i is the longest prefix of the pattern ending at i-1.",
            "The prefix function value gives the next candidate length after a mismatch without moving backward in the text.",
        ],
        correctness:
            "Any candidate start skipped by the prefix function cannot produce a match because it would require a border longer than the one recorded. Therefore no possible occurrence is missed, and when the length equals the pattern length an occurrence is found at the computed offset.",
        complexityRationale:
            "The text index never decreases and the matched length increases by at most n total, giving O(n + m) time for text length n and pattern length m. Space is O(m) for the prefix table.",
        uses: [
            "Linear-time substring search",
            "Streaming pattern detection",
            "A building block for more complex string indexes",
        ],
        references: [
            "Knuth, Morris, and Pratt, Fast Pattern Matching in Strings, 1977",
            "CLRS, Introduction to Algorithms, Chapter 32",
        ],
        workedExample:
            "Search pattern ABABC in text ABABABC. The prefix table for ABABC is [0,0,1,2,3]. After matching ABAB, a mismatch at C falls back to length 2 using the border AB, and the search continues without rechecking earlier text.",
    },
    id: "knuth-morris-pratt",
    name: "KMP",
    category: "string",
    complexity: { time: "O(n + m)", space: "O(m)" },
    // The pattern "ababcab" occurs twice in this text.
    defaultInput: { text: "ababcabababcab", pattern: "ababcab" },
    visualType: "text",
    run,
    pseudocode: [
        "build prefix function for pattern self-overlaps",
        "initialize text index and pattern length counters; scan text extending current matched prefix",
        "fall back along prefix function on mismatch",
        "extend matched prefix on character equality",
        "record match at i minus m plus one on full align",
        "report all match positions found",
    ],
};

export default module;
