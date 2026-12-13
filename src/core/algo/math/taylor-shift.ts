/**
 * taylor-shift.ts - Rewriting p(x) as p(x + c).
 *
 * Expanding p(x + c) = sum_j a_j (x + c)^j and collecting powers of x gives
 * q_k = sum_{j >= k} a_j · C(j, k) · c^{j-k}. This module builds Pascal's
 * triangle and the powers of c, then accumulates every q_k term by term.
 *
 *   Time:  O(n²)
 *   Space: O(n²)
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coeffs?: number[]; c?: number } | null) ?? {};
    const rawCoeffs = Array.isArray(task.coeffs) ? task.coeffs : [1, -3, 2];
    const coeffs = rawCoeffs
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .slice(0, 12);
    if (coeffs.length === 0) coeffs.push(1);
    const c = typeof task.c === "number" && Number.isFinite(task.c) ? task.c : 2;
    const n = coeffs.length - 1;

    const pascal: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(n + 1).fill(0));
    for (let j = 0; j <= n; j += 1) {
        pascal[j]![0] = 1;
        pascal[j]![j] = 1;
        for (let k = 1; k < j; k += 1) {
            pascal[j]![k] = (pascal[j - 1]?.[k - 1] ?? 0) + (pascal[j - 1]?.[k] ?? 0);
        }
    }
    const powers = new Array<number>(n + 1).fill(1);
    for (let e = 1; e <= n; e += 1) powers[e] = (powers[e - 1] ?? 1) * c;

    const result = new Array<number>(n + 1).fill(Number.NaN);
    let currentK = -1;
    let currentJ = -1;
    let partial = 0;

    let step = 0;
    const grid = (): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let j = 0; j <= n; j += 1) {
            cells.push(
                cell(`a-${j}`, `${coeffs[j]}`, 0, j, j === currentJ ? "comparing" : "sorted"),
            );
            cells.push(
                cell(
                    `q-${j}`,
                    Number.isNaN(result[j]) ? "·" : `${result[j]}`,
                    1,
                    j,
                    j === currentK ? "comparing" : Number.isNaN(result[j]) ? "unvisited" : "sorted",
                ),
            );
            cells.push(
                cell(
                    `comb-${j}`,
                    j === currentJ && currentK >= 0 ? `${pascal[j]?.[currentK] ?? 0}` : "·",
                    2,
                    j,
                    j === currentJ ? "comparing" : "unvisited",
                ),
            );
            cells.push(
                cell(
                    `power-${j}`,
                    j === currentJ && currentK >= 0 ? `${powers[j - currentK] ?? 1}` : "·",
                    3,
                    j,
                    j === currentJ ? "comparing" : "unvisited",
                ),
            );
        }
        return cells;
    };

    const frame = (codeLineNumber: number, description: string, meta: VisualFrame["meta"] = {}): VisualFrame => ({
        stepNumber: step,
        entities: grid(),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { n, shift: c, ...meta },
    });

    yield frame(0, `Read the ${coeffs.length} coefficients of p(x): [${coeffs.join(", ")}].`);
    step += 1;

    yield frame(1, `Pascal's triangle up to row ${n} is ready.`, {
        pascalMax: pascal[n] as MetaValue,
    });
    step += 1;

    for (let k = 0; k <= n; k += 1) {
        currentK = k;
        currentJ = -1;
        partial = 0;
        result[k] = 0;
        yield frame(2, `Start q_${k} at 0.`);
        step += 1;

        for (let j = k; j <= n; j += 1) {
            currentJ = j;
            const term = (coeffs[j] ?? 0) * (pascal[j]?.[k] ?? 0) * (powers[j - k] ?? 1);
            yield frame(3, `Add a_${j} · C(${j}, ${k}) · c^${j - k} = ${term} for q_${k}.`, {
                k,
                j,
                term,
            });
            step += 1;

            yield frame(4, `Look up c^${j - k} = ${powers[j - k] ?? 1}.`, { k, j });
            step += 1;

            partial += term;
            result[k] = partial;
            yield frame(5, `q_${k} is now ${partial}.`, { k, j, partial });
            step += 1;
        }

        yield frame(6, `Finished q_${k} = ${result[k]}.`, { k });
        step += 1;
    }

    yield frame(7, `Done: p(x + ${c}) has coefficients [${result.join(", ")}].`, {
        result: result.slice() as MetaValue,
    });
}

const module: AlgorithmModule = {
    id: "taylor-shift",
    name: "Taylor Shift of a Polynomial",
    category: "math",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { coeffs: [1, -3, 2], c: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the coefficients a_0..a_n of p(x)",
        "build Pascal's triangle up to n",
        "for each output degree k, start q_k at 0",
        "for each source degree j >= k, add a_j * C(j,k) * c^(j-k)",
        "look up the power c^(j-k)",
        "store the accumulated coefficient q_k",
        "repeat for every k",
        "done: report the shifted polynomial q(x) = p(x + c)",
    ],
    education: {
        intuition:
            "Shifting a polynomial is just re-expanding it around a new center. Every term a_j (x + c)^j contributes to every lower power x^k through the binomial expansion, weighted by c^(j-k). Accumulating those contributions in a table computes the new coefficients without ever evaluating p at a point.",
        invariants: [
            "After processing source degree j, q_k holds the sum of all terms from degrees up to j.",
            "Pascal's triangle entry C(j,k) counts the ways to choose k factors of x from (x + c)^j.",
            "The final q_k equals the coefficient of x^k in p(x + c).",
        ],
        correctness:
            "By the binomial theorem, (x + c)^j = sum_k C(j,k) x^k c^{j-k}. Multiplying by a_j and summing over j exchanges the two sums, since both are finite, giving q_k = sum_{j>=k} a_j C(j,k) c^{j-k}. The nested loops visit every pair (j,k) with j >= k exactly once and add the corresponding term, so the accumulated array is exactly the shifted polynomial.",
        complexityRationale:
            "There are O(n²) pairs (j,k) with j >= k, and each pair does constant arithmetic. Pascal's triangle also stores O(n²) entries, and the coefficient and power arrays are O(n).",
        uses: [
            "Re-centering polynomials in numerical analysis for better conditioning",
            "Converting between monomial and shifted bases in interpolation",
            "Computing Taylor coefficients around a nonzero point",
        ],
        references: [
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Section 3.1",
            "Knuth, The Art of Computer Programming, Volume 2, Section 4.6.4",
        ],
        workedExample:
            "For p(x) = 1 - 3x + 2x² and c = 2: q_0 = 1·1 + (-3)·2 + 2·4 = 3, q_1 = -3·1 + 2·2·2 = 5, and q_2 = 2·1 = 2. Indeed 1 - 3(x+2) + 2(x+2)² = 3 + 5x + 2x², so the shifted coefficients are [3, 5, 2].",
    },
};

export default module;
