/**
 * isbn-checksum.ts - ISBN-10 and ISBN-13 check digits.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * After stripping hyphens and spaces, an ISBN is either ten characters
 * (ISBN-10) or thirteen digits (ISBN-13). ISBN-10 weights the characters 10
 * down to 1 and is valid when the weighted sum is divisible by 11; the final
 * character may be X to stand for 10. ISBN-13 weights the digits 1 and 3
 * alternately and is valid when the sum is divisible by 10.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one weighted addition per character
 *   Space: O(1) - a running total
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The normalized ISBN is shown with its running weighted total.
 *   - The character being weighted is YELLOW (comparing).
 *   - Checked characters turn GREEN; the check digit is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Remove separators and normalize the check character. */
export function normalizeIsbn(raw: string): string {
    return raw.replace(/[-\s]/g, "").toUpperCase();
}

/** Value of one ISBN character: a digit, or 10 for X. */
export function isbnCharValue(ch: string): number {
    return ch === "X" ? 10 : ch >= "0" && ch <= "9" ? ch.charCodeAt(0) - 48 : -1;
}

/** Validate a normalized ISBN-10 or ISBN-13. */
export function isValidIsbn(raw: string): boolean {
    const s = normalizeIsbn(raw);
    if (s.length === 10) {
        let total = 0;
        for (let i = 0; i < 10; i += 1) {
            const v = isbnCharValue(s.charAt(i));
            if (v < 0) return false;
            total += (10 - i) * v;
        }
        return total % 11 === 0;
    }
    if (s.length === 13) {
        let total = 0;
        for (let i = 0; i < 13; i += 1) {
            const v = isbnCharValue(s.charAt(i));
            if (v < 0 || v > 9) return false;
            total += (i % 2 === 0 ? 1 : 3) * v;
        }
        return total % 10 === 0;
    }
    return false;
}

/** The check character implied by the first nine or twelve characters. */
export function expectedCheckDigit(raw: string): string {
    const s = normalizeIsbn(raw);
    if (s.length === 10) {
        let total = 0;
        for (let i = 0; i < 9; i += 1) total += (10 - i) * isbnCharValue(s.charAt(i));
        const check = (11 - (total % 11)) % 11;
        return check === 10 ? "X" : String(check);
    }
    if (s.length === 13) {
        let total = 0;
        for (let i = 0; i < 12; i += 1) total += (i % 2 === 0 ? 1 : 3) * isbnCharValue(s.charAt(i));
        return String((10 - (total % 10)) % 10);
    }
    return "?";
}

