/**
 * integer-partition-pentagonal.ts – Partition numbers by Euler's pentagonal
 * recurrence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * p(n) counts the ways to write n as an unordered sum of positive integers.
 * Euler's pentagonal number theorem turns the generating function
 *
 *   sum p(n) x^n = 1 / prod (1 - x^k)
 *
 * into a signed recurrence that only looks at generalized pentagonal indices:
 *
 *   p(n) = sum over k >= 1 of (-1)^(k+1) · ( p(n - k(3k-1)/2)
 *                                          + p(n - k(3k+1)/2) ).
 *
 * The indices k(3k±1)/2 are 1, 2, 5, 7, 12, 15, ... and their signs alternate
 * +, +, -, -, +, +, ...
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·√n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being computed is YELLOW (comparing).
 *   - The pentagonal source cells are PINK (highlight).
 *   - Computed values are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The number of terms per n is O(√n), not O(n).
 *   - p(n) grows roughly like exp(π·√(2n/3)) / (4n√3).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value < 0 ? "·" : String(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The partition-number generator.
 *
 * @param input `{ n }` – the largest integer to partition.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = task.n ?? 12;
    const n = Number.isFinite(requested) ? Math.max(0, Math.min(200, Math.floor(requested))) : 12;
    let step = 0;

    // -1 marks entries that have not been computed yet.
    const p: number[] = new Array<number>(n + 1).fill(-1);
    p[0] = 1;

    yield {
        stepNumber: step,
        entities: makeCells([p]),
        edges: [],
        description: `Partition numbers p(0..${n}); the empty partition gives p(0) = 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    for (let m = 1; m <= n; m += 1) {
        let total = 0;
        const sources: number[] = [];

        for (let k = 1; ; k += 1) {
            const lower = (k * (3 * k - 1)) / 2;
            const upper = (k * (3 * k + 1)) / 2;
            if (lower > m && upper > m) {
                break;
            }
            const sign = k % 2 === 1 ? 1 : -1;
            if (lower <= m) {
                total += sign * (p[m - lower] ?? 0);
                sources.push(m - lower);
            }
            if (upper <= m) {
                total += sign * (p[m - upper] ?? 0);
                sources.push(m - upper);
            }
        }

        p[m] = total;
        yield {
            stepNumber: step,
            entities: makeCells([p]),
            edges: [],
            description: `p(${m}) = ${total} from the signed pentagonal sum over [${sources.join(", ")}].`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, m, value: total },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeCells([p]),
            edges: [],
            description: `Pentagonal theorem supplies the sparse signed series for p(${m}).`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, m, value: total },
        };
        step += 1;

        const states = new Map<string, EntityState>([["0," + m, "comparing"]]);
        for (const source of sources) {
            states.set(`0,${source}`, "highlight");
        }
        for (let j = 0; j < m; j += 1) {
            if (p[j] !== undefined && p[j] >= 0 && !states.has(`0,${j}`)) {
                states.set(`0,${j}`, "sorted");
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells([p], states),
            edges: [],
            description: `p(${m}) = ${total} from pentagonal sources [${sources.join(", ")}].`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, m, value: total },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells([p]),
        edges: [],
        description: `Partition numbers p(0..${n}) = [${p.join(", ")}].`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, partitions: p[n] },
    };
}

/** The partition-number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A partition splits an integer into an unordered multiset of positive parts. Euler noticed that the generating function for partitions is the reciprocal of a product, and that the product expands into a sparse signed series supported only on generalized pentagonal numbers. Multiplying both sides turns the identity into a recurrence: p(n) is a short signed sum of earlier values.",
        invariants: [
            "p(0) = 1 counts the empty partition.",
            "Every source index n - g is smaller than n, so it is already computed.",
            "The sign of term k is positive for odd k and negative for even k.",
        ],
        correctness:
            "The pentagonal number theorem states that prod (1 - x^k) equals sum (-1)^k x^(k(3k-1)/2) over all integers k. Since the partition generating function is the reciprocal of that product, multiplying the two series and comparing the coefficient of x^n gives p(n) minus the signed pentagonal sum equal to zero. Each source index is strictly smaller, so computing in increasing n is well founded.",
        complexityRationale:
            "For each n there are O(√n) generalized pentagonal numbers below it, so the total work is O(n·√n). Only the one-dimensional array of p values is stored, using O(n) space.",
        uses: [
            "Counting integer partitions",
            "Coefficients of modular forms and q-series",
            "Combinatorial identities and generating-function manipulation",
        ],
        references: [
            "Euler, L., 'De partitione numerorum', 1750",
            "Hardy, G. H. and Wright, E. M., An Introduction to the Theory of Numbers, Chapter 19",
            "Andrews, G. E., The Theory of Partitions, Cambridge University Press",
        ],
        workedExample:
            "For n = 4 only k = 1 contributes: p(4) = p(4-1) + p(4-2) = p(3) + p(2) = 3 + 2 = 5. The five partitions are 4, 3+1, 2+2, 2+1+1, and 1+1+1+1.",
    },
    id: "integer-partition-pentagonal",
    name: "Integer Partitions (Pentagonal Recurrence)",
    category: "dynamic-programming",
    complexity: { time: "O(n·√n)", space: "O(n)" },
    defaultInput: { n: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up p[0] <- 1 and leave p[1..n] uncomputed",
        "p[m] counts unordered sums of positive integers equal to m; for k = 1, 2, ... while a pentagonal index is <= m",
        "p[m] <- p[m] + (-1)^(k+1) · (p[m - k(3k-1)/2] + p[m - k(3k+1)/2])",
        "the pentagonal theorem supplies the sparse signed series",
        "compute m in increasing order so every source is final; answer <- p[n]",
    ],
};

export default module;
