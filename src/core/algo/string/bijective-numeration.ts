/**
 * bijective-numeration.ts - Bijective Numeration.
 *
 * In bijective base-k numeration every digit comes from 1..k and there is no
 * zero, so each positive integer has exactly one representation and the empty
 * string is not a number. This is the system behind spreadsheet columns
 * (A, B, ..., Z, AA, ...) and behind many one-based identifier schemes.
 *
 *   Time:  O(log_k n) for encoding and decoding
 *   Space: O(log_k n) for the digits
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, Math.trunc(value)));
}

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function digitText(digit: number, base: number): string {
    if (base <= 26 && digit >= 1 && digit <= 26) {
        return `${digit} '${String.fromCharCode(64 + digit)}'`;
    }
    return String(digit);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; base?: number } | null) ?? {};
    const original = clamp(typeof task.n === "number" ? task.n : 2026, 1, 1_000_000_000);
    const base = clamp(typeof task.base === "number" ? task.base : 26, 2, 36);

    const digits: number[] = [];
    let value = original;
    let decoded = 0;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [cell(0, 0, `n=${original}`, original, value > 0 ? "comparing" : "sorted")];
        digits.forEach((digit, index) => {
            entities.push(cell(1, index, digitText(digit, base), digit, "highlight"));
        });
        entities.push(cell(2, 0, `decoded=${decoded}`, decoded, decoded === original ? "sorted" : "idle"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { base, value, digits: digits.slice(), decoded, ...meta },
        };
    };

    yield frame(`Encode ${original} in bijective base ${base}, then decode it back.`, 0);
    step += 1;

    while (value > 0) {
        yield frame(`n = ${value} is positive, so subtract one: ${value - 1}.`, 1, { before: value });
        step += 1;
        value -= 1;

        const digit = (value % base) + 1;
        digits.push(digit);
        yield frame(`Append digit (${value} mod ${base}) + 1 = ${digit} as the next least-significant digit.`, 2, { digit });
        step += 1;

        const quotient = Math.floor(value / base);
        yield frame(`Continue with floor(${value} / ${base}) = ${quotient}.`, 3, { quotient });
        step += 1;
        value = quotient;
    }

    yield frame(`n is zero; the digits least-significant first are [${digits.join(", ")}].`, 1, { stopped: true });
    step += 1;

    for (let index = digits.length - 1; index >= 0; index -= 1) {
        const digit = digits[index] as number;
        decoded = decoded * base + digit;
        yield frame(`Decode ${digitText(digit, base)}: value = value * ${base} + ${digit} = ${decoded}.`, 4, {
            digit,
            decoded,
        });
        step += 1;
    }

    const canonical = [...digits].reverse().map((digit) => digitText(digit, base)).join(" ");
    yield frame(`Done: ${canonical} decodes to ${decoded}, which equals the original ${original}.`, 5, {
        canonical,
        matches: decoded === original,
    });
}

const module: AlgorithmModule = {
    id: "bijective-numeration",
    name: "Bijective Numeration",
    category: "string",
    complexity: { time: "O(log_k n)", space: "O(log_k n)" },
    defaultInput: { n: 2026, base: 26 },
    visualType: "grid",
    run,
    pseudocode: [
        "given a positive integer n and a base k, start with an empty digit list",
        "while n is positive: subtract one from n",
        "append (n mod k) + 1 as the next least-significant digit",
        "replace n with floor(n / k)",
        "reverse the digits and decode: value = value * k + digit",
        "done: the decoded value must equal the original n",
    ],
    education: {
        intuition:
            "Ordinary base-k digits run 0..k-1, which is why 0 and the empty string collide. Bijective numeration shifts the digits to 1..k by subtracting one before each division, so every positive integer gets a unique non-empty digit string and there is no zero digit to confuse things.",
        invariants: [
            "Every produced digit lies in 1..k.",
            "After m digits, the remaining value times k^m plus the emitted digits reconstructs the original n.",
            "The decode accumulator equals the value of the digits consumed so far.",
        ],
        correctness:
            "The encode loop maintains value = n - 1 at the start of each iteration, so (n - 1) mod k + 1 is exactly the bijective digit and floor((n - 1) / k) is the remaining prefix. Reversing the least-significant-first list gives the canonical order, and the decode recurrence value * k + digit inverts the encoding exactly, so the round trip returns the original number.",
        complexityRationale:
            "Each iteration divides the remaining value by k, so there are O(log_k n) iterations, each doing constant arithmetic. The digit list holds one entry per iteration.",
        uses: [
            "Spreadsheet column labels (A, Z, AA, AB)",
            "One-based identifiers without a zero digit",
            "Teaching why numeral systems need a zero",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.1",
            "Rosen, Elementary Number Theory and Its Applications, representation chapters",
        ],
        workedExample:
            "For n = 2026 and k = 26: 2025 mod 26 + 1 = 24, then floor(2025 / 26) = 77; 76 mod 26 + 1 = 25, then 2; 1 mod 26 + 1 = 2, then 0. The digits 24, 25, 2 reversed are B Y X, and B Y X decodes to 2 * 26^2 + 25 * 26 + 24 = 2026.",
    },
};

export default module;
