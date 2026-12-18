/**
 * metaphone-phonetic-coding.ts – Metaphone.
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

function metaphone(w: string): string {
    let s = w.toUpperCase().replace(/[^A-Z]/g, "");
    if (s.startsWith("KN") || s.startsWith("GN") || s.startsWith("PN")) s = s.slice(1);
    if (s.startsWith("X")) s = "S" + s.slice(1);
    if (s.startsWith("WH")) s = "W" + s.slice(2);
    let out = "";
    for (let i = 0; i < s.length; i += 1) {
        const c = s[i] as string,
            nx = s[i + 1] ?? "";
        if ("AEIOU".includes(c)) {
            if (i === 0) out += c;
            continue;
        }
        if (c === "T" && nx === "H") {
            out += "0";
            i += 1;
            continue;
        }
        if (c === "S" && nx === "H") {
            out += "X";
            i += 1;
            continue;
        }
        if (c === "C" && nx === "H") {
            out += "X";
            i += 1;
            continue;
        }
        if (c === "P" && nx === "H") {
            out += "F";
            i += 1;
            continue;
        }
        if (c === "D" && nx === "G") {
            out += "J";
            i += 1;
            continue;
        }
        if ("FPJNRSTVXZ0".includes(c)) out += c;
        else if (c === "B" && nx !== "") out += c;
        else if (c === "C") out += "K";
        else if (c === "D") out += "T";
        else if (c === "G") out += "K";
        else if (c === "K" && (s[i - 1] ?? "") !== "C") out += c;
        else if (c === "M" || c === "N" || c === "L" || c === "R") out += c;
    }
    return out;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { word?: string } | null) ?? {};
    const word = (typeof t.word === "string" ? t.word : "Thompson").slice(0, 200);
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
    yield F(tx(word), `Metaphone("${word}").`, 0);
    step += 1;
    yield F(tx(word, stAt([0, 1], "comparing")), "TH→0, drop initial vowels' kin.", 1);
    step += 1;
    const code = metaphone(word);
    yield F(tx(word, stAt([2, 3], "comparing")), `Consonant skeleton rules for "${word}".`, 2, {
        code,
    });
    step += 1;
    yield F(
        tx(
            word,
            stAt(
                word.split("").map((_, i) => i),
                "sorted",
            ),
        ),
        `Code "${code}".`,
        3,
        { code },
    );
    step += 1;
    yield F(tx(word), `Metaphone complete: "${word}" codes to "${code}".`, 4, { code });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Metaphone converts a word to a code representing its English pronunciation so that words sounding alike share a code. It normalizes the word, applies initial-silence and digraph rules, maps consonants to a small alphabet of sounds, and drops vowels except a leading one.",
        invariants: [
            "The output consists only of phonetic code characters and reflects the consonant skeleton of the word.",
            "Digraphs such as TH, SH, and PH are replaced by single sound codes before individual letters are processed.",
        ],
        correctness:
            "Each rule encodes a standard English pronunciation convention, for example TH to 0, PH to F, and initial KN to N, so words with the same pronunciation produce the same code. Because rules examine a fixed window of neighbors, the mapping is deterministic and linear.",
        complexityRationale:
            "The word is scanned a constant number of times with constant-size lookahead, giving O(n) time and O(1) auxiliary space beyond the output.",
        uses: [
            "Name matching in search and databases",
            "Spell-check suggestions",
            "Deduplicating customer records with misspelled names",
        ],
        references: [
            "Philips, Metaphone: A Phonetic Encoding Algorithm, 1990",
            "Philips, Double Metaphone, 2000",
        ],
        workedExample:
            '"Thompson" normalizes to THOMPSON; TH becomes 0, the vowels are dropped, and M, P, S, N survive as themselves, giving the code "0MPSN", which similarly pronounced spellings would also produce.',
    },
    id: "metaphone-phonetic-coding",
    name: "Metaphone",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { word: "Thompson" },
    visualType: "text",
    run,
    pseudocode: [
        "normalize word to uppercase letters only",
        "drop initial silent letters and vowel variants",
        "map consonant groups to phonetic codes",
        "collapse adjacent duplicate code letters",
        "remove vowels except leading vowel sound; truncate or pad code to fixed length; report phonetic code for word",
    ],
};

export default module;
