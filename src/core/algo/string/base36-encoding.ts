/**
 * base36-encoding.ts – Base36 Numeral Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Base36 writes a non-negative integer in radix 36 using the ten decimal
 * digits followed by the twenty-six lowercase letters. Unlike the power-of-two
 * bases (base32, base64), 36 is not a power of two, so digits are produced by
 * repeated division and remainder rather than by regrouping bits. Decoding is
 * the matching Horner accumulation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log36 v) for value v – one division per output digit
 *   Space: O(log36 v) for the produced digits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The digit string built so far is a row of character boxes.
 *   - The digit just produced is YELLOW (comparing).
 *   - A finished encoding is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every remainder maps to exactly one digit, so the encoding is a bijection.
 *   - The short division chain is easy to follow digit by digit.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** The thirty-six digit symbols, least significant first. */
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The digit string to display.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The base36 generator.
 *
 * @param input `{ value }` – a non-negative integer.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { value?: number } | null) ?? {};
    const raw = typeof task.value === "number" && Number.isFinite(task.value) ? task.value : 123456789;
    let value = Math.max(0, Math.floor(raw));
    const original = value;

    let step = 0;
    let divisions = 0;
    const digits: string[] = value === 0 ? ["0"] : [];

    yield {
        stepNumber: step,
        entities: makeText(digits.join("") || "0"),
        edges: [],
        description: `Encoding ${original} in base 36.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { value, digits: 0 },
    };
    step += 1;

    // Short division: each remainder is one base36 digit, least significant first.
    while (value > 0) {
        const quotient = Math.floor(value / 36);
        const remainder = value % 36;
        const digit = DIGITS[remainder] ?? "0";

        yield {
            stepNumber: step,
            entities: makeText(digits.join("") || "0"),
            edges: [],
            description: `${value} ÷ 36 = ${quotient} remainder ${remainder}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { value, quotient, remainder },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeText(digits.join("") || "0"),
            edges: [],
            description: `Remainder ${remainder} selects the digit "${digit}".`,
            codeLineNumber: 2,
            layout: "text",
            meta: { remainder, digit },
        };
        step += 1;

        digits.unshift(digit);
        divisions += 1;

        yield {
            stepNumber: step,
            entities: makeText(digits.join(""), new Map<number, EntityState>([[0, "comparing"]])),
            edges: [],
            description: `Prepend "${digit}" – digits so far "${digits.join("")}".`,
            codeLineNumber: 3,
            layout: "text",
            meta: { digits: digits.length },
        };
        step += 1;

        value = quotient;

        yield {
            stepNumber: step,
            entities: makeText(digits.join("")),
            edges: [],
            description: `Continue with the quotient ${value}.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { value },
        };
        step += 1;
    }

    const encoded = digits.join("");

    yield {
        stepNumber: step,
        entities: makeText(encoded, new Map<number, EntityState>(encoded.split("").map((_, i) => [i, "sorted"]))),
        edges: [],
        description: `Quotient is 0 – the encoding is "${encoded}" after ${divisions} division(s).`,
        codeLineNumber: 5,
        layout: "text",
        meta: { encoded },
    };
    step += 1;

    // Decode back with Horner's rule to confirm the round trip.
    let accumulator = 0;
    for (let i = 0; i < encoded.length; i += 1) {
        const digitValue = DIGITS.indexOf(encoded[i] ?? "0");
        accumulator = accumulator * 36 + digitValue;

        yield {
            stepNumber: step,
            entities: makeText(encoded, new Map<number, EntityState>([[i, "comparing"]])),
            edges: [],
            description: `Decode "${encoded[i]}": ${accumulator - digitValue} × 36 + ${digitValue} = ${accumulator}.`,
            codeLineNumber: 6,
            layout: "text",
            meta: { accumulator, digit: digitValue },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeText(encoded, new Map<number, EntityState>(encoded.split("").map((_, i) => [i, "sorted"]))),
        edges: [],
        description: `Round trip: "${encoded}" decodes to ${accumulator}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { encoded, decoded: accumulator },
    };
}

/** The base36 module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A base36 number is a polynomial in 36. Encoding peels off the least significant digit with a remainder and shifts the rest right with a division. Decoding reverses the process by multiplying the accumulator by 36 and adding each digit.",
        invariants: [
            "At every division, value = 36 × quotient + remainder, with 0 ≤ remainder < 36.",
            "The digits already produced, read most significant first, equal the original value divided by 36^(number of divisions).",
        ],
        correctness:
            "The remainder is the unique digit congruent to the value modulo 36, and the quotient is the unique integer part. Repeating on the quotient terminates at zero and emits exactly the positional digits. Horner's rule reverses the substitution digit by digit, so decoding the encoding returns the original integer.",
        complexityRationale:
            "Each division shrinks the value by a factor of 36, so there are about log36 v steps, each O(1). Storing the digits costs the same order of space.",
        uses: [
            "Compact identifiers that stay readable in lowercase",
            "Short URLs and ticket codes",
            "Alphanumeric serial numbers",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.1 (positional number systems)",
            "RFC 4648, Base-N Data Encodings",
        ],
        workedExample:
            "For 1234: 1234 ÷ 36 = 34 remainder 10 (digit \"a\"); 34 ÷ 36 = 0 remainder 34 (digit \"y\"). The digits are \"ya\", and y × 36 + a = 34 × 36 + 10 = 1234.",
    },
    id: "base36-encoding",
    name: "Base36 Encoding",
    category: "string",
    complexity: { time: "O(log36 v)", space: "O(log36 v)" },
    // 123456789 needs several divisions, so the animation shows the full chain.
    defaultInput: { value: 123456789 },
    visualType: "text",
    run,
    pseudocode: [
        "start with value v and an empty digit list",
        "while v > 0, divide v by 36",
        "remainder r selects the digit 0-9 or a-z",
        "prepend that digit to the output",
        "set v to the quotient and repeat",
        "when v is 0 the encoding is complete",
        "decode by summing each digit times a power of 36",
        "done: report the encoded string and the round-trip value",
    ],
};

export default module;
