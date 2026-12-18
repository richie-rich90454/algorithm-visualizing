/**
 * eulerian-numbers.ts – Eulerian numbers (permutations by descents)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Eulerian number A(n, k) counts permutations of {1..n} with exactly k
 * descents (a position i where p[i] > p[i+1]). The triangle follows the
 * insertion recurrence
 *
 *   A(n, k) = (k + 1) · A(n-1, k) + (n - k) · A(n-1, k-1),
 *
 * with A(0, 0) = 1. To build a permutation of n elements, insert n into a
 * permutation of n-1 elements. Inserting at the start of a descent pair or at
 * the end keeps k descents in (k+1) places; inserting just before an ascent
 * or in a non-descent gap creates a new descent in (n-k) places.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The two parent cells it reads are PINK (highlight).
 *   - The finished row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Row n sums to n!, since every permutation has some descent count.
 *   - The row is symmetric: A(n, k) = A(n, n-1-k) by reversal.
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
                label: String(value),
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
 * The Eulerian-number generator.
 *
 * @param input `{ n }` – number of elements.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = task.n ?? 5;
    const n = Number.isFinite(requested) ? Math.max(0, Math.min(12, Math.floor(requested))) : 5;
    let step = 0;

    const size = n + 1;
    const table: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    table[0]![0] = 1;

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Eulerian triangle up to n = ${n}; A(0,0) = 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, rows: size, cols: size },
    };
    step += 1;

    for (let row = 1; row <= n; row += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(table),
            edges: [],
            description: `Row ${row}: both parents from row ${row - 1} are final.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, rows: size, cols: size },
        };
        step += 1;
        for (let k = 0; k < row; k += 1) {
            const stay = (k + 1) * (table[row - 1]?.[k] ?? 0);
            const rise = (row - k) * (table[row - 1]?.[k - 1] ?? 0);
            table[row]![k] = stay + rise;

            const states = new Map<string, EntityState>([
                [`${row},${k}`, "comparing"],
                [`${row - 1},${k}`, "highlight"],
                [`${row - 1},${k - 1}`, "highlight"],
            ]);
            yield {
                stepNumber: step,
                entities: makeCells(table, states),
                edges: [],
                description: `A(${row},${k}) = ${k + 1}·A(${row - 1},${k}) + ${row - k}·A(${row - 1},${k - 1}) = ${table[row]?.[k]}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, rows: size, cols: size },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeCells(
                table,
                new Map(
                    Array.from(
                        { length: row },
                        (_, k) => [`${row},${k}`, "sorted"] as [string, EntityState],
                    ),
                ),
            ),
            edges: [],
            description: `Row ${row} sums to ${row}!.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, rows: size, cols: size },
        };
        step += 1;
    }

    const lastRow = table[n] ?? [];
    let factorial = 1;
    for (let i = 2; i <= n; i += 1) {
        factorial *= i;
    }

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `A(${n}, k) for k = 0..${Math.max(0, n - 1)}: [${lastRow.slice(0, Math.max(1, n)).join(", ")}].`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, row: lastRow.slice(0, Math.max(1, n)), total: factorial },
    };
}

/** The Eulerian-numbers module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Eulerian numbers count permutations by how many descents they contain. Building permutations by inserting the largest element gives a two-term recurrence: each old permutation spawns several new ones, some keeping the descent count and some gaining a descent. The triangle is easy to fill and every row sums to a factorial.",
        invariants: [
            "A(n,k) counts permutations of n distinct elements with exactly k descents.",
            "A(n,0) = 1, realized by the increasing permutation.",
            "The nth row sums to n!.",
        ],
        correctness:
            "Insert n into a permutation of n-1 elements. There are n slots. Slots that sit at the end or immediately after a descent keep the old descent count, and there are k+1 of them when the old permutation has k descents, contributing (k+1)·A(n-1,k). Every other slot creates one new descent, and there are n-k of them, contributing (n-k)·A(n-1,k-1). The slots partition all insertions, so the recurrence counts each permutation of n exactly once.",
        complexityRationale:
            "The triangle has O(n²) entries and each is a constant-time combination of two parents, so time is O(n²). Storing the whole triangle takes O(n²) space.",
        uses: [
            "Combinatorial enumeration of permutations by descents",
            "Coefficients of Worpitzky-style identities",
            "Moments of the descents statistic on random permutations",
        ],
        references: [
            "Graham, Knuth, and Patashnik, Concrete Mathematics, Section 6.5",
            "Stanley, Enumerative Combinatorics, Vol. 1, Chapter 1",
        ],
        workedExample:
            "For n = 3 the permutations with descents counted are 123:0, 132:1, 213:1, 231:1, 312:1, 321:2, so the row is [1, 4, 1] and sums to 6 = 3!.",
    },
    id: "eulerian-numbers",
    name: "Eulerian Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up A(0,0) <- 1 and the rest of row 0 to 0",
        "A(n,k) counts permutations of n elements with k descents; A(n,k) <- (k+1)·A(n-1,k) + (n-k)·A(n-1,k-1)",
        "insert n into each permutation of n-1 built so far; slots after a descent keep k, other slots add one descent",
        "fill rows top to bottom so both parents are final",
        "answer <- row n, which sums to n!",
    ],
};

export default module;
