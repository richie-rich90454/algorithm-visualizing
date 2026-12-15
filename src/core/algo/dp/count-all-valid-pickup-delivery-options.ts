/**
 * count-all-valid-pickup-delivery-options.ts - Count All Valid Pickup and
 * Delivery Options
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * There are n orders, each with one pickup and one delivery, and a delivery
 * may only appear after its own pickup. Count the valid sequences of all 2n
 * events.
 *
 * Build the sequence for i orders from a sequence for i - 1 orders. Insert the
 * new pickup and delivery into 2i slots: the pickup can go in any of the 2i - 1
 * gaps before the final position, and once it is placed the delivery has i
 * remaining places after it. The count therefore multiplies by i * (2i - 1):
 *
 *   ways(i) = ways(i - 1) * i * (2i - 1),  ways(0) = 1
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the table of intermediate counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per i with the slot count, the pair count, and the running ways.
 *   - The row being computed is YELLOW (comparing).
 *   - The finished row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - ways(i) counts labeled event sequences, not just their shapes.
 *   - ways(i) equals (2i)! / 2^i.
 *   - All arithmetic is reduced modulo 1,000,000,007 after each row.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MODULUS = 1_000_000_007;

/**
 * Build cell entities for a small matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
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

/**
 * Product recurrence for valid pickup and delivery sequences.
 *
 * @param input `{ orders }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { orders?: number } | null) ?? {};
    const orders = Math.max(0, Math.min(60, Math.floor(Number(task.orders ?? 3)) || 0));
    const rows: Array<Array<number | string>> = [["i", "slots", "pairs", "ways"]];
    let ways = 1;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { orders, ways, ...meta },
    });

    yield frame(
        0,
        new Map([["0,3", "active"]]),
        `Start with the empty sequence: ways = 1, modulus = ${MODULUS}.`,
    );

    for (let i = 1; i <= orders; i += 1) {
        yield frame(
            1,
            new Map([[`${rows.length - 1},0`, "comparing"]]),
            `Add order i = ${i} to a sequence of ${i - 1} existing pair(s).`,
            { i },
        );
        const slots = 2 * i - 1;
        yield frame(
            2,
            new Map([[`${rows.length - 1},1`, "active"]]),
            `${slots} gaps surround the ${i - 1} existing pairs; the new pickup may use any of them.`,
            { i, slots },
        );
        ways = ways * i * slots;
        yield frame(
            3,
            new Map([[`${rows.length - 1},3`, "highlight"]]),
            `After placing the pickup, the delivery has ${i} later positions: ways = ${ways}.`,
            { i, slots, pairs: i },
        );
        ways %= MODULUS;
        rows.push([i, slots, i, ways]);
        yield frame(
            4,
            new Map([[`${rows.length - 1},3`, "sorted"]]),
            `Reduce modulo ${MODULUS}: ways = ${ways}.`,
            { i, reduced: ways },
        );
    }

    yield frame(
        5,
        new Map(rows.map((_, index) => [`${index},3`, "sorted"] as [string, EntityState])),
        `Done: ${ways} valid pickup and delivery sequences for ${orders} order(s).`,
        { answer: ways },
    );
}

/** The pickup and delivery counting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "count-all-valid-pickup-delivery-options",
    name: "Count All Valid Pickup and Delivery Options",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { orders: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "ways <- 1; modulus <- 1,000,000,007",
        "for i <- 1 to orders:",
        "slots <- 2 * i - 1 gaps around the i - 1 existing pairs",
        "ways <- ways * i * slots",
        "ways <- ways mod modulus",
        "done: ways is the number of valid pickup and delivery sequences",
    ],
    education: {
        intuition:
            "Adding a new order to a valid sequence is an insertion problem. The new pickup can be dropped into any gap, and once it is placed the new delivery can go anywhere after it. Counting those placements gives a simple multiplicative recurrence instead of enumerating sequences.",
        invariants: [
            "After row i, ways equals the number of valid sequences of i labeled orders modulo the modulus.",
            "Every sequence counted has exactly one pickup and one delivery per order.",
            "The delivery of each order appears strictly after its pickup.",
        ],
        correctness:
            "Every valid sequence of i orders becomes a valid sequence of i - 1 orders by deleting order i, and conversely each valid sequence of i - 1 orders arises from inserting the new pair. The pickup has 2i - 1 gaps available, and after inserting it the delivery has i slots after the pickup, so there are exactly i(2i - 1) insertions per predecessor. Summing over all predecessors gives the product recurrence, and induction with the empty sequence as base proves the count.",
        complexityRationale:
            "The loop runs n times and each iteration does constant arithmetic and appends one row, so the time is O(n). The table holds n rows, giving O(n) space.",
        uses: [
            "Counting linear extensions of small two-element chains",
            "Counting Dyck-like interleavings in scheduling and stack problems",
            "Combinatorial testing of constrained event orderings",
        ],
        references: [
            "Stanley, Enumerative Combinatorics, Volume 1, Cambridge University Press, 2011",
            "LeetCode problem 1359, Count All Valid Pickup and Delivery Options",
        ],
        workedExample:
            "For n = 3, the recurrence gives 1, then 1 * 2 * 3 = 6, then 6 * 3 * 5 = 90. Equivalently 6! / 2^3 = 720 / 8 = 90.",
    },
};

export default module;
