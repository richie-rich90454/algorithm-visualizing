/**
 * alberti-cipher.ts - Alberti Cipher Disk
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Leon Battista Alberti described the first polyalphabetic cipher around
 * 1467. An outer ring holds a fixed alphabet and an inner ring holds the same
 * alphabet rotated by a shift. A letter is encrypted by finding it on one ring
 * and reading the letter aligned with it on the other ring. After a fixed
 * number of characters the inner disk is turned by one position, so the same
 * plaintext letter encrypts differently later in the message. The index letter
 * marks which outer letter currently sits over the start of the inner ring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a message of n characters
 *   Space: O(n) for the output and the character display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per input symbol.
 *   - The located character is yellow, then the emitted character is cyan.
 *   - Turning the disk is its own highlighted frame.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

type Mode = "encrypt" | "decrypt";

/** Map one letter through the disk; non-letters pass through unchanged. */
function mapLetter(ch: string, shift: number, mode: Mode): string {
    const upper = ch.toUpperCase();
    const index = ALPHABET.indexOf(upper);
    if (index < 0) return ch;
    const moved = mode === "encrypt" ? (index + shift) % 26 : (index - shift + 26) % 26;
    const mapped = ALPHABET[moved] ?? upper;
    return ch === upper ? mapped : mapped.toLowerCase();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; period?: number; mode?: Mode } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "ALBERTI DISK";
    const period = Math.max(1, Math.min(12, Math.floor(task.period ?? 4)));
    const mode: Mode = task.mode === "decrypt" ? "decrypt" : "encrypt";
    const chars = [...text];
    const output: string[] = [];
    let shift = 0;
    let step = 0;

    const entities = (active: number, state: EntityState): VisualEntity[] =>
        chars.map((ch, index) => ({
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state: index === active ? state : index < active ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, shift, output: output[index] ?? "" },
        }));

    const meta = (index: number) => ({
        output: output.join(""),
        shift,
        indexLetter: ALPHABET[shift] ?? "A",
        period,
        mode,
        index,
    });

    yield {
        stepNumber: step++,
        entities: entities(-1, "idle"),
        edges: [],
        description: "Preparing the Alberti disk with a fixed outer ring and a rotating inner ring.",
        codeLineNumber: 0,
        layout: "text",
        meta: meta(-1),
    };
    yield {
        stepNumber: step++,
        entities: entities(-1, "idle"),
        edges: [],
        description: `The inner disk starts at shift ${shift}: outer ${ALPHABET[shift]} is aligned with inner A, and it turns every ${period} character(s).`,
        codeLineNumber: 1,
        layout: "text",
        meta: meta(-1),
    };

    for (let i = 0; i < chars.length; i += 1) {
        if (i > 0 && i % period === 0) {
            shift = (shift + 1) % 26;
            yield {
                stepNumber: step++,
                entities: entities(i, "highlight"),
                edges: [],
                description: `After ${i} character(s) the disk turns: the shift is now ${shift} and the index letter is ${ALPHABET[shift]}.`,
                codeLineNumber: 5,
                layout: "text",
                meta: meta(i),
            };
        }
        const ch = chars[i] ?? "";
        if (!/[A-Za-z]/.test(ch)) {
            output.push(ch);
            yield {
                stepNumber: step++,
                entities: entities(i, "active"),
                edges: [],
                description: `Character ${i} "${ch}" is not a letter, so it is copied unchanged.`,
                codeLineNumber: 2,
                layout: "text",
                meta: meta(i),
            };
            continue;
        }
        yield {
            stepNumber: step++,
            entities: entities(i, "comparing"),
            edges: [],
            description: `Locating "${ch}" on the ${mode === "encrypt" ? "inner" : "outer"} ring while the disk is at shift ${shift}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: meta(i),
        };
        const mapped = mapLetter(ch, shift, mode);
        output.push(mapped);
        yield {
            stepNumber: step++,
            entities: entities(i, "active"),
            edges: [],
            description: `The opposite ring reads "${mapped}", so position ${i} becomes "${mapped}".`,
            codeLineNumber: 4,
            layout: "text",
            meta: meta(i),
        };
    }

    yield {
        stepNumber: step++,
        entities: entities(chars.length, "sorted"),
        edges: [],
        description: `Alberti ${mode} complete: "${output.join("")}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: meta(chars.length),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine two concentric rings of letters. The outer ring never moves; the inner ring can be turned. To encrypt a letter, find it on one ring and write down the letter directly across from it on the other ring. Every few letters you turn the inner ring, so the substitution keeps changing and a repeated plaintext letter no longer produces a repeated ciphertext letter.",
        invariants: [
            "Both rings always hold the same 26 letters, so the mapping is a bijection at every shift.",
            "The shift depends only on the character index and the period, never on the letter values.",
            "Decrypting with the same period and initial shift inverts encryption exactly.",
        ],
        correctness:
            "At position i the disk applies a Caesar shift s(i) equal to the number of completed periods. Encryption sends index p to p plus s(i) modulo 26; decryption sends index c to c minus s(i) modulo 26. The two operations cancel because addition and subtraction are inverse modulo 26, and s(i) is reconstructed identically from the position alone, so the round trip returns every letter. Non-letters are copied by both directions and therefore also round-trip.",
        complexityRationale:
            "Each character needs one table lookup and one modular addition, so the work is linear in the message length. The output string and the per-character display each store one entry per input symbol, giving linear space.",
        uses: [
            "Teaching the first polyalphabetic substitution in the history of cryptography",
            "Illustrating how a changing key defeats single-alphabet frequency analysis",
            "A compact example of a periodic key schedule",
        ],
        references: [
            "Alberti, De cifris (1467)",
            "Kahn, The Codebreakers",
            "Wikipedia, Alberti cipher",
        ],
        workedExample:
            "Encoding ALBERTI with period four keeps A, L, B, E at shift zero. The disk then turns once, so R, T, I become S, U, J, giving ALBESUJ. Decoding ALBESUJ with the same period restores ALBERTI.",
    },
    id: "alberti-cipher",
    name: "Alberti Cipher Disk",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "ALBERTI DISK", period: 4, mode: "encrypt" },
    visualType: "text",
    run,
    pseudocode: [
        "fix the outer alphabet and the rotating inner disk",
        "set the initial disk shift and the period between turns",
        "if the character is not a letter, copy it unchanged",
        "locate the letter on the ring that holds it",
        "write the letter on the opposite ring at the same position",
        "every period characters, rotate the inner disk by one",
        "done: return the transformed message",
    ],
};

export default module;
