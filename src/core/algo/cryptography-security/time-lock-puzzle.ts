/**
 * time-lock-puzzle.ts - Rivest-Shamir-Wagner Time-Lock Puzzle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A time-lock puzzle hides a value that nobody can open before a fixed amount
 * of sequential work has been done. The creator picks a modulus N = p * q and
 * a base A, then asks the solver to compute A raised to 2^t modulo N. Because
 * squaring cannot be parallelized, the solver must perform t squarings one
 * after another. The creator knows the factorization, so it can reduce the
 * exponent 2^t modulo phi(N) and obtain the same answer with a single fast
 * modular exponentiation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t) sequential squarings for the solver, O(log t) for the creator
 *   Space: O(1) big integers beyond the modulus and the current value
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three bars show squarings done, squarings remaining, and value mod 1000.
 *   - The squaring bar is CYAN while the solver works.
 *   - The final frame is green when the sequential and fast answers agree.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PuzzleInput {
    p?: number;
    q?: number;
    base?: number;
    squarings?: number;
}

/** Modular exponentiation for big integers by square and multiply. */
function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = 1n;
    let b = base % modulus;
    let e = exponent;
    while (e > 0n) {
        if (e & 1n) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e >>= 1n;
    }
    return result;
}

function makeBars(done: number, total: number, valueMod: number, active: number): VisualEntity[] {
    const values = [done, Math.max(0, total - done), valueMod];
    const labels = ["squarings done", "remaining", "value mod 1000"];
    return values.map((value, index) => {
        const state: EntityState = index === active ? "comparing" : index < active ? "sorted" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${labels[index]}=${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: labels[index] },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PuzzleInput | null) ?? {};
    const p = BigInt(Math.max(3, Math.floor(Number(task.p ?? 61)) || 61));
    const q = BigInt(Math.max(3, Math.floor(Number(task.q ?? 53)) || 53));
    const t = Math.max(1, Math.min(256, Math.floor(Number(task.squarings ?? 64)) || 64));
    const modulus = p * q;
    const base = (BigInt(Math.max(2, Math.floor(Number(task.base ?? 7)) || 7)) % modulus) || 2n;
    const totient = (p - 1n) * (q - 1n);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        done: number,
        value: bigint,
        active: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(done, t, Number(value % 1000n), active),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            modulus: modulus.toString(),
            base: base.toString(),
            squarings: t,
            done,
            value: value.toString(),
            valueMod: Number(value % 1000n),
            ...extra,
        },
    });

    yield emit("Start with the modulus, the base, and the number of squarings.", 0, 0, base, 0);

    yield emit(`The creator picks the secret primes ${p} and ${q} and multiplies them into ${modulus}.`, 1, 0, base, 0, {
        p: p.toString(),
        q: q.toString(),
    });

    yield emit(`Euler's totient is (p-1)(q-1) = ${totient}.`, 2, 0, base, 0, { totient: totient.toString() });

    const exponent = modPow(2n, BigInt(t), totient);
    yield emit(`Reduce the exponent 2^${t} modulo the totient to ${exponent}.`, 3, 0, base, 0, {
        exponent: exponent.toString(),
    });

    const answer = modPow(base, exponent, modulus);
    yield emit(`The creator exponentiates once and gets ${answer}.`, 4, 0, answer, 1, { answer: answer.toString() });

    let value = base;
    yield emit("The solver starts from the base and must work sequentially.", 5, 0, value, 0);

    for (let i = 1; i <= t; i += 1) {
        value = (value * value) % modulus;
        yield emit(`Squaring ${i} of ${t} gives ${value}.`, 6, i, value, 0);
    }

    const verified = value === answer;
    yield emit(`Compare the sequential result ${value} with the creator's answer ${answer}.`, 7, t, value, 2, {
        answer: answer.toString(),
        verified,
    });

    yield emit(
        verified
            ? `Puzzle solved after ${t} squarings; both routes agree on ${value}.`
            : `Mismatch: the sequential result ${value} differs from ${answer}.`,
        8,
        t,
        value,
        2,
        { answer: answer.toString(), verified },
    );
}

const module: AlgorithmModule = {
    id: "time-lock-puzzle",
    name: "Time-Lock Puzzle",
    category: "cryptography-security",
    complexity: { time: "O(t) sequential", space: "O(1)" },
    defaultInput: { p: 61, q: 53, base: 7, squarings: 64 },
    visualType: "array",
    run,
    education: {
        intuition:
            "Squaring modulo a number cannot be shortcut without knowing its factors. Ask for A raised to 2^t and the only general way to get there is to square t times, each result feeding the next. That chain is inherently sequential, so the delay is real even with unlimited hardware. Whoever picked the modulus knows its factors and can turn the tower of squarings into one ordinary exponentiation modulo the totient.",
        invariants: [
            "The solver's value after i squarings is A raised to 2^i modulo N.",
            "The creator's reduced exponent satisfies 2^t congruent to e modulo phi(N).",
            "Both routes end at the same residue whenever the base is coprime to N.",
        ],
        correctness:
            "By induction the solver holds A^(2^i) after i squarings, so after t it holds A^(2^t). The creator computes e = 2^t mod phi(N) and then A^e. Euler's theorem gives A^phi(N) congruent to 1 modulo N for a base coprime to N, so A^(2^t) equals A^e whenever 2^t and e differ by a multiple of phi(N), which is exactly how e was chosen. The two answers therefore agree.",
        complexityRationale:
            "The solver performs exactly t modular multiplications, each on numbers of at most the bit length of N, and there is no known way to parallelize the chain without the factorization. The creator needs O(log t) squarings to reduce the exponent plus O(log e) for the final exponentiation. Only a constant number of big integers is stored.",
        uses: [
            "Sealed bid auctions that open after a deadline",
            "Delayed release of commitments and escrowed data",
            "Teaching verifiable delay and proof-of-work ideas",
        ],
        references: [
            "Rivest, Shamir, and Wagner, Time-Lock Puzzles and Timed-Release Crypto, 1996",
            "Boneh and Naor, Timed Commitments, 2000",
        ],
        workedExample:
            "With p = 61, q = 53, N = 3233, A = 7 and t = 64, the solver squares 64 times modulo 3233. The creator computes phi(N) = 3120, reduces 2^64 modulo 3120 to 2536, and evaluates 7^2536 modulo 3233 in a dozen multiplications. Both routes produce the same residue.",
    },
    pseudocode: [
        "start with the modulus, the base, and the number of squarings",
        "the creator picks two secret primes and multiplies them",
        "the creator computes Euler's totient from the primes",
        "reduce the exponent two to the t modulo the totient",
        "exponentiate the base once to get the answer quickly",
        "the solver starts from the base and must work sequentially",
        "square the current value modulo the modulus, t times",
        "compare the sequential result with the creator's answer",
        "done: report the puzzle value and whether it verified",
    ],
};

export default module;
