/**
 * euler-transform.ts – Euler's Transform for Alternating Series
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The alternating series a0 − a1 + a2 − ... can be rewritten as
 *   a0/2 + Δa0/4 + Δ²a0/8 + ...
 * where Δ is the forward difference Δa_i = a_i − a_{i+1}. The transformed
 * terms decay much faster whenever the original terms vary smoothly, which is
 * why Euler's transform turns the crawl of the Leibniz series into a few
 * useful digits. It is a classic example of a series-acceleration method.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n original terms (the difference table)
 *   Space: O(n) for the current difference row
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first element of the current difference row is YELLOW (comparing).
 *   - The running transformed sum is PINK (active).
 *   - The final estimate is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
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
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.min(20, Math.max(1, Math.trunc(Number(task.terms) || 10)));

    let row = Array.from({ length: terms }, (_, i) => 1 / (i + 1));
    let sum = 0;
    let weight = 0.5;
    let k = 0;
    let step = 0;

    const frame = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = row.map((value, index) =>
            cell(
                0,
                index,
                value.toPrecision(6),
                value,
                index === 0 ? "comparing" : "idle",
            ),
        );
        entities.push(cell(1, 0, `k=${k}`, k, "idle"));
        entities.push(cell(1, 1, `w=${weight.toPrecision(6)}`, weight, "active"));
        entities.push(cell(1, 2, `sum=${sum.toPrecision(10)}`, sum, "highlight"));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                k,
                weight,
                sum,
                terms,
                row: [...row],
                error: Math.abs(sum - Math.LN2),
            },
        };
    };

    yield frame("Euler-transform the series 1 − 1/2 + 1/3 − … (limit ln 2).", 0);
    yield frame("row ← a; transformed sum ← 0; weight ← 1/2.", 1);

    for (k = 0; k < terms; k += 1) {
        yield frame(`Round ${k}: the current difference row has ${row.length} entries.`, 2);
        const head = row[0] ?? 0;
        sum += weight * head;
        yield frame(`Add weight · row[0] = ${weight.toPrecision(6)} · ${head.toPrecision(6)}; sum = ${sum.toPrecision(10)}.`, 3);
        const next: number[] = [];
        for (let i = 0; i + 1 < row.length; i += 1) {
            next.push((row[i] ?? 0) - (row[i + 1] ?? 0));
        }
        row = next;
        yield frame(`Forward differences leave ${row.length} entries.`, 4);
        weight /= 2;
        yield frame(`Halve the weight to ${weight.toPrecision(6)}.`, 5);
    }

    yield frame(`Done: sum ≈ ${sum.toPrecision(12)} versus ln 2 ≈ ${Math.LN2.toPrecision(12)}.`, 6);
}

const module: AlgorithmModule = {
    id: "euler-transform",
    name: "Euler's Transform",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { terms: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the first n coefficients a[0..n−1] of an alternating series",
        "row ← a; transformed sum ← 0; weight ← 1/2",
        "for k = 0 to n−1:",
        "  sum ← sum + weight · row[0]",
        "  row[i] ← row[i] − row[i+1] for i = 0 … n−2−k",
        "  weight ← weight / 2",
        "done: sum approximates the alternating series",
    ],
    education: {
        intuition:
            "An alternating series packs its information into the difference table of its terms. Euler's transform reweights that table geometrically, so smooth series collapse to a few significant terms. For a series whose terms are eventually constant, the transform terminates exactly.",
        invariants: [
            "After k rounds, row holds the k-th forward differences of the original terms.",
            "The partial transformed sum equals the first k + 1 terms of the transformed series.",
            "The weight halves each round, matching the 1/2^(k+1) factor of the formula.",
        ],
        correctness:
            "The identity Σ(-1)^n a_n = Σ Δ^k a_0 / 2^(k+1) follows by expanding each a_n as a binomial combination of differences and exchanging the order of summation. Truncating the right side at k = n - 1 gives exactly the loop's final sum, so the algorithm computes the Euler transform of the input series; when the series converges, the transform converges to the same limit.",
        complexityRationale:
            "The difference row shrinks by one each round, so the total number of subtractions is n + (n-1) + ... + 1 = O(n^2). Only the current row, the weight, and the sum are stored, for O(n) space.",
        uses: [
            "Accelerating slowly converging alternating series",
            "Summing divergent asymptotic expansions in their useful range",
            "Numerical evaluation of special functions and logarithms",
        ],
        references: [
            "Euler, Institutiones calculi differentialis (1755)",
            "Brezinski and Zaglia, Extrapolation Methods: Theory and Practice",
            "Press, Teukolsky, Vetterling, and Flannery, Numerical Recipes, Section 5.1",
        ],
        workedExample:
            "For 1 − 1/2 + 1/3 − 1/4 + …, the first row is 1, 1/2, 1/3, 1/4. Round 0 adds 1/2; the differences become 1/2, 1/6, 1/12, so round 1 adds 1/8 and round 2 adds 1/24. After ten rounds the sum is about 0.6901, already far closer to ln 2 = 0.693147… than the direct partial sum 0.6456.",
    },
};

export default module;
