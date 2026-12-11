/**
 * non-restoring-division.ts - Binary division without a restore step.
 *
 * Restoring division subtracts the divisor, and if the partial remainder goes
 * negative it adds the divisor straight back. Non-restoring division keeps the
 * negative remainder and compensates on the next iteration by adding instead
 * of subtracting. Each iteration shifts in one dividend bit, performs one
 * add or subtract, and appends a quotient bit. A final correction restores a
 * negative remainder.
 *
 *   Time:  O(b) for b bits of the dividend
 *   Space: O(b) for the quotient and remainder
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CellSpec {
    row: number;
    col: number;
    label: string;
    state: EntityState;
}

function makeCells(cells: CellSpec[]): VisualEntity[] {
    return cells.map((spec, index) => ({
        id: `cell-${spec.row}-${spec.col}-${index}`,
        type: "cell" as const,
        label: spec.label,
        value: spec.label,
        state: spec.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: spec.row, col: spec.col },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { dividend?: number; divisor?: number } | null) ?? {};
    const dividend = Math.max(
        0,
        Math.min(255, typeof task.dividend === "number" ? Math.trunc(task.dividend) : 13),
    );
    const divisor = Math.max(
        0,
        Math.min(255, typeof task.divisor === "number" ? Math.trunc(task.divisor) : 3),
    );
    const bits = dividend === 0 ? [0] : dividend.toString(2).split("").map(Number);
    const n = bits.length;

    let step = 0;
    let remainder = 0;
    let quotient = 0;
    const quotientBits: number[] = new Array(n).fill(0);
    let processed = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const cells: CellSpec[] = [];
        for (let i = 0; i < n; i += 1) {
            cells.push({
                row: 0,
                col: i,
                label: String(bits[i]),
                state: i < processed ? "visited" : i === processed ? "comparing" : "unvisited",
            });
        }
        for (let i = 0; i < n; i += 1) {
            cells.push({
                row: 1,
                col: i,
                label: quotientBits[i] ? "1" : "0",
                state: quotientBits[i] ? "sorted" : "idle",
            });
        }
        cells.push({
            row: 2,
            col: 0,
            label: `R=${remainder}`,
            state: remainder < 0 ? "error" : "highlight",
        });
        return {
            stepNumber: step++,
            entities: makeCells(cells),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { dividend, divisor, remainder, quotient, bit: bits[processed] ?? 0, ...meta },
        };
    };

    if (divisor === 0) {
        yield frame(`Cannot divide ${dividend} by zero.`, 7, { valid: false });
        return;
    }

    yield frame(`Divide ${dividend} by ${divisor} in binary, most significant bit first.`, 0);

    for (let i = 0; i < n; i += 1) {
        const bit = bits[i] as number;
        processed = i;
        yield frame(`Process bit ${i} (${bit}) of the dividend.`, 1);

        remainder = 2 * remainder + bit;
        yield frame(`Shift the remainder left and bring in ${bit}: R = ${remainder}.`, 2);

        if (remainder >= 0) {
            remainder -= divisor;
            yield frame(`R is nonnegative, so subtract ${divisor}: R = ${remainder}.`, 3);
        } else {
            remainder += divisor;
            yield frame(`R is negative, so add ${divisor}: R = ${remainder}.`, 4);
        }

        quotient *= 2;
        quotientBits[i] = remainder >= 0 ? 1 : 0;
        quotient += quotientBits[i] as number;
        yield frame(
            `The remainder is ${remainder >= 0 ? "nonnegative" : "negative"}, so the quotient bit is ${quotientBits[i]}.`,
            5,
        );
        processed = i + 1;
    }

    if (remainder < 0) {
        remainder += divisor;
        yield frame(`Correct the negative remainder: R = ${remainder}.`, 6);
    }

    yield frame(
        `${dividend} = ${divisor} * ${quotient} + ${remainder}.`,
        7,
        { valid: true, quotient, remainder },
    );
}

const module: AlgorithmModule = {
    id: "non-restoring-division",
    name: "Non-Restoring Division",
    category: "math",
    complexity: { time: "O(b)", space: "O(b)" },
    defaultInput: { dividend: 13, divisor: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with remainder 0 and quotient 0",
        "process each dividend bit from most significant to least",
        "shift the remainder left and bring in the next bit",
        "if the remainder is nonnegative, subtract the divisor",
        "otherwise add the divisor",
        "append 1 to the quotient if the remainder is nonnegative, else 0",
        "after the last bit, add the divisor back if the remainder is negative",
        "done: report the quotient and remainder",
    ],
    education: {
        intuition:
            "Long division usually backs up when a guess is too large: subtract, see a negative remainder, and add the divisor back. Non-restoring division avoids that undo by carrying the negative remainder forward. A negative partial remainder tells the next iteration to add instead of subtract, and the sign also decides the quotient bit.",
        invariants: [
            "After i bits, the signed remainder equals the value of those bits minus the quotient built so far times the divisor.",
            "The quotient bits are exactly the signs of the corrected remainders.",
            "The final remainder lies between 0 and the divisor once the correction is applied.",
        ],
        correctness:
            "The loop maintains the division invariant remainder = prefix - quotient * divisor. Shifting doubles both the prefix and the quotient, bringing in the next bit adds it to the prefix, and the add or subtract keeps the invariant while choosing the quotient bit from the sign. At the end the correction makes the remainder nonnegative, so quotient and remainder are the floor quotient and the modulus.",
        complexityRationale:
            "There is one iteration per bit of the dividend, and each iteration does a constant number of additions and shifts on values that fit in a machine word. The quotient and the per-bit history need one entry per bit.",
        uses: [
            "Hardware integer dividers that avoid a restore multiplexer",
            "Teaching signed-remainder arithmetic in computer architecture",
            "Explaining the basis of SRT division variants",
        ],
        references: [
            "Patterson and Hennessy, Computer Organization and Design, arithmetic chapter",
            "Parhami, Computer Arithmetic: Algorithms and Hardware Designs, Chapter 13",
        ],
        workedExample:
            "For 13 / 3 (1101 / 0011): the signed remainders after each bit are -2, 0, -3, -2, giving quotient bits 0, 1, 0, 0. The final remainder is negative, so adding 3 gives 1 and the quotient is 4: 13 = 3 * 4 + 1.",
    },
};

export default module;
