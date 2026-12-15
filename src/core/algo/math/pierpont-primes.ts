/**
 * pierpont-primes.ts - Pierpont Primes.
 *
 * A Pierpont prime is a prime of the form 2^u * 3^v + 1 with u, v >= 0. The
 * only prime factors of p - 1 are 2 and 3, so p - 1 is 3-smooth and a
 * primitive root can be built from small powers. That smoothness is exactly
 * what fast Fourier transforms and number-theoretic transforms want when they
 * need a root of unity of a chosen order.
 *
 *   Time:  O(U * V * sqrt(max n)) with trial division
 *   Space: O(U * V) for the grid of candidates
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

function smallestDivisor(n: number): number {
    if (n % 2 === 0) return 2;
    for (let d = 3; d * d <= n; d += 2) {
        if (n % d === 0) return d;
    }
    return n;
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

function clamp(value: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, Math.trunc(value)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxU?: number; maxV?: number } | null) ?? {};
    const maxU = clamp(typeof task.maxU === "number" ? task.maxU : 4, 0, 6);
    const maxV = clamp(typeof task.maxV === "number" ? task.maxV : 3, 0, 5);

    const states = new Map<string, EntityState>();
    const values = new Map<string, number>();
    const primes: number[] = [];
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let u = 0; u <= maxU; u += 1) {
            for (let v = 0; v <= maxV; v += 1) {
                const key = `${u},${v}`;
                const value = values.get(key);
                if (value === undefined) continue;
                entities.push(cell(u, v, String(value), value, states.get(key) ?? "idle"));
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { primes: primes.slice(), candidates: values.size, ...meta },
        };
    };

    yield frame("Enumerate numbers of the form 2^u * 3^v + 1 and keep the primes.", 0);
    step += 1;

    for (let u = 0; u <= maxU; u += 1) {
        for (let v = 0; v <= maxV; v += 1) {
            const key = `${u},${v}`;
            const n = 2 ** u * 3 ** v + 1;
            values.set(key, n);
            states.set(key, "comparing");
            yield frame(`Pair (u=${u}, v=${v}) gives n = 2^${u} * 3^${v} + 1 = ${n}.`, 1, { u, v, n });
            step += 1;

            const divisor = smallestDivisor(n);
            const prime = divisor === n && isPrime(n);
            yield frame(
                prime
                    ? `Trial division finds no divisor up to sqrt(${n}), so ${n} is prime.`
                    : `Trial division stops at ${divisor}, which divides ${n}.`,
                2,
                { u, v, n, divisor },
            );
            step += 1;

            if (prime) {
                primes.push(n);
                states.set(key, "sorted");
                yield frame(`${n} is prime; add it to the Pierpont list.`, 4, { u, v, n });
            } else {
                states.set(key, "error");
                yield frame(`${n} is composite; discard it.`, 3, { u, v, n, divisor });
            }
            step += 1;
        }
    }

    primes.sort((left, right) => left - right);
    yield frame(`Done: ${primes.length} Pierpont prime(s): ${primes.join(", ")}.`, 5, { count: primes.length });
}

const module: AlgorithmModule = {
    id: "pierpont-primes",
    name: "Pierpont Primes",
    category: "math",
    complexity: { time: "O(U * V * sqrt(max n))", space: "O(U * V)" },
    defaultInput: { maxU: 4, maxV: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the empty list of Pierpont primes",
        "for each exponent pair (u, v), compute n = 2^u * 3^v + 1",
        "test n for primality by trial division up to sqrt(n)",
        "if some divisor d divides n, n is composite",
        "otherwise n is prime: add it to the list",
        "done: report the sorted Pierpont primes",
    ],
    education: {
        intuition:
            "A Pierpont prime is a prime one more than a 3-smooth number. Restricting p - 1 to the factors 2 and 3 makes the multiplicative group easy to work with, so these primes are prized as moduli where a root of unity of any 2^u * 3^v order exists.",
        invariants: [
            "Every grid entry is exactly 2^u * 3^v + 1 for its row u and column v.",
            "A number enters the prime list only after trial division fails up to its square root.",
            "The prime list stays sorted once the enumeration ends.",
        ],
        correctness:
            "Trial division by every odd d with d * d <= n is a complete primality test: a composite n has a factor at most sqrt(n). The smallestDivisor helper returns n itself exactly when no such factor exists, so the prime flag is exact. Enumerating all exponent pairs therefore lists every Pierpont prime in the requested rectangle.",
        complexityRationale:
            "There are (maxU + 1)(maxV + 1) candidates, and each primality test costs at most O(sqrt(n)) trial divisions, giving the stated time bound. The grid stores one number per candidate and the prime list stores at most one entry per candidate.",
        uses: [
            "Choosing moduli for number-theoretic transforms",
            "Constructing FFT lengths with smooth factors",
            "Teaching primality testing on structured families",
        ],
        references: [
            "Pierpont, On the extension of number fields by roots of unity, Annals of Mathematics, 1895",
            "Crandall and Pomerance, Prime Numbers: A Computational Perspective, Chapter 4",
        ],
        workedExample:
            "With u, v up to 2 the candidates are 2, 3, 4, 5, 7, 10, 13, 19, 37. Removing the composites 4 and 10 leaves the primes 2, 3, 5, 7, 13, 19, 37.",
    },
};

export default module;
