/**
 * lah-numbers.ts - Lah Numbers.
 *
 * L(n,k) counts the ways to split n labeled items into k nonempty groups and
 * then order the items inside each group, which is the same as partitioning
 * into k ordered lists. The triangle follows
 *
 *   L(n,k) = L(n-1,k-1) + (n+k-1) * L(n-1,k),   L(0,0) = 1,
 *
 * and the closed form is L(n,k) = C(n-1,k-1) * n! / k!.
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
    const task = (input as { n?: number; k?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.max(0, Math.min(10, Math.floor(task.n)))
            : 6;
    const k =
        typeof task.k === "number" && Number.isFinite(task.k)
            ? Math.max(0, Math.min(n, Math.floor(task.k)))
            : Math.min(3, n);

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
    yield frame(0, new Map([["0,0", "comparing"]]), "Start with L(0,0) = 1.", { n, k });

    for (let i = 1; i <= n; i += 1) {
        yield frame(1, new Map([[`${i - 1},0`, "active"]]), `Row ${i}: ordered lists of ${i} items.`, {
            n,
            k,
            row: i,
        });
        for (let j = 1; j <= i; j += 1) {
            yield frame(
                2,
                new Map([
                    [`${i},${j}`, "comparing"],
                    [`${i - 1},${j - 1}`, "active"],
                    [`${i - 1},${j}`, "active"],
                ]),
                `Cell (${i}, ${j}): either item ${i} starts its own list or joins one of the lists.`,
                { n, k, row: i, col: j },
            );
            const previous = j <= i - 1 ? (table[i - 1]![j] ?? 0) : 0;
            const diagonal = table[i - 1]![j - 1] ?? 0;
            table[i]![j] = diagonal + (i + j - 1) * previous;
            yield frame(
                3,
                new Map([[`${i},${j}`, "sorted"]]),
                `L(${i},${j}) = ${diagonal} + ${i + j - 1} * ${previous} = ${table[i]![j]}.`,
                { n, k, row: i, col: j, value: table[i]![j] ?? 0 },
            );
        }
    }

    const answer = table[n]?.[k] ?? 0;
    const states = new Map<string, EntityState>([[`${n},${k}`, "sorted"]]);
    yield frame(4, states, `Read the requested entry L(${n},${k}) = ${answer}.`, { n, k, answer });
    yield frame(
        5,
        states,
        `${answer} ways to split ${n} items into ${k} ordered lists.`,
        { n, k, answer },
    );
}

const module: AlgorithmModule = {
    id: "lah-numbers",
    name: "Lah Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 6, k: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "set L[0][0] <- 1",
        "for i from 1 to n",
        "  for j from 1 to i",
        "    L[i][j] <- L[i-1][j-1] + (i+j-1) * L[i-1][j]",
        "answer <- L[n][k]",
        "report answer as the number of ways to split n items into k ordered lists",
    ],
    education: {
        intuition:
            "An arrangement into k ordered lists can be written as a permutation of the items with k-1 separators between consecutive lists. Add item i to a valid arrangement of i-1 items: it either opens a new list, which adds one separator and accounts for the L(i-1,j-1) term, or it is inserted into one of the i+j-1 slots of the existing permutation-with-separators. Both cases together give the recurrence.",
        invariants: [
            "L[i][j] counts partitions of i labeled items into j ordered, nonempty lists.",
            "Entries outside 0 <= j <= i are zero.",
            "The number of insertion slots for item i into j lists is i+j-1.",
        ],
        correctness:
            "Every arrangement of i items into j ordered lists comes from an arrangement of i-1 items. If item i is alone in its list, removing it leaves j-1 lists, counted by L(i-1,j-1). Otherwise remove item i from wherever it sits inside one of the j lists; the remaining arrangement has i-1 items in j lists and there are exactly i+j-1 slots to put item i back (before each of the i-1 items and at the end of each of the j lists). These cases are disjoint and exhaustive, proving the recurrence.",
        complexityRationale:
            "The triangle has O(n^2) entries and each is computed with constant work, so time is O(n^2). Keeping the full triangle costs O(n^2) space, while one rolling row suffices for a single target column.",
        uses: [
            "Counting ordered groupings in scheduling and assembly",
            "Converting between rising and falling factorial bases",
            "Combinatorial identities linking Stirling, Lah, and factorial numbers",
        ],
        references: [
            "OEIS A105278, Lah numbers",
            "Riordan, An Introduction to Combinatorial Analysis, Lah numbers",
            "Comtet, Advanced Combinatorics, Stirling and Lah numbers",
        ],
        workedExample:
            "For n = 3 and k = 2: L(2,1) = 2 and L(2,2) = 1, so L(3,2) = L(2,1) + (3+2-1) * L(2,2) = 2 + 4 * 1 = 6. The closed form agrees: C(2,1) * 3! / 2! = 6. Directly, choose the two items that share a list (3 ways) and order them (2 ways), giving 6 arrangements.",
    },
};

export default module;
