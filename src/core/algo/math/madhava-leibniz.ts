/**
 * madhava-leibniz.ts – Madhava–Leibniz Series for π
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Madhava–Leibniz series is the alternating sum
 *   π/4 = 1 − 1/3 + 1/5 − 1/7 + ...
 * Each term is (−1)^k / (2k + 1). Partial sums alternate around the limit, so
 * every even prefix is an upper bound and every odd prefix a lower bound, and
 * the error is at most the next term. It is the slowest but simplest way to
 * compute π, and a clean demonstration of alternating-series convergence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(terms)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The term just computed is YELLOW (comparing).
 *   - The running sum is PINK (active).
 *   - The π estimate is highlighted, with the absolute error beside it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-0-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.min(64, Math.max(1, Math.trunc(Number(task.terms) || 16)));

    let step = 0;
    let sum = 0;
    let k = 0;
    let term = 0;

    const frame = (description: string, line: number): VisualFrame => {
        const pi = 4 * sum;
        return {
            stepNumber: step++,
            entities: [
                cell(0, `k=${k}`, k, "idle"),
                cell(1, `term=${term.toFixed(6)}`, term, "comparing"),
                cell(2, `sum=${sum.toFixed(6)}`, sum, "active"),
                cell(3, `π≈${pi.toFixed(6)}`, pi, "highlight"),
                cell(4, `err=${Math.abs(pi - Math.PI).toExponential(2)}`, Math.abs(pi - Math.PI), "idle"),
            ],
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                k,
                term,
                sum,
                pi,
                error: Math.abs(pi - Math.PI),
                terms,
            },
        };
    };

    yield frame("Start with sum = 0 and k = 0.", 0);
    yield frame(`Alternating series for π/4, at most ${terms} terms.`, 1);

    while (k < terms) {
        term = (k % 2 === 0 ? 1 : -1) / (2 * k + 1);
        yield frame(`Term ${k}: (−1)^${k} / ${2 * k + 1} = ${term.toFixed(6)}.`, 2);
        sum += term;
        k += 1;
        yield frame(`Add it: sum = ${sum.toFixed(6)}, so π ≈ ${(4 * sum).toFixed(6)}.`, 3);
    }

    const pi = 4 * sum;
    yield frame(`Report π ≈ ${pi.toFixed(6)} with error ${Math.abs(pi - Math.PI).toExponential(2)}.`, 4);
    yield frame(`Done after ${terms} terms; the next term bounds the remaining error.`, 5);
}

const module: AlgorithmModule = {
    id: "madhava-leibniz",
    name: "Madhava–Leibniz Series",
    category: "math",
    complexity: { time: "O(terms)", space: "O(1)" },
    defaultInput: { terms: 16 },
    visualType: "grid",
    run,
    pseudocode: [
        "set sum ← 0 and k ← 0",
        "while k < terms:",
        "  term ← (−1)^k / (2k + 1)",
        "  sum ← sum + term; k ← k + 1",
        "report π ≈ 4·sum with error |4·sum − π|",
        "done: the next term bounds the remaining error",
    ],
    education: {
        intuition:
            "The arctangent series at 1 gives π/4 = 1 - 1/3 + 1/5 - ..., the simplest infinite formula for π. Terms shrink like 1/(2k+1), so convergence is slow, but the alternating sign means each partial sum brackets the limit tightly.",
        invariants: [
            "Every even partial sum is an upper bound for π/4 and every odd partial sum a lower bound.",
            "The distance from π/4 to the k-th partial sum is at most the next term 1/(2k+3).",
            "The k-th term has magnitude exactly 1/(2k+1).",
        ],
        correctness:
            "This is the power series of arctan evaluated at x = 1: arctan(1) = 1 - 1/3 + 1/5 - ... and arctan(1) = π/4. The series converges by the alternating-series test because the terms decrease monotonically to zero, so the partial sums converge to π/4 and four times them converge to π.",
        complexityRationale:
            "Each of the n terms needs one division and one addition, so the time is O(n). Only the running sum, the current term, and the index are stored, so the space is O(1).",
        uses: [
            "Teaching alternating-series convergence",
            "A baseline against which accelerated π algorithms are compared",
            "Deriving related arctangent identities such as Machin's formula",
        ],
        references: [
            "Madhava of Sangamagrama, Yuktibhasha (c. 1530)",
            "Leibniz, as cited in Struik, A Source Book in Mathematics",
            "Roy, The Discovery of the Series Formula for π by Leibniz, Gregory and Nilakantha, Mathematics Magazine (1990)",
        ],
        workedExample:
            "Four terms give 1 - 1/3 + 1/5 - 1/7 = 0.72381, so π ≈ 2.89524; eight terms give 0.75427 and π ≈ 3.01707. The true value 3.14159 lies between the even and odd estimates, and the gap shrinks by the next term each time.",
    },
};

export default module;
