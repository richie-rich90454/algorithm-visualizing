/**
 * kangaroo-approximate-matching.ts - Approximate matching by jumping matches.
 *
 * The kangaroo method finds every text alignment of the pattern with at most
 * k mismatches. At an alignment it computes the longest common extension
 * (LCE) from the current position: the run of equal characters. It jumps over
 * that run, spends one unit of the mismatch budget on the next character, and
 * extends again. After at most k + 1 extensions the alignment is accepted or
 * abandoned. With constant-time LCE queries the whole scan is O(n * k).
 *
 *   Time:  O(n * m * k) here with direct LCE scans; O(n * k) with LCE queries
 *   Space: O(m) for the pattern
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build one character entity per text character with per-index states.
 *
 * @param text The text to display.
 * @param states Optional index to state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The kangaroo approximate matching generator.
 *
 * @param input `{ text, pattern, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string; k?: number } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "GATTACAGATTACA").slice(0, 200);
    const pattern = (typeof task.pattern === "string" ? task.pattern : "GATACA").slice(0, 100);
    const k =
        typeof task.k === "number" && !Number.isNaN(task.k) ? Math.max(0, Math.floor(task.k)) : 1;

    const n = text.length;
    const m = pattern.length;
    const hits: number[] = [];
    let lceCalls = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Approximate search for "${pattern}" with at most ${k} mismatch(es).`,
        codeLineNumber: 0,
        layout: "text",
        meta: { pattern, k, lceCalls: 0, hits: [...hits] },
    };
    step += 1;

    if (m === 0 || m > n) {
        yield {
            stepNumber: step,
            entities: makeText(text),
            edges: [],
            description:
                m === 0
                    ? "The pattern is empty, so there is nothing to match."
                    : "The pattern is longer than the text.",
            codeLineNumber: 6,
            layout: "text",
            meta: { k, lceCalls, hits: [] },
        };
        return;
    }

    for (let i = 0; i + m <= n; i += 1) {
        const windowStates = new Map<number, EntityState>();
        for (let j = 0; j < m; j += 1) windowStates.set(i + j, "visited");
        yield {
            stepNumber: step,
            entities: makeText(text, windowStates),
            edges: [],
            description: `Starting alignment ${i}: "${text.slice(i, i + m)}" versus "${pattern}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { alignment: i, mismatches: 0, lceCalls, hits: [...hits] },
        };
        step += 1;

        let pos = 0;
        let mismatches = 0;
        let completed = false;
        while (pos < m) {
            let lce = 0;
            while (pos + lce < m && text[i + pos + lce] === pattern[pos + lce]) lce += 1;
            lceCalls += 1;

            const extensionStates = new Map<number, EntityState>();
            for (let j = 0; j < m; j += 1) {
                if (j < pos) extensionStates.set(i + j, "sorted");
                else if (j < pos + lce) extensionStates.set(i + j, "highlight");
                else extensionStates.set(i + j, j === pos + lce ? "comparing" : "idle");
            }
            yield {
                stepNumber: step,
                entities: makeText(text, extensionStates),
                edges: [],
                description: `Common extension from ${pos}: ${lce} matching character(s).`,
                codeLineNumber: 2,
                layout: "text",
                meta: { alignment: i, position: pos, lce, mismatches, lceCalls, hits: [...hits] },
            };
            step += 1;

            pos += lce;
            if (pos >= m) {
                completed = true;
                break;
            }

            mismatches += 1;
            const mismatchStates = new Map<number, EntityState>();
            for (let j = 0; j < m; j += 1) {
                if (j < pos) mismatchStates.set(i + j, "sorted");
                else if (j === pos) mismatchStates.set(i + j, "error");
                else mismatchStates.set(i + j, "idle");
            }
            if (mismatches > k) {
                yield {
                    stepNumber: step,
                    entities: makeText(text, mismatchStates),
                    edges: [],
                    description: `Mismatch at ${pos} exhausts the budget of ${k}; abandoning alignment ${i}.`,
                    codeLineNumber: 4,
                    layout: "text",
                    meta: { alignment: i, mismatches, lceCalls, hits: [...hits] },
                };
                step += 1;
                break;
            }
            yield {
                stepNumber: step,
                entities: makeText(text, mismatchStates),
                edges: [],
                description: `Mismatch at ${pos}: spending one unit, ${k - mismatches} left.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { alignment: i, mismatches, lceCalls, hits: [...hits] },
            };
            step += 1;
            pos += 1;
            if (pos >= m) {
                completed = true;
                break;
            }
        }

        if (completed) {
            hits.push(i);
            const hitStates = new Map<number, EntityState>();
            for (let j = 0; j < m; j += 1) hitStates.set(i + j, "sorted");
            yield {
                stepNumber: step,
                entities: makeText(text, hitStates),
                edges: [],
                description: `Alignment ${i} consumed the whole pattern with ${mismatches} mismatch(es).`,
                codeLineNumber: 5,
                layout: "text",
                meta: { alignment: i, mismatches, lceCalls, hits: [...hits] },
            };
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const start of hits) {
        for (let j = 0; j < m; j += 1) finalStates.set(start + j, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeText(text, finalStates),
        edges: [],
        description:
            hits.length === 0
                ? `No alignment within ${k} mismatch(es).`
                : `Alignments within ${k} mismatch(es): ${hits.join(", ")}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { k, lceCalls, hits },
    };
}

/** The kangaroo approximate matching module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most of a candidate alignment is identical, so comparing it one character at a time wastes work. The kangaroo method asks how far the match extends, jumps straight over that whole run, and only then deals with a single mismatch. Each jump costs one extension query and each mismatch costs one unit of the budget, so an alignment is settled after at most k + 1 jumps.",
        invariants: [
            "The first pos characters of the window have been checked.",
            "mismatches counts the mismatches seen so far in this alignment.",
            "An alignment is abandoned as soon as mismatches exceeds k.",
            "An alignment is accepted only after the whole pattern is consumed.",
        ],
        correctness:
            "The extension query returns the maximal run of equal characters from pos, so every character inside the run agrees and the character just after it, if any, differs. Spending one mismatch and advancing by one therefore skips exactly one disagreeing position. After at most k + 1 runs either the pattern is exhausted, which means at most k mismatches, or the budget is exceeded, which means more than k. Every alignment is examined, so the reported set is exact.",
        complexityRationale:
            "There are n - m + 1 alignments. Each performs at most k + 1 extension queries and advances the position by at least one per mismatch. With constant-time LCE queries the cost is O(n * k). This implementation scans the extension directly, so a query costs up to O(m) and the total is O(n * m * k). Space is O(m) for the pattern.",
        uses: [
            "Approximate string search with a small error budget",
            "Read alignment in genomics when few errors are expected",
            "Spell checking and fuzzy search with edit limits",
        ],
        references: [
            "Landau and Vishkin, Fast Parallel and Serial Approximate String Matching, Journal of Algorithms 10 (1989)",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Chapter 12",
        ],
        workedExample:
            'Text "GATTACA", pattern "GATACA", k = 1. The extension from 0 matches "GAT", stops at the mismatch T versus A, spends the budget, and the next extension matches "CA". The pattern is consumed with one mismatch, so the alignment is accepted.',
    },
    id: "kangaroo-approximate-matching",
    name: "Kangaroo Approximate Matching",
    category: "string",
    complexity: { time: "O(n * m * k)", space: "O(m)" },
    defaultInput: { text: "GATACAGATTACA", pattern: "GATACA", k: 1 },
    visualType: "text",
    run,
    pseudocode: [
        "read the text, the pattern, and the mismatch budget k",
        "for each alignment of the pattern",
        "extend through matching characters with a common-extension scan",
        "when a mismatch is found, spend one unit of the budget",
        "stop the alignment once the budget is exhausted",
        "record the alignment when the whole pattern was consumed",
        "done: report every alignment within k mismatches",
    ],
};

export default module;
