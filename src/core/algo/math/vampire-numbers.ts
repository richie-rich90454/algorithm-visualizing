/**
 * vampire-numbers.ts - Finding the fangs of a vampire number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A vampire number n has an even number of digits and can be written as a · b,
 * where a and b (the fangs) each have half as many digits, are not both
 * multiples of ten, and together use exactly the digits of n. For example
 * 1260 = 21 · 60 and the digits 2, 1, 6, 0 match 1, 2, 6, 0. This module scans
 * the possible first fangs up to √n and reports every pair it finds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(√n · d log d) for d digits
 *   Space: O(d)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top row holds the digits of n.
 *   - The middle row holds the candidate fang a.
 *   - The bottom row holds b = n / a once a divides n.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_N = 1260;

function digitCells(row: number, text: string, state: EntityState): VisualEntity[] {
    return text.split("").map((char, col) => ({
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label: char,
        value: char,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    }));
}

function signature(text: string): string {
    return text.split("").sort().join("");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested =
        typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : DEFAULT_N;
    const n = requested >= 10 && requested <= 99_999_999 ? requested : DEFAULT_N;

    const digits = String(n);
    const length = digits.length;
    const half = Math.floor(length / 2);
    const target = signature(digits);
    const fangs: Array<[number, number]> = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        a: number | null,
        b: number | null,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = digitCells(0, digits, "sorted");
        if (a !== null) entities.push(...digitCells(1, String(a), "comparing"));
        if (b !== null) entities.push(...digitCells(2, String(b), "comparing"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { n, fangs: fangs.map((pair) => [...pair]), ...extra },
        };
    };

    yield frame(`Look for fangs of ${n}; its digit signature is ${target}.`, 0, null, null);
    step += 1;

    if (length % 2 === 0) {
        const low = 10 ** (half - 1);
        const high = Math.floor(Math.sqrt(n));

        for (let a = low; a <= high; a += 1) {
            yield frame(`Try a = ${a}.`, 1, a, null, { a });
            step += 1;

            if (n % a !== 0) {
                yield frame(`${a} does not divide ${n}; skip it.`, 2, a, null, { a });
                step += 1;
                continue;
            }

            const b = n / a;
            yield frame(`${a} divides ${n}: b = ${n} / ${a} = ${b}.`, 3, a, b, { a, b });
            step += 1;

            if (String(b).length !== half) {
                continue;
            }

            const bothEndInZero = a % 10 === 0 && b % 10 === 0;
            yield frame(
                bothEndInZero
                    ? `${a} and ${b} both end in zero, so reject the pair.`
                    : `Neither ${a} nor ${b} is a multiple of ten.`,
                4,
                a,
                b,
                { a, b, bothEndInZero },
            );
            step += 1;
            if (bothEndInZero) continue;

            const joined = signature(String(a) + String(b));
            const matches = joined === target;
            yield frame(
                matches
                    ? `Digits of ${a} and ${b} match ${n}: accept the fang pair.`
                    : `Digits of ${a} and ${b} do not match ${n}.`,
                5,
                a,
                b,
                { a, b, matches },
            );
            step += 1;
            if (matches) fangs.push([a, b]);
        }
    }

    yield frame(
        fangs.length > 0
            ? `Done: ${n} = ${fangs.map(([a, b]) => `${a} × ${b}`).join(" = ")}.`
            : `Done: no fang pair was found for ${n}.`,
        6,
        null,
        null,
        { vampire: fangs.length > 0 },
    );
}

const module: AlgorithmModule = {
    id: "vampire-numbers",
    name: "Vampire Numbers",
    category: "math",
    complexity: { time: "O(√n · d log d)", space: "O(d)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "grid",
    run,
    pseudocode: [
        "start with n and its sorted digit signature",
        "for each a from the smallest half-length number up to √n",
        "if a does not divide n, skip it",
        "set b ← n / a and require b to have half as many digits",
        "reject the pair if both a and b end in zero",
        "accept (a, b) when their digits match the digits of n",
        "done: report every fang pair",
    ],
    education: {
        intuition:
            "A vampire number hides its factors inside its own digits. Searching a up to the square root covers every unordered pair, and comparing sorted digit strings decides whether a and b together spell n.",
        invariants: [
            "Every tested a is at most √n, so a ≤ b for each pair.",
            "A reported pair satisfies a · b = n and has the same digit multiset as n.",
            "No reported pair has both fangs ending in zero.",
        ],
        correctness:
            "Every factor pair {a, b} with a ≤ b appears because a ≤ √n. The length test keeps both fangs at half the digits, the trailing-zero test enforces the definition, and comparing sorted digit strings is exactly multiset equality. Hence the accepted pairs are precisely the fangs of n.",
        complexityRationale:
            "There are at most √n candidates for a, and each accepted pair costs O(d log d) to sort d digits. The digit rows and the signature use O(d) space.",
        uses: [
            "Recreational number theory and puzzle construction",
            "Teaching factorization together with digit manipulation",
            "Generating test data with unusual multiplicative structure",
        ],
        references: [
            "Pickover, Keys to Infinity, Wiley, 1995 (vampire numbers)",
            "OEIS A014575 - Vampire numbers",
            "Weisstein, MathWorld entry on Vampire Numbers",
        ],
        workedExample:
            "For 1260 the digit signature is 0126. Trying a = 21 gives b = 60, both have two digits, neither pair is all zeros at the end, and the digits 2,1,6,0 match. So 1260 is a vampire number with fangs 21 and 60.",
    },
};

export default module;
