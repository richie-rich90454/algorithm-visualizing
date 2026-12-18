/**
 * godel-numbering.ts – Gödel numbering of a finite sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Gödel numbering turns a finite list of natural numbers into one integer by
 * pairing each entry a_i with the i-th prime: the code is the product of
 * p_i^(a_i + 1). The +1 keeps the encoding injective even when an entry is 0,
 * because every prime appears with a positive exponent. Unique prime
 * factorization then recovers the list exactly: divide out each prime in turn
 * and subtract one from the exponent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m log C) – m entries, C the size of the code
 *   Space: O(m) for the sequence and the decoded list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds positions, row 1 the entries, row 2 the primes.
 *   - Row 3 shows the exponent a_i + 1 and row 4 the resulting prime power.
 *   - The column being processed is YELLOW; finished columns are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The code is a bijection between finite sequences and a subset of N.
 *   - Decoding is just trial division by consecutive primes.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type CellValue = number | string;

/** The first `count` primes, by trial division. */
function firstPrimes(count: number): number[] {
    const primes: number[] = [];
    for (let candidate = 2; primes.length < count; candidate += 1) {
        let prime = true;
        for (const p of primes) {
            if (p * p > candidate) break;
            if (candidate % p === 0) {
                prime = false;
                break;
            }
        }
        if (prime) primes.push(candidate);
    }
    return primes;
}

