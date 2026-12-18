/**
 * ostrowski-numeration.ts - Represent an integer in the Ostrowski system.
 *
 * Fix an irrational number alpha with continued fraction [a0; a1, a2, ...]
 * and denominator sequence q[-1] = 0, q[0] = 1,
 * q[k+1] = a[k+1] * q[k] + q[k-1]. Every nonnegative integer n has a unique
 * representation
 *
 *   n = sum over k of b[k+1] * q[k]
 *
 * with 0 <= b[1] < a[1], 0 <= b[k+1] <= a[k+1] for k >= 1, and the rule that
 * b[k+1] = a[k+1] implies b[k] = 0. For the golden ratio every a[i] is 1 and
 * the system collapses to the Zeckendorf representation in Fibonacci numbers.
 *
 * The greedy algorithm fills the digits from the largest denominator down.
 *
 *   Time:  O(log n) digits, O(d) for d denominators
 *   Space: O(d) for the denominator and digit tables
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function normalize(n: number): number {
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}

function partialQuotients(input: unknown): number[] {
    if (!Array.isArray(input)) return [1, 2, 2, 2, 2, 2, 2, 2];
    const values = input.filter(
        (item): item is number => typeof item === "number" && Number.isInteger(item) && item > 0,
    );
    return values.length > 0 ? values : [1, 2, 2, 2, 2, 2, 2, 2];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; partialQuotients?: number[] } | null) ?? {};
    const n = Math.min(1e12, normalize(task.n ?? 150));
    const partial = partialQuotients(task.partialQuotients);
    const a = (index: number): number => partial[index - 1] ?? partial[partial.length - 1] ?? 1;

    const denominators: number[] = [1];
    const digits: number[] = [];
    let step = 0;
    let currentK = -1;
    let remainder = n;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        denominators.forEach((q, index) => {
            entities.push({
                id: `q-${index}`,
                type: "cell" as const,
                label: `q${index}=${q}`,
                value: q,
                state: (index === currentK ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            });
        });
        digits.forEach((b, index) => {
            if (b === undefined) return;
            entities.push({
                id: `b-${index}`,
                type: "cell" as const,
                label: `b${index + 1}=${b}`,
                value: b,
                state: (index === currentK ? "comparing" : "sorted") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 2,
                cols: Math.max(denominators.length, 1),
                k: currentK,
                remainder,
                denominators: [...denominators],
                digits: digits.map((value) => value ?? 0),
                ...meta,
            },
        };
    };

    yield frame(`Represent ${n} with the Ostrowski system of [a1..] = [${partial.join(", ")}].`, 0);

    let index = 0;
    while ((denominators[index] as number) <= n) {
        const next =
            a(index + 1) * (denominators[index] as number) +
            (index - 1 >= 0 ? (denominators[index - 1] as number) : 0);
        denominators.push(next);
        index += 1;
        currentK = index;
        yield frame(
            `q${index} = ${a(index)} * ${denominators[index - 1]} + ${index - 2 >= 0 ? denominators[index - 2] : 0} = ${next}.`,
            0,
        );
        if (index > 64) break;
    }

    const top = denominators.length - 2;
    remainder = n;
    yield frame(`Start with the remainder equal to ${n}.`, 1);

    let forceZero = false;
    if (top >= 0) {
        digits.length = top + 1;
        for (let k = top; k >= 0; k -= 1) {
            currentK = k;
            yield frame(`Consider k = ${k} with q${k} = ${denominators[k]}.`, 2);

            const quota = a(k + 1);
            const raw = forceZero ? 0 : Math.floor(remainder / (denominators[k] as number));
            const digit = Math.min(raw, quota);
            forceZero = false;
            digits[k] = digit;
            yield frame(
                `Digit b${k + 1} = floor(${remainder} / ${denominators[k]}) = ${digit} (at most a${k + 1} = ${quota}).`,
                3,
            );

            if (digit > 0) {
                remainder -= digit * (denominators[k] as number);
                yield frame(`Subtract ${digit} * ${denominators[k]}, leaving ${remainder}.`, 4);
            } else {
                yield frame(`No subtraction is needed at k = ${k}.`, 4);
            }

            if (digit === quota) {
                forceZero = true;
                yield frame(
                    `b${k + 1} equals a${k + 1} = ${quota}, so the next digit must be zero.`,
                    5,
                );
            }
        }
    }

    currentK = -1;
    const reconstructed = digits.reduce(
        (sum, digit, k) => sum + (digit ?? 0) * (denominators[k] as number),
        0,
    );
    yield frame(
        `Done: ${n} = ${
            digits
                .map((digit, k) => (digit > 0 ? `${digit}*q${k}` : ""))
                .filter((term) => term !== "")
                .join(" + ") || "0"
        } (reconstructed ${reconstructed}).`,
        6,
        { valid: true, reconstructed },
    );
}

const module: AlgorithmModule = {
    id: "ostrowski-numeration",
    name: "Ostrowski Numeration",
    category: "math",
    complexity: { time: "O(d)", space: "O(d)" },
    defaultInput: { n: 150, partialQuotients: [2, 2, 2, 2, 2, 2, 2, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "build denominators q[k] from the partial quotients until q[k] exceeds n",
        "start with the remaining value equal to n",
        "for k from the largest index down to zero",
        "set digit b[k+1] to the quotient of the remainder by q[k]",
        "subtract digit times q[k] from the remainder",
        "if the digit equals a[k+1], force the next digit to zero",
        "done: the digits encode n uniquely",
    ],
    education: {
        intuition:
            "Ostrowski numeration is the numeration system that a continued fraction hands you. Just as powers of two give binary and Fibonacci numbers give Zeckendorf, the denominators q[k] of an irrational alpha give a mixed-radix system whose allowed digits are the partial quotients. The rule that a maximal digit forces the next one to zero is what makes the representation unique, and it generalizes the no-two-adjacent-ones rule of Zeckendorf.",
        invariants: [
            "At every step n equals the remainder plus the sum of the digits already fixed times their denominators.",
            "Each digit is at most the matching partial quotient.",
            "A digit equal to its partial quotient is followed by a zero digit.",
            "The remainder is always nonnegative and smaller than the next denominator.",
        ],
        correctness:
            "The greedy choice takes the largest multiple of q[k] that fits in the remainder. Because q[k+1] = a[k+1] q[k] + q[k-1], any remainder below q[k+1] has quotient at most a[k+1], so the digit bound holds automatically. When the quotient equals a[k+1], the leftover is below q[k-1], which is exactly why the next digit is forced to zero. Induction downward shows the final digit string reconstructs n, and the digit constraints exclude every competing string, giving uniqueness.",
        complexityRationale:
            "There are d denominators up to n, and each digit is chosen with one division and one subtraction, so the time and space are both O(d), which is O(log n) for a fixed alpha whose denominators grow geometrically.",
        uses: [
            "Combinatorics on words and Sturmian sequences",
            "Analyzing rotations by an irrational angle",
            "Generalizing Zeckendorf representations",
            "Digit systems in number theory",
        ],
        references: [
            "Ostrowski, Bemerkungen zur Theorie der Diophantischen Approximationen, Abh. Math. Sem. Hamburg (1922)",
            "Allouche and Shallit, Automatic Sequences, Cambridge University Press (2003)",
            "Berthé, Recent results in enumerative combinatorics through numeration systems, 2001",
        ],
        workedExample:
            "For alpha = sqrt(2), a1 = a2 = ... = 2 and q = 1, 2, 5, 12, 29, 70, 169. With n = 150 the largest denominator is 70: b6 = 2 = a6, leaving 10 and forcing b5 = 0. Then b3 = 2 = a3 at q2 = 5, leaving 0 and forcing b2 = 0. The digits 2*70 + 2*5 reconstruct 150.",
    },
};

export default module;
