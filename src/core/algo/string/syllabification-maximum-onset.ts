/**
 * syllabification-maximum-onset.ts – Syllabification by the Maximum Onset Principle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a written word, the algorithm finds its vowel nuclei and then decides
 * where each syllable boundary falls. When a consonant cluster sits between two
 * nuclei, the maximum onset principle gives as many of those consonants as
 * possible to the next syllable, as long as the result is a legal English
 * onset. The leftover consonants become the coda of the previous syllable.
 *
 * The module models written vowels, treats `u` after `q` as part of the onset,
 * and lets `y` act as a vowel when it is the only vowel-like letter or when it
 * ends the word after a consonant. Silent letters are not modeled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k) for a word of n letters and onset clusters of length k
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A vowel nucleus is YELLOW (comparing).
 *   - The consonant cluster under consideration is PINK (highlight).
 *   - A legal onset candidate is GREEN (sorted).
 *   - An illegal candidate is RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text to display.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

const WRITTEN_VOWELS = new Set(["a", "e", "i", "o", "u"]);

/** Common two- and three-letter English onsets. */
const ONSETS_TWO = new Set([
    "bl", "br", "ch", "cl", "cr", "dr", "dw", "fl", "fr", "gl", "gr", "kl", "kn",
    "kr", "kw", "ph", "pl", "pr", "qu", "sc", "sh", "sk", "sl", "sm", "sn", "sp",
    "sq", "st", "sw", "th", "tr", "tw", "wh", "wr",
]);
const ONSETS_THREE = new Set(["chr", "phr", "sch", "scr", "shr", "spl", "spr", "squ", "str", "thr"]);

/**
 * Decide whether a consonant cluster can start an English syllable.
 *
 * @param cluster The candidate onset.
 * @returns True when the cluster is a legal onset.
 */
function isLegalOnset(cluster: string): boolean {
    if (cluster.length === 0) {
        return true;
    }
    if (cluster.length === 1) {
        return /[bcdfghjklmnpqrstvwxyz]/.test(cluster);
    }
    if (cluster.length === 2) {
        return ONSETS_TWO.has(cluster);
    }
    if (cluster.length === 3) {
        return ONSETS_THREE.has(cluster);
    }
    return false;
}

/**
 * Decide whether a letter at an index acts as a vowel nucleus.
 *
 * @param word The lowercase word.
 * @param index The letter index.
 * @returns True when the letter is a nucleus.
 */
function isNucleus(word: string, index: number): boolean {
    const char = word[index] ?? "";
    if (WRITTEN_VOWELS.has(char)) {
        return !(char === "u" && word[index - 1] === "q");
    }
    if (char !== "y") {
        return false;
    }
    const hasOtherVowel = [...word].some((letter) => WRITTEN_VOWELS.has(letter));
    if (!hasOtherVowel) {
        return true;
    }
    return index === word.length - 1 && !WRITTEN_VOWELS.has(word[index - 1] ?? "");
}

