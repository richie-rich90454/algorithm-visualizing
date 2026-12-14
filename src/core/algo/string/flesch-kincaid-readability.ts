/**
 * flesch-kincaid-readability.ts - Flesch Reading Ease and Flesch-Kincaid grade.
 *
 * Both scores depend only on three counts: words, sentences, and syllables.
 * The text is scanned once, syllables are estimated from vowel groups with
 * two common corrections, and the two formulas are evaluated at the end.
 *
 *   Time:  O(n) for n characters of text
 *   Space: O(n) for the extracted words
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const VOWEL_GROUP = /[aeiouy]+/g;

function wordsOf(text: string): string[] {
    return text
        .split(/\s+/)
        .map((token) => token.replace(/[^A-Za-z]/g, ""))
        .filter((token) => token.length > 0);
}

function syllablesOf(word: string): number {
    const w = word.toLowerCase().replace(/[^a-z]/g, "");
    if (w.length === 0) return 0;
    if (w.length <= 3) return 1;
    let count = (w.match(VOWEL_GROUP) ?? []).length;
    if (w.endsWith("e")) count -= 1;
    if (w.endsWith("le") && !/[aeiouy]le$/.test(w)) count += 1;
    return Math.max(1, count);
}

function readingEase(words: number, sentences: number, syllables: number): number {
    if (words === 0 || sentences === 0) return 0;
    return 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
}

function gradeLevel(words: number, sentences: number, syllables: number): number {
    if (words === 0 || sentences === 0) return 0;
    return 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.";
    const words = wordsOf(text);
    const marks = text.match(/[.!?]+(?=\s|$)/g) ?? [];
    const sentences = words.length === 0 ? 0 : Math.max(1, marks.length);
    let totalSyllables = 0;
    let processed = 0;
    let current = "";
    let currentGroups: string[] = [];
    let step = 0;

    const frame = (description: string, line: number, extra: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        words.forEach((word, index) => {
            const state: EntityState = index === processed ? "active" : index < processed ? "sorted" : "idle";
            entities.push(cell(0, index, word, state));
        });
        entities.push(cell(1, 0, `words ${processed}`, "sorted"));
        entities.push(cell(1, 1, `sentences ${sentences}`, "idle"));
        entities.push(cell(1, 2, `syllables ${totalSyllables}`, "sorted"));
        currentGroups.forEach((group, index) => entities.push(cell(2, index, group, "highlight")));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                word: current,
                syllables: currentGroups.length,
                words: processed,
                sentences,
                totalSyllables,
                ease: readingEase(processed, sentences, totalSyllables),
                grade: gradeLevel(processed, sentences, totalSyllables),
                ...extra,
            },
        };
    };

    yield frame("Count the words and sentence-ending marks, then start at zero syllables.", 0, { text });
    step += 1;

    for (let index = 0; index < words.length; index += 1) {
        const word = words[index] ?? "";
        current = word;
        processed = index;
        yield frame(`Take the next word "${word}".`, 1);
        step += 1;

        currentGroups = word.toLowerCase().match(VOWEL_GROUP) ?? [];
        yield frame(`"${word}" has ${currentGroups.length} vowel group(s) ${currentGroups.join(", ") || "none"}.`, 2);
        step += 1;

        const counted = syllablesOf(word);
        currentGroups = [`${counted}`];
        yield frame(`After the silent-e and consonant-le corrections "${word}" counts as ${counted} syllable(s).`, 3);
        step += 1;

        totalSyllables += counted;
        processed = index + 1;
        yield frame(`Running totals: ${processed} word(s), ${totalSyllables} syllable(s).`, 4);
        step += 1;
    }

    const ease = readingEase(words.length, sentences, totalSyllables);
    const grade = gradeLevel(words.length, sentences, totalSyllables);
    current = "";
    currentGroups = [];
    processed = words.length;
    yield frame(`Reading ease = 206.835 - 1.015 x ${(words.length / Math.max(1, sentences)).toFixed(3)} - 84.6 x ${(totalSyllables / Math.max(1, words.length)).toFixed(3)} = ${ease.toFixed(3)}.`, 5, { ease });
    step += 1;
    yield frame(`Grade level = 0.39 x ${(words.length / Math.max(1, sentences)).toFixed(3)} + 11.8 x ${(totalSyllables / Math.max(1, words.length)).toFixed(3)} - 15.59 = ${grade.toFixed(3)}.`, 6, { grade });
    step += 1;
    yield frame(`Done: ${words.length} word(s), ${sentences} sentence(s), ${totalSyllables} syllable(s), ease ${ease.toFixed(1)}, grade ${grade.toFixed(1)}.`, 7, { ease, grade });
}

const module: AlgorithmModule = {
    id: "flesch-kincaid-readability",
    name: "Flesch-Kincaid Readability",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs." },
    visualType: "grid",
    run,
    pseudocode: [
        "split the text into words and count sentence-ending marks",
        "for each word",
        "count its syllables as vowel groups",
        "subtract a silent final e and add a consonant-le syllable",
        "add the word and its syllables to the totals",
        "compute reading ease from average sentence and word lengths",
        "compute the grade level from the same averages",
        "done: report both scores",
    ],
    education: {
        intuition:
            "Long sentences and long words make text harder to read. Flesch Reading Ease subtracts weighted averages of words per sentence and syllables per word from a constant, so a higher score means easier text. The Flesch-Kincaid grade level uses the same two averages but maps them onto a US school grade, which is why the two scores move together but on different scales.",
        invariants: [
            "Every word contributes exactly one to the word count and at least one to the syllable count.",
            "The sentence count is at least one whenever the text has any words.",
            "Both scores depend on the text only through the three totals.",
        ],
        correctness:
            "The formulas are definitions, so the only source of error is the counts. Splitting on whitespace after stripping punctuation recovers exactly the alphabetic tokens, and terminal punctuation groups recover the sentences. The syllable estimate is a heuristic, not a theorem: vowel groups approximate syllable nuclei, a silent final e removes one, and a consonant followed by le adds the syllable that the e hid. The test suite checks the estimate on words whose syllable counts are unambiguous.",
        complexityRationale:
            "The text is split and each token is scanned a constant number of times, so the work is linear in the number of characters. Storing the token list and the per-word groups is linear in the text length; the running totals are constant.",
        uses: [
            "Grading textbooks and documentation for a target audience",
            "Checking that error messages and legal notices stay readable",
            "Comparing drafts of an article before publishing",
        ],
        references: [
            "Flesch, R. A New Readability Yardstick, Journal of Applied Psychology 32(3), 1948",
            "Kincaid, J. P., Fishburne, R. P., Rogers, R. L., and Chissom, B. S. Derivation of New Readability Formulas, Naval Technical Training Command, 1975",
            "Klare, G. R. The Measurement of Readability, Iowa State University Press, 1963",
        ],
        workedExample:
            "The cat sat on the mat has 6 words, 1 sentence, and 6 syllables. Reading ease is 206.835 - 1.015 x 6 - 84.6 x 1 = 116.145, very easy. The grade level is 0.39 x 6 + 11.8 x 1 - 15.59 = -1.45, below first grade, which is the expected result for a six one-syllable-word sentence.",
    },
};

export default module;
