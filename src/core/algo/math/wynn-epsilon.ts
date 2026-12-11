/**
 * wynn-epsilon.ts - Wynn's Epsilon Algorithm.
 *
 * A triangular extrapolation scheme that accelerates slowly converging
 * sequences. Each entry combines two neighbors with a reciprocal difference;
 * the even columns hold the accelerated estimates, and for a geometric series
 * the very first even entries already equal the exact limit.
 *
 *   Time:  O(n^2)
 *   Space: O(n^2)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_TERMS = 8;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.max(
        4,
        Math.min(16, typeof task.terms === "number" ? Math.trunc(task.terms) : DEFAULT_TERMS),
    );

    const partialSums: number[] = [];
    let sum = 0;
    for (let k = 0; k < terms; k += 1) {
        sum += 1 / Math.pow(2, k);
        partialSums.push(sum);
    }

    const cols: (number | null)[][] = [];
    cols.push(new Array<number>(terms).fill(0));
    cols.push(partialSums.slice());
    let step = 0;

    const makeCells = (current: [number, number] | null): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let j = 0; j < terms; j += 1) {
            for (let k = 0; k < terms; k += 1) {
                const value = cols[j]?.[k];
                const defined = typeof value === "number";
                let state: EntityState = "unvisited";
                if (defined) state = j % 2 === 0 ? "visited" : "sorted";
                if (!defined && value === null) state = "error";
                if (current !== null && current[0] === j && current[1] === k) state = "active";
                cells.push({
                    id: `cell-${j}-${k}`,
                    type: "cell" as const,
                    label: typeof value === "number" ? value.toFixed(5) : "",
                    value: typeof value === "number" ? value : "",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { column: j, row: k, defined },
                });
            }
        }
        return cells;
    };

    const frame = (
        codeLineNumber: number,
        description: string,
        current: [number, number] | null,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(current),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { terms, columns: cols.map((column) => column.slice()), ...meta },
    });

    yield frame(0, "Column -1 is zero and column 0 holds the partial sums of 1 + 1/2 + 1/4 + ...", null, {
        column: 0,
    });

    for (let m = 1; m < terms; m += 1) {
        yield frame(1, `Build column ${m}.`, null, { column: m });
        const twoBack = cols[m - 1] ?? [];
        const oneBack = cols[m] ?? [];
        const column: (number | null)[] = [];

        for (let k = 0; k + m < terms; k += 1) {
            const difference = (oneBack[k + 1] ?? 0) - (oneBack[k] ?? 0);
            yield frame(
                2,
                `Row ${k}: d = ${(oneBack[k + 1] ?? 0).toFixed(6)} - ${(oneBack[k] ?? 0).toFixed(6)} = ${difference.toExponential(3)}.`,
                [m + 1, k],
                { column: m, row: k, difference },
            );

            if (Math.abs(difference) < 1e-15) {
                column.push(null);
                yield frame(3, `Row ${k}: the difference is zero, so the entry stays undefined.`, [m + 1, k], {
                    column: m,
                    row: k,
                    undefinedEntry: true,
                });
            } else {
                const value = (twoBack[k + 1] ?? 0) + 1 / difference;
                column.push(value);
                yield frame(3, `Row ${k}: epsilon(${m}, ${k}) = ${value.toFixed(8)}.`, [m + 1, k], {
                    column: m,
                    row: k,
                    value,
                });
            }
        }
        cols.push(column);
    }

    let estimate: number | null = null;
    for (let m = 0; m < cols.length - 1; m += 2) {
        const value = cols[m + 1]?.[0];
        if (typeof value === "number" && Number.isFinite(value)) estimate = value;
    }
    yield frame(4, `Done: the best even-column estimate is ${estimate === null ? "undefined" : estimate.toFixed(10)}.`, null, {
        estimate,
    });
}

/** Wynn's epsilon module. */
const module: AlgorithmModule = {
    id: "wynn-epsilon",
    name: "Wynn's Epsilon Algorithm",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { terms: DEFAULT_TERMS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize column -1 to zero and column 0 to the partial sums",
        "for each new column m",
        "compute the difference d = epsilon(m-1, k+1) - epsilon(m-1, k)",
        "when d is nonzero set epsilon(m, k) = epsilon(m-2, k+1) + 1 / d, otherwise leave it undefined",
        "done: report the best even-column estimate",
    ],
    education: {
        intuition:
            "Slow convergence usually means the tail looks like a geometric series. The epsilon table fits that tail implicitly: reciprocal differences cancel the dominant error term, and every two columns removes one more term of the error expansion. Even columns therefore converge much faster than the original sequence.",
        invariants: [
            "Odd columns are reciprocal differences of the previous even column.",
            "Even columns are shifted combinations of the earlier even column and the odd column.",
            "Every entry depends only on the partial sums to its left and below.",
        ],
        correctness:
            "The recurrence epsilon(m+1, k) = epsilon(m-1, k+1) + 1 / (epsilon(m, k+1) - epsilon(m, k)) is the standard epsilon-table identity, which is algebraically equivalent to the Shanks transformation on each even column. For a geometric sequence the Shanks transform is exact, so the first even accelerated entries already equal the limit. For general sequences the even columns agree with the leading terms of the error expansion, which justifies using them as estimates.",
        complexityRationale:
            "The table has O(n^2) entries and each entry costs constant arithmetic, so time is O(n^2). Keeping every column for display costs O(n^2) space.",
        uses: [
            "Accelerating slowly convergent numerical series",
            "Extrapolating simulation or iterative solver output",
            "Detecting divergence from an unstable epsilon table",
        ],
        references: [
            "Wynn, 'On a device for computing the e_m(S_n) transformation', Mathematical Tables and Other Aids to Computation, 1956",
            "Brezinski and Zaglia, Extrapolation Methods: Theory and Practice",
        ],
        workedExample:
            "For 1, 1.5, 1.75, 1.875, ... the odd entries are 1/(1.5 - 1) = 2 and 1/(1.75 - 1.5) = 4. The next even entry is 1.5 + 1/(4 - 2) = 2, the exact limit of the geometric series.",
    },
};

export default module;
