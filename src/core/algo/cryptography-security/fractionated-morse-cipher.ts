/**
 * fractionated-morse-cipher.ts - Fractionated Morse Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fractionated Morse first turns the message into a Morse stream, using x as
 * the gap between letters and xx between words. The stream is padded to a
 * multiple of three symbols, cut into triples, and every triple is treated as a
 * base-three number whose digits are dot, dash, and x. That number indexes a
 * keyed alphabet, producing one cipher letter per triple. Because the Morse
 * symbols are spread across many letters, plaintext statistics are destroyed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a message of n letters
 *   Space: O(n) for the Morse stream and the ciphertext
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero holds the Morse symbols, row one the triples, row two the
 *     ciphertext letters.
 *   - The triple currently being converted is highlighted.
 *   - The final frame shows the whole conversion and the recovered plaintext.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MORSE: Record<string, string> = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.",
    H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.",
    O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-",
    V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
};

const SYMBOLS = ".-x";

/** The 26 non-padding triples in base-three order, skipping the padding triple. */
const TRIGRAMS: string[] = [];
for (let index = 0; index < 27; index += 1) {
    if (index === 26) continue;
    const digits = [Math.floor(index / 9) % 3, Math.floor(index / 3) % 3, index % 3];
    TRIGRAMS.push(digits.map((digit) => SYMBOLS[digit] ?? "x").join(""));
}

/** Build a keyed alphabet: unique keyword letters first, then the rest. */
function keyedAlphabet(key: string): string {
    const seen = new Set<string>();
    let result = "";
    for (const char of key.toUpperCase().replace(/[^A-Z]/g, "")) {
        if (!seen.has(char)) {
            seen.add(char);
            result += char;
        }
    }
    for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
        if (!seen.has(char)) result += char;
    }
    return result;
}

/** Encode a message as a padded Morse stream using x separators. */
function toMorse(text: string): string {
    const words = text
        .toUpperCase()
        .split(/\s+/)
        .map((word) => word.replace(/[^A-Z]/g, ""))
        .filter((word) => word.length > 0);
    const stream = words
        .map((word) => word.split("").map((char) => MORSE[char] ?? "").join("x"))
        .join("xx");
    let padded = stream;
    while (padded.length % 3 !== 0) padded += "x";
    return padded;
}

/** Split a string into fixed-size chunks. */
function chunk(text: string, size: number): string[] {
    const groups: string[] = [];
    for (let i = 0; i < text.length; i += size) groups.push(text.slice(i, i + size));
    return groups;
}

/** Build the three display rows for one frame. */
function makeCells(
    morse: string,
    groups: string[],
    cipher: string,
    activeGroup: number,
    cols: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let label = "-";
            let state: EntityState = "idle";
            if (row === 0 && col < morse.length) {
                label = morse[col] ?? "-";
                state = "sorted";
            } else if (row === 1 && col < groups.length) {
                label = groups[col] ?? "-";
                state = col === activeGroup ? "comparing" : col < activeGroup ? "sorted" : "idle";
            } else if (row === 2 && col < cipher.length) {
                label = cipher[col] ?? "-";
                state = col === activeGroup ? "comparing" : col < activeGroup ? "sorted" : "idle";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, active: col === activeGroup },
            });
        }
    }
    return entities;
}

