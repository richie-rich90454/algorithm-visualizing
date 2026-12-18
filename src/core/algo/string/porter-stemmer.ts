/**
 * porter-stemmer.ts – Porter Stemmer.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(n)", space: "O(1)"
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function tx(t: string, st: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(t).map((c) => {
        const i = Number((c.metadata as Record<string, unknown>)["index"]);
        return { ...c, state: st.get(i) ?? "idle" };
    });
}
function stAt(pos: number[], s: EntityState): Map<number, EntityState> {
    return new Map(pos.map((p) => [p, s] as [number, EntityState]));
}

/** True when the letter at `index` is a consonant (y alternates by position). */
function isConsonant(word: string, index: number): boolean {
    const ch = word[index] ?? "";
    if ("aeiou".includes(ch)) return false;
    if (ch === "y") return index === 0 ? true : !isConsonant(word, index - 1);
    return true;
}

/** The measure m of a stem: the number of vowel-consonant sequences. */
function measure(word: string): number {
    let m = 0;
    let i = 0;
    // Leading consonants are not part of any VC sequence.
    while (i < word.length && isConsonant(word, i)) i += 1;
    while (i < word.length) {
        while (i < word.length && !isConsonant(word, i)) i += 1;
        if (i >= word.length) break;
        while (i < word.length && isConsonant(word, i)) i += 1;
        m += 1;
    }
    return m;
}

/** Whether the stem contains at least one vowel. */
function hasVowel(word: string): boolean {
    for (let i = 0; i < word.length; i += 1) if (!isConsonant(word, i)) return true;
    return false;
}

/** Whether the word ends in consonant-vowel-consonant with a final letter other than w, x, y. */
function endsWithCvc(word: string): boolean {
    if (word.length < 3) return false;
    const i = word.length - 1;
    return (
        isConsonant(word, i - 2) &&
        !isConsonant(word, i - 1) &&
        isConsonant(word, i) &&
        !"wxy".includes(word[i] ?? "")
    );
}

/** Step 2 suffix mappings, longest suffix first so the first match is the right one. */
const STEP2: Array<[string, string]> = [
    ["ational", "ate"],
    ["tional", "tion"],
    ["enci", "ence"],
    ["anci", "ance"],
    ["izer", "ize"],
    ["abli", "able"],
    ["alli", "al"],
    ["entli", "ent"],
    ["eli", "e"],
    ["ousli", "ous"],
    ["ization", "ize"],
    ["ation", "ate"],
    ["ator", "ate"],
    ["alism", "al"],
    ["iveness", "ive"],
    ["fulness", "ful"],
    ["ousness", "ous"],
    ["aliti", "al"],
    ["iviti", "ive"],
    ["biliti", "ble"],
    ["logi", "log"],
];

/** Step 3 suffix mappings. */
const STEP3: Array<[string, string]> = [
    ["icate", "ic"],
    ["ative", ""],
    ["alize", "al"],
    ["iciti", "ic"],
    ["ical", "ic"],
    ["ful", ""],
    ["ness", ""],
];

/** Step 4 suffixes, longest first; `ion` only follows s or t. */
const STEP4 = [
    "al",
    "ance",
    "ence",
    "er",
    "ic",
    "able",
    "ible",
    "ant",
    "ement",
    "ment",
    "ent",
    "ion",
    "ou",
    "ism",
    "ate",
    "iti",
    "ous",
    "ive",
    "ize",
];

interface StemStage {
    word: string;
    note: string;
    line: number;
}

