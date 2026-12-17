/**
 * not-so-naive-search.ts – Not So Naive String Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Not So Naive is a minimal string matcher with constant preprocessing. It
 * first compares the pattern's second character with the text, then checks the
 * rest of the window and the first character. Depending on whether the first
 * two pattern characters are equal, a failed attempt shifts by one or two
 * positions, and a successful second-character check shifts by the other
 * amount. The result is a very small sublinear algorithm on average.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·m) worst case, slightly sublinear on average
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The gate character is YELLOW.
 *   - A confirmed match turns GREEN.
 *   - A rejected alignment is RED at the first disagreeing position.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No shift table is needed.
 *   - Works on unsorted text.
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
    const text = typeof task.text === "string" ? task.text : "gcctaagcctaagccta";
    const pattern = typeof task.pattern === "string" ? task.pattern : "ctaag";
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

    yield frame(new Map(), `Not So Naive search for "${pattern}" in a text of length ${n}.`, 0);

    if (m === 0 || m > n) {
        if (m === 0) {
            yield frame(new Map(), "Empty pattern: nothing to search for.", 1);
        } else {
            yield frame(new Map(), "Pattern is longer than the text: no match is possible.", 1);
        }
        yield frame(new Map(), "Done: no occurrence can be reported.", 7);
        return;
    }

    if (m === 1) {
        yield frame(new Map(), "Single-character pattern: compare each text position directly.", 1);
        for (let j = 0; j <= n - 1; j += 1) {
            comparisons += 1;
            const hit = text[j] === pattern[0];
            yield frame(
                new Map<number, EntityState>([[j, hit ? "sorted" : "error"]]),
                `Compare T[${j}] = "${text[j]}" with "${pattern[0]}".`,
                3,
            );
            if (hit) {
                matches.push(j);
                matched.add(j);
            }
            yield frame(new Map(), "Shift by one position.", 4);
        }
        yield frame(
            new Map(),
            `Done: "${pattern}" occurs at ${matches.join(", ") || "no position"}.`,
            7,
        );
        return;
    }

    const k = pattern[0] === pattern[1] ? 2 : 1;
    const ell = pattern[0] === pattern[1] ? 1 : 2;
    yield frame(
        new Map(),
        `Preprocessing: P[0] ${pattern[0] === pattern[1] ? "=" : "≠"} P[1], so k = ${k} and ell = ${ell}.`,
        1,
    );

    let j = 0;
    while (j <= n - m) {
        yield frame(
            new Map<number, EntityState>([[j + 1, "comparing"]]),
            `Align the pattern at ${j} and test the gate P[1] against T[${j + 1}].`,
            2,
        );
        comparisons += 1;
        if (pattern[1] !== text[j + 1]) {
            yield frame(
                new Map<number, EntityState>([[j + 1, "error"]]),
                `Gate failed: shift by k = ${k}.`,
                3,
            );
            j += k;
            yield frame(new Map(), `New alignment is ${j}.`, 4);
            continue;
        }

        let tail = 0;
        while (tail < m - 2) {
            comparisons += 1;
            if (pattern[2 + tail] !== text[j + 2 + tail]) break;
            tail += 1;
        }
        comparisons += 1;
        const firstOk = pattern[0] === text[j];
        const tailOk = tail === m - 2;
        const states = new Map<number, EntityState>([[j + 1, "sorted"]]);
        if (!firstOk) states.set(j, "error");
        if (!tailOk) states.set(j + 2 + tail, "error");
        yield frame(
            states,
            tailOk
                ? `Tail matches; first character ${firstOk ? "also matches" : "differs"}.`
                : `Tail mismatch at offset ${2 + tail}.`,
            5,
        );

        if (tailOk && firstOk) {
            matches.push(j);
            for (let p = 0; p < m; p += 1) matched.add(j + p);
            yield frame(new Map(), `Recorded an occurrence at index ${j}.`, 6);
        }
        j += ell;
        yield frame(new Map(), `Shift by ell = ${ell} to alignment ${j}.`, 6);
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
    id: "not-so-naive-search",
    name: "Not So Naive Search",
    category: "searching",
    complexity: { time: "O(n·m)", space: "O(1)" },
    defaultInput: { text: "gcctaagcctaagccta", pattern: "ctaag" },
    visualType: "text",
    run,
    pseudocode: [
        "start with text T and pattern P of length m",
        "if P[0] = P[1] set k ← 2 and ell ← 1, otherwise k ← 1 and ell ← 2",
        "align P at position j ← 0",
        "compare P[1] with T[j+1]",
        "if they differ, shift j ← j + k",
        "otherwise compare P[2..m−1] with T[j+2..j+m−1] and P[0] with T[j]",
        "if both comparisons agree, record j; then shift j ← j + ell",
        "done: report every recorded occurrence",
    ],
    education: {
        intuition:
            "Most windows fail on one character. Not So Naive spends its first comparison on P[1], because that character also decides how far a failed window may shift. When P[0] and P[1] differ, a failed gate allows a shift of two; when they are equal, a failed gate allows only one. A passing gate shifts by the complementary amount after the rest of the window is checked.",
        invariants: [
            "The alignment j never decreases and always stays within n − m.",
            "A window is reported only after P[2..m−1] and P[0] both match.",
            "The shift is chosen from whether P[0] equals P[1], independent of the text.",
        ],
        correctness:
            "If the gate fails, no occurrence can start at j when the chosen shift is safe: the shift rule of Hancart guarantees that an alignment skipped by k cannot match because its second character would contradict the known pattern relation. If the gate passes, the remaining characters and the first character are checked explicitly before reporting. Hence every reported position is a true occurrence and no occurrence is skipped.",
        complexityRationale:
            "Preprocessing compares two characters and stores two integers, so it is O(1). Each attempt costs at most m comparisons, and there are at most n attempts, giving O(n·m) worst-case time. The average shift is larger than one, which makes the scan slightly sublinear on typical text.",
        uses: [
            "Lightweight substring search where preprocessing must be free",
            "Embedded systems with tight memory budgets",
            "Teaching how a two-character gate improves a naive scan",
        ],
        references: [
            "Charras, C. and Lecroq, T., Exact String Matching Algorithms, University of Rouen",
            "Hancart, C., analyze exacte et en moyenne d'algorithmes de recherche d'un motif dans un texte, PhD thesis, University Paris 7, 1993",
        ],
        workedExample:
            'For pattern "ctaag", P[0] and P[1] differ, so k = 1 and ell = 2. At alignment 0 the gate compares "t" with the text\'s second character; when it fails the alignment moves by one, and when it passes the whole window is checked before moving by two.',
    },
};

export default module;