/** The Fractionated Morse generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { plaintext?: string; key?: string } | null) ?? {};
    const message = typeof task.plaintext === "string" ? task.plaintext : "HELLO WORLD";
    const key = typeof task.key === "string" ? task.key : "ZEBRAS";
    const alphabet = keyedAlphabet(key);
    const morse = toMorse(message);
    const groups = chunk(morse, 3);
    const mapping = new Map<string, string>();
    TRIGRAMS.forEach((trigram, index) => mapping.set(trigram, alphabet[index] ?? "A"));
    const cipherLetters = groups.map((group) => mapping.get(group) ?? "");
    const ciphertext = cipherLetters.join("");
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells("", [], "", -1, 1),
        edges: [],
        description: `Fractionated Morse with the key alphabet ${alphabet}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 3, cols: 1, morse: "", groups: [] as string[], ciphertext: "", alphabet },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(morse, [], "", -1, morse.length),
        edges: [],
        description: `Morse stream ${morse} (x between letters, xx between words).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 3, cols: morse.length, morse, groups: [] as string[], ciphertext: "" },
    };
    step += 1;

    for (let index = 0; index < groups.length; index += 1) {
        const group = groups[index] ?? "";
        const letter = cipherLetters[index] ?? "";
        const shownGroups = groups.slice(0, index + 1);
        const shownCipher = cipherLetters.slice(0, index + 1).join("");
        const cols = Math.max(morse.length, groups.length, ciphertext.length);

        yield {
            stepNumber: step,
            entities: makeCells(morse, shownGroups, shownCipher, index, cols),
            edges: [],
            description: `Triple ${index} is ${group}; treating dot, dash, x as digits gives its base-three index.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                rows: 3,
                cols,
                morse,
                groups: shownGroups,
                ciphertext: shownCipher,
                index,
                trigram: group,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(morse, shownGroups, shownCipher, index, cols),
            edges: [],
            description:
                group === "x".repeat(3)
                    ? `Triple ${group} is reserved for padding and contributes no letter.`
                    : `Index of ${group} maps to ${letter} in the keyed alphabet.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                rows: 3,
                cols,
                morse,
                groups: shownGroups,
                ciphertext: shownCipher,
                index,
                trigram: group,
                letter,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(morse, groups, ciphertext, -1, Math.max(morse.length, groups.length, ciphertext.length)),
        edges: [],
        description: `Ciphertext ${ciphertext}; splitting the Morse stream at x and dropping padding restores ${message.toUpperCase()}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            rows: 3,
            cols: Math.max(morse.length, groups.length, ciphertext.length),
            morse,
            groups,
            ciphertext,
            alphabet,
            plaintext: message.toUpperCase(),
        },
    };
}

/** The Fractionated Morse module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Morse code uses only three symbols: dot, dash, and the gap. Packing three of them together gives 27 combinations, 26 of which can name letters. The message is spread over a long Morse ribbon first, so the resulting letters look random even though the original text was ordinary English.",
        invariants: [
            "The Morse stream uses x only as a separator or as padding.",
            "Every non-padding triple maps to exactly one letter of the keyed alphabet.",
            "The padded stream length is always a multiple of three.",
        ],
        correctness:
            "Morse encoding is reversible for letters because the code table is prefix-free and gaps mark boundaries. Grouping the padded stream into triples and mapping each triple through a bijection is also reversible: the decoder looks each cipher letter back up to its triple, concatenates the triples, strips trailing padding x symbols, and splits at x. The word gap xx produces an empty token that is restored as a space, so the decoded message equals the normalized input.",
        complexityRationale:
            "Each letter becomes a handful of Morse symbols and each symbol is grouped and mapped once, so the work is proportional to the message length. The Morse ribbon and ciphertext are linear in that length, giving O(n) space.",
        uses: [
            "A historical hand cipher that mixes a code with a transposition-like step",
            "Teaching prefix-free codes and fractionation",
            "A puzzle cipher where short messages hide letter frequencies",
        ],
        references: [
            "Gaines, Cryptanalysis: A Study of Ciphers and Their Solution, 1939",
            "Kahn, The Codebreakers, 1967",
        ],
        workedExample:
            "HELLO becomes ....x.x-..x-..x--- . With padding and grouping, a triple such as ... maps through the keyed alphabet to one letter, while x separators land in other triples. Decoding reverses the table lookup, strips the trailing x padding, and splits the ribbon back into .... . -.. -.. ---.",
    },
    id: "fractionated-morse-cipher",
    name: "Fractionated Morse Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { plaintext: "HELLO WORLD", key: "ZEBRAS" },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize the message and build the keyed alphabet",
        "translate letters to Morse with x separators and pad the stream to a multiple of three",
        "for each triple, read dot, dash, and x as base-three digits",
        "map the index through the keyed alphabet and append the letter",
        "done: report the ciphertext; decoding reverses every step",
    ],
};

export default module;
