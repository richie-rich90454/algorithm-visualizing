/**
 * wieferich-primes.ts - Wieferich Primes
 *
 * A prime p is a Wieferich prime when 2^(p-1) is congruent to 1 modulo p^2,
 * a much stronger condition than Fermat's little theorem, which only asks for
 * congruence modulo p. The module sieves the primes, runs binary
 * exponentiation modulo p^2 for each one, and keeps the primes whose residue
 * lands on 1. Only 1093 and 3511 are known below 10^11.
 *
 * Time:  O(n log log n + pi(n) log n) - sieve plus one exponentiation per prime.
 * Space: O(n) for the sieve and O(1) working memory per prime.
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

function sieve(limit: number): boolean[] {
    const isPrime = new Array<boolean>(limit + 1).fill(true);
    isPrime[0] = false;
    if (limit >= 1) isPrime[1] = false;
    for (let p = 2; p * p <= limit; p += 1) {
        if (!isPrime[p]) continue;
        for (let multiple = p * p; multiple <= limit; multiple += p) isPrime[multiple] = false;
    }
    return isPrime;
}

interface Step {
    bit: number;
    square: bigint;
    multiply: bigint | null;
}

interface PowerResult {
    bits: number[];
    steps: Step[];
    result: bigint;
}

/** Binary exponentiation modulo a small modulus, recording every operation. */
function powModSteps(exponent: number, modulus: bigint): PowerResult {
    const bits: number[] = [];
    for (let e = exponent; e > 0; e >>= 1) bits.push(e & 1);
    bits.reverse();
    let result = 1n;
    const steps: Step[] = [];
    for (const bit of bits) {
        const square = (result * result) % modulus;
        result = square;
        let multiply: bigint | null = null;
        if (bit === 1) {
            multiply = (result * 2n) % modulus;
            result = multiply;
        }
        steps.push({ bit, square, multiply });
    }
    return { bits, steps, result };
}

function cell(id: string, row: number, col: number, label: string, value: number | string, state: VisualEntity["state"]): VisualEntity {
    return { id, type: "cell", label, value, state, x: 0, y: 0, width: 0, height: 0, metadata: { row, col } };
}

