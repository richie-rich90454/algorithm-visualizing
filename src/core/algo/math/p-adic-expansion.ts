/**
 * p-adic-expansion.ts – p-adic digit expansion of a rational
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A p-adic number writes a rational as an infinite series
 * a_0 + a_1 p + a_2 p^2 + ... with digits 0 <= a_i < p. The distance between
 * two numbers is p^(-k) where k is the highest power of p dividing their
 * difference, so high-order digits matter less, not more. For a fraction n/d
 * with d not divisible by p, each digit is n * d^(-1) mod p, and the remainder
 * updates to (n - a_i d) / p. A rational produces either a terminating
 * expansion or a repeating one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K p) – K digits, each finding a modular inverse in O(p)
 *   Space: O(K) for the digits and the recorded remainders
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns are digit positions i; rows hold i, n, d, and the digit a_i.
 *   - The current column is YELLOW; finished columns are GREEN.
 *   - A repeated remainder is marked RED (error) because the digits cycle.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The partial sum is congruent to n/d modulo p^K.
 *   - The remainder is always a reduced fraction with denominator coprime to p.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type CellValue = number | string;

const PRIMES = [2, 3, 5, 7, 11, 13];

/** Nonnegative remainder in 0..m-1. */
function mod(value: number, m: number): number {
    return ((value % m) + m) % m;
}

/** Greatest common divisor of two integers, ignoring signs. */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x === 0 ? 1 : x;
}

/** Modular inverse of a mod p by brute force, valid for prime p and a != 0. */
function inverse(a: number, p: number): number {
    const value = mod(a, p);
    for (let x = 1; x < p; x += 1) {
        if ((value * x) % p === 1) return x;
    }
    return 0;
}

/**
 * Build grid cells from a matrix.
 *
 * @param matrix Rows of values.
 * @param states Optional "row,col" → state overrides.
 * @returns Cell entities.
 */
