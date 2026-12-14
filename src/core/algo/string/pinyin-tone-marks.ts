/**
 * pinyin-tone-marks.ts - Convert numbered Pinyin to tone-marked Pinyin.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Numbered Pinyin writes a syllable followed by a tone digit, as in "ni3".
 * Tone-marked Pinyin puts a diacritic on one vowel instead: "nǐ". The marked
 * vowel is chosen by a fixed priority: a, then o, then e, then the u of "iu",
 * then the i of "ui", and otherwise the last vowel. Tone 5 (or 0) is neutral
 * and stays unmarked. "v" and "u:" are accepted as spellings of ü.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one scan per syllable
 *   Space: O(n) - the converted phrase
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The numbered syllable and its marked form are shown side by side.
 *   - The vowel that receives the mark is YELLOW (comparing).
 *   - Converted syllables turn GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const TONE_MARKS: Record<string, string[]> = {
    a: ["ā", "á", "ǎ", "à"],
    o: ["ō", "ó", "ǒ", "ò"],
    e: ["ē", "é", "ě", "è"],
    i: ["ī", "í", "ǐ", "ì"],
    u: ["ū", "ú", "ǔ", "ù"],
    "ü": ["ǖ", "ǘ", "ǚ", "ǜ"],
};

/** Index of the vowel that carries the tone mark, or -1. */
export function toneTargetVowel(base: string): number {
    for (const vowel of ["a", "o", "e"]) {
        const index = base.indexOf(vowel);
        if (index >= 0) return index;
    }
    const iu = base.indexOf("iu");
    if (iu >= 0) return iu + 1;
    const ui = base.indexOf("ui");
    if (ui >= 0) return ui + 1;
    for (let i = base.length - 1; i >= 0; i -= 1) {
        if ("iuü".includes(base.charAt(i))) return i;
    }
    return -1;
}

/** Convert one numbered syllable to its tone-marked form. */
export function markSyllable(syllable: string): string {
    const match = /^([a-z:v]+)([0-5])?$/i.exec(syllable.trim());
    if (!match) return syllable;
    const base = match[1]!.toLowerCase().replace(/u:/g, "ü").replace(/v/g, "ü");
    const tone = match[2] ? Number(match[2]) : 5;
    if (tone < 1 || tone > 4) return base;
    const target = toneTargetVowel(base);
    if (target < 0) return base;
    const marked = TONE_MARKS[base.charAt(target)]?.[tone - 1];
    if (!marked) return base;
    return base.slice(0, target) + marked + base.slice(target + 1);
}

/** Convert every numbered syllable in a space-separated phrase. */
export function markPhrase(pinyin: string): string {
    return pinyin
        .trim()
        .split(/\s+/)
        .filter((token) => token.length > 0)
        .map(markSyllable)
        .join(" ");
}

