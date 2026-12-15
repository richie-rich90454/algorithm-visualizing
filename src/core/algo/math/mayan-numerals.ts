/**
 * mayan-numerals.ts - Conversion of a decimal integer into Mayan base-20 digits.
 *
 * The Maya wrote numbers in a vigesimal (base-20) system. A digit from 0 to 19
 * is drawn with dots (each worth one) and bars (each worth five), and a shell
 * stands for zero. Positions carry powers of twenty, so the written value is
 * the sum of digit_i * 20^i. This module repeatedly divides by twenty,
 * collects the remainders, and annotates each digit with the glyph it would
 * have been drawn as.
 *
 *   Time:  O(digits)
 *   Space: O(digits)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function glyph(digit: number): string {
    if (digit === 0) return "shell";
    const bars = Math.floor(digit / 5);
    const dots = digit % 5;
    const parts: string[] = [];
    if (bars > 0) parts.push(`${bars} bar${bars === 1 ? "" : "s"}`);
    if (dots > 0) parts.push(`${dots} dot${dots === 1 ? "" : "s"}`);
    return parts.join(" + ");
}

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value} (${glyph(value)})`,
        value,
        state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, glyph: glyph(value) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 2026;
    let remaining = Math.max(0, Math.min(1_000_000_000, requested));

    const digits: number[] = [];
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: bars(digits, digits.length > 0 ? 0 : -1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(`Start with ${remaining} and no base-20 digits.`, 0, { remaining, digits: [], quotient: 0, remainder: 0 });
    step += 1;

    while (remaining > 0) {
        yield frame(`${remaining} is greater than zero, so take one more digit.`, 1, { remaining, digits: digits.slice() });
        step += 1;

        const quotient = Math.floor(remaining / 20);
        const remainder = remaining % 20;
        yield frame(`Divide ${remaining} by 20: quotient ${quotient}, remainder ${remainder}.`, 2, {
            remaining,
            quotient,
            remainder,
            digits: digits.slice(),
        });
        step += 1;

        digits.unshift(remainder);
        yield frame(`Prepend digit ${remainder} (${glyph(remainder)}).`, 3, {
            remaining,
            quotient,
            remainder,
            digits: digits.slice(),
        });
        step += 1;

        remaining = quotient;
        yield frame(`Set the remaining value to ${remaining}.`, 4, { remaining, digits: digits.slice() });
        step += 1;
    }

    const finalDigits = digits.length > 0 ? digits : [0];
    const placeValues = finalDigits.map((_digit, index) => 20 ** (finalDigits.length - 1 - index));
    const glyphs = finalDigits.map(glyph);
    yield frame(`Map each digit to its glyph: ${glyphs.join(", ")}.`, 5, {
        digits: finalDigits,
        glyphs,
        placeValues,
    });
    step += 1;

    const value = finalDigits.reduce((sum, digit, index) => sum + digit * (placeValues[index] as number), 0);
    yield frame(`Done: ${value} is written as ${finalDigits.join(".")} in base 20 (${glyphs.join(" | ")}).`, 6, {
        digits: finalDigits,
        glyphs,
        placeValues,
        value,
    });
}

const module: AlgorithmModule = {
    id: "mayan-numerals",
    name: "Mayan Numerals",
    category: "math",
    complexity: { time: "O(digits)", space: "O(digits)" },
    defaultInput: { n: 2026 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the number n and an empty digit list",
        "while n is greater than zero:",
        "divide n by 20, keeping the quotient and the remainder",
        "prepend the remainder to the digit list",
        "set n to the quotient",
        "map each digit to its Mayan glyph",
        "done: report the digits, glyphs, and place values",
    ],
    education: {
        intuition:
            "Base-20 works exactly like base-10, except each position is worth twenty times the one to its right. Repeated division peels off the least significant digit as a remainder; the quotient holds the higher positions. Once the digits are known, each one is drawn with the Mayan dot-and-bar notation: a dot is one, a bar is five, and a shell is zero.",
        invariants: [
            "At every step, the original number equals the remaining quotient times 20^d plus the value of the digits collected so far.",
            "Each collected remainder lies between 0 and 19, so it is a valid vigesimal digit.",
            "The digit list is always stored most significant first after prepending.",
        ],
        correctness:
            "The loop maintains the division identity n = 20 * q + r with 0 <= r < 20. Prepending r and continuing with q reconstructs the base-20 expansion exactly. The loop ends when q is zero, at which point no higher digit can be nonzero. Evaluating the final digit list by place value returns the original number, which the final frame reports.",
        complexityRationale:
            "Every iteration removes one base-20 digit, so the number of iterations is the number of digits, about log base 20 of n. Each iteration does one division and one array insertion, and the digit list stores one number per digit.",
        uses: [
            "Teaching positional numeration and non-decimal bases",
            "Historical and anthropological presentation of Mesoamerican writing",
            "Converting between bases in recreational mathematics",
        ],
        references: [
            "Closs, Native American Mathematics, University of Texas Press, 1986",
            "Ifrah, The Universal History of Numbers, Wiley, 2000",
        ],
        workedExample:
            "Take 2026. Dividing by 20 gives quotient 101 and remainder 6, so the last digit is 6 (one bar and one dot). Then 101 gives quotient 5 and remainder 1, and finally 5 gives quotient 0 and remainder 5. The digits are 5.1.6, worth 5*400 + 1*20 + 6 = 2026.",
    },
};

export default module;
