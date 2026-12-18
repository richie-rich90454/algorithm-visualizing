import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}
/**
 * trial-division-factorization – Trial Division Factoring.
 * Tests divisors d = 2,3,5... while d*d <= n; first hit splits n.
 * Default 91 = 7 x 13. Time O(sqrt n), space O(1).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.min(1e6, typeof t.n === "number" ? Math.trunc(t.n) : 91);
    let step = 0;
    const show = (
        tried: number[],
        hot: number,
        desc: string,
        line: number,
        meta: VisualFrame["meta"] = { step },
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            C(0, 0, `n=${n}`, n, "idle"),
            ...tried.map((p, i) =>
                C(
                    1,
                    i,
                    `d=${p}`,
                    p,
                    p === hot ? "sorted" : i === tried.length - 1 ? "comparing" : "idle",
                ),
            ),
        ],
        edges: [],
        description: desc,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });
    if (!(n >= 2)) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, `n=${n}?`, n, "highlight")],
            edges: [],
            description: `${n} is degenerate – nothing to factor.`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    yield show([], -1, `Factoring ${n}: try divisors d with d*d <= n.`, 0);
    step += 1;
    const tried: number[] = [];
    let f = -1;
    const ds: number[] = [];
    if (n >= 4) ds.push(2);
    for (let d = 3; d * d <= n; d += 2) ds.push(d);
    for (const d of ds) {
        tried.push(d);
        const r = n - Math.trunc(n / d) * d;
        if (r !== 0) {
            yield show(tried, -1, `${n} mod ${d} = ${r} – not a divisor.`, 1, { d, r });
            step += 1;
        } else {
            f = d;
            yield show(
                tried,
                d,
                `${n} mod ${d} = 0 – factor ${d}, cofactor ${Math.trunc(n / d)}.`,
                2,
                { factor: d },
            );
            step += 1;
            break;
        }
    }
    if (f < 0) {
        yield show(
            tried,
            -1,
            `No divisor up to d*d <= ${n}, so the bound proves ${n} is prime.`,
            4,
            { bound: Math.floor(Math.sqrt(n)) },
        );
        step += 1;
        yield show(tried, -1, `No divisor found – ${n} is prime.`, 3, { prime: true });
    } else {
        const g = Math.trunc(n / f);
        yield show(
            tried,
            f,
            `Within the bound d*d <= ${n} the first divisor ${f} decides the factorization.`,
            4,
            { bound: Math.floor(Math.sqrt(n)) },
        );
        step += 1;
        yield show(tried, f, `Done: ${n} = ${f} x ${g}.`, 3, { factors: [f, g] });
    }
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Trial division factors an integer by testing candidate divisors from 2 upward and splitting off each one that divides evenly. Once the divisor's square exceeds the remaining cofactor, that cofactor must be prime. It is the simplest factoring method and the baseline that more clever algorithms improve upon.",
        invariants: [
            "Every divisor tested with d*d <= remaining is complete before moving on.",
            "Each found divisor is removed as many times as it divides.",
            "If no divisor is found up to the square root, the remaining value is prime.",
        ],
        correctness:
            "Any composite cofactor has a divisor at most its square root, so scanning up to that bound cannot miss a factor. Dividing out each factor repeatedly yields the full prime factorization, and the leftover after the loop is prime by the same reasoning. The reported pair therefore multiplies back to n.",
        complexityRationale:
            "Up to sqrt(n) candidate divisors are tested with a modulo operation each, giving O(sqrt(n)) time. Only a few integer variables are used, so space is O(1).",
        uses: [
            "Factoring small integers and teaching factorization",
            "A subroutine inside more advanced factoring algorithms",
            "Checking primality of small numbers",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.5.4",
            "Crandall and Pomerance, Prime Numbers, Section 5.1",
        ],
        workedExample:
            "Factor 91: test 2 (no), then 7 divides, giving 91 = 7 * 13. Since 13 is prime and 7^2 <= 91 was the relevant bound step, the factorization stops with the pair 7 and 13.",
    },
    id: "trial-division-factorization",
    name: "Trial Division Factorization",
    category: "math",
    complexity: { time: "O(sqrt(n))", space: "O(1)" },
    defaultInput: { n: 91 },
    visualType: "grid",
    run,
    pseudocode: [
        "list trial divisors d with d² ≤ n",
        "a nonzero remainder rules d out",
        "a zero remainder splits n = d × cofactor",
        "done: factor pair, or n is prime",
        "the bound d² ≤ n guarantees no factor is missed",
    ],
};
export default module;
