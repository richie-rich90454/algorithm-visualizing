/**
 * fubini-numbers.ts - Fubini (Ordered Bell) Numbers.
 *
 * The Fubini number F(n), also called the ordered Bell number, counts the
 * ordered set partitions of n labeled items: partitions whose blocks are
 * arranged in a sequence. The triangle entry F(n,k) counts those with exactly
 * k blocks and follows
 *
 *   F(n,k) = k * (F(n-1,k) + F(n-1,k-1)),   F(0,0) = 1.
 *
 * The new item either joins one of the k existing blocks (k choices) or forms
 * a new block inserted in one of the k positions of the order.
 *
 * Time O(n^2), space O(n^2).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    table.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.max(0, Math.min(14, Math.floor(task.n)))
            : 7;

    const table: number[][] = [];
    for (let r = 0; r <= n; r += 1) table.push(new Array<number>(r + 1).fill(0));
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(table, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    table[0]![0] = 1;
    yield frame(
        0,
        new Map([["0,0", "comparing"]]),
        "Start the triangle with F(0,0) = 1, the empty ordered partition.",
        { n },
    );

    for (let r = 1; r <= n; r += 1) {
        yield frame(1, new Map([[`${r - 1},0`, "active"]]), `Row ${r}: count ordered partitions of ${r} items.`, {
            n,
            row: r,
        });
        for (let c = 1; c <= r; c += 1) {
            yield frame(
                2,
                new Map([
                    [`${r},${c}`, "comparing"],
                    [`${r - 1},${c}`, "active"],
                    [`${r - 1},${c - 1}`, "active"],
                ]),
                `Cell (${r}, ${c}): read the two entries above it.`,
                { n, row: r, col: c },
            );
            const above = c <= r - 1 ? (table[r - 1]![c] ?? 0) : 0;
            const diagonal = table[r - 1]![c - 1] ?? 0;
            table[r]![c] = c * (above + diagonal);
            yield frame(
                3,
                new Map([[`${r},${c}`, "sorted"]]),
                `F(${r},${c}) = ${c} * (${above} + ${diagonal}) = ${table[r]![c]}.`,
                { n, row: r, col: c, value: table[r]![c] ?? 0 },
            );
        }
    }

    const total = table[n]!.reduce((a, b) => a + b, 0);
    const done = new Map<string, EntityState>(
        table[n]!.map((_, c) => [`${n},${c}`, "sorted"]),
    );
    yield frame(4, done, `Sum row ${n}: total = ${total}.`, { n, total });
    yield frame(5, done, `${total} ordered set partitions of ${n} items.`, { n, total });
}

const module: AlgorithmModule = {
    id: "fubini-numbers",
    name: "Fubini Numbers (Ordered Bell)",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize F[0][0] <- 1 and leave every other entry 0",
        "for n from 1 to target",
        "  for k from 1 to n",
        "    F[n][k] <- k * (F[n-1][k] + F[n-1][k-1])",
        "total <- sum of F[target][k] over k",
        "report total as the number of ordered set partitions",
    ],
    education: {
        intuition:
            "An ordered set partition is a partition of the items into blocks together with an order of those blocks. Add the items one at a time. The newest item either joins one of the k blocks already present, or it starts a brand-new block that can be placed in any of the k positions of the current order. Both choices multiply the count by k, which is exactly the triangle recurrence.",
        invariants: [
            "F[n][k] counts ordered partitions of n labeled items into exactly k nonempty blocks.",
            "Entries outside 0 <= k <= n are treated as zero.",
            "The sum of row n equals the Fubini number F(n).",
        ],
        correctness:
            "Prove the recurrence by induction on n. Every ordered partition of n items into k blocks is obtained from one of n-1 items either by adding item n to an existing block (k choices for which block, giving k*F(n-1,k)) or by inserting the singleton block of item n into one of the k positions of an ordered partition into k-1 blocks (k*F(n-1,k-1)). These cases are disjoint and exhaustive, so the recurrence holds. Summing the row then counts all ordered partitions.",
        complexityRationale:
            "The triangle has O(n^2) entries and each entry takes constant work, so time is O(n^2). Storing the whole triangle takes O(n^2) space, which shrinks to O(n) if only the previous row is kept.",
        uses: [
            "Ranking and aggregating preferences over ordered groups",
            "Counting preferential arrangements in combinatorics",
            "Series expansions where the exponential generating function is 1/(2 - e^x)",
        ],
        references: [
            "OEIS A000670, Fubini numbers",
            "Stanley, Enumerative Combinatorics, Volume 1, ordered Bell numbers",
            "Comtet, Advanced Combinatorics, preferential arrangements",
        ],
        workedExample:
            "For n = 3 the row is 1, 6, 6. One block gives 1 arrangement. Two ordered blocks come from splitting 3 items into a nonempty first part and the rest, 3 + 3 = 6 ordered choices. Three singleton blocks can be ordered 3! = 6 ways. The total is 13.",
    },
};

export default module;
