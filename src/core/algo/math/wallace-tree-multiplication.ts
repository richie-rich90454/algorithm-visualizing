/**
 * wallace-tree-multiplication.ts - Carry-save reduction of partial products.
 *
 * Multiplying two numbers produces one shifted partial product per set bit of
 * the multiplier. Adding them one at a time with ripple-carry adders is slow,
 * because every addition waits for the carry of the previous one. A Wallace
 * tree instead groups rows in threes and reduces each group with carry-save
 * adders: the sum of three rows becomes a sum row plus a carry row. After the
 * tree there are only two rows, which one final adder combines.
 *
 *   Time:  O(b^2) bit operations for b-bit operands
 *   Space: O(b^2) for the partial products
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function partialProducts(a: number, b: number): number[][] {
    const rows: number[][] = [];
    let multiplier = b;
    let shift = 0;
    while (multiplier > 0) {
        if (multiplier & 1) {
            const row: number[] = new Array(shift).fill(0);
            let x = a;
            if (x === 0) row.push(0);
            while (x > 0) {
                row.push(x & 1);
                x = Math.floor(x / 2);
            }
            rows.push(row);
        }
        multiplier = Math.floor(multiplier / 2);
        shift += 1;
    }
    return rows.length > 0 ? rows : [[0]];
}

function trim(row: number[]): number[] {
    let end = row.length;
    while (end > 1 && row[end - 1] === 0) end -= 1;
    return row.slice(0, end);
}

function rowValue(row: number[]): number {
    let total = 0;
    for (let i = 0; i < row.length; i += 1) total += (row[i] as number) * 2 ** i;
    return total;
}

function makeCells(rows: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((bit, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(bit),
                value: bit,
                state: states.get(`${r}-${c}`) ?? (bit === 1 ? "idle" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, bit },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number } | null) ?? {};
    const a = Math.max(0, Math.min(255, typeof task.a === "number" ? Math.trunc(task.a) : 7));
    const b = Math.max(0, Math.min(255, typeof task.b === "number" ? Math.trunc(task.b) : 7));

    let rows = partialProducts(a, b).map(trim);
    let step = 0;
    let layer = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        shown: number[][],
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(shown, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            a,
            b,
            layer,
            rows: rows.map((row) => row.slice()),
            total: rows.reduce((sum, row) => sum + rowValue(row), 0),
            ...meta,
        },
    });

    yield frame(`Multiply ${a} by ${b}: form the shifted partial products.`, 0, rows);

    while (rows.length > 2) {
        yield frame(`${rows.length} rows remain, more than two: one more reduction layer.`, 1, rows);

        const [x, y, z] = [rows[0] as number[], rows[1] as number[], rows[2] as number[]];
        const selected = new Map<string, EntityState>();
        for (let c = 0; c < Math.max(x.length, y.length, z.length); c += 1) {
            for (let r = 0; r < 3; r += 1) selected.set(`${r}-${c}`, "comparing");
        }
        yield frame("Take the first three rows as carry-save adder inputs.", 2, rows, selected);

        const length = Math.max(x.length, y.length, z.length);
        const sum: number[] = [];
        for (let i = 0; i < length; i += 1) {
            sum[i] = ((x[i] ?? 0) + (y[i] ?? 0) + (z[i] ?? 0)) % 2;
        }
        const sumStates = new Map(selected);
        sum.forEach((_, c) => sumStates.set(`${rows.length}-${c}`, "swapped"));
        yield frame("XOR the three bits of each column to get the sum row.", 3, [...rows, sum], sumStates);

        const carry: number[] = new Array(length + 1).fill(0);
        for (let i = 0; i < length; i += 1) {
            const bits = (x[i] ?? 0) + (y[i] ?? 0) + (z[i] ?? 0);
            if (bits >= 2) carry[i + 1] = 1;
        }
        const carryStates = new Map(sumStates);
        carry.forEach((_, c) => carryStates.set(`${rows.length + 1}-${c}`, "active"));
        yield frame(
            "The majority of each column becomes a carry into the next column.",
            4,
            [...rows, sum, carry],
            carryStates,
        );

        rows = [...rows.slice(3), trim(sum), trim(carry)];
        layer += 1;
        yield frame("Replace the three rows by the sum and carry rows.", 5, rows);
    }

    const product = rowValue(rows[0] as number[]) + rowValue(rows[1] ?? []);
    yield frame(`Only two rows remain: add them to get ${product}.`, 6, rows, new Map(), {
        product,
    });
    yield frame(`Done: ${a} * ${b} = ${product}.`, 7, rows, new Map(), {
        product,
    });
}

const module: AlgorithmModule = {
    id: "wallace-tree-multiplication",
    name: "Wallace Tree Multiplication",
    category: "math",
    complexity: { time: "O(b^2)", space: "O(b^2)" },
    defaultInput: { a: 7, b: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "form every shifted partial product",
        "while more than two rows remain",
        "take three rows as carry-save adder inputs",
        "sum column bits with xor",
        "send the majority of each column to the next column as carry",
        "replace the three rows by the sum and carry rows",
        "add the final two rows",
        "done: return the product",
    ],
    education: {
        intuition:
            "Partial products are just the multiplicand shifted by each set bit of the multiplier. Adding them sequentially wastes time on carries. A carry-save adder turns three rows into two without propagating carries across columns, so many such adders can work in parallel and the rows shrink like a tournament bracket until two remain.",
        invariants: [
            "The total value of all rows is unchanged by a carry-save reduction.",
            "Each column's sum bit is the xor of the three input bits.",
            "Each column's carry bit is the majority of the three input bits and lands one column higher.",
        ],
        correctness:
            "A full adder computes x + y + z = sum + 2 * carry in every column, so replacing three rows by the sum and carry rows preserves the total. Induction on the number of reductions shows the final two rows still sum to a * b. A single final addition then returns the product.",
        complexityRationale:
            "There are O(b) partial-product rows, each O(b) bits wide. Every reduction layer cuts the row count by about a third and touches O(b^2) bits, and there are O(log b) layers, though the bit work is usually quoted as O(b^2) for the whole tree in this simple form. The rows stored at each step hold O(b^2) bits.",
        uses: [
            "Fast multipliers in processor arithmetic units",
            "Teaching carry-save arithmetic and parallel reduction",
            "Hardware digital design exercises",
        ],
        references: [
            "Wallace, A Suggestion for a Fast Multiplier, IEEE Transactions on Electronic Computers (1964)",
            "Parhami, Computer Arithmetic: Algorithms and Hardware Designs, Chapter 11",
        ],
        workedExample:
            "For 7 * 7 the partial products are 111, 1110, and 11100 (7, 14, 28). One carry-save layer gives sum 10101 (21) and carry 11100 (28), and 21 + 28 = 49.",
    },
};

export default module;
