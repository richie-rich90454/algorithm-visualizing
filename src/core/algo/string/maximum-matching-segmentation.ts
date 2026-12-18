/**
 * maximum-matching-segmentation.ts - Dictionary word segmentation.
 *
 * Forward maximum matching scans the text left to right. At each position it
 * tries the longest substring that appears in the dictionary and cuts there,
 * falling back to a single character when nothing matches. Longest-first is the
 * classic heuristic for segmenting unspaced text such as Chinese or URLs.
 *
 *   Time:  O(n · L) for text length n and longest dictionary word L
 *   Space: O(n) for the segments
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Segment {
    start: number;
    end: number;
    word: string;
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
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

/**
 * The forward maximum matching generator.
 *
 * @param input `{ text, dictionary }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; dictionary?: string[] } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "wearelearningalgorithms.").slice(
        0,
        400,
    );
    const dictionary =
        Array.isArray(task.dictionary) && task.dictionary.length > 0
            ? task.dictionary
                  .slice(0, 200)
                  .map((word) => String(word))
                  .filter((word) => word.length > 0)
            : ["we", "are", "learn", "learning", "algorithms", "algorithm", "s"];
    const known = new Set(dictionary);
    const maxWord = dictionary.reduce((longest, word) => Math.max(longest, word.length), 0);

    const segments: Segment[] = [];
    let position = 0;
    let attempt = "";
    let step = 0;

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        text.split("").forEach((char, index) => {
            const state: EntityState =
                index < position
                    ? "sorted"
                    : index >= position && index < position + Math.max(1, attempt.length)
                      ? "comparing"
                      : "idle";
            entities.push(cell(0, index, char, state));
        });
        segments.forEach((segment, row) => {
            segment.word.split("").forEach((char, offset) => {
                entities.push(cell(row + 1, segment.start + offset, char, "sorted"));
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                text,
                dictionary: dictionary.slice(),
                segments: segments.map((segment) => segment.word),
                position,
                attempt,
            },
        };
    };

    yield frame(`Segment "${text}" with a dictionary of ${dictionary.length} word(s).`, 0);
    step += 1;

    while (position < text.length) {
        attempt = "";
        yield frame(`Position ${position}: "${text.slice(position)}" remains.`, 1);
        step += 1;

        const limit = Math.min(maxWord, text.length - position);
        for (let length = limit; length >= 1; length -= 1) {
            const piece = text.slice(position, position + length);
            if (known.has(piece)) {
                attempt = piece;
                break;
            }
        }
        yield frame(
            attempt.length > 0
                ? `Longest dictionary word at ${position} is "${attempt}".`
                : `No dictionary word starts at ${position}; try the single character.`,
            2,
        );
        step += 1;

        if (attempt.length > 0) {
            const segment: Segment = {
                start: position,
                end: position + attempt.length,
                word: attempt,
            };
            segments.push(segment);
            position = segment.end;
            yield frame(`Cut "${segment.word}" and move to ${position}.`, 3);
            step += 1;
        } else {
            const char = text[position] ?? "";
            segments.push({ start: position, end: position + 1, word: char });
            position += 1;
            yield frame(`Emit "${char}" alone and move to ${position}.`, 4);
            step += 1;
        }
    }

    yield frame(
        `Return ${segments.length} segment(s): ${segments.map((segment) => segment.word).join(" | ")}.`,
        5,
    );
}

/** The maximum matching segmentation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-matching-segmentation",
    name: "Maximum Matching Segmentation",
    category: "string",
    complexity: { time: "O(n · L)", space: "O(n)" },
    defaultInput: {
        text: "wearelearningalgorithms.",
        dictionary: ["we", "are", "learn", "learning", "algorithms", "algorithm", "s"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set the position to zero and the result to empty",
        "while the position is before the end of the text",
        "try the longest dictionary word starting at the position",
        "if one fits, append it and jump past it",
        "otherwise append the single character and advance by one",
        "return the list of segments",
    ],
    education: {
        intuition:
            "When text has no spaces, a dictionary and a rule for where to cut are enough to recover words. Maximum matching bets that the longest word starting here is the right one, which handles compounds like 'learning' better than taking the short 'learn' first.",
        invariants: [
            "Segments are contiguous, non-overlapping, and cover the text consumed so far.",
            "Every multi-character segment is in the dictionary and no longer dictionary word starts at its position.",
            "The position always equals the end of the last segment.",
        ],
        correctness:
            "Each iteration consumes at least one character, so the scan terminates. The chosen cut is the longest dictionary match at that position, or one character when none exists, and the segments tile the prefix by construction. When the loop ends the position has reached the end, so the segments tile the whole text.",
        complexityRationale:
            "At each of the n positions the scan compares at most L substrings against a hash set, giving O(n · L) time. Storing the segments is linear in the text length.",
        uses: [
            "Segmenting Chinese, Japanese, and Thai text without spaces",
            "Splitting camelCase or run-together identifiers",
            "Parsing URLs and log fields into tokens",
        ],
        references: [
            "Wong and Chan, Chinese word segmentation, Computational Linguistics, 1996",
            "Jurafsky and Martin, Speech and Language Processing, tokenization chapter",
        ],
        workedExample:
            'For "wearelearningalgorithms." the scan cuts "we", "are", "learning" (longer than "learn"), "algorithms", and finally the unmatched "." as a single character.',
    },
};

export default module;
