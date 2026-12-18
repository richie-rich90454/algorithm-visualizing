/**
 * iban-validation.ts - International Bank Account Number validation.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An IBAN is a country code, two check digits, and a country-specific account
 * part. Remove the spaces, move the first four characters to the end, replace
 * every letter by a two-digit number (A = 10, ..., Z = 35), and read the result
 * as one huge decimal number. Its remainder modulo 97 is 1 exactly when the
 * check digits are correct.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each character updates the remainder once
 *   Space: O(1) - a single remainder below 97
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The rearranged IBAN is shown with the running remainder.
 *   - The character being folded in is YELLOW (comparing).
 *   - Characters already folded in are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Drop spaces and uppercase the IBAN. */
export function normalizeIban(raw: string): string {
    return raw.replace(/\s/g, "").toUpperCase();
}

/** Remainder modulo 97 of the rearranged numeric form, or -1 on a bad character. */
export function ibanMod97(raw: string): number {
    const iban = normalizeIban(raw);
    if (iban.length < 4) return -1;
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    let remainder = 0;
    for (const ch of rearranged) {
        if (ch >= "0" && ch <= "9") {
            remainder = (remainder * 10 + (ch.charCodeAt(0) - 48)) % 97;
        } else if (ch >= "A" && ch <= "Z") {
            remainder = (remainder * 100 + (ch.charCodeAt(0) - 55)) % 97;
        } else {
            return -1;
        }
    }
    return remainder;
}

/** A well-formed IBAN has two letters, two digits, and 4 to 34 characters total. */
export function isValidIban(raw: string): boolean {
    const iban = normalizeIban(raw);
    if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban)) return false;
    if (iban.length < 4 || iban.length > 34) return false;
    return ibanMod97(iban) === 1;
}

function textEntities(
    rearranged: string,
    cursor: number,
    remainder: number,
    done: boolean,
): VisualEntity[] {
    const display = `${rearranged}  rem ${remainder}`;
    return [...display].map((ch, index) => {
        let state: EntityState = "idle";
        if (index < rearranged.length) {
            if (done) state = "sorted";
            else if (index < cursor) state = "sorted";
            else if (index === cursor) state = "comparing";
        } else {
            state = "highlight";
        }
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
    const task = (input as { iban?: string } | null) ?? {};
    const raw = (typeof task.iban === "string" ? task.iban : "GB82 WEST 1234 5698 7654 32").slice(
        0,
        64,
    );
    const iban = normalizeIban(raw);
    const rearranged = iban.length >= 4 ? iban.slice(4) + iban.slice(0, 4) : iban;
    const country = iban.slice(0, 2);
    const checkDigits = iban.slice(2, 4);
    const valid = isValidIban(iban);
    let remainder = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        cursor: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities(rearranged, cursor, remainder, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { iban, rearranged, remainder, valid, country, checkDigits },
    });

    yield frame(`Normalize ${JSON.stringify(raw)} to ${iban || "(empty)"}.`, 0, -1);
    yield frame(`Move the first four characters to the end: ${rearranged}.`, 1, -1);
    for (let i = 0; i < rearranged.length; i += 1) {
        const ch = rearranged.charAt(i);
        if (ch >= "A" && ch <= "Z") {
            const value = ch.charCodeAt(0) - 55;
            yield frame(`Letter ${ch} becomes ${value}; append both digits.`, 2, i);
            remainder = (remainder * 100 + value) % 97;
        } else if (ch >= "0" && ch <= "9") {
            yield frame(`Digit ${ch} is read as itself.`, 2, i);
            remainder = (remainder * 10 + (ch.charCodeAt(0) - 48)) % 97;
        } else {
            yield frame(
                `"${ch}" is neither a digit nor a letter, so the IBAN cannot be valid.`,
                2,
                i,
            );
            break;
        }
        yield frame(`Remainder modulo 97 after ${i + 1} character(s): ${remainder}.`, 3, i);
    }
    yield frame(
        `Final remainder ${remainder} is ${remainder === 1 ? "1, so the check digits are correct" : "not 1, so the check digits are wrong"}.`,
        4,
        rearranged.length - 1,
    );
    yield frame(
        `Done: IBAN ${iban} from ${country || "??"} with check digits ${checkDigits || "??"} is ${valid ? "valid" : "invalid"}.`,
        5,
        rearranged.length - 1,
        true,
    );
}

const module: AlgorithmModule = {
    id: "iban-validation",
    name: "IBAN Validation",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { iban: "GB82 WEST 1234 5698 7654 32" },
    visualType: "text",
    run,
    pseudocode: [
        "remove spaces and convert the IBAN to uppercase",
        "move the first four characters to the end",
        "replace each letter with its two-digit value, A = 10 through Z = 35",
        "keep the remainder modulo 97 while reading the digits left to right",
        "the IBAN is valid when the final remainder is 1",
        "done: report the verdict with the country and check digits",
    ],
    education: {
        intuition:
            "An IBAN is a very long number wearing letters as clothing. Mapping letters to numbers turns it into plain decimal digits, and the check digits were chosen so that the whole number is congruent to 1 modulo 97. Because 97 is prime, a single wrong character almost always breaks that congruence, which makes the check remarkably strong for only two digits.",
        invariants: [
            "After reading a prefix, the remainder equals that prefix interpreted as a decimal number modulo 97.",
            "A letter contributes its two-digit value, so it is equivalent to reading two decimal digits.",
            "For a valid IBAN the remainder over the complete rearranged string is exactly 1.",
        ],
        correctness:
            "Appending a digit d to a number N gives 10N + d, so the remainder update (r · 10 + d) mod 97 is exact; a letter contributes two digits and uses (r · 100 + v) mod 97. Induction over the characters shows the running remainder is always the prefix modulo 97. Since the rearranged string is the numeric image of the original IBAN rotated by four characters, a remainder of 1 is precisely the ISO 13616 checksum condition.",
        complexityRationale:
            "Each character performs one multiply and one reduction modulo a constant, so time is linear in the IBAN length. The remainder is always below 97, so extra space is constant apart from the emitted frames.",
        uses: [
            "Rejecting mistyped bank account numbers before a transfer",
            "Client-side validation in payment forms",
            "Teaching modular arithmetic as an error-detecting code",
        ],
        references: [
            "ISO 13616: Financial services - IBAN",
            "European Committee for Banking Standards, IBAN: International Bank Account Number (2003)",
        ],
        workedExample:
            "For GB82 WEST 1234 5698 7654 32 the rearranged string is WEST12345698765432GB82. Expanding letters gives 3214282912345698765432161182, and that number leaves remainder 1 modulo 97, so the IBAN is valid.",
    },
};

export default module;
