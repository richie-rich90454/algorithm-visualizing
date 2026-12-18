import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function add(a: number[], b: number[]): number[] {
    const out = new Array<number>(Math.max(a.length, b.length)).fill(0);
    a.forEach((value, index) => (out[index] = (out[index] as number) + value));
    b.forEach((value, index) => (out[index] = (out[index] as number) + value));
    return out;
}

function shift(a: number[], amount: number): number[] {
    return [...new Array<number>(amount).fill(0), ...a];
}

function polyString(coefficients: number[]): string {
    const parts: string[] = [];
    coefficients.forEach((value, exponent) => {
        if (value === 0) return;
        const term = exponent === 0 ? "1" : exponent === 1 ? "q" : `q^${exponent}`;
        parts.push(value === 1 ? term : `${value}${term}`);
    });
    return parts.length > 0 ? parts.join(" + ") : "0";
}

function bars(coefficients: number[], active = -1): VisualEntity[] {
    return coefficients.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (index === active ? "comparing" : value > 0 ? "sorted" : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { exponent: index },
    }));
}

/**
 * gaussian-binomial - the Gaussian binomial coefficient [n choose k]_q.
 * Its q^j coefficient counts partitions of j that fit in a k by (n-k) box.
 * Built with [i choose j] = [i-1 choose j-1] + q^j [i-1 choose j].
 * Time O(n^4), space O(n^4) for the coefficient triangle.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number; k?: number } | null) ?? {};
    const n = Math.max(
        1,
        Math.min(8, typeof t.n === "number" && Number.isFinite(t.n) ? Math.trunc(t.n) : 6),
    );
    const k = Math.max(
        0,
        Math.min(n, typeof t.k === "number" && Number.isFinite(t.k) ? Math.trunc(t.k) : 3),
    );

    const table: number[][][] = Array.from({ length: n + 1 }, () => []);
    for (let i = 0; i <= n; i += 1) {
        (table[i] as number[][])[0] = [1];
        (table[i] as number[][])[i] = [1];
    }

    let step = 0;

    const frame = (
        line: number,
        description: string,
        coefficients: number[],
        i: number,
        j: number,
        active = -1,
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(coefficients, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            n,
            k,
            i,
            j,
            coefficients: [...coefficients],
            degree: coefficients.length - 1,
            sum: coefficients.reduce((total, value) => total + value, 0),
            done,
        },
    });

    yield frame(0, "Every row starts and ends with 1.", [1], 0, 0);
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        yield frame(1, `Build row ${i}.`, (table[i] as number[][])[0] as number[], i, 0);
        step += 1;

        for (let j = 1; j < i; j += 1) {
            yield frame(
                2,
                `Entry (${i}, ${j}).`,
                (table[i] as number[][])[j - 1] as number[],
                i,
                j,
            );
            step += 1;

            const above = ((table[i - 1] as number[][])[j] ?? []) as number[];
            const left = ((table[i - 1] as number[][])[j - 1] ?? []) as number[];
            const shifted = shift(above, j);
            yield frame(
                3,
                `q^${j} times [${i - 1} choose ${j}] = ${polyString(shifted)}.`,
                shifted,
                i,
                j,
                j,
            );
            step += 1;

            (table[i] as number[][])[j] = add(left, shifted);
            yield frame(
                4,
                `[${i} choose ${j}] = ${polyString((table[i] as number[][])[j] as number[])}.`,
                (table[i] as number[][])[j] as number[],
                i,
                j,
                j,
            );
            step += 1;
        }
    }

    const target = ((table[n] as number[][])[k] ?? [1]) as number[];
    yield frame(
        5,
        `Done: [${n} choose ${k}]_q = ${polyString(target)}, with ${target.reduce((total, value) => total + value, 0)} paths in total.`,
        target,
        n,
        k,
        -1,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The ordinary binomial coefficient counts subsets. Replace each subset by a weight q to the power of some statistic, and the counts split into a polynomial whose coefficients say how many objects have each weight. For [n choose k]_q the objects are lattice paths in a k by n-k box, weighted by the area under the path.",
        invariants: [
            "Every entry is a polynomial with nonnegative integer coefficients.",
            "The coefficients of [i choose j]_q are symmetric around degree j(i-j).",
            "Evaluating at q = 1 gives the ordinary binomial coefficient.",
        ],
        correctness:
            "The base cases are the constant polynomial 1. A path to (i, j) either arrives from (i-1, j-1) or takes a final right step from (i-1, j), and that final step adds j to the area, which is exactly the factor q^j. The recurrence therefore classifies paths by their last step, so induction on i + j gives the correct generating polynomial.",
        complexityRationale:
            "There are O(n^2) entries, and the polynomial for entry (i, j) has degree j(i-j) = O(n^2), so adding and shifting costs O(n^2) per entry and O(n^4) in the worst case. Keeping the whole triangle also costs O(n^4) coefficients, while the displayed row is only O(n^2) long.",
        uses: [
            "Counting subspaces of a vector space over a finite field",
            "Generating functions for partitions inside a rectangle",
            "Quantum groups and q-analogs of binomial identities",
        ],
        references: [
            "Stanley, Enumerative Combinatorics, Volume 1, Chapter 1",
            "Macdonald, Symmetric Functions and Hall Polynomials, 1995",
            "Sloane, OEIS A022166, the Gaussian binomial triangle",
        ],
        workedExample:
            "For n = 4 and k = 2 the polynomial is 1 + q + 2q^2 + q^3 + q^4. At q = 1 it equals 6, the number of paths in a 2 by 2 box, and the q^2 coefficient 2 counts the two paths with area 2.",
    },
    id: "gaussian-binomial",
    name: "Gaussian Binomial Coefficient",
    category: "math",
    complexity: { time: "O(n^4)", space: "O(n^4)" },
    defaultInput: { n: 6, k: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "set [i choose 0] = [i choose i] = 1 for every i",
        "for i = 1 to n:",
        "for j = 1 to i - 1:",
        "shifted ← q^j times [i-1 choose j]",
        "[i choose j] ← [i-1 choose j-1] + shifted",
        "done: return the coefficients of [n choose k]",
    ],
};

export default module;