/**
 * The syllabification generator.
 *
 * @param input `{ word }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { word?: string } | null) ?? {};
    const raw = typeof task.word === "string" ? task.word : "constructor";
    const word = raw.toLowerCase().replace(/[^a-z]/g, "") || "constructor";

    let step = 0;
    const frame = (
        text: string,
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    yield frame(word, `Read the word "${word}".`, 0, new Map(), { length: word.length });
    step += 1;

    // Nuclei.
    const nuclei: number[] = [];
    for (let i = 0; i < word.length; i += 1) {
        if (isNucleus(word, i)) {
            nuclei.push(i);
        }
    }
    const nucleusStates = new Map<number, EntityState>();
    for (const index of nuclei) {
        nucleusStates.set(index, "comparing");
    }
    yield frame(
        word,
        nuclei.length > 0
            ? `Vowel nuclei at ${nuclei.join(", ")}.`
            : "No vowel nucleus was found, so the word is one syllable.",
        1,
        nucleusStates,
        { nuclei: nuclei.length },
    );
    step += 1;

    if (nuclei.length <= 1) {
        const onlyStates = new Map<number, EntityState>();
        for (let i = 0; i < word.length; i += 1) {
            onlyStates.set(i, "sorted");
        }
        yield frame(word, "A single nucleus means no internal boundary is needed.", 2, onlyStates, { syllables: 1 });
        step += 1;
        yield frame(word, "Attach all remaining letters to the only syllable.", 6, onlyStates, { syllables: 1 });
        step += 1;
        yield frame(`[${word}]`, `Done: [${word}].`, 7, onlyStates, { syllables: 1, split: word });
        return;
    }

    // Leading consonants form the first onset.
    const onsets: string[] = [word.slice(0, nuclei[0])];
    const codas: string[] = [];
    const leadingStates = new Map<number, EntityState>();
    for (let i = 0; i < (nuclei[0] ?? 0); i += 1) {
        leadingStates.set(i, "highlight");
    }
    yield frame(
        word,
        `The leading consonants "${onsets[0]}" form the first onset.`,
        2,
        leadingStates,
        { onset: onsets[0] ?? "" },
    );
    step += 1;

    // Split each inter-nucleus cluster.
    for (let n = 0; n + 1 < nuclei.length; n += 1) {
        const left = nuclei[n] ?? 0;
        const right = nuclei[n + 1] ?? left;
        const cluster = word.slice(left + 1, right);
        const clusterStates = new Map<number, EntityState>();
        for (let i = left + 1; i < right; i += 1) {
            clusterStates.set(i, "highlight");
        }
        yield frame(
            word,
            cluster.length > 0
                ? `Cluster "${cluster}" sits between nuclei ${left} and ${right}.`
                : `No consonants between nuclei ${left} and ${right}.`,
            3,
            clusterStates,
            { cluster, left, right },
        );
        step += 1;

        // Try the longest non-empty suffix first, then fall back to no onset.
        let keep = cluster.length;
        for (let k = 0; k < cluster.length; k += 1) {
            const candidate = cluster.slice(k);
            const legal = isLegalOnset(candidate);
            const candidateStates = new Map<number, EntityState>();
            for (let i = left + 1 + k; i < right; i += 1) {
                candidateStates.set(i, legal ? "sorted" : "error");
            }
            yield frame(
                word,
                `Try onset "${candidate}": ${legal ? "legal" : "not a legal English onset"}.`,
                4,
                candidateStates,
                { candidate, legal, kept: legal ? candidate.length : 0 },
            );
            step += 1;
            if (legal) {
                keep = k;
                break;
            }
        }
        if (keep === cluster.length) {
            yield frame(
                word,
                "No consonant suffix is a legal onset, so the whole cluster stays as the coda.",
                4,
                new Map(),
                { candidate: "", legal: true, kept: 0 },
            );
            step += 1;
        }

        const coda = cluster.slice(0, keep);
        const onset = cluster.slice(keep);
        codas.push(coda);
        onsets.push(onset);
        const assignStates = new Map<number, EntityState>();
        for (let i = left + 1; i < left + 1 + keep; i += 1) {
            assignStates.set(i, "active");
        }
        for (let i = left + 1 + keep; i < right; i += 1) {
            assignStates.set(i, "sorted");
        }
        yield frame(
            word,
            `Coda "${coda}" stays left; onset "${onset}" moves right.`,
            5,
            assignStates,
            { coda, onset },
        );
        step += 1;
    }

    // Trailing consonants.
    const lastNucleus = nuclei[nuclei.length - 1] ?? word.length - 1;
    const trailing = word.slice(lastNucleus + 1);
    codas.push(trailing);
    const trailingStates = new Map<number, EntityState>();
    for (let i = lastNucleus + 1; i < word.length; i += 1) {
        trailingStates.set(i, "highlight");
    }
    yield frame(
        word,
        `The trailing consonants "${trailing}" form the last coda.`,
        6,
        trailingStates,
        { coda: trailing },
    );
    step += 1;

    // Assemble.
    const syllables: string[] = [];
    for (let i = 0; i < nuclei.length; i += 1) {
        const onset = onsets[i] ?? "";
        const nucleus = word[nuclei[i] ?? 0] ?? "";
        const coda = codas[i] ?? "";
        syllables.push(`${onset}${nucleus}${coda}`);
    }
    const joined = syllables.join("-");
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < joined.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(
        joined,
        `Done: ${syllables.length} syllable${syllables.length === 1 ? "" : "s"} – ${joined}.`,
        7,
        finalStates,
        { syllables: syllables.length, split: joined },
    );
}

/** The syllabification module, registered with the engine. */
const module: AlgorithmModule = {
    id: "syllabification-maximum-onset",
    name: "Syllabification (Maximum Onset)",
    category: "string",
    complexity: { time: "O(n * k)", space: "O(n)" },
    defaultInput: { word: "constructor" },
    visualType: "text",
    run,
    pseudocode: [
        "read the word and lowercase it",
        "mark every vowel nucleus (u after q is skipped)",
        "start the first syllable's onset with the leading consonants",
        "for each pair of adjacent nuclei, take the consonants between them",
        "find the longest suffix of that cluster that is a legal English onset",
        "give that suffix to the next syllable and the rest to the previous coda",
        "attach the trailing consonants to the last syllable's coda",
        "done: join the syllables",
    ],
    education: {
        intuition:
            "Speakers prefer syllables that begin with a consonant rather than end with one, so when consonants sit between two vowels they are pushed right as far as English phonotactics allows. The maximum onset principle formalizes that preference: try the whole cluster as an onset, then one letter shorter, and so on until the onset is legal. Whatever remains stays as the coda on the left.",
        invariants: [
            "Concatenating the syllables reproduces the word exactly.",
            "Every syllable contains exactly one nucleus.",
            "Each chosen onset is a legal English onset, and no longer suffix of the same cluster is legal.",
        ],
        correctness:
            "Each inter-nucleus cluster is split once, and the loop takes the longest legal suffix, so it realizes the maximum onset principle by construction. The leading and trailing consonants are attached to the first onset and last coda, and every letter belongs to exactly one of onset, nucleus, or coda, so the syllables concatenate back to the word.",
        complexityRationale:
            "For each of the O(n) clusters the algorithm tests at most k suffixes, and each legality test is a constant-time set lookup, giving O(n * k). The word, nucleus list, and syllable pieces each hold O(n) characters.",
        uses: [
            "Hyphenation and line-breaking heuristics",
            "Text-to-speech and pronunciation dictionaries",
            "Readability scoring and language teaching tools",
        ],
        references: [
            "Kahn, Syllable-Based Generalizations in English Phonology, MIT dissertation, 1976",
            "Selkirk, The Syllable, in The Structure of Phonological Representations, 1982",
        ],
        workedExample:
            'For "constructor" the nuclei are o, u, o. The cluster "nstr" between o and u yields the legal onset "str", leaving coda "n": con-struc-tor.',
    },
};

export default module;
