/**
 * dedekind-sum.ts - The Dedekind Sum s(h, k).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Dedekind sum is the rational number
 *
 *     s(h, k) = sum over i = 1..k-1 of ((i/k)) ((h i / k))
 *
 * where ((x)) is the sawtooth function: x - floor(x) - 1/2 for non-integers and
 * 0 at integers. Multiplying by 2k clears the halves, so each term becomes
 * (2i - k)(2 (h i mod k) - k) over 4k^2 and the whole sum stays exact in
 * integers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) terms with a constant amount of work each
 *   Space: O(k) for the displayed term table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is one term i with its two sawtooth numerators and product.
 *   - The term being evaluated is YELLOW (comparing); accumulated rows are BLUE (active).
 *   - The reduced fraction is GREEN (sorted) in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - s(h, k) is periodic in h with period k.
 *   - s(-h, k) = -s(h, k).
 *   - For coprime h and k, s(h, k) + s(k, h) = -1/4 + (h/k + k/h + 1/(hk))/12.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const r = x % y;
        x = y;
        y = r;
    }
    return x || 1;
}

function cell(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

interface Term {
    i: number;
    a: number;
    b: number;
    product: number;
    running: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { h?: number; k?: number } | null) ?? {};
    const rawK = typeof task.k === "number" ? Math.trunc(task.k) : 7;
    const k = Math.max(1, Math.min(23, rawK));
    const rawH = typeof task.h === "number" ? Math.trunc(task.h) : 3;
    const h = ((rawH % k) + k) % k;

    const terms: Term[] = [];
    let numerator = 0;
    let active = -1;
    let step = 0;
    let denominator = 4 * k * k;
    let reducedNumerator = 0;
    let reducedDenominator = 1;

    const frame = (line: number, description: string, focus: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        terms.forEach((term, row) => {
            const values: Array<[string, number]> = [
                ["i", term.i],
                ["a", term.a],
                ["b", term.b],
                ["a*b", term.product],
                ["sum", term.running],
            ];
            values.forEach(([name, value], col) => {
                entities.push(
                    cell(
                        `term-${row}-${col}`,
                        `${name}=${value}`,
                        row,
                        col,
                        row === focus ? "comparing" : "active",
                    ),
                );
            });
        });
        entities.push(cell("summary-h", `h=${h}`, terms.length, 0, "idle"));
        entities.push(cell("summary-k", `k=${k}`, terms.length, 1, "idle"));
        entities.push(cell("summary-num", `N=${numerator}`, terms.length, 2, "highlight"));
        entities.push(cell("summary-den", `D=${denominator}`, terms.length, 3, "idle"));
        entities.push(
            cell(
                "summary-value",
                reducedDenominator === 1 ? `${reducedNumerator}` : `${reducedNumerator}/${reducedDenominator}`,
                terms.length,
                4,
                "sorted",
            ),
        );
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                h,
                k,
                numerator,
                denominator,
                reducedNumerator,
                reducedDenominator,
                value: reducedNumerator / reducedDenominator,
                terms: terms.map((term) => [term.i, term.a, term.b, term.product]),
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, `Compute the Dedekind sum s(${h}, ${k}).`, -1);
    yield frame(1, "Start the numerator at zero.", -1);

    for (let i = 1; i < k; i += 1) {
        active = i - 1;
        yield frame(2, `Term i = ${i} of ${k - 1}.`, active);
        const a = 2 * i - k;
        yield frame(3, `First sawtooth numerator a = 2i - k = ${a}.`, active);
        const b = 2 * ((h * i) % k) - k;
        yield frame(4, `Second sawtooth numerator b = 2(hi mod k) - k = ${b}.`, active);
        numerator += a * b;
        terms.push({ i, a, b, product: a * b, running: numerator });
        yield frame(5, `Add a*b = ${a * b}; running numerator = ${numerator}.`, active);
    }

    active = -1;
    yield frame(6, `Common denominator is 4k^2 = ${denominator}.`, -1);

    const divisor = gcd(numerator, denominator);
    reducedNumerator = numerator / divisor;
    reducedDenominator = denominator / divisor;
    yield frame(7, `Divide both by gcd ${divisor}: ${reducedNumerator}/${reducedDenominator}.`, -1);

    yield frame(8, `Done: s(${h}, ${k}) = ${reducedNumerator}/${reducedDenominator}.`, -1);
}

const module: AlgorithmModule = {
    id: "dedekind-sum",
    name: "Dedekind Sum",
    category: "math",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: { h: 3, k: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "read h and k and reduce h modulo k",
        "start the numerator at zero",
        "for i = 1 to k - 1",
        "compute a = 2i - k",
        "compute b = 2(hi mod k) - k",
        "add a*b to the numerator",
        "set the denominator to 4k^2",
        "reduce the fraction by gcd(numerator, denominator)",
        "done: report s(h, k)",
    ],
    education: {
        intuition:
            "The sawtooth function measures how far a fraction is from the nearest integer, with a sign. Dedekind sums add the products of two such measurements, one for i/k and one for hi/k, which makes them sensitive to how multiples of h wrap around modulo k. They appear whenever lattice points are counted in triangles and in the transformation theory of the modular group.",
        invariants: [
            "The doubled numerators a and b are always congruent to k modulo 2.",
            "The running numerator equals the exact sum of the products so far.",
            "Reducing by the gcd does not change the value of the fraction.",
        ],
        correctness:
            "For a non-integer x, ((x)) equals (2x' - 1)/2 where x' is the fractional part. Writing x = i/k and x = hi/k and multiplying the two halves by 2k gives exactly the integer formula used in the loop. Summing the products therefore equals 4k^2 times the Dedekind sum, and dividing by the gcd yields the same rational in lowest terms.",
        complexityRationale:
            "The loop runs k - 1 times with constant work per term, so time is O(k). The term table stores one small record per iteration, giving O(k) space.",
        uses: [
            "Modular forms and the eta function",
            "Counting lattice points in rational polygons",
            "Consistency checks in exact arithmetic libraries",
        ],
        references: [
            "Dedekind, Erläuterungen zu den Fragmenten Riemanns, 1876",
            "Rademacher and Grosswald, Dedekind Sums, 1972",
            "Apostol, Modular Functions and Dirichlet Series in Number Theory",
        ],
        workedExample:
            "For h = 3 and k = 7 the terms i = 1..6 have products 5, -15, 3, 3, -15, 5, summing to -14 over 4*49 = 196. The gcd is 14, so s(3, 7) = -1/14, which matches the reciprocity identity with s(7, 3) = s(1, 3) = 1/18.",
    },
};

export default module;
