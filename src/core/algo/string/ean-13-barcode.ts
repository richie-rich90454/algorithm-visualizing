/**
 * ean-13-barcode.ts – EAN-13 Barcode Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EAN-13 stores thirteen digits as ninety-five bits: a start guard, six left
 * digits, a center guard, six right digits, and an end guard. The first digit
 * is not drawn directly; it selects which of the six left digits use the L
 * code and which use the G code. The last digit is a check digit chosen so a
 * weighted sum of all thirteen digits is a multiple of ten. Each digit is a
 * seven-bit pattern with exactly two or four runs, which keeps the bars
 * readable in either scanning direction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n digits (95 bits are emitted for a full symbol)
 *   Space: O(n) for the bit string
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The digit string is shown on the left and the bit string on the right.
 *   - Newly appended bits are YELLOW (comparing); earlier bits are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every complete symbol is exactly 95 bits.
 *   - The left half is L/G coded, the right half is R coded (the mirror of L).
 *   - The check digit makes the alternating 1-3 weighted sum divisible by 10.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Left-odd (L) seven-bit patterns for digits 0 through 9. */
const L = [
    "0001101",
    "0011001",
    "0010011",
    "0111101",
    "0100011",
    "0110001",
    "0101111",
    "0111011",
    "0110111",
    "0001011",
];

/** Left-even (G) seven-bit patterns, the reverse of L with complemented parity. */
const G = [
    "0100111",
    "0110011",
    "0011011",
    "0100001",
    "0011101",
    "0111001",
    "0000101",
    "0010001",
    "0001001",
    "0010111",
];

/** Right (R) seven-bit patterns, the bitwise complement of L. */
const R = [
    "1110010",
    "1100110",
    "1101100",
    "1000010",
    "1011100",
    "1001110",
    "1010000",
    "1000100",
    "1001000",
    "1110100",
];

/** L/G choice for the six left digits, selected by the first digit. */
const PARITY = [
    "LLLLLL",
    "LLGLGG",
    "LLGGLG",
    "LLGGGL",
    "LGLLGG",
    "LGGLLG",
    "LGGGLL",
    "LGLGLG",
    "LGLGGL",
    "LGGLGL",
];

/**
 * Compute the EAN-13 check digit for twelve data digits.
 *
 * @param digits Twelve decimal digits.
 * @returns The check digit in 0..9.
 */
function checkDigit(digits: string): number {
    let sum = 0;
    for (let i = 0; i < 12; i += 1) {
        sum += Number(digits[i] ?? 0) * (i % 2 === 0 ? 1 : 3);
    }
    return (10 - (sum % 10)) % 10;
}

/**
 * Build the character entities for the digit string and the bits so far.
 *
 * @param code The thirteen digit code (or fewer while it is being assembled).
 * @param bits The barcode bits produced so far.
 * @param activeFrom Index in `bits` where newly added bits start, or -1.
 */
