/**
 * vieta-formulas.ts – Vieta's Formulas
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Expands the monic polynomial p(x) = (x - r1)(x - r2)...(x - rn) one root at a
 * time, then reads the elementary symmetric sums back out of the coefficients.
 * If p(x) = x^n - e1 x^(n-1) + e2 x^(n-2) - ... + (-1)^n en, then e1 is the sum
 * of the roots, e2 the sum of pairwise products, and en the product. Vieta's
 * formulas are exactly this correspondence between roots and coefficients.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – each root updates every existing coefficient
 *   Space: O(n) for the coefficient and symmetric-sum arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The root being multiplied in is YELLOW (comparing).
 *   - Roots already used are PINK (visited).
 *   - The recovered elementary symmetric sums are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { roots?: number[] } | null) ?? {};
    const roots =
        Array.isArray(task.roots) && task.roots.length > 0
            ? task.roots.map((value) => (Number.isFinite(value) ? value : 0)).slice(0, 8)
            : [1, -2, 3];

    const coefficients: number[] = [1];
    const symmetric: number[] = [1];
    let step = 0;

    const makeCells = (activeRoot: number, activeCoef: number, final: boolean): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let i = 0; i < roots.length; i += 1) {
            const state: EntityState = final
                ? "sorted"
                : i === activeRoot
                  ? "comparing"
                  : i < activeRoot
                    ? "visited"
                    : "idle";
            cells.push(cell(0, i, `r${i}=${roots[i]}`, roots[i] ?? 0, state));
        }
        for (let k = 0; k < coefficients.length; k += 1) {
            const state: EntityState = final
                ? "visited"
                : k === activeCoef
                  ? "comparing"
                  : "idle";
            cells.push(cell(1, k, `c${k}=${coefficients[k]}`, coefficients[k] ?? 0, state));
        }
        for (let k = 0; k < symmetric.length; k += 1) {
            cells.push(cell(2, k, `e${k}=${symmetric[k]}`, symmetric[k] ?? 0, final ? "sorted" : "idle"));
        }
        return cells;
    };

    const frame = (
        activeRoot: number,
        activeCoef: number,
        final: boolean,
        description: string,
        line: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(activeRoot, activeCoef, final),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            roots,
            coefficients: [...coefficients],
            symmetric: [...symmetric],
            degree: coefficients.length - 1,
        },
    });

    yield frame(-1, -1, false, "Start with p(x) = 1 and degree 0.", 0);

    for (let index = 0; index < roots.length; index += 1) {
        const root = roots[index] ?? 0;
        yield frame(index, -1, false, `Multiply p(x) by (x − ${root}).`, 1);
        coefficients.push(0);
        yield frame(
            index,
            coefficients.length - 1,
            false,
            `New top coefficient appears at degree ${coefficients.length - 1}.`,
            2,
        );
        for (let k = coefficients.length - 1; k >= 1; k -= 1) {
            coefficients[k] = (coefficients[k - 1] ?? 0) - root * (coefficients[k] ?? 0);
            yield frame(
                index,
                k,
                false,
                `c${k} ← c${k - 1} − (${root})·c${k} = ${coefficients[k]}.`,
                3,
            );
        }
        coefficients[0] = -root * (coefficients[0] ?? 0);
        yield frame(
            index,
            coefficients.length - 1,
            false,
            `Degree ${coefficients.length - 1}: leading coefficient stays 1.`,
            4,
        );
    }

    const degree = coefficients.length - 1;
    symmetric.length = 0;
    for (let k = 0; k <= degree; k += 1) {
        symmetric[k] = (k % 2 === 0 ? 1 : -1) * (coefficients[degree - k] ?? 0);
    }
    yield frame(
        roots.length - 1,
        -1,
        false,
        `Vieta: e[k] = (−1)^k · c[${degree}−k] gives {${symmetric.join(", ")}}.`,
        5,
    );

    const sum = roots.reduce((a, b) => a + b, 0);
    const product = roots.reduce((a, b) => a * b, 1);
    yield frame(
        roots.length - 1,
        -1,
        false,
        `Check e1 = ${symmetric[1] ?? 0} = sum ${sum}; e${degree} = ${symmetric[degree] ?? 0} = product ${product}.`,
        6,
    );
    yield frame(
        roots.length - 1,
        -1,
        true,
        `Done: p(x) = ${coefficients
            .map((value, k) => `${value}x^${k}`)
            .reverse()
            .join(" + ")
            .replace(/\+ -/g, "− ")}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "vieta-formulas",
    name: "Vieta's Formulas",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { roots: [1, -2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with p(x) ← 1 and degree d ← 0",
        "for each root r:",
        "  multiply p(x) by (x − r), adding a new top coefficient",
        "  coefficient[k] ← coefficient[k−1] − r · coefficient[k]",
        "  degree d ← d + 1",
        "elementary symmetric e[k] ← (−1)^k · coefficient[d−k]",
        "verify e[1] = sum of roots and e[d] = product of roots",
        "done: the coefficients and the symmetric sums agree",
    ],
    education: {
        intuition:
            "Multiplying (x - r1)(x - r2)... builds a polynomial whose coefficients are the elementary symmetric sums of the roots, with alternating signs. Vieta's formulas read that fact backward: the coefficient of x^(n-k) is (-1)^k times the sum of all products of k roots. Expanding one root at a time makes each coefficient update visible.",
        invariants: [
            "After processing j roots, the coefficient array describes exactly ∏(x − ri) for i < j.",
            "The leading coefficient is always 1 because every factor is monic.",
            "e[k] equals (−1)^k times the coefficient of x^(d−k).",
        ],
        correctness:
            "The update c[k] <- c[k-1] - r*c[k] is precisely the convolution of the coefficient vector with (x - r): the old c[k-1] contributes the x term and -r*c[k] contributes the constant term. Induction over the roots shows the final array is the expansion of the product. Substituting x = ri makes every factor but one zero, which yields the symmetric-sum identities.",
        complexityRationale:
            "The j-th root updates j + 1 coefficients, so the total work is 1 + 2 + ... + n = O(n^2). Two arrays of length n + 1 hold the coefficients and the symmetric sums, giving O(n) space.",
        uses: [
            "Checking polynomial root computations",
            "Deriving sums and products of eigenvalues from a characteristic polynomial",
            "Constructing polynomials with prescribed roots",
        ],
        references: [
            "Vieta, De emendatione aequationum (1615)",
            "Knuth, The Art of Computer Programming, Vol. 1, Section 1.2.3",
            "Hazewinkel, Encyclopaedia of Mathematics, entry on Vieta's formulas",
        ],
        workedExample:
            "For roots 1, -2, 3: multiply by (x - 1) to get x - 1; by (x + 2) to get x^2 + x - 2; by (x - 3) to get x^3 - 2x^2 - 5x + 6. Reading back gives e1 = 2 = 1 + (-2) + 3, e2 = -5 = 1·(-2) + 1·3 + (-2)·3, and e3 = -6 = 1·(-2)·3.",
    },
};

export default module;
