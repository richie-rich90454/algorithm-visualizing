/**
 * kummer-theorem.ts - Counting carries in the p-adic valuation of a binomial.
 *
 * Kummer's theorem says the exponent of a prime p in C(n, k) equals the number
 * of carries when k and n-k are added in base p. This module performs that
 * addition digit by digit, from the least significant position upward, and
 * counts the carries.
 *
 *   Time:  O(log_p n)
 *   Space: O(log_p n)
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function digitsOf(value: number, base: number, length: number): number[] {
    const out = new Array<number>(length).fill(0);
    let x = value;
    for (let i = 0; i < length && x > 0; i += 1) {
        out[i] = x % base;
        x = Math.floor(x / base);
    }
    return out;
}

function cell(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number; p?: number } | null) ?? {};
    const rawN = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 10;
    const rawK = typeof task.k === "number" && Number.isFinite(task.k) ? Math.trunc(task.k) : 3;
    const rawP = typeof task.p === "number" && Number.isFinite(task.p) ? Math.trunc(task.p) : 2;

    const n = Math.max(0, Math.min(400, rawN));
    const k = Math.max(0, Math.min(n, rawK));
    const p = Math.max(2, Math.min(97, rawP));
    const m = n - k;

    const length = Math.max(1, Math.floor(Math.log(n) / Math.log(p)) + 1);
    const dn = digitsOf(n, p, length);
    const dk = digitsOf(k, p, length);
    const dm = digitsOf(m, p, length);

    let carry = 0;
    let carries = 0;
    const carryIn = new Array<number>(length).fill(0);
    const digitMatches: boolean[] = new Array<boolean>(length).fill(true);

    let step = 0;
    const grid = (activeRow: number, activeCol: number, doneCol: number): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        const rows = [dn, dk, dm];
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < length; col += 1) {
                const value = rows[row]?.[col] ?? 0;
                const state: EntityState =
                    activeRow === row && activeCol === col
                        ? "comparing"
                        : col < doneCol
                          ? "sorted"
                          : "unvisited";
                cells.push(cell(`digit-${row}-${col}`, `${value}`, row, col, state));
            }
        }
        for (let col = 0; col < length; col += 1) {
            const known = col < doneCol || (col === 0 && doneCol >= 0);
            const state: EntityState =
                activeRow === 3 && activeCol === col ? "comparing" : col < doneCol ? "sorted" : "unvisited";
            cells.push(cell(`carry-${col}`, known ? `${carryIn[col] ?? 0}` : "·", 3, col, state));
        }
        return cells;
    };

    const frame = (
        activeRow: number,
        activeCol: number,
        doneCol: number,
        codeLineNumber: number,
        description: string,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: grid(activeRow, activeCol, doneCol),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { base: p, n, k, carries, ...meta },
    });

    yield frame(-1, -1, 0, 0, `Write n = ${n}, k = ${k}, and n-k = ${m} in base ${p}.`, {
        digitsN: dn.slice().reverse() as MetaValue,
        digitsK: dk.slice().reverse() as MetaValue,
        digitsM: dm.slice().reverse() as MetaValue,
    });
    step += 1;

    yield frame(-1, 0, 0, 1, "Align the digits from the least significant position (column 0).");
    step += 1;

    for (let i = 0; i < length; i += 1) {
        carryIn[i] = carry;
        const a = dk[i] ?? 0;
        const b = dm[i] ?? 0;
        const sum = a + b + carry;
        yield frame(1, i, i, 2, `Position ${i}: ${a} + ${b} + carry ${carry} = ${sum}.`, {
            position: i,
            sum,
        });
        step += 1;

        const nextCarry = sum >= p ? 1 : 0;
        if (nextCarry === 1) {
            carries += 1;
            yield frame(3, i, i, 3, `${sum} ≥ ${p}, so the carry out is 1 and the carry count becomes ${carries}.`, {
                position: i,
                carryOut: 1,
            });
        } else {
            yield frame(3, i, i, 4, `${sum} < ${p}, so the carry out is 0.`, {
                position: i,
                carryOut: 0,
            });
        }
        step += 1;

        const resultDigit = sum % p;
        const expected = dn[i] ?? 0;
        digitMatches[i] = resultDigit === expected;
        yield frame(0, i, i + 1, 5, `The result digit ${resultDigit} ${digitMatches[i] ? "matches" : "differs from"} n's digit ${expected}.`, {
            position: i,
            resultDigit,
        });
        step += 1;

        carry = nextCarry;
        yield frame(-1, i + 1, i + 1, 6, `Move to position ${i + 1} with carry ${carry}.`);
        step += 1;
    }

    yield frame(-1, -1, length, 7, `Done: v_${p}(C(${n}, ${k})) = ${carries} from ${carries} carry(ies).`, {
        valuation: carries,
        digitMatches: digitMatches.every(Boolean),
    });
}

const module: AlgorithmModule = {
    id: "kummer-theorem",
    name: "Kummer's Theorem",
    category: "math",
    complexity: { time: "O(log_p n)", space: "O(log_p n)" },
    defaultInput: { n: 10, k: 3, p: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "write n, k, and n-k in base p",
        "align the digits from the least significant position",
        "add the digits of k and n-k plus any carry",
        "if the sum reaches p, keep a carry of 1 and count it",
        "otherwise clear the carry",
        "check that the result digit matches n",
        "advance to the next position",
        "done: v_p(C(n,k)) equals the number of carries",
    ],
    education: {
        intuition:
            "Adding k and n-k in base p must reproduce n. Every time a column overflows, one is carried into the next column. Kummer's theorem observes that each such carry is exactly one factor of p in the binomial coefficient, so counting carries counts the p-adic valuation.",
        invariants: [
            "The partial sum of the processed columns plus the carry equals the low digits of n.",
            "The carry into a column is always 0 or 1 because two digits plus one carry are at most 2p - 1.",
            "The carry count equals the exponent of p accumulated so far.",
        ],
        correctness:
            "Write n! = p^{e_n} times a p-free factor. Legendre's formula gives e_n = (n - s_p(n))/(p - 1), where s_p is the digit sum. Applying it to C(n,k) = n!/(k!(n-k)!) gives (s_p(k) + s_p(n-k) - s_p(n))/(p - 1). Each carry in the base-p addition reduces the digit sum by exactly p - 1, so the carry count equals that quotient. The final carry out of the top column is zero because the sum is exactly n.",
        complexityRationale:
            "The number of base-p digits of n is O(log_p n). Each position performs a constant amount of addition and comparison work, and the grid stores a constant number of rows of that width.",
        uses: [
            "Deciding whether a binomial coefficient is divisible by a prime",
            "Analyzing the p-adic valuation of combinatorial counts",
            "Proving Lucas-type congruence results",
        ],
        references: [
            "Kummer, Über die Ergänzungssätze zu den allgemeinen Reciprocitätsgesetzen, Journal für die reine und angewandte Mathematik, 1852",
            "Granville, Arithmetic Properties of Binomial Coefficients I: Binomial Coefficients Modulo Prime Powers, Canadian Mathematical Society Conference Proceedings, 1997",
        ],
        workedExample:
            "For n = 10, k = 3, and p = 2: 3 is 0011 and 7 is 0111 in base 2. Adding them, position 0 gives 1+1 = 2 (carry), position 1 gives 1+1+1 = 3 (carry), position 2 gives 0+1+1 = 2 (carry), position 3 gives 0+0+1 = 1. Three carries, and indeed C(10,3) = 120 = 2^3 · 15.",
    },
};

export default module;
