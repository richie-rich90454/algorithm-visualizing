/**
 * lz-end-parsing.ts - LZ-End parsing.
 *
 * LZ-End is an LZ77-style parse with one extra restriction: the substring a
 * phrase copies must end exactly at the end of some earlier phrase. That makes
 * random access into the compressed text cheap, because every phrase boundary
 * is a known restart point. Each phrase is a copied segment followed by one
 * fresh character; a phrase with no copy is just a literal.
 *
 * Time:  O(n^2) for the straightforward longest-match search used here.
 * Space: O(n) for the text, boundaries, and phrase list.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Phrase {
    start: number;
    length: number;
    next: string;
}

function parse(text: string): Phrase[] {
    const phrases: Phrase[] = [];
    const boundaries: number[] = [0];
    let pos = 0;
    while (pos < text.length) {
        let bestLen = 0;
        let bestStart = 0;
        const maxLen = Math.max(0, text.length - pos - 1);
        for (const boundary of boundaries) {
            let len = Math.min(boundary, maxLen);
            while (len > 0 && text.slice(boundary - len, boundary) !== text.slice(pos, pos + len)) {
                len -= 1;
            }
            if (len > bestLen) {
                bestLen = len;
                bestStart = boundary - len;
            }
        }
        const next = text[pos + bestLen] ?? "";
        phrases.push({ start: bestStart, length: bestLen, next });
        pos += bestLen + 1;
        boundaries.push(pos);
    }
    return phrases;
}

function decode(phrases: Phrase[]): string {
    let out = "";
    for (const phrase of phrases) {
        for (let k = 0; k < phrase.length; k += 1) {
            out += out[phrase.start + k] ?? "";
        }
        out += phrase.next;
    }
    return out;
}

function describe(phrase: Phrase): string {
    return phrase.length === 0
        ? `L'${phrase.next}'`
        : `M(${phrase.start},${phrase.length})+'${phrase.next}'`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text.slice(0, 40) : "abracadabraabracadabra";
    const phrases = parse(text);
    const rebuilt = decode(phrases);
    const roundTrip = rebuilt === text;
    let consumed = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: Phrase | null,
    ): VisualFrame => {
        const source = new Set<number>();
        if (active) {
            for (let k = 0; k < active.length; k += 1) source.add(active.start + k);
        }
        const nextIndex = active ? consumed + active.length : -1;
        const entities: VisualEntity[] = [...text].map((ch, i) => ({
            id: `ch-${i}`,
            type: "character",
            label: ch,
            value: ch,
            state: (i < consumed
                ? "sorted"
                : source.has(i)
                  ? "visited"
                  : i === nextIndex
                    ? "comparing"
                    : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: Math.min(codeLineNumber, 7),
            layout: "text",
            meta: {
                phraseCount: phrases.length,
                consumed,
                roundTrip,
                tokens: phrases.map((p) => ({ start: p.start, length: p.length, next: p.next })),
            },
        };
    };

    yield frame(
        `LZ-End parsing of "${text}": every copied segment must end at an earlier phrase boundary.`,
        0,
        null,
    );
    step += 1;

    let phraseIndex = 0;
    for (const phrase of phrases) {
        yield frame(
            phrase.length === 0
                ? `New phrase: literal '${phrase.next}'.`
                : `Phrase ${describe(phrase)} copies ${phrase.length} character(s) ending at a boundary, then adds '${phrase.next}'.`,
            1 + (phraseIndex % 5),
            phrase,
        );
        consumed += phrase.length + 1;
        phraseIndex += 1;
        step += 1;
    }

    yield frame(
        `Parsed ${phrases.length} phrase(s); decoding reproduces the text: ${roundTrip}.`,
        6,
        null,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Scan left to right like ordinary LZ77, but only allow a copied segment if it ends where some earlier phrase ended. Those boundaries are exactly the places a decoder can jump to without replaying everything before them. After the copy comes one new character, so the parse still advances and every phrase boundary stays known.",
        invariants: [
            "Every phrase ends at a new boundary, and each copied segment ends at an earlier boundary.",
            "A phrase's source never extends past the start of that phrase.",
            "Decoding the phrases in order rebuilds the input exactly.",
            "Each phrase consumes length plus one characters, so the parse covers the text once.",
        ],
        correctness:
            "The decoder has already produced everything up to the current phrase start, and the copy source ends no later than that point. Therefore every character the copy reads is available at decode time, even though the source may be far back. Appending the fresh character advances the output by exactly the number of input characters the phrase consumed. By induction over phrases the decoded prefix always equals the parsed prefix, so the final output equals the input.",
        complexityRationale:
            "At every position the parser tries all existing boundaries and compares characters backward from each, which is O(n) work per position in the worst case, giving O(n^2) time for this simple version. There are at most n phrases and n boundaries, so space is O(n). Efficient LZ-End parsers use suffix structures to find the longest boundary-anchored match in subquadratic time.",
        uses: [
            "Compressed text indexes that support random access",
            "Self-indexing storage for large document collections",
            "A teaching bridge between LZ77 parsing and grammar compression",
        ],
        references: [
            "Kreft and Navarro, LZ77-Like Compression with Fast Random Access, Data Compression Conference, 2010",
            "Navarro, Compact Data Structures, Chapter 11",
            "Ziv and Lempel, A Universal Algorithm for Sequential Data Compression, 1977",
        ],
        workedExample:
            "For 'abracadabraabracadabra' the first phrases are literals a, b, r, then ac copies a from the first phrase and adds c, and ad copies ab? Each copied piece ends on a previous boundary. Replaying every copy from the decoded text and appending its new character reconstructs the original string.",
    },
    id: "lz-end-parsing",
    name: "LZ-End Parsing",
    category: "string",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { text: "abracadabraabracadabra" },
    visualType: "text",
    run,
    pseudocode: [
        "set position zero, boundary list {0}, and an empty phrase list",
        "for each earlier boundary find the longest match ending there",
        "keep the longest match over all boundaries, leaving one character",
        "emit a phrase with that source, its length, and the next character",
        "advance the position by length plus one and record the new boundary",
        "repeat until the text is consumed",
        "done: decode every phrase to confirm the round trip",
    ],
};

export default module;
