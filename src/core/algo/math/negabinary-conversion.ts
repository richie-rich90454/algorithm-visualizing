/**
 * negabinary-conversion.ts – Negabinary (Base -2) Conversion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Negabinary writes an integer in base -2 using the digits 0 and 1. Because
 * the base alternates sign, both positive and negative numbers have ordinary
 * looking representations with no minus sign. Repeatedly take the
 * nonnegative remainder modulo 2 and divide (n - r) by -2; every integer has
 * exactly one such representation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log |n|) – one digit per division
 *   Space: O(log |n|) for the digits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top row is the current value of n in decimal.
 *   - The bottom row is the base -2 digit string, most significant first.
 *   - The newest digit is YELLOW (comparing).
 *   - The finished representation is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Digits are always 0 or 1.
 *   - The remainder must be the nonnegative residue, not JavaScript's %.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build one row of character entities for a text fragment.
 *
 * @param text The fragment to display.
 * @param kind Prefix for the entity ids.
 * @param states States by character index.
 * @returns Character entities.
 */
function charRow(text: string, kind: string, states: Map<number, EntityState>): VisualEntity[] {
    return text.split("").map((ch, index) => ({
        id: `char-${kind}-${index}`,
        type: "character" as const,
        label: ch,
        value: ch,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, char: ch },
    }));
}

/**
 * Build the two rows of characters.
 *
 * @param n Current integer value.
 * @param digits Current base -2 digits, most significant first.
 * @param nStates States for the decimal row.
 * @param digitStates States for the digit row.
 * @returns Character entities.
 */
function makeRows(
    n: number,
    digits: string,
    nStates: Map<number, EntityState>,
    digitStates: Map<number, EntityState>,
): VisualEntity[] {
    return [...charRow(String(n), "n", nStates), ...charRow(digits, "neg", digitStates)];
}

/** Evaluate a negabinary digit string as an exact integer. */
function evaluate(digits: string): bigint {
    let value = 0n;
    for (const ch of digits) {
        value = value * -2n + BigInt(ch === "1" ? 1 : 0);
    }
    return value;
}

/**
 * The negabinary generator.
 *
 * @param input `{ value }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { value?: number } | null) ?? {};
    const requested = typeof task.value === "number" ? Math.trunc(task.value) : 13;
    const original = Number.isFinite(requested) && Math.abs(requested) <= 1_000_000 ? requested : 13;

    let step = 0;
    let n = original;
    let digits = "";

    const frame = (
        nStates: Map<number, EntityState>,
        digitStates: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeRows(n, digits, nStates, digitStates),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { n, digits: digits === "" ? "0" : digits, ...extra },
    });

    yield frame(new Map(), new Map(), `Convert ${n} to base -2.`, 0);
    step += 1;

    let iterations = 0;
    while (n !== 0 && iterations < 64) {
        yield frame(new Map([[0, "comparing"]]), new Map(), `n = ${n} is nonzero, so another digit is needed.`, 1);
        step += 1;

        const r = ((n % 2) + 2) % 2;
        yield frame(
            new Map([[0, "highlight"]]),
            new Map(),
            `Remainder r = ${n} mod 2 = ${r} (nonnegative residue).`,
            2,
            { remainder: r },
        );
        step += 1;

        digits = String(r) + digits;
        yield frame(
            new Map([[0, "highlight"]]),
            new Map([[0, "comparing"]]),
            `Prepend ${r}: the digits are now ${digits}.`,
            3,
        );
        step += 1;

        n = (n - r) / -2;
        yield frame(new Map([[0, "comparing"]]), new Map([[0, "active"]]), `n becomes (n - r) / -2 = ${n}.`, 4);
        step += 1;
        iterations += 1;
    }

    const shown = digits === "" ? "0" : digits;
    const verified = evaluate(shown);
    const finalDigits = new Map<number, EntityState>();
    for (let i = 0; i < shown.length; i += 1) {
        finalDigits.set(i, "sorted");
    }
    yield frame(
        new Map([[0, "sorted"]]),
        finalDigits,
        `${original} in base -2 is ${shown} (value ${verified.toString()}).`,
        5,
        { verified: verified.toString() },
    );
}

/** The Negabinary Conversion module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In base -2 each place alternates sign: 1, -2, 4, -8, and so on. Dividing by -2 with a nonnegative remainder produces one digit at a time, and the sign flip means positive and negative values both get ordinary binary-looking digits.",
        invariants: [
            "The digits produced so far, read in base -2, plus the current n times the next place value equals the original number.",
            "Every digit is 0 or 1.",
            "The remainder is always the nonnegative residue modulo 2.",
        ],
        correctness:
            "Write n = (-2) q + r with r in {0, 1}. Then q = (n - r) / -2 is an integer and n has the same value as digit r followed by the representation of q. Repeating reduces |q| below |n|, so the process terminates at zero. Uniqueness follows because the remainder is forced: r must be n mod 2 as a nonnegative residue, so each digit is determined.",
        complexityRationale:
            "Each division by -2 roughly halves the magnitude, so there are O(log |n|) digits. Storing the digit string costs O(log |n|) space.",
        uses: [
            "Teaching signed-digit representations without a sign bit",
            "Number-system puzzles and arithmetic games",
            "Understanding negative-base uniqueness proofs",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.1",
            "Gardner, Mathematical Games: The remarkable lore of negative bases, Scientific American",
        ],
        workedExample:
            "For 13: remainders are 1, 0, 1, 1, 1, giving 11101. Check 16 - 8 + 4 - 2 + 1 = 13.",
    },
    id: "negabinary-conversion",
    name: "Negabinary (Base -2) Conversion",
    category: "math",
    complexity: { time: "O(log |n|)", space: "O(log |n|)" },
    defaultInput: { value: 13 },
    visualType: "text",
    run,
    pseudocode: [
        "start with the integer n and an empty digit string",
        "while n is not zero",
        "take r = n mod 2 as the nonnegative remainder",
        "prepend r to the base -2 digits",
        "replace n with (n - r) / (-2)",
        "done: the digit string equals the original value in base -2",
    ],
};

export default module;