/**
 * Build grid cells from a matrix.
 *
 * @param matrix Rows of values.
 * @param states Optional "row,col" → state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: CellValue[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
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
 * The Gödel numbering generator.
 *
 * @param input `{ sequence }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: unknown } | null) ?? {};
    const raw = Array.isArray(task.sequence) ? task.sequence : [2, 0, 1, 3];
    const sequence = raw
        .slice(0, 6)
        .map((value) => Math.max(0, Math.min(6, Math.trunc(Number(value) || 0))));
    if (sequence.length === 0) sequence.push(0);
    const count = sequence.length;
    const primes = firstPrimes(count);

    const matrix: CellValue[][] = [
        Array.from({ length: count }, (_, i) => i),
        sequence.slice(),
        primes.slice(),
        new Array<CellValue>(count).fill("-"),
        new Array<CellValue>(count).fill("-"),
    ];

    let step = 0;
    let code = 1n;
    const codeValue = (): number | string =>
        code <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(code) : code.toString();

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { entries: count, code: codeValue(), sequence: sequence.slice(), ...extra },
    });

    const columnStates = (
        col: number,
        state: EntityState,
        rows: number[],
    ): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        for (let c = 0; c < col; c += 1) {
            for (const row of rows) states.set(`${row},${c}`, "sorted");
        }
        for (const row of rows) states.set(`${row},${col}`, state);
        return states;
    };

    yield frame(
        new Map(),
        `Pair each of the ${count} entries with a prime: ${primes.join(", ")}.`,
        0,
    );

    for (let i = 0; i < count; i += 1) {
        const prime = primes[i] as number;
        const entry = sequence[i] as number;
        yield frame(columnStates(i, "comparing", [1]), `Entry ${i} is ${entry}.`, 1, {
            index: i,
            entry,
        });

        const exponent = entry + 1;
        matrix[3]![i] = exponent;
        yield frame(
            columnStates(i, "comparing", [1, 3]),
            `Raise ${prime} to ${entry} + 1 = ${exponent}.`,
            2,
            {
                index: i,
                prime,
                exponent,
            },
        );

        const power = BigInt(prime) ** BigInt(exponent);
        matrix[4]![i] = power <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(power) : power.toString();
        const before = code;
        code *= power;
        yield frame(
            columnStates(i, "sorted", [1, 3, 4]),
            `Multiply ${before} by ${power} to get ${code}.`,
            3,
            {
                index: i,
                prime,
                power: power <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(power) : power.toString(),
                code: codeValue(),
            },
        );
    }

    yield frame(
        new Map(),
        `The code ${code} is a product of prime powers, so its factorization is unique.`,
        4,
        {
            code: codeValue(),
        },
    );

    let remaining = code;
    const remainingValue = (): number | string =>
        remaining <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(remaining) : remaining.toString();
    const decoded: number[] = [];
    yield frame(new Map(), `Decode ${code} by dividing out the primes in order.`, 5, {
        remaining: remainingValue(),
    });

    for (let i = 0; i < count; i += 1) {
        const prime = primes[i] as number;
        yield frame(
            columnStates(i, "comparing", [2]),
            `Look at prime ${prime}; remaining is ${remaining}.`,
            6,
            {
                index: i,
                prime,
                remaining: remainingValue(),
            },
        );

        let exponent = 0;
        while (remaining % BigInt(prime) === 0n) {
            remaining /= BigInt(prime);
            exponent += 1;
        }
        yield frame(
            columnStates(i, "comparing", [2]),
            `Divided ${prime} out ${exponent} time(s); remaining ${remaining}.`,
            7,
            {
                index: i,
                prime,
                exponent,
                remaining: remainingValue(),
            },
        );

        decoded.push(exponent - 1);
        yield frame(
            columnStates(i, "sorted", [2]),
            `Append ${exponent} - 1 = ${exponent - 1} to the sequence.`,
            8,
            {
                index: i,
                decoded: decoded.slice(),
            },
        );
    }

    yield frame(
        new Map(),
        `The remaining number is ${remaining}, so there is nothing left to divide.`,
        9,
        {
            remaining: remainingValue(),
        },
    );
    yield frame(new Map(), `Done: ${code} decodes to [${decoded.join(", ")}].`, 10, {
        decoded: decoded.slice(),
    });
}

/** The Gödel numbering module, registered with the engine. */
const module: AlgorithmModule = {
    id: "godel-numbering",
    name: "Gödel Numbering",
    category: "math",
    complexity: { time: "O(m log C)", space: "O(m)" },
    defaultInput: { sequence: [2, 0, 1, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the first primes 2, 3, 5, 7, ... for the positions",
        "for each entry a_i of the sequence",
        "raise the i-th prime to the power a_i + 1",
        "multiply the power into the running code",
        "the code is a product of prime powers, so it is unique",
        "to decode, start from the code with an empty sequence",
        "for each prime in order",
        "divide the prime out while it divides evenly, counting the exponent",
        "append exponent - 1 to the recovered sequence",
        "stop once the remaining number is 1",
        "done: report the code and the recovered sequence",
    ],
    education: {
        intuition:
            "A list of numbers carries more information than its product, so the encoding hides the list in the exponents of distinct primes. Since every integer has exactly one prime factorization, no information is lost: the exponents are there to be read back.",
        invariants: [
            "After i entries, the running code equals the product of the first i prime powers.",
            "Every used prime has exponent at least 1, so the +1 offset is injective.",
            "During decoding, the remaining number is the code with the processed primes removed.",
        ],
        correctness:
            "Encoding multiplies distinct prime powers, so the exponent of p_i in the final code is exactly a_i + 1. Unique factorization says these exponents are determined by the code, so decoding by repeated division recovers each exponent and subtracting one returns a_i. Different sequences differ in some exponent, hence have different codes.",
        complexityRationale:
            "There are m prime powers, each computed by exponentiation and one multiplication. The code has O(m log A) bits for entries bounded by A, and decoding performs one division per factor, so both directions are polynomial in the input size.",
        uses: [
            "Encoding syntax trees and programs in mathematical logic",
            "Self-reference and arithmetization in incompleteness proofs",
            "Teaching injective encodings and unique factorization",
        ],
        references: [
            "Gödel, Über formal unentscheidbare Sätze der Principia Mathematica und verwandter Systeme I, 1931",
            "Nagel and Newman, Gödel's Proof",
            "Mendelson, Introduction to Mathematical Logic",
        ],
        workedExample:
            "For [2, 0, 1, 3] the primes are 2, 3, 5, 7 and the exponents are 3, 1, 2, 4. The code is 8 * 3 * 25 * 2401 = 1440600. Dividing out 2 three times, 3 once, 5 twice, and 7 four times leaves 1 and recovers [2, 0, 1, 3].",
    },
};

export default module;
