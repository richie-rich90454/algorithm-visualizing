/**
 * base62-encoding.ts – Base62 Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Base62 treats the input bytes as one large integer and writes that integer
 * in base 62 using the digits 0-9, then A-Z, then a-z. Unlike Base64 it needs
 * no padding, and every symbol is safe in a URL, which is why it is popular for
 * short links and compact identifiers. The conversion repeatedly divides the
 * integer by 62, collecting remainders from least to most significant.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) in the worst case – each division scans the whole big integer
 *   Space: O(n) for the digits and the display string
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown before the arrow.
 *   - The growing Base62 output is shown after the arrow.
 *   - Newly emitted symbols are YELLOW (comparing); older ones are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The value is a big integer, so leading zero bytes carry no information.
 *   - The alphabet order fixes the numeric value of every symbol.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** The Base62 alphabet: digits, uppercase, then lowercase. */
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * Build the frame entities for the input and the output produced so far.
 *
 * @param text The original input text.
 * @param output The Base62 text produced so far.
 * @param activeFrom First output index to paint as newly emitted, or -1.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, output: string, activeFrom = -1): VisualEntity[] {
    const display = `${text} => ${output}`;
    const outputStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= outputStart) {
            const isNew = activeFrom >= 0 && index >= activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The Base62 encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Base62";
    const bytes = new TextEncoder().encode(text);

    let value = 0n;
    let output = "";
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Encoding "${text}" as Base62.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { bytes: 0, value: "0", output },
    };
    step += 1;

    for (let i = 0; i < bytes.length; i += 1) {
        value = value * 256n + BigInt(bytes[i] ?? 0);

        yield {
            stepNumber: step,
            entities: makeView(text, output),
            edges: [],
            description: `Loaded byte ${i + 1}; the integer is now ${value}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { bytes: i + 1, value: value.toString(), output },
        };
        step += 1;
    }

    if (bytes.length > 0 && value === 0n) {
        output = "0";
    }

    while (value > 0n) {
        const remainder = Number(value % 62n);

        yield {
            stepNumber: step,
            entities: makeView(text, output),
            edges: [],
            description: `${value} mod 62 is ${remainder} ("${ALPHABET.charAt(remainder)}").`,
            codeLineNumber: 2,
            layout: "text",
            meta: { value: value.toString(), remainder, output },
        };
        step += 1;

        output = ALPHABET.charAt(remainder) + output;
        value /= 62n;

        yield {
            stepNumber: step,
            entities: makeView(text, output, 0),
            edges: [],
            description: `Prepended "${ALPHABET.charAt(remainder)}"; ${value} remains.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { value: value.toString(), output },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Base62 of "${text}" is "${output}".`,
        codeLineNumber: 4,
        layout: "text",
        meta: { bytes: bytes.length, output },
    };
}

/** The Base62 module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Read the bytes as one huge number, then write that number in base 62. Each division by 62 peels off the least significant symbol, so prefixes are built from the back.",
        invariants: [
            "After each byte, value equals the integer formed by the bytes consumed so far.",
            "After each division, value times 62 plus the collected digits equals the original integer.",
        ],
        correctness: "Appending a byte is value = value * 256 + byte, which is exactly the big-endian interpretation. Repeated division by 62 produces remainders that are the base-62 digits in reverse order, and the quotient shrinks strictly until it reaches zero. Reassembling the digits therefore reproduces the integer, and the alphabet maps each digit in 0..61 to a unique symbol.",
        complexityRationale: "Each byte update and each division touch a big integer with O(n) digits, and there are O(n) divisions, giving the classic O(n^2) bound for naive base conversion. The output and display are linear in the digit count.",
        uses: [
            "Short URLs and compact identifiers",
            "Human-friendly encoding of database keys",
            "URL-safe tokens without padding characters",
        ],
        references: [
            "Josefsson, RFC 4648: The Base16, Base32, and Base64 Data Encodings (radix context)",
            "Knuth, The Art of Computer Programming, Volume 2, Section 4.4 (radix conversion)",
        ],
        workedExample: "For the bytes of \"Hi\", the integer is 72 * 256 + 105 = 18537. Dividing by 62 gives remainders 61, 50, then 4, so the digits are 4, 50, 61 and the output is \"4oz\".",
    },
    id: "base62-encoding",
    name: "Base62 Encoding",
    category: "string",
    complexity: { time: "O(n^2)", space: "O(n)" },
    // Six bytes produce a multi-digit integer, so the division loop repeats.
    defaultInput: { text: "Base62" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input bytes, the integer 0, and an empty output",
        "for each byte, set value = value * 256 + byte",
        "while value is greater than zero, take value mod 62",
        "prepend the matching Base62 symbol and divide value by 62",
        "done: return the Base62 text",
    ],
};

export default module;