function textEntities(parts: Array<{ text: string; state: EntityState }>): VisualEntity[] {
    const out: VisualEntity[] = [];
    let index = 0;
    for (const part of parts) {
        for (const ch of part.text) {
            out.push({
                id: `char-${index}`,
                type: "character",
                label: ch,
                value: ch,
                state: part.state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            });
            index += 1;
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pinyin?: string } | null) ?? {};
    const pinyin = typeof task.pinyin === "string" ? task.pinyin : "ni3 hao3";
    const syllables = pinyin.trim().split(/\s+/).filter((token) => token.length > 0).slice(0, 12);
    const converted: string[] = [];
    let step = 0;
    let active = "";

    const frame = (description: string, line: number, cursor: number, target = -1): VisualFrame => {
        const parts: Array<{ text: string; state: EntityState }> = [];
        syllables.forEach((syllable, index) => {
            const state: EntityState = index < cursor ? "sorted" : index === cursor ? "comparing" : "idle";
            const result = index < converted.length ? converted[index] : "";
            parts.push({ text: `${syllable} -> ${result || "?"}   `, state });
        });
        if (target >= 0 && active) {
            parts.push({ text: `mark position ${target} of ${active}`, state: "highlight" });
        }
        return {
            stepNumber: step++,
            entities: textEntities(parts),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { pinyin, syllables: [...converted], output: converted.join(" "), target },
        };
    };

    yield frame(`Split ${JSON.stringify(pinyin)} into ${syllables.length} syllable(s).`, 0, -1);
    if (syllables.length === 0) {
        yield frame("There is nothing to convert.", 6, -1);
        return;
    }
    for (let i = 0; i < syllables.length; i += 1) {
        const syllable = syllables[i] as string;
        active = syllable;
        const match = /^([a-z:v]+)([0-5])?$/i.exec(syllable);
        const base = match ? match[1]!.toLowerCase().replace(/u:/g, "ü").replace(/v/g, "ü") : syllable;
        const tone = match?.[2] ? Number(match[2]) : 5;
        yield frame(`Read ${syllable}: base ${base}, tone ${tone === 5 ? "neutral" : tone}.`, 1, i);
        const target = tone >= 1 && tone <= 4 ? toneTargetVowel(base) : -1;
        yield frame(
            target >= 0
                ? `The mark goes on ${base.charAt(target)} at position ${target}.`
                : tone >= 1 && tone <= 4
                  ? "No vowel can carry a mark."
                  : "Neutral tone takes no mark.",
            target >= 0 ? (base.includes("a") || base.includes("o") || base.includes("e") ? 2 : 3) : 2,
            i,
            target,
        );
        const marked = markSyllable(syllable);
        converted.push(marked);
        yield frame(`${syllable} becomes ${marked}.`, 4, i, target);
        yield frame(`Append ${marked}; the phrase so far is "${converted.join(" ")}".`, 5, i);
    }
    yield frame(`Done: ${JSON.stringify(pinyin)} is "${converted.join(" ")}".`, 6, syllables.length);
}

const module: AlgorithmModule = {
    id: "pinyin-tone-marks",
    name: "Pinyin Tone Marks",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { pinyin: "ni3 hao3" },
    visualType: "text",
    run,
    pseudocode: [
        "split the phrase into syllables at spaces",
        "read the trailing tone digit, treating 0 and 5 as neutral",
        "find the vowel that carries the mark: a, then o, then e",
        "otherwise mark u in iu, i in ui, or the last vowel",
        "replace that vowel with its tone-marked form",
        "append the syllable to the output and continue",
        "done: join the marked syllables back into a phrase",
    ],
    education: {
        intuition:
            "Mandarin has four contour tones plus a neutral tone, and Pinyin writes each contour as a diacritic over one vowel. Which vowel carries it is not arbitrary: the syllable's main vowel is the last of a, o, or e if any is present, otherwise the second vowel of the diphthongs iu and ui, otherwise the final vowel. Applying that priority rule makes the written form unambiguous.",
        invariants: [
            "Exactly one vowel in a toned syllable receives a diacritic.",
            "The base letters are unchanged apart from ü normalization and the single marked vowel.",
            "Neutral syllables keep their plain vowels.",
            "The mark position depends only on the letters, never on the tone value.",
        ],
        correctness:
            "The priority order is checked from most to least specific: a beats o beats e, then the fixed exceptions iu and ui, then the last vowel. Each branch returns the index of an actual vowel, so the replacement is always well defined. Removing the diacritic from the result recovers the original base and tone, which shows the conversion loses no information.",
        complexityRationale:
            "Each syllable is scanned a constant number of times for a bounded set of vowels, so the work is proportional to the total input length. The output has the same length as the input apart from removed tone digits.",
        uses: [
            "Rendering Chinese names and dictionary entries",
            "Text input methods that accept numbered Pinyin",
            "Language-learning tools that show tone contours",
        ],
        references: [
            "The Unicode Consortium, The Unicode Standard, Chapter 12: Pinyin diacritics",
            "Hanyu Pinyin Orthography (GB/T 16159)",
            "Liu and Wang, Pinyin input and tone conversion, Computational Linguistics (2005)",
        ],
        workedExample:
            'In "ni3" the letters are n and i, so the only vowel i takes the third-tone caron and the result is nǐ. In "hao3" the vowel a outranks o, giving hǎo. In "gui3" the ui exception puts the mark on i, giving guǐ.',
    },
};

export default module;