function textEntities(isbn: string, cursor: number, done: boolean): VisualEntity[] {
    return [...isbn].map((ch, index) => {
        let state: EntityState = "idle";
        if (done) state = index === isbn.length - 1 ? "highlight" : "sorted";
        else if (index < cursor) state = "sorted";
        else if (index === cursor) state = "comparing";
        return {
            id: `char-${index}`,
            type: "character",
            label: ch,
            value: ch,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { isbn?: string } | null) ?? {};
    const raw = typeof task.isbn === "string" ? task.isbn : "978-0-306-40615-7";
    const isbn = normalizeIsbn(raw);
    const kind = isbn.length === 10 ? "ISBN-10" : isbn.length === 13 ? "ISBN-13" : "unknown";
    const modulus = kind === "ISBN-10" ? 11 : 10;
    const valid = isValidIsbn(isbn);
    const expected = expectedCheckDigit(isbn);
    const actual = isbn.length > 0 ? isbn.charAt(isbn.length - 1) : "?";
    let step = 0;
    let total = 0;
    let malformed = false;

    const frame = (
        description: string,
        line: number,
        cursor: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities(isbn, cursor, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { isbn, kind, total, modulus, valid, expectedCheck: expected, actualCheck: actual },
    });

    yield frame(`Normalize ${JSON.stringify(raw)} to ${isbn || "(empty)"}.`, 0, -1);
    yield frame(
        `${kind}: weight ten characters 10 down to 1, or thirteen digits 1 and 3 alternately.`,
        1,
        -1,
    );
    for (let i = 0; i < isbn.length; i += 1) {
        const ch = isbn.charAt(i);
        const value = ch === "X" && kind !== "ISBN-10" ? -1 : isbnCharValue(ch);
        const weight = kind === "ISBN-10" ? 10 - i : i % 2 === 0 ? 1 : 3;
        yield frame(
            `Character ${i} is ${ch}, worth ${value < 0 ? "an invalid value" : value}.`,
            2,
            i,
        );
        if (value < 0) {
            malformed = true;
            yield frame(`"${ch}" is not a digit or X, so the ISBN cannot be valid.`, 3, i);
            break;
        }
        total += weight * value;
        yield frame(`Add ${value} × ${weight} = ${value * weight} to the total: ${total}.`, 3, i);
        yield frame(`Running weighted total after ${i + 1} character(s): ${total}.`, 4, i);
    }
    yield frame(
        malformed
            ? `The scan stopped at an invalid character, so the code is invalid (partial total ${total}).`
            : `The total ${total} is ${total % modulus === 0 ? "" : "not "}divisible by ${modulus}.`,
        5,
        isbn.length - 1,
    );
    yield frame(
        `Done: ${kind} ${isbn} is ${valid ? "valid" : "invalid"}; expected check character ${expected}, found ${actual}.`,
        6,
        isbn.length - 1,
        true,
    );
}

const module: AlgorithmModule = {
    id: "isbn-checksum",
    name: "ISBN Check Digit",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { isbn: "978-0-306-40615-7" },
    visualType: "text",
    run,
    pseudocode: [
        "strip hyphens and spaces and keep the characters in order",
        "choose weights: 10 down to 1 for ten characters, or 1 and 3 alternating for thirteen",
        "convert each character to a value, counting X as 10",
        "add value × weight to the running total",
        "record the partial total after every character",
        "the code is valid when the total is divisible by 11 (ten) or 10 (thirteen)",
        "done: compare the last character with the expected check value",
    ],
    education: {
        intuition:
            "A check digit is a small arithmetic guard against typos. An ISBN weights every character by its position so that a single wrong digit, or two swapped adjacent digits, changes the weighted total in a way that is very unlikely to stay divisible by the modulus. ISBN-10 uses modulus 11, which also catches transpositions cleanly; ISBN-13 uses the same 1-and-3 weighting as EAN barcodes.",
        invariants: [
            "After processing i characters, the running total is the weighted sum of exactly those i characters.",
            "The weight of each character depends only on its position, never on its value.",
            "For a valid code the final total is a multiple of the modulus, whatever the digits are.",
        ],
        correctness:
            "For ISBN-10 the total is sum over i of (10 - i) · d(i), and validity is total ≡ 0 (mod 11). Since 11 is prime, changing one digit changes the total by a nonzero multiple of the weight, and swapping adjacent digits changes it by d(i) - d(i+1), both of which are nonzero modulo 11 unless the digits are equal. ISBN-13 uses weights 1 and 3; modulo 10, a single digit error changes the total by the weight times the difference, which is nonzero unless the difference is 0 or 5, and a transposition changes it by twice the digit difference.",
        complexityRationale:
            "The single pass performs a constant amount of arithmetic per character, so time is linear. Only a total and a few scalars are stored, so extra space is constant apart from the frames.",
        uses: [
            "Validating book identifiers before cataloging or lookup",
            "Teaching positional weighting and modular arithmetic checks",
            "Catching transcription errors when ISBNs are typed by hand",
        ],
        references: [
            "ISO 2108: Information and documentation - International Standard Book Number (ISBN)",
            "Verhoeff, Error Detecting Decimal Codes, Mathematical center Tracts 29 (1969)",
        ],
        workedExample:
            "For ISBN-13 978-0-306-40615-7 the weighted sum is 9 + 21 + 8 + 0 + 3 + 0 + 6 + 12 + 0 + 18 + 1 + 15 + 7 = 100, which is divisible by 10. For ISBN-10 0-306-40615-2 the sum is 0 + 27 + 0 + 42 + 24 + 0 + 24 + 3 + 10 + 2 = 132, which is divisible by 11.",
    },
};

export default module;
