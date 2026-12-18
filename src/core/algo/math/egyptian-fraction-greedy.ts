/**
 * egyptian-fraction-greedy.ts - Greedy Egyptian fraction expansion.
 *
 * Every rational strictly between zero and one can be written as a sum of
 * distinct unit fractions.
 * The greedy method (Fibonacci-Sylvester) repeatedly takes the largest unit
 * fraction that fits: for p/q it picks d = ceil(q/p), subtracts 1/d, reduces
 * the remainder, and continues. The remainder shrinks below the previous
 * value, the denominators strictly increase, and the process terminates for
 * rational input.
 *
 * Time:  O(terms) big-integer operations.
 * Space: O(terms) for the denominators and remainder history.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Remainder {
    term: bigint;
    p: bigint;
    q: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y > 0n) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function cell(col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `term-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numerator?: number; denominator?: number } | null) ?? {};
    const numIn = typeof task.numerator === "number" ? Math.trunc(task.numerator) : 4;
    const denIn = typeof task.denominator === "number" ? Math.trunc(task.denominator) : 13;
    let step = 0;

    if (
        !Number.isFinite(numIn) ||
        !Number.isFinite(denIn) ||
        denIn <= 0 ||
        numIn < 0 ||
        numIn >= denIn
    ) {
        yield {
            stepNumber: 0,
            entities: [cell(0, "bad?", "highlight")],
            edges: [],
            description:
                "Degenerate input: need a proper fraction with 0 <= numerator < denominator.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { terms: [], exact: false },
        };
        return;
    }

    let p = BigInt(numIn);
    let q = BigInt(denIn);
    const g0 = gcd(p, q) || 1n;
    p /= g0;
    q /= g0;
    const originalN = p;
    const originalD = q;
    const history: Remainder[] = [];

    while (p > 0n && history.length < 12) {
        const d = (q + p - 1n) / p;
        p = p * d - q;
        q = q * d;
        const g = gcd(p, q);
        if (g > 1n) {
            p /= g;
            q /= g;
        }
        history.push({ term: d, p, q });
    }

    let sumN = 0n;
    let sumD = 1n;
    for (const item of history) {
        sumN = sumN * item.term + sumD;
        sumD *= item.term;
    }
    const gs = gcd(sumN, sumD) || 1n;
    const exact = sumN / gs === originalN && sumD / gs === originalD;
    const terms = history.map((h) => h.term.toString());

    const frame = (
        description: string,
        codeLineNumber: number,
        shown: number,
        hot: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities:
            history.length === 0
                ? [cell(0, `${originalN}/${originalD}`, "comparing")]
                : history
                      .slice(0, shown)
                      .map((h, i) => cell(i, `1/${h.term}`, i === hot ? "comparing" : "sorted")),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            terms: terms.slice(0, shown),
            remainder:
                shown > 0
                    ? `${history[shown - 1]!.p}/${history[shown - 1]!.q}`
                    : `${originalN}/${originalD}`,
            exact,
        },
    });

    yield {
        stepNumber: step,
        entities: [cell(0, `${originalN}/${originalD}`, "comparing")],
        edges: [],
        description: `Greedy Egyptian fraction expansion of ${originalN}/${originalD}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { terms: [], remainder: `${originalN}/${originalD}`, exact },
    };
    step += 1;

    for (let i = 0; i < history.length; i += 1) {
        const h = history[i]!;
        yield frame(
            `Largest unit fraction that fits is 1/${h.term} with d = ceil(q/p).`,
            1,
            i + 1,
            i,
        );
        step += 1;
        yield frame(`Append 1/${h.term} and subtract: p = p*d - q over q*d.`, 2, i + 1, i);
        step += 1;
        yield frame(`Reduce the remainder by its gcd, giving ${h.p}/${h.q}.`, 3, i + 1, i);
        step += 1;
    }

    yield frame(
        exact
            ? `Done: ${history.map((h) => `1/${h.term}`).join(" + ") || "0"} equals ${originalN}/${originalD}.`
            : `Stopped after ${history.length} term(s); the partial sum does not yet equal ${originalN}/${originalD}.`,
        4,
        history.length,
        -1,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Take the biggest unit fraction that is not larger than the remaining value. Subtracting it leaves a smaller positive remainder, then repeat. Each step removes the largest possible chunk, so the leftover shrinks quickly and the chosen denominators keep growing.",
        invariants: [
            "The partial sum plus the current remainder always equals the original fraction.",
            "Every chosen denominator is strictly larger than the previous one.",
            "The remainder is reduced after every subtraction.",
        ],
        correctness:
            "Choosing d = ceil(q/p) makes 1/d the largest unit fraction at most p/q, so the remainder p/q - 1/d is non-negative and strictly smaller than the previous value. The invariant that the partial sum plus the remainder equals the original holds by construction. For a rational remainder with numerator p, the next denominator is at least q/p rounded up, and the numerator of the reduced remainder is less than p, so the process must reach zero after finitely many steps. The final sum therefore equals the input exactly.",
        complexityRationale:
            "Each iteration performs a constant number of big-integer multiplications, divisions, and gcd reductions on numbers whose size grows with the denominators. The number of terms is at most logarithmic in the input for the greedy method in practice, so the cost is proportional to the total bit size of the produced denominators.",
        uses: [
            "Expressing a resistance or probability as unit fractions",
            "Approximating a rational by simple reciprocals",
            "Splitting a quantity into fair shares with distinct denominators",
            "Historical arithmetic without decimal notation",
        ],
        references: [
            "Fibonacci, Liber Abaci, 1202",
            "Graham, Knuth, and Patashnik, Concrete Mathematics, Section 4.6",
            "Guy, Unsolved Problems in Number Theory, Section D11",
        ],
        workedExample:
            "Expand 4/13. The largest unit fraction below it is 1/4 because ceil(13/4) = 4, and 4/13 - 1/4 = 3/52. Next ceil(52/3) = 18, and 3/52 - 1/18 = 2/936 = 1/468. So 4/13 = 1/4 + 1/18 + 1/468.",
    },
    id: "egyptian-fraction-greedy",
    name: "Greedy Egyptian Fraction",
    category: "math",
    complexity: { time: "O(terms) bigint ops", space: "O(terms)" },
    defaultInput: { numerator: 4, denominator: 13 },
    visualType: "grid",
    run,
    pseudocode: [
        "read a proper fraction p over q and reduce it",
        "let d be the ceiling of q over p",
        "append 1/d and subtract it from p over q",
        "reduce the remainder by the greatest common divisor",
        "repeat until the remainder is zero or a term limit is hit; done: the unit fractions sum back to the original",
    ],
};

export default module;
