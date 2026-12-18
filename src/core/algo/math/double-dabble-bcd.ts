/**
 * double-dabble-bcd.ts - Binary to packed BCD with the shift-and-add-3 method.
 *
 * A binary number converts to decimal by repeatedly shifting through a BCD
 * register, one input bit at a time. After each shift a decimal digit can
 * exceed 9; the double-dabble rule prevents that by adding 3 to every digit
 * that is 5 or more *before* the shift. Adding 3 and then shifting is the same
 * as adding 6 afterwards, which is exactly the correction a carry into the
 * next decimal place would make.
 *
 *   Time:  O(b * d) for b bits and d decimal digits
 *   Space: O(d)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function decimalValue(digits: number[]): number {
    return digits.reduce((total, digit) => total * 10 + digit, 0);
}

function makeCells(
    bits: number[],
    digits: number[],
    processed: number,
    digitStates: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    bits.forEach((bit, index) => {
        cells.push({
            id: `bit-${index}`,
            type: "cell" as const,
            label: String(bit),
            value: bit,
            state: index < processed ? "visited" : index === processed ? "comparing" : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    });
    digits.forEach((digit, index) => {
        cells.push({
            id: `digit-${index}`,
            type: "cell" as const,
            label: String(digit),
            value: digit,
            state: digitStates.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    let n = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 173;
    n = Math.max(0, Math.min(999, n));

    const bits = n === 0 ? [0] : n.toString(2).split("").map(Number);
    const width = Math.max(1, String(n).length);
    const digits: number[] = new Array(width).fill(0);
    let step = 0;
    let processed = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        digitStates: Map<number, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(bits, digits, processed, digitStates),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            n,
            bits: bits.slice(),
            digits: digits.slice(),
            decimal: decimalValue(digits),
            ...meta,
        },
    });

    yield frame(`Convert ${n} from binary to BCD with ${width} decimal digit(s).`, 0);

    for (let i = 0; i < bits.length; i += 1) {
        const bit = bits[i] as number;
        processed = i;
        yield frame(`Process bit ${i} (${bit}) from the most significant side.`, 1);

        const added = new Map<number, EntityState>();
        for (let d = 0; d < digits.length; d += 1) {
            if ((digits[d] as number) >= 5) {
                digits[d] = (digits[d] as number) + 3;
                added.set(d, "highlight");
            }
        }
        yield frame(
            added.size > 0
                ? "Digits of 5 or more had 3 added."
                : "No digit is 5 or more, so nothing is added.",
            2,
            added,
        );

        let carry = 0;
        for (let d = digits.length - 1; d >= 0; d -= 1) {
            const value = ((digits[d] as number) << 1) | carry;
            digits[d] = value & 0xf;
            carry = value >> 4;
        }
        yield frame("Shift the BCD register left by one bit.", 3);

        digits[digits.length - 1] = (digits[digits.length - 1] as number) | bit;
        yield frame(`Insert ${bit} at the bottom of the register.`, 4, new Map(), { bit });

        yield frame(`Digits are now ${digits.join("")} (${decimalValue(digits)}).`, 4);
        processed = i + 1;
        yield frame(`Bit ${i} consumed; ${i + 1} of ${bits.length} done.`, 4);
    }

    yield frame(`Done: ${n} in BCD is ${digits.join(" ")}.`, 5, new Map(), {
        bcd: digits.join(""),
    });
}

const module: AlgorithmModule = {
    id: "double-dabble-bcd",
    name: "Double Dabble (Binary to BCD)",
    category: "math",
    complexity: { time: "O(b * d)", space: "O(d)" },
    defaultInput: { n: 173 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with all BCD digits zero",
        "for each binary bit from most significant to least",
        "for each BCD digit of 5 or more, add 3",
        "shift the BCD register left by one bit",
        "insert the current bit, record the digits, and count it consumed",
        "done: the BCD digits spell the decimal value",
    ],
    education: {
        intuition:
            "Packed BCD stores one decimal digit per four-bit nibble. Shifting the whole register left doubles the represented value, but a decimal digit may become 10 or more and then no longer looks like a decimal digit. Adding 3 to any digit that is at least 5 before the shift pre-compensates, so after doubling it lands on the right digit with a carry into the next decimal place.",
        invariants: [
            "After each input bit, the BCD register equals the binary prefix read so far.",
            "Every BCD nibble is a valid decimal digit between 0 and 9 after the shift.",
            "The number of nibbles is enough to hold the decimal value of the input.",
        ],
        correctness:
            "Suppose a nibble is d before the shift. After doubling it holds 2d plus the carry from below. If d >= 5 then 2d >= 10, so the true decimal result needs a carry and a digit of 2d - 10. Pre-adding 3 makes the nibble 2(d + 3) = 2d + 6, whose low digit is 2d - 10 with the carry of 1 included, exactly the correction. Induction over the input bits therefore keeps the register equal to the prefix value.",
        complexityRationale:
            "Each of b input bits performs one pass over the d decimal digits, for O(b * d) work. Only the d nibbles and the input bits are stored.",
        uses: [
            "Driving seven-segment displays from a binary counter",
            "Converting sensor values to decimal on tiny microcontrollers",
            "Teaching shift-and-correct arithmetic in digital design",
        ],
        references: [
            "Parhami, Computer Arithmetic: Algorithms and Hardware Designs, Chapter 4",
            "Johnson, Efficient Shift-and-Add Conversion of Binary to BCD, Xcell Journal (2007)",
        ],
        workedExample:
            "For 173 (10101101) with three digits: after the first four bits 1010 the register is 010, and after all eight bits it is 1 7 3, matching the decimal value 173.",
    },
};

export default module;