function makeCells(matrix: CellValue[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The p-adic expansion generator.
 *
 * @param input `{ numerator, denominator, prime, digits }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numerator?: number; denominator?: number; prime?: number; digits?: number } | null) ?? {};
    const requestedPrime = Math.trunc(Number(task.prime ?? 2));
    let denominator = Math.max(1, Math.min(1000, Math.trunc(Number(task.denominator ?? 3))));
    let numerator = Math.max(-1000, Math.min(1000, Math.trunc(Number(task.numerator ?? 1))));
    const limit = Math.max(1, Math.min(12, Math.trunc(Number(task.digits ?? 8))));

    // Keep the chosen prime from dividing the denominator so d is invertible.
    let prime = PRIMES.includes(requestedPrime) ? requestedPrime : 2;
    if (denominator % prime === 0) {
        prime = PRIMES.find((p) => denominator % p !== 0) ?? 2;
    }

    const initialGcd = gcd(numerator, denominator);
    numerator /= initialGcd;
    denominator /= initialGcd;

    const matrix: CellValue[][] = [
        Array.from({ length: limit }, (_, i) => i),
        new Array<CellValue>(limit).fill("-"),
        new Array<CellValue>(limit).fill("-"),
        new Array<CellValue>(limit).fill("-"),
    ];

    let step = 0;
    let n = numerator;
    let d = denominator;
    const digits: number[] = [];
    const seen = new Map<string, number>();
    let repeat = -1;

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            prime,
            digits: digits.slice(),
            repeat,
            numerator: n,
            denominator: d,
            ...extra,
        },
    });

    const columnStates = (col: number, state: EntityState): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        for (let c = 0; c < col; c += 1) {
            for (let row = 0; row < 4; row += 1) states.set(`${row},${c}`, "sorted");
        }
        for (let row = 0; row < 4; row += 1) states.set(`${row},${col}`, state);
        return states;
    };

    yield frame(
        new Map(),
        `Reduce ${numerator}/${denominator} and expand it in base ${prime}.`,
        0,
        { reducedNumerator: numerator, reducedDenominator: denominator },
    );

    for (let i = 0; i < limit; i += 1) {
        const key = `${n}/${d}`;
        if (repeat < 0 && seen.has(key)) repeat = seen.get(key) as number;
        seen.set(key, i);

        matrix[1]![i] = n;
        matrix[2]![i] = d;
        yield frame(columnStates(i, "comparing"), `Position ${i}: remainder ${n}/${d}.`, 1, { index: i });

        const inv = inverse(d, prime);
        yield frame(columnStates(i, "comparing"), `The inverse of ${mod(d, prime)} modulo ${prime} is ${inv}.`, 2, {
            index: i,
            inverse: inv,
        });

        const digit = mod(n * inv, prime);
        matrix[3]![i] = digit;
        digits.push(digit);
        yield frame(columnStates(i, "comparing"), `Digit a_${i} = ${n} * ${inv} mod ${prime} = ${digit}.`, 3, {
            index: i,
            digit,
        });

        n = (n - digit * d) / prime;
        yield frame(columnStates(i, "comparing"), `Update n = (${matrix[1]![i]} - ${digit} * ${d}) / ${prime} = ${n}.`, 4, {
            index: i,
            remainderNumerator: n,
        });

        const g = gcd(n, d);
        n /= g;
        d /= g;
        matrix[1]![i] = n;
        matrix[2]![i] = d;
        yield frame(columnStates(i, "comparing"), `Reduce ${n}/${d} by the gcd ${g}.`, 5, {
            index: i,
            gcd: g,
            numerator: n,
            denominator: d,
        });

        yield frame(
            columnStates(i, repeat >= 0 ? "error" : "sorted"),
            repeat >= 0
                ? `The remainder ${n}/${d} lies in the cycle that started at position ${repeat}: the digits repeat.`
                : `Record digit ${digit}; the remainder is now ${n}/${d}.`,
            7,
            { index: i, digit, repeatedAt: repeat },
        );

        if (n === 0) break;
    }

    const partial = digits.reduce((sum, digit, i) => sum + digit * prime ** i, 0);
    const reachedExact = digits.length > 0 && n === 0;
    yield frame(
        new Map(),
        reachedExact
            ? "Stop: the remainder is 0, so the expansion terminates."
            : `Stop: the digit limit ${limit} was reached.`,
        6,
        { partial, stopped: reachedExact ? "exact" : "limit" },
    );

    yield frame(
        new Map(),
        `Done: the first ${digits.length} digit(s) in base ${prime} are [${digits.join(", ")}]; the partial sum ${partial} agrees with ${numerator}/${denominator} modulo ${prime ** digits.length}.`,
        8,
        { partial, modulus: prime ** digits.length, stopped: reachedExact ? "exact" : "limit" },
    );
}

/** The p-adic expansion module, registered with the engine. */
const module: AlgorithmModule = {
    id: "p-adic-expansion",
    name: "p-adic Expansion",
    category: "math",
    complexity: { time: "O(K p)", space: "O(K)" },
    defaultInput: { numerator: 1, denominator: 3, prime: 2, digits: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "reduce the fraction n/d and choose the prime p",
        "for each digit position i from 0",
        "find the inverse of d modulo p",
        "set digit a_i = n * inverse modulo p",
        "update n = (n - a_i * d) / p",
        "reduce the new fraction by the greatest common divisor",
        "stop when n = 0 or the digit limit is reached",
        "record the digit and note a repeated remainder",
        "done: report the digits and the p-adic partial sum",
    ],
    education: {
        intuition:
            "In the p-adic world a number is close to zero when it is divisible by a large power of p. Writing a fraction as a series in powers of p therefore peels off one digit at a time, from the least significant digit upward, and the leftover remainder shrinks p-adically even when it grows in the ordinary sense.",
        invariants: [
            "At the start of position i, n/d equals the unexpanded tail: n/d = sum_{j >= i} a_j p^(j-i).",
            "The denominator stays coprime to p, so it always has a modular inverse.",
            "The partial sum of the digits is congruent to the original fraction modulo p^i.",
        ],
        correctness:
            "Choose a_i as the residue of n/d modulo p. Then n - a_i d is divisible by p, so the new remainder after dividing by p represents the tail exactly. Reducing by a common factor does not change the fraction. Inductively the tail identity holds at every position, hence the partial sum matches the original fraction modulo p^K for K digits. A repeated remainder means the tail is identical to an earlier one, so the digits cycle forever.",
        complexityRationale:
            "Each of the K positions does a brute-force inverse search over at most p residues, a few integer operations, and one gcd, all bounded by the size of the inputs. Storing K digits and remainders is linear in K.",
        uses: [
            "Local analysis in number theory with Hensel's lemma",
            "Solving congruences digit by digit",
            "Teaching non-Archimedean metrics and repeating expansions",
        ],
        references: [
            "Koblitz, p-adic Numbers, p-adic Analysis, and Zeta-Functions",
            "Gouvêa, p-adic Numbers: An Introduction",
        ],
        workedExample:
            "For 1/3 in base 2: 3 is 1 modulo 2, so a_0 = 1 and the remainder becomes (1 - 3)/2 = -1/3. Then a_1 = 1, a_2 = 0, and the remainder returns to -1/3, so the digits 1, 0 repeat. With eight digits [1, 1, 0, 1, 0, 1, 0, 1] the partial sum is 171, and 171 * 3 = 513 is 1 modulo 256.",
    },
};

export default module;