function view(code: string, bits: string, activeFrom = -1): VisualEntity[] {
    const display = `${code} | ${bits}`;
    const bitStart = code.length + 3;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < code.length) {
            state = "sorted";
        } else if (index >= bitStart) {
            const bitIndex = index - bitStart;
            state = activeFrom >= 0 && bitIndex >= activeFrom ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The EAN-13 encoder generator.
 *
 * @param input `{ digits }`, twelve or thirteen decimal digits.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { digits?: string } | null) ?? {};
    const cleaned = typeof task.digits === "string" ? task.digits.replace(/\D/g, "") : "";
    const source = (cleaned.length > 0 ? cleaned : "590123412345").slice(0, 13);
    const digits = source.slice(0, 12).padEnd(12, "0");
    const suppliedCheck = source.length === 13 ? Number(source[12]) : undefined;

    let step = 0;
    let bits = "";
    let sum = 0;

    yield {
        stepNumber: step,
        entities: view(digits, bits),
        edges: [],
        description: `Encode the twelve data digits "${digits}" as an EAN-13 symbol.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { digits, check: suppliedCheck ?? -1, bits },
    };
    step += 1;

    for (let i = 0; i < 12; i += 1) {
        const weight = i % 2 === 0 ? 1 : 3;
        const digit = Number(digits[i] ?? 0);
        sum += digit * weight;
        yield {
            stepNumber: step,
            entities: view(digits, bits),
            edges: [],
            description: `Digit ${digit} at position ${i + 1} is weighted by ${weight}; the running sum is ${sum}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { digits, sum, weight, digit },
        };
        step += 1;
    }

    const check = (10 - (sum % 10)) % 10;
    const code = `${digits}${check}`;
    yield {
        stepNumber: step,
        entities: view(code, bits),
        edges: [],
        description: `The weighted sum is ${sum}, so the check digit is ${check} and the full code is ${code}.`,
        codeLineNumber: 2,
        layout: "text",
        meta: { digits: code, check, sum },
    };
    step += 1;

    const first = Number(code[0] ?? 0);
    const parity = PARITY[first] ?? "LLLLLL";
    yield {
        stepNumber: step,
        entities: view(code, bits),
        edges: [],
        description: `Leading digit ${first} selects the left-half parity pattern ${parity}.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { digits: code, parity },
    };
    step += 1;

    const startGuard = "101";
    bits = startGuard;
    yield {
        stepNumber: step,
        entities: view(code, bits, 0),
        edges: [],
        description: `Open with the start guard ${startGuard}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { digits: code, bits, guard: "start" },
    };
    step += 1;

    for (let i = 0; i < 6; i += 1) {
        const digit = Number(code[i + 1] ?? 0);
        const family = parity[i] ?? "L";
        const pattern = family === "L" ? (L[digit] ?? "") : (G[digit] ?? "");
        const from = bits.length;
        bits += pattern;
        yield {
            stepNumber: step,
            entities: view(code, bits, from),
            edges: [],
            description: `Left digit ${digit} uses ${family} code ${pattern}.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { digits: code, digit, family, bits },
        };
        step += 1;
    }

    const middleGuard = "01010";
    const middleFrom = bits.length;
    bits += middleGuard;
    yield {
        stepNumber: step,
        entities: view(code, bits, middleFrom),
        edges: [],
        description: `Insert the center guard ${middleGuard} between the halves.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { digits: code, bits, guard: "center" },
    };
    step += 1;

    for (let i = 0; i < 6; i += 1) {
        const digit = Number(code[i + 7] ?? 0);
        const pattern = R[digit] ?? "";
        const from = bits.length;
        bits += pattern;
        yield {
            stepNumber: step,
            entities: view(code, bits, from),
            edges: [],
            description: `Right digit ${digit} uses R code ${pattern}.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { digits: code, digit, family: "R", bits },
        };
        step += 1;
    }

    const endFrom = bits.length;
    bits += "101";
    yield {
        stepNumber: step,
        entities: view(code, bits, endFrom),
        edges: [],
        description: `Close with the end guard 101; the symbol is ${bits.length} bits long.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { digits: code, bits, guard: "end" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: view(code, bits),
        edges: [],
        description: `EAN-13 for ${code}: ${bits.length} bits, check digit ${check}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { digits: code, check, bits, valid: suppliedCheck === undefined || suppliedCheck === check },
    };
}

/** The EAN-13 module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ean-13-barcode",
    name: "EAN-13 Barcode",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Twelve data digits and a nonzero check digit exercise every encoding family.
    defaultInput: { digits: "590123412345" },
    visualType: "text",
    run,
    pseudocode: [
        "take the twelve data digits and prepare to append a check digit",
        "weight the digits alternately by 1 and 3 and add them up",
        "choose the check digit so the weighted sum becomes a multiple of 10",
        "use the first digit to pick the L/G parity pattern of the left half",
        "encode each left digit with its L or G seven-bit pattern",
        "encode each right digit with the R seven-bit pattern",
        "surround the payload with the start, center, and end guards",
        "done: return the 95-bit symbol",
    ],
    education: {
        intuition:
            "A barcode is a self-checking binary spelling of a number. EAN-13 splits the digits into a left half and a right half, encodes each digit as seven bits, and uses the first digit as a key that chooses between two left-half alphabets. Because the right-half patterns are the bitwise complements of the left-half patterns, a scanner can tell which side it is reading even when the symbol passes by in either direction.",
        invariants: [
            "After each weighted digit, the running sum equals the alternating 1-3 sum of the digits read so far.",
            "The completed thirteen-digit code has a weighted sum divisible by 10.",
            "Every intermediate bit string is a prefix of the final 95-bit symbol.",
        ],
        correctness:
            "The check digit is the unique digit d in 0..9 with sum + d congruent to 0 modulo 10, so a single mistyped digit almost always changes the residue and is rejected. The parity pattern is a bijection between the first digit and the six L/G choices, so the first digit is recoverable from the left half. Each digit's seven-bit pattern is distinct within its family, and the guards 101 and 01010 cannot be confused with a digit pattern, so concatenating the pieces yields a uniquely decodable symbol.",
        complexityRationale:
            "There are twelve weighted additions for the check digit and exactly ninety-five bits written once, so time is linear in the number of digits. The bit string and the character entities for the display are the only growing storage, which is O(n).",
        uses: [
            "Retail point-of-sale scanning",
            "Product identification and inventory",
            "Library and logistics labeling",
        ],
        references: [
            "GS1 General Specifications, Section 7.2 (EAN/UPC symbol specification)",
            "ISO/IEC 15420:2009, Information technology – Automatic identification and data capture techniques – EAN/UPC bar code symbology specification",
            "Korth et al., Database System Concepts, Chapter 1 (barcode data entry)",
        ],
        workedExample:
            'For "590123412345", the 1-3 weighted sum is 5 + 27 + 0 + 3 + 2 + 9 + 4 + 3 + 2 + 9 + 4 + 15 = 83, so the check digit is 7 and the full code is "5901234123457".',
    },
};

export default module;
