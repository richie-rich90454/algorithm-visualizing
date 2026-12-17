/**
 * backward-oracle-matching.ts – Backward Oracle Matching (BOM)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * BOM is a Boyer-Moore-style exact string search. It preprocesses the pattern
 * into an oracle that recognizes every factor of the pattern – here a suffix
 * automaton built over the reversed pattern – and then reads each text window
 * from right to left. As long as the oracle keeps accepting, the scanned suffix
 * is a factor of the pattern and an occurrence could still start inside the
 * window. The first rejected character proves that no occurrence can start
 * before a known offset, so the window jumps forward by the length of the
 * longest recognized suffix.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·m) worst case, O(n) expected on natural text
 *   Space: O(m·σ) for the automaton
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The text is drawn as a row of character cells.
 *   - The current window is YELLOW (comparing) while it is scanned.
 *   - A verified occurrence is GREEN (path); the final frame marks every
 *     reported match in GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The oracle never rejects a suffix that really is a factor of the
 *     pattern, so the shift is always safe.
 *   - A full window that the oracle accepts is verified before it is reported.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame, MetaValue } from "@/types";

/** Build character entities for the text with optional state overrides. */
function makeChars(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return [...text].map((character, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: character,
        value: character,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Length of the longest proper border of the pattern (KMP prefix table). */
function longestBorder(pattern: string): number {
    const prefix = new Array<number>(pattern.length).fill(0);
    for (let i = 1; i < pattern.length; i += 1) {
        let k = prefix[i - 1]!;
        while (k > 0 && pattern[i] !== pattern[k]) {
            k = prefix[k - 1]!;
        }
        if (pattern[i] === pattern[k]) {
            k += 1;
        }
        prefix[i] = k;
    }
    return prefix[pattern.length - 1] ?? 0;
}

/** Suffix automaton transition table for the reversed pattern. */
interface Oracle {
    next: Map<string, number>[];
    link: number[];
    length: number[];
}

/** Build the suffix automaton of the reversed pattern in linear time. */
function buildOracle(pattern: string): Oracle {
    const next: Map<string, number>[] = [new Map()];
    const link: number[] = [-1];
    const length: number[] = [0];
    let lastState = 0;

    for (const character of [...pattern].reverse()) {
        const current = next.length;
        next.push(new Map());
        length.push(length[lastState] + 1);
        link.push(0);

        let state = lastState;
        while (state !== -1 && !next[state]!.has(character)) {
            next[state]!.set(character, current);
            state = link[state]!;
        }
        if (state === -1) {
            link[current] = 0;
        } else {
            const target = next[state]!.get(character)!;
            if (length[state]! + 1 === length[target]) {
                link[current] = target;
            } else {
                const clone = next.length;
                next.push(new Map(next[target]!));
                length.push(length[state]! + 1);
                link.push(link[target]!);
                while (state !== -1 && next[state]!.get(character) === target) {
                    next[state]!.set(character, clone);
                    state = link[state]!;
                }
                link[target] = clone;
                link[current] = clone;
            }
        }
        lastState = current;
    }

    return { next, link, length };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = task.text ?? "ababcabcab";
    const pattern = task.pattern ?? "abcab";
    const m = pattern.length;

    let step = 0;
    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeChars(text, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { windowStart: -1, matched: 0, comparisons: 0, matches: [], ...meta },
        };
        step += 1;
        return frame;
    };

    const oracle = buildOracle(pattern);
    yield emit(
        new Map(),
        `Built a ${oracle.next.length}-state oracle for the reversed pattern "${pattern}".`,
        0,
        { states: oracle.next.length },
    );

    if (m === 0 || m > text.length) {
        yield emit(
            new Map(),
            `Pattern length ${m} cannot fit in a text of length ${text.length}; no matches.`,
            7,
            {
                matches: [],
            },
        );
        return;
    }

    const matches: number[] = [];
    const border = longestBorder(pattern);
    let comparisons = 0;
    let windowStart = 0;

    while (windowStart <= text.length - m) {
        const windowStates = new Map<number, EntityState>();
        for (let offset = 0; offset < m; offset += 1) {
            windowStates.set(windowStart + offset, "comparing");
        }
        yield emit(
            windowStates,
            `Window [${windowStart}, ${windowStart + m - 1}] aligned; scan it backward.`,
            1,
            {
                windowStart,
                matches: [...matches],
                comparisons,
            },
        );

        let state = 0;
        let matched = 0;
        for (let offset = m - 1; offset >= 0; offset -= 1) {
            const character = text[windowStart + offset]!;
            const target = oracle.next[state]!.get(character);
            comparisons += 1;
            if (target === undefined) {
                yield emit(
                    windowStates,
                    `Text[${windowStart + offset}] = "${character}" has no transition; the oracle rejects.`,
                    3,
                    { windowStart, matched, matches: [...matches], comparisons },
                );
                break;
            }
            state = target;
            matched = m - offset;
            yield emit(
                windowStates,
                `Read "${character}" at ${windowStart + offset}; the suffix of length ${matched} is a factor.`,
                2,
                { windowStart, matched, matches: [...matches], comparisons },
            );
        }

        yield emit(windowStates, `Longest recognized suffix has length k = ${matched}.`, 4, {
            windowStart,
            matched,
            matches: [...matches],
            comparisons,
        });

        if (matched === m) {
            const verified = text.slice(windowStart, windowStart + m) === pattern;
            if (verified) {
                matches.push(windowStart);
            }
            yield emit(
                windowStates,
                verified
                    ? `The full window equals "${pattern}"; record the match at ${windowStart}.`
                    : `The full window passed the oracle but failed verification at ${windowStart}.`,
                6,
                { windowStart, matched, matches: [...matches], comparisons },
            );
        }

        const shift = matched === m ? m - border : m - matched;
        yield emit(
            windowStates,
            `Shift the window by ${shift} to position ${windowStart + shift}.`,
            5,
            { windowStart, matched, shift, matches: [...matches], comparisons },
        );
        windowStart += shift;
    }

    const finalStates = new Map<number, EntityState>();
    for (const start of matches) {
        for (let offset = 0; offset < m; offset += 1) {
            finalStates.set(start + offset, "sorted");
        }
    }
    yield emit(
        finalStates,
        matches.length > 0
            ? `Done: "${pattern}" occurs at ${matches.join(", ")}.`
            : `Done: "${pattern}" does not occur in the text.`,
        7,
        { matches: [...matches], comparisons },
    );
}

const module: AlgorithmModule = {
    id: "backward-oracle-matching",
    name: "Backward Oracle Matching",
    category: "searching",
    complexity: { time: "O(n·m) worst", space: "O(m·σ)" },
    defaultInput: { text: "ababcabcab", pattern: "abcab" },
    visualType: "text",
    run,
    pseudocode: [
        "build the suffix automaton of the reversed pattern",
        "place the window at the left end of the text",
        "scan the window from right to left through the automaton",
        "stop at the first character with no outgoing transition",
        "let k be the length of the longest recognized suffix",
        "shift by m − k, or by the pattern period after a full match",
        "verify the window and record it when all m characters match",
        "done: report every recorded match position",
    ],
    education: {
        intuition:
            "Boyer-Moore searches from the right end of the pattern because a mismatch near the end usually rules out many alignments at once. BOM keeps that idea but replaces the bad-character table with an oracle that answers one question: is the text I have read backward so far a factor of the pattern? While the answer is yes, an occurrence could still overlap the window. The first no answers where the next window may safely begin.",
        invariants: [
            "The oracle accepts every suffix of the pattern, so it never rejects a real occurrence.",
            "k is the length of the longest scanned suffix that the oracle accepted.",
            "The window advances by m − k, which cannot skip a start position of a real occurrence.",
        ],
        correctness:
            "Suppose an occurrence of the pattern begins at some position p inside the current window. Then the last m − (p − windowStart) characters of the window equal a suffix of the pattern, hence are a factor of it, so the oracle accepts them and k is at least that length. The shift m − k is therefore at most p − windowStart, and p is not skipped. When k = m the whole window is a factor of length m, which must equal the pattern, and the explicit comparison confirms it before reporting.",
        complexityRationale:
            "Building the suffix automaton of the reversed pattern takes O(m) amortized time and O(m·σ) space for the transitions. Each window performs at most m character reads, and there are at most n windows, so the worst case is O(n·m). On typical text the shift is close to m and the expected number of reads per window is small, giving linear expected time.",
        uses: [
            "Exact substring search in large text and log files",
            "Pattern matching stages of intrusion-detection rules",
            "DNA and protein motif lookup",
            "Teaching the family of backward string-matching algorithms",
        ],
        references: [
            "Allauzen, Crochemore, and Raffinot, Factor Oracle: A New Structure for Pattern Matching, SOFSEM 1999",
            "Crochemore and Rytter, Text Algorithms, Oxford University Press, 1994",
            "Navarro and Raffinot, Flexible Pattern Matching in Strings, Cambridge University Press, 2002",
        ],
        workedExample:
            'With text "ababcabcab" and pattern "abcab", the first window is "ababc". Reading backward, c and b are factors of the pattern and a extends the match to "abc"; the next b would require "babc", which is not a factor, so the oracle stops with k = 3. The window shifts by 5 − 3 = 2 to start at index 2, where the backward scan reads the whole pattern and reports a match. The pattern "abcab" has border "ab", so the next shift is its period 3, landing at index 5 for the second match.',
    },
};

export default module;
