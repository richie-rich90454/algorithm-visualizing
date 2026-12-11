/**
 * pollux-cipher.ts - Pollux Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pollux is a fractionated Morse cipher. Each plaintext letter is first
 * written as Morse code. A short numeric key then assigns one digit to a dot,
 * one to a dash, and one to the letter separator, and the Morse stream is
 * rewritten as a string of digits. Because the digit alphabet hides the Morse
 * structure, the ciphertext looks like an arbitrary number while remaining a
 * simple substitution underneath.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n plaintext letters
 *   Space: O(n) for the output digits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per plaintext symbol.
 *   - The letter being encoded is yellow; finished letters are green.
 *   - The final frame reports the complete digit ciphertext.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** International Morse code for the twenty-six letters. */
const MORSE: Record<string, string> = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
    I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
    Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
    Y: "-.--", Z: "--..",
};

/** Pick the dot, dash, and separator digits from the key. */
function keySymbols(raw: unknown): [string, string, string] {
    const digits = typeof raw === "string" ? raw.replace(/[^0-9]/g, "") : "";
    const base = digits.length >= 3 ? digits : "375";
    return [base[0] as string, base[1] as string, base[2] as string];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; key?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "POLLUX").toUpperCase();
    const symbols = keySymbols(task.key);
    const [dot, dash, separator] = symbols;
    const chars = [...text];
    const digits: string[] = [];

    const entities = (active: number): VisualEntity[] =>
        chars.map((ch, index) => {
            const state: EntityState =
                index === active ? "active" : index < active ? "sorted" : "idle";
            return {
                id: `char-${index}`,
                type: "character" as const,
                label: ch,
                value: ch,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, morse: MORSE[ch] ?? "", letter: /[A-Z]/.test(ch) },
            };
        });

    const meta = (extra: Record<string, number | string | boolean> = {}) => ({
        ciphertext: digits.join(""),
        dot,
        dash,
        separator,
        length: digits.length,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(-1),
        edges: [],
        description: `Pollux key "${dot}${dash}${separator}" maps dot to ${dot}, dash to ${dash}, and separator to ${separator}.`,
        codeLineNumber: 0,
        layout: "text",
        meta: meta({ phase: "setup" }),
    };
    step += 1;

    for (let i = 0; i < chars.length; i += 1) {
        const ch = chars[i] as string;
        if (ch === " ") {
            digits.push(separator, separator);
            yield {
                stepNumber: step,
                entities: entities(i),
                edges: [],
                description: `Word break at ${i}: emitting two separator digits ${separator}${separator}.`,
                codeLineNumber: 4,
                layout: "text",
                meta: meta({ phase: "word", index: i }),
            };
            step += 1;
            continue;
        }
        const morse = MORSE[ch];
        if (!morse) continue;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Letter ${i} "${ch}" begins encoding with Morse ${morse}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: meta({ phase: "letter", index: i, morse }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Morse pattern for "${ch}" is ${morse}.`,
            codeLineNumber: 2,
            layout: "text",
            meta: meta({ phase: "morse", index: i, morse }),
        };
        step += 1;

        const encoded = [...morse].map((symbol) => (symbol === "." ? dot : dash));
        digits.push(...encoded);
        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Rewriting ${morse} as digits ${encoded.join("")}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: meta({ phase: "digits", index: i, morse }),
        };
        step += 1;

        digits.push(separator);
        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Appending the separator digit ${separator} after "${ch}".`,
            codeLineNumber: 4,
            layout: "text",
            meta: meta({ phase: "separator", index: i }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Ciphertext after "${ch}" is "${digits.join("")}".`,
            codeLineNumber: 5,
            layout: "text",
            meta: meta({ phase: "append", index: i }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities(-1),
        edges: [],
        description: `Pollux encoding complete: "${digits.join("")}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: meta({ phase: "done" }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Morse code already turns letters into dots, dashes, and gaps. Pollux hides that structure by replacing each symbol with a digit from a short key, so the result looks like a random number but carries the same Morse message. Anyone who knows which digit means dot, dash, or separator can read it back letter by letter.",
        invariants: [
            "Every emitted digit is one of the three key symbols.",
            "Each encoded letter contributes exactly its Morse length plus one separator digit.",
            "The digit stream decodes to the same Morse message that the plaintext produced.",
        ],
        correctness:
            "Morse is uniquely decodable once letters are separated, and the key is a fixed substitution on the three symbol classes. Replacing each dot, dash, or separator by its assigned digit preserves the class sequence, so an inverse substitution followed by Morse decoding recovers the plaintext. Determinism follows because the key and the letter table are fixed.",
        complexityRationale:
            "Each plaintext letter is translated to a Morse pattern of bounded length and then rewritten digit by digit, so the work is proportional to the total Morse length, which is linear in the input. The output digits and the character display both grow linearly.",
        uses: [
            "Classical fractionated-cipher puzzles",
            "Teaching how Morse code can be layered under a substitution",
            "Historical pen-and-paper cryptography exercises",
        ],
        references: [
            "Kahn, The Codebreakers",
            "Wikipedia, Pollux cipher",
        ],
        workedExample:
            "With key 375, dot is 3, dash is 7, and separator is 5. The letter A is Morse .- so it becomes 37, followed by the separator 5, giving 375. The letter B is -... which becomes 7333 followed by 5.",
    },
    id: "pollux-cipher",
    name: "Pollux Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "POLLUX", key: "375" },
    visualType: "text",
    run,
    pseudocode: [
        "split the key into digit symbols for dot, dash, and separator",
        "for each letter of the plaintext",
        "look up the letter's Morse pattern",
        "emit the dot or dash digit for each Morse symbol",
        "emit the separator digit after the letter",
        "append this letter's digits to the ciphertext",
        "done: return the Pollux digit string",
    ],
};

export default module;
