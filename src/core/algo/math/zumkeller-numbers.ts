/**
 * zumkeller-numbers.ts – Zumkeller numbers by divisor partition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Zumkeller number n has a set of divisors that splits into two parts with
 * equal sum. The total divisor sum sigma(n) must be even, and then each part
 * must reach sigma(n)/2. This module lists the divisors, checks the parity of
 * sigma, and runs a subset-sum table over the divisors. When the target is
 * reachable, it walks the table backward to rebuild one part of the split.
 * Examples are 6, 12, 20, and 24; 10 is not Zumkeller.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sigma(n) * number of divisors)
 *   Space: O(sigma(n) * number of divisors) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are divisors (row 0 is the empty prefix); columns are sums.
 *   - Reachable sums are GREEN, the target column is PINK.
 *   - The row being filled is YELLOW; the recovered part is BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - can[r][j] is true exactly when some subset of the first r divisors sums to j.
 *   - A partition, when found, sums to sigma(n)/2 on both sides.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build grid cells from a matrix.
 *
 * @param matrix Rows of values.
 * @param states Optional "row,col" → state overrides.
 * @returns Cell entities.
 */
function makeCells(matrix: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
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

/** Sorted divisors of n. */
function divisorsOf(n: number): number[] {
    const divisors: number[] = [];
    for (let d = 1; d * d <= n; d += 1) {
        if (n % d === 0) {
            divisors.push(d);
            if (d * d !== n) divisors.push(n / d);
        }
    }
    return divisors.sort((a, b) => a - b);
}

/**
 * The Zumkeller number generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = Math.max(1, Math.min(60, Math.trunc(Number(task.n ?? 12))));
    const divisors = divisorsOf(n);
    const sigma = divisors.reduce((sum, d) => sum + d, 0);
    const target = sigma % 2 === 0 ? sigma / 2 : -1;
    const columns = target >= 0 ? target + 1 : 1;

    const can: number[][] = Array.from({ length: divisors.length + 1 }, () => new Array<number>(columns).fill(0));
    can[0]![0] = 1;

    let step = 0;
    const partition: number[] = [];

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(can, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            n,
            sigma,
            target,
            divisors: divisors.slice(),
            partition: partition.slice(),
            zumkeller: partition.length > 0,
            ...extra,
        },
    });

    const rowStates = (
        activeRow: number,
        extra: Map<string, EntityState> = new Map(),
        currentState: EntityState = "comparing",
    ): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        for (let r = 0; r <= activeRow; r += 1) {
            for (let c = 0; c < columns; c += 1) states.set(`${r},${c}`, r < activeRow ? "sorted" : currentState);
        }
        if (target >= 0) {
            for (let r = 0; r <= activeRow; r += 1) states.set(`${r},${target}`, "highlight");
        }
        for (const [key, value] of extra) states.set(key, value);
        return states;
    };

    yield frame(new Map(), `List the ${divisors.length} divisor(s) of ${n}: ${divisors.join(", ")}.`, 0);

    if (sigma % 2 !== 0) {
        yield frame(new Map(), `The divisor sum is ${sigma}, which is odd, so ${n} is not Zumkeller.`, 1);
        yield frame(new Map(), `Done: ${n} is not Zumkeller.`, 8, { zumkeller: false });
        return;
    }
    yield frame(new Map(), `The divisor sum is ${sigma}, which is even, so a split is possible.`, 1);

    yield frame(new Map(), `Each part must sum to ${target}.`, 2);

    yield frame(new Map([["0,0", "sorted"]]), "Start with the empty prefix: only sum 0 is reachable.", 3);

    for (let r = 1; r <= divisors.length; r += 1) {
        const d = divisors[r - 1] as number;
        yield frame(rowStates(r), `Consider divisor ${d}.`, 4);

        yield frame(rowStates(r), `Scan sums j from ${target} down to ${d}.`, 5);

        can[r] = (can[r - 1] as number[]).slice();
        for (let j = target; j >= d; j -= 1) {
            if (can[r - 1]![j - d] === 1) can[r]![j] = 1;
        }

        const reachable = can[r]!.filter((value) => value === 1).length;
        yield frame(
            rowStates(r, new Map(), "sorted"),
            `After ${d}, ${reachable} sum(s) are reachable; the target ${target} is ${can[r]![target] === 1 ? "" : "not "}reachable.`,
            6,
            { reachable, targetReachable: can[r]![target] === 1 },
        );
    }

    if (can[divisors.length]![target] !== 1) {
        yield frame(new Map(), `The target ${target} is unreachable, so ${n} is not Zumkeller.`, 7);
        yield frame(new Map(), `Done: ${n} is not Zumkeller.`, 8, { zumkeller: false });
        return;
    }

    let remaining = target;
    for (let r = divisors.length; r >= 1 && remaining > 0; r -= 1) {
        const d = divisors[r - 1] as number;
        if (remaining >= d && can[r - 1]![remaining - d] === 1) {
            partition.push(d);
            const before = remaining;
            remaining -= d;
            const states = new Map<string, EntityState>([
                [`${r},${before}`, "path"],
                [`${r - 1},${remaining}`, "path"],
                ["0,0", "path"],
            ]);
            yield frame(states, `Take divisor ${d}: ${remaining} + ${d} = ${before}.`, 7, {
                chosen: d,
                remaining,
            });
        }
    }

    const other = divisors.filter((d) => !partition.includes(d));
    yield frame(
        new Map(),
        `Done: ${n} is Zumkeller, with ${partition.join(" + ")} = ${other.join(" + ")} = ${target}.`,
        8,
        { zumkeller: true, other: other.slice(), otherSum: other.reduce((sum, d) => sum + d, 0) },
    );
}

/** The Zumkeller numbers module, registered with the engine. */
const module: AlgorithmModule = {
    id: "zumkeller-numbers",
    name: "Zumkeller Numbers",
    category: "math",
    complexity: { time: "O(sigma(n) * tau(n))", space: "O(sigma(n) * tau(n))" },
    defaultInput: { n: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "list every divisor of n",
        "sum the divisors; if the sum is odd, n is not Zumkeller",
        "let the target be half the divisor sum",
        "can[j] is true when some divisors reach sum j; can[0] starts true",
        "for each divisor d",
        "for each sum j from target down to d",
        "set can[j] = can[j] or can[j - d]",
        "if can[target], walk the table back to recover one part",
        "done: report the partition or that none exists",
    ],
    education: {
        intuition:
            "Splitting the divisors into two equal-sum parts is the same as finding one part that sums to half the total. A subset-sum table answers that question for every partial list of divisors, and a backward walk through the table rebuilds a witness.",
        invariants: [
            "can[r][j] is 1 exactly when some subset of the first r divisors sums to j.",
            "The descending scan of j keeps each divisor used at most once.",
            "The target can only be reachable when the total divisor sum is even.",
        ],
        correctness:
            "Row 0 has only sum 0 reachable. Extending the table with divisor d sets can[r][j] when j was already reachable without d or when j - d was reachable before d, which are exactly the two cases for subsets of the first r divisors. Induction on r proves each row correct. If the final target is reachable, the backward walk removes d whenever the cell without d still reaches the remainder, so the collected divisors sum to the target and the rest sum to the same value.",
        complexityRationale:
            "The table has tau(n) + 1 rows and sigma(n)/2 + 1 columns, and each cell is filled in constant time, so the time and space are the product. For small n both factors stay tiny.",
        uses: [
            "Recreational and combinatorial number theory",
            "Teaching subset-sum dynamic programming with reconstruction",
            "Classifying multiply perfect and practical numbers",
        ],
        references: [
            "Zumkeller, Problem 151, Elemente der Mathematik (2001)",
            "OEIS A083207, the Zumkeller numbers",
            "Sloane and Cloitre, notes on divisor partitions",
        ],
        workedExample:
            "For n = 12 the divisors are 1, 2, 3, 4, 6, 12 with sum 28, so the target is 14. The table reaches 14, and the backward walk takes 12 (leaving 2) and 2 (leaving 0). The two parts are 12 + 2 and 1 + 3 + 4 + 6, both equal to 14.",
    },
};

export default module;
