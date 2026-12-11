/**
 * smarandache-function.ts - The Smarandache function S(n)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * S(n) is the smallest positive m such that n divides m!. It is a standard
 * arithmetic function (OEIS A002034). Instead of building enormous factorials,
 * the module keeps m! modulo n: once that residue reaches zero, n divides m!.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) for the first N values
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show S(1) through S(n) computed so far.
 *   - The value being tested is YELLOW (comparing); finished ones are GREEN.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_COUNT = 12;

function bars(values: number[], active: number, done = false): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState = done ? "sorted" : index === active ? "comparing" : "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const requested = typeof task.count === "number" ? Math.trunc(task.count) : DEFAULT_COUNT;
    const count = Math.max(1, Math.min(20, Number.isFinite(requested) ? requested : DEFAULT_COUNT));

    const values: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: VisualFrame["meta"] = {},
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(values, active, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { values: values.slice(), ...extra },
    });

    yield frame("Start with n = 1 and an empty result list.", 0, -1);
    step += 1;

    for (let n = 1; n <= count; n += 1) {
        let m = 1;
        let factorial = 1;
        yield frame(`For n = ${n}, set m = 1 and f = 1.`, 1, n - 1, { n, m, f: factorial });
        step += 1;

        while (true) {
            factorial = (factorial * m) % n;
            yield frame(
                n === 1
                    ? "1 divides every factorial, so f = 0 immediately."
                    : `Multiply: f = (f * ${m}) mod ${n} = ${factorial}.`,
                2,
                n - 1,
                { n, m, f: factorial },
            );
            step += 1;

            if (factorial === 0) {
                values.push(m);
                yield frame(`${n} divides ${m}!, so S(${n}) = ${m}.`, 3, n - 1, { n, m, f: 0 });
                step += 1;
                break;
            }

            m += 1;
            yield frame(`${n} does not divide ${m - 1}!; increase m to ${m}.`, 4, n - 1, { n, m });
            step += 1;
        }
    }

    yield frame(`Done: S(1..${count}) = ${values.join(", ")}.`, 5, -1, { count }, true);
}

const module: AlgorithmModule = {
    id: "smarandache-function",
    name: "Smarandache Function",
    category: "math",
    complexity: { time: "O(N^2)", space: "O(N)" },
    defaultInput: { count: DEFAULT_COUNT },
    visualType: "array",
    run,
    pseudocode: [
        "start with n ← 1 and an empty result list",
        "set m ← 1 and f ← 1",
        "f ← (f * m) mod n",
        "if f = 0, record S(n) ← m and go to the next n",
        "otherwise m ← m + 1 and repeat",
        "done: return S(1) … S(N)",
    ],
    education: {
        intuition:
            "S(n) asks how long a factorial has to get before n divides it. Keeping the factorial modulo n avoids huge numbers: the residue is zero exactly when n divides the true factorial.",
        invariants: [
            "f always equals m! modulo n.",
            "m increases by one only after a nonzero residue.",
            "The recorded S(n) is the first m whose factorial is divisible by n.",
        ],
        correctness:
            "The residue update f ← (f * m) mod n maintains m! mod n by induction. Because m is tried in increasing order, the first m with residue zero is the minimum, which is S(n) by definition. Reducing modulo n preserves divisibility, so the test is exact.",
        complexityRationale:
            "For each n at most n values of m are tried, each with one multiplication and reduction, giving O(n) per value and O(N^2) for the first N. The results take O(N) space.",
        uses: [
            "Number-theoretic studies of factorials and divisibility",
            "Constructing sequences related to prime gaps and factorials",
            "Teaching modular arithmetic as an alternative to big integers",
        ],
        references: [
            "Smarandache, A Function in Number Theory, Analele Universității din Timișoara, 1980",
            "OEIS A002034 - Smarandache function",
            "Weisstein, MathWorld entry on the Smarandache function",
        ],
        workedExample:
            "For n = 6: 1! = 1, 2! = 2, 3! = 6, and 6 divides 6, so S(6) = 3. The residues are 1 mod 6 = 1, 2 mod 6 = 2, 6 mod 6 = 0.",
    },
};

export default module;