/** Run the full Porter algorithm, recording the word after every step. */
function stemStages(input: string): StemStage[] {
    let s = input.toLowerCase();
    const stages: StemStage[] = [{ word: s, note: `Start from "${s}".`, line: 0 }];

    // Step 1a: plurals.
    if (s.endsWith("sses")) s = s.slice(0, -2);
    else if (s.endsWith("ies")) s = s.slice(0, -2);
    else if (s.endsWith("ss")) {
        // keep
    } else if (s.endsWith("s")) s = s.slice(0, -1);
    stages.push({ word: s, note: "Step 1a: strip plural sses, ies, s (keep ss).", line: 0 });

    // Step 1b: past participles and gerunds.
    let changed = false;
    if (s.endsWith("eed")) {
        if (measure(s.slice(0, -3)) > 0) s = s.slice(0, -1);
    } else if (s.endsWith("ed") && hasVowel(s.slice(0, -2))) {
        s = s.slice(0, -2);
        changed = true;
    } else if (s.endsWith("ing") && hasVowel(s.slice(0, -3))) {
        s = s.slice(0, -3);
        changed = true;
    }
    if (changed) {
        if (s.endsWith("at") || s.endsWith("bl") || s.endsWith("iz")) s += "e";
        else if (
            s.length >= 2 &&
            s[s.length - 1] === s[s.length - 2] &&
            isConsonant(s, s.length - 1)
        ) {
            if (!"lsz".includes(s[s.length - 1] ?? "")) s = s.slice(0, -1);
        } else if (measure(s) === 1 && endsWithCvc(s)) s += "e";
    }
    stages.push({
        word: s,
        note: "Step 1b: handle eed, ed, ing with vowel and measure checks.",
        line: 1,
    });

    // Step 1c: final y.
    if (s.endsWith("y") && hasVowel(s.slice(0, -1))) s = `${s.slice(0, -1)}i`;
    stages.push({ word: s, note: "Step 1c: change a final y to i after a vowel.", line: 2 });

    // Step 2.
    for (const [suffix, replacement] of STEP2) {
        if (s.endsWith(suffix)) {
            if (measure(s.slice(0, -suffix.length)) > 0)
                s = s.slice(0, -suffix.length) + replacement;
            break;
        }
    }
    stages.push({ word: s, note: "Step 2: map derivational suffixes when m > 0.", line: 3 });

    // Step 3.
    for (const [suffix, replacement] of STEP3) {
        if (s.endsWith(suffix)) {
            if (measure(s.slice(0, -suffix.length)) > 0)
                s = s.slice(0, -suffix.length) + replacement;
            break;
        }
    }
    stages.push({
        word: s,
        note: "Step 3: map -icate, -ative, -alize, ... when m > 0.",
        line: 3,
    });

    // Step 4.
    for (const suffix of STEP4) {
        if (s.endsWith(suffix)) {
            if (suffix === "ion" && !/[st]$/.test(s.slice(0, -3))) break;
            if (measure(s.slice(0, -suffix.length)) > 1) s = s.slice(0, -suffix.length);
            break;
        }
    }
    stages.push({
        word: s,
        note: "Step 4: delete -al, -ance, -ent, -ion, ... when m > 1.",
        line: 4,
    });

    // Step 5a: final e.
    if (s.endsWith("e")) {
        const trimmed = s.slice(0, -1);
        const m = measure(trimmed);
        if (m > 1 || (m === 1 && !endsWithCvc(trimmed))) s = trimmed;
    }
    // Step 5b: double l.
    if (s.endsWith("ll") && measure(s) > 1) s = s.slice(0, -1);
    stages.push({
        word: s,
        note: "Step 5: drop a final e or one of a double l by measure.",
        line: 4,
    });

    return stages;
}

/** The final stem of a word. */
function stem(w: string): string {
    const stages = stemStages(w);
    return (stages[stages.length - 1] as StemStage).word;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { word?: string } | null) ?? {};
    const word = t.word ?? "caresses";
    let step = 0;
    const F = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { comparisons: 0, matches: [], ...meta },
    });
    yield F(tx(word), `Porter stem("${word}").`, 0);
    step += 1;
    for (const stage of stemStages(word)) {
        const highlight =
            stage.word.length > 0 ? stAt([stage.word.length - 1], "comparing") : new Map();
        yield F(tx(stage.word, highlight), stage.note, stage.line, { stem: stage.word });
        step += 1;
    }
    const finalStem = stem(word);
    yield F(
        tx(
            finalStem,
            stAt(
                finalStem.split("").map((_, i) => i),
                "sorted",
            ),
        ),
        `Stemming complete: "${word}" stems to "${finalStem}".`,
        4,
        { stem: finalStem },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Porter stemmer reduces English words to a common base by sequentially stripping and simplifying suffixes. Its steps handle plurals, past and progressive endings, and several derivational suffixes, each guarded by conditions on the word's structure.",
        invariants: [
            "Each step transforms the word deterministically and preserves the leading portion of the stem.",
            "Suffix rules are applied in a fixed order with conditions such as the presence of a vowel in the preceding part.",
        ],
        correctness:
            "The ordered rules encode standard English morphology, for example caresses to caress and ponies to poni, and ed and ing are removed only after a vowel. Each later step fires only when the measure m of the remaining stem satisfies its threshold (m > 0 for steps 2 and 3, m > 1 for step 4), which is exactly the condition in Porter's specification that keeps short stems from being over-stripped. Because the rules are conservative and ordered, related words collapse to the same stem, improving retrieval recall.",
        complexityRationale:
            "Each step scans the word at most once to compute its measure, and the word only shrinks, so stemming is O(n) time with O(1) auxiliary space.",
        uses: [
            "Normalizing terms in information retrieval and search engines",
            "Clustering morphologically related words",
            "Preprocessing for text classification",
        ],
        references: [
            "Porter, An Algorithm for Suffix Stripping, 1980",
            "The official Porter stemmer specification",
        ],
        workedExample:
            '"caresses" ends in "sses" so step 1a gives "caress"; "cats" loses the trailing "s" to become "cat"; "feeding" drops "ing" after the vowel e to become "feed"; "relational" maps -ational to -ate in step 2, and step 5a then drops the final e because the measure of "relat" is 2, giving "relat".',
    },
    id: "porter-stemmer",
    name: "Porter Stemmer",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { word: "caresses" },
    visualType: "text",
    run,
    pseudocode: [
        "strip plural endings like sses and ies",
        "remove past participles ed and ing with vowel check, then repair at, bl, iz, double consonants, and cvc stems",
        "turn a final y into i when the stem contains a vowel",
        "apply the step 2 and step 3 suffix mappings when the stem measure exceeds 0",
        "apply step 4 suffixes when the measure exceeds 1, then drop a final e or one of a double l by measure; report the stemmed word",
    ],
};

export default module;