/** The Wieferich prime generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit =
        typeof task.limit === "number" && Number.isFinite(task.limit)
            ? Math.min(10000, Math.max(10, Math.floor(task.limit)))
            : 5000;
    const primeTable = sieve(limit);
    const primes: number[] = [];
    for (let value = 2; value <= limit; value += 1) if (primeTable[value]) primes.push(value);

    const found: number[] = [];
    let expanded = false;
    let step = 0;

    const foundCells = (): VisualEntity[] =>
        found.map((value, index) => cell(`found-${value}`, 3 + Math.floor(index / 8), index % 8, String(value), value, "sorted"));

    yield {
        stepNumber: step,
        entities: [cell("status", 0, 0, `limit ${limit}`, limit, "highlight")],
        edges: [],
        description: `Sieve finished: ${primes.length} primes up to ${limit}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { limit, primes: primes.length, found },
    };
    step += 1;

    for (const prime of primes) {
        yield {
            stepNumber: step,
            entities: [cell("prime", 0, 0, String(prime), prime, "comparing"), ...foundCells()],
            edges: [],
            description: `Testing p = ${prime} for 2^(p-1) = 1 mod p^2.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { limit, prime, found },
        };
        step += 1;

        const modulus = BigInt(prime) * BigInt(prime);
        const power = powModSteps(prime - 1, modulus);
        const residue = Number(power.result);
        const wieferich = power.result === 1n;

        if (!expanded || wieferich) {
            expanded = true;
            for (const operation of power.steps) {
                yield {
                    stepNumber: step,
                    entities: [
                        cell("prime", 0, 0, `p=${prime}`, prime, "comparing"),
                        cell("bit", 1, 0, `bit ${operation.bit}`, operation.bit, "highlight"),
                        cell("square", 1, 1, `sq ${operation.square}`, Number(operation.square), "visited"),
                        ...foundCells(),
                    ],
                    edges: [],
                    description: `Next binary digit of ${prime - 1} is ${operation.bit}; square the residue to ${operation.square}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { limit, prime, residue, found },
                };
                step += 1;
                yield {
                    stepNumber: step,
                    entities: [
                        cell("prime", 0, 0, `p=${prime}`, prime, "comparing"),
                        cell("square", 1, 0, `sq ${operation.square}`, Number(operation.square), "visited"),
                        cell(
                            "result",
                            1,
                            1,
                            operation.multiply === null ? `keep ${operation.square}` : `x2 ${operation.multiply}`,
                            Number(operation.multiply ?? operation.square),
                            operation.multiply === null ? "idle" : "highlight",
                        ),
                        ...foundCells(),
                    ],
                    edges: [],
                    description:
                        operation.multiply === null
                            ? `Bit 0: keep the squared residue ${operation.square}.`
                            : `Bit 1: multiply the squared residue by 2 to get ${operation.multiply}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { limit, prime, residue, found },
                };
                step += 1;
            }
        }

        if (wieferich) found.push(prime);
        yield {
            stepNumber: step,
            entities: [
                cell("prime", 0, 0, `p=${prime}`, prime, "comparing"),
                cell("residue", 1, 0, `2^${prime - 1} = ${residue}`, residue, wieferich ? "sorted" : "visited"),
                ...foundCells(),
            ],
            edges: [],
            description: wieferich
                ? `${prime} passes: 2^${prime - 1} = 1 mod ${prime}^2.`
                : `${prime} fails: 2^${prime - 1} leaves residue ${residue} mod ${prime}^2.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { limit, prime, residue, wieferich, found },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: foundCells().concat(cell("status", 0, 0, `limit ${limit}`, limit, "highlight")),
        edges: [],
        description: `Done: Wieferich primes up to ${limit} are ${found.join(", ") || "none"}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { limit, found },
    };
}

/** The Wieferich prime module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Fermat's little theorem says 2^(p-1) leaves remainder 1 when divided by an odd prime p. Asking for remainder 1 modulo p squared is far stricter: it says the base-2 Fermat quotient is divisible by p. Squaring and multiplying modulo p^2 with the binary digits of p-1 computes the residue without ever forming the enormous power.",
        invariants: [
            "The residue is always kept modulo p^2, so every intermediate value is below p^2.",
            "After processing k binary digits, the residue equals 2 raised to the prefix value modulo p^2.",
            "The final residue is the Fermat quotient test value.",
        ],
        correctness:
            "Binary exponentiation maintains the invariant that the accumulator equals 2 raised to the number formed by the bits processed so far, modulo p^2. Squaring doubles that exponent and multiplying by 2 adds one, so after all bits of p-1 the accumulator is exactly 2^(p-1) mod p^2. The prime is reported if and only if that residue is 1, which is the definition of a Wieferich prime.",
        complexityRationale:
            "The sieve is O(n log log n). Each prime needs O(log p) big-integer squarings modulo p^2, and there are pi(n) primes, so the scan is O(pi(n) log n) operations on numbers of O(log n) bits. The sieve is the only storage, so space is O(n).",
        uses: [
            "Studying the Fermat quotient and its rare vanishing",
            "Testing implementations of modular exponentiation",
            "Number-theory research on the abc conjecture and Catalan-type equations",
        ],
        references: [
            "Wieferich, Zum letzten Fermat'schen Theorem, 1909",
            "OEIS A001220: Wieferich primes",
            "Ribenboim, The New Book of Prime Number Records, Chapter 5",
        ],
        workedExample:
            "For p = 1093, binary exponentiation of 2^1092 modulo 1093^2 ends at 1, so 1093 is Wieferich. For p = 11, 2^10 = 1024 = 1 mod 121 is false because 1024 mod 121 = 56, so 11 is not.",
    },
    id: "wieferich-primes",
    name: "Wieferich Primes",
    category: "math",
    complexity: { time: "O(n log log n + pi(n) log n)", space: "O(n)" },
    defaultInput: { limit: 5000 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the limit and sieve the primes",
        "take the next prime p",
        "write p - 1 in binary and start the residue at 1",
        "square the residue mod p^2, multiplying by 2 on a 1 bit",
        "if the final residue is 1, p is a Wieferich prime",
        "done: return every prime that passed",
    ],
};

export default module;
