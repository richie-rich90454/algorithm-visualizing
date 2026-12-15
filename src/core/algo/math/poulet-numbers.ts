/**
 * poulet-numbers.ts - Poulet Numbers (base-2 Fermat pseudoprimes).
 *
 * A Poulet number is an odd composite n with 2^(n-1) = 1 (mod n). Such n
 * passes the Fermat test for base 2 without being prime, so it is a living
 * warning that one Fermat test is not a proof of primality. The smallest is
 * 341 = 11 * 31.
 *
 *   Time:  O(L log L) for limit L with fast modular exponentiation
 *   Space: O(1) beyond the list of found numbers
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function isPrime(n: number): boolean {
    if (n < 2) return false;
    if (n % 2 === 0) return n === 2;
    for (let d = 3; d * d <= n; d += 2) {
        if (n % d === 0) return false;
    }
    return true;
}

function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1 % modulus;
    let b = base % modulus;
    let e = exponent;
    while (e > 0) {
        if (e % 2 === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit = clamp(typeof task.limit === "number" ? task.limit : 400, 10, 5000);

    const found: number[] = [];
    let current = 9;
    let residue = 0;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [
            cell(0, 0, `n=${current}`, current, "comparing"),
            cell(0, 1, `r=${residue}`, residue, residue === 1 ? "sorted" : "idle"),
            cell(0, 2, `found=${found.length}`, found.length, "highlight"),
        ];
        found.forEach((value, index) => {
            entities.push(cell(1, index, String(value), value, "sorted"));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { limit, n: current, residue, found: found.slice(), ...meta },
        };
    };

    yield frame(`Scan the odd numbers up to ${limit} and test each composite for 2^(n-1) = 1 (mod n).`, 0);
    step += 1;

    let explainedSkip = false;
    for (let n = 9; n <= limit; n += 2) {
        current = n;
        residue = 0;
        if (isPrime(n)) {
            if (!explainedSkip) {
                explainedSkip = true;
                yield frame(`n = ${n} is prime, so the Fermat test is skipped.`, 1, { prime: true });
                step += 1;
            }
            continue;
        }

        residue = modPow(2, n - 1, n);
        yield frame(`Compute 2^${n - 1} mod ${n} = ${residue}.`, 2, { exponent: n - 1 });
        step += 1;

        if (residue === 1) {
            found.push(n);
            yield frame(`${n} is composite but 2^${n - 1} = 1 (mod ${n}); record this Poulet number.`, 3);
        } else {
            yield frame(`${n} fails the test: the residue is ${residue}, not 1.`, 4);
        }
        step += 1;
    }

    yield frame(`Done: ${found.length} Poulet number(s) up to ${limit}: ${found.join(", ") || "none"}.`, 5, {
        count: found.length,
    });
}

const module: AlgorithmModule = {
    id: "poulet-numbers",
    name: "Poulet Numbers",
    category: "math",
    complexity: { time: "O(L log L)", space: "O(1)" },
    defaultInput: { limit: 400 },
    visualType: "grid",
    run,
    pseudocode: [
        "scan the odd numbers n from 9 up to the limit",
        "skip n when it is prime, since the test only matters for composites",
        "compute r = 2^(n-1) mod n by repeated squaring",
        "if r = 1, record n as a base-2 pseudoprime (Poulet number)",
        "otherwise n fails the Fermat test",
        "done: report every Poulet number found",
    ],
    education: {
        intuition:
            "Fermat's little theorem says 2^(n-1) = 1 (mod n) whenever n is an odd prime. The converse is false: some composites pass the same test. Those impostors are the Poulet numbers, and they explain why a single Fermat test is only a filter, not a proof.",
        invariants: [
            "Only odd composite n are tested, so a prime can never be recorded.",
            "The residue is always computed by binary exponentiation, which keeps every intermediate product below n^2.",
            "Every recorded number satisfies 2^(n-1) = 1 (mod n) by direct computation.",
        ],
        correctness:
            "For each odd composite n the algorithm evaluates 2^(n-1) mod n exactly. A value of 1 is the definition of a base-2 Fermat pseudoprime, so the recorded list is exactly the Poulet numbers in range. Primes are skipped because they always pass the test and are not pseudoprimes.",
        complexityRationale:
            "There are O(L) candidates, and each modular exponentiation takes O(log L) squarings and multiplications on numbers below L^2. Only a handful of counters and the output list are stored, so auxiliary space is constant.",
        uses: [
            "Explaining why Fermat tests are only probabilistic",
            "Seeding stronger tests such as Miller-Rabin",
            "Studying Carmichael numbers, which fool every coprime base",
        ],
        references: [
            "Poulet, Table des nombres premiers et des nombres composes, 1925",
            "Carmichael, On composite numbers P which satisfy the Fermat congruence, American Mathematical Monthly, 1912",
        ],
        workedExample:
            "For n = 341 = 11 * 31, repeated squaring gives 2^340 = 1 (mod 341), so 341 is a Poulet number even though it is not prime. For n = 343 = 7^3 the residue is not 1, so 343 is rejected.",
    },
};

export default module;
