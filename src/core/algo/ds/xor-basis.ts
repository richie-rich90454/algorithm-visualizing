/**
 * xor-basis.ts – XOR Basis (Linear Basis over GF(2))
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A XOR basis is a small set of independent bit vectors whose span equals the
 * span of an input multiset under bitwise XOR. Inserting a value reduces it
 * against the basis slots of its highest set bit; if it survives the
 * reduction it is stored in that slot and the rank grows. A basis answers the
 * maximum subset XOR in one greedy high-to-low pass, and it detects linear
 * dependence when a value reduces to zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · B) for n values with B-bit words, O(B) for the maximum query
 *   Space: O(B) – one slot per bit
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the basis slots, one cell per bit, high bit on the left.
 *   - The slot under inspection is YELLOW (comparing); filled slots are GREEN
 *     (sorted); empty slots are GRAY (unvisited).
 *   - Row 1 shows the value currently being reduced.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stored vectors are in row-echelon form: each has a distinct high bit.
 *   - The rank equals the number of distinct values reachable by subset XOR,
 *     taken as a power of two.
 *   - The greedy maximum query is optimal because each high bit dominates
 *     every lower bit combined.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface XorBasisInput {
    values?: number[];
    bits?: number;
}

/**
 * Build the two-row grid: basis slots on top, the working value below.
 *
 * @param basis Slot values indexed by bit position.
 * @param bits Number of displayed bit positions.
 * @param current Value currently being reduced.
 * @param active Bit slot under inspection, or -1.
 * @returns Cell entities for the grid layout.
 */
function makeCells(basis: number[], bits: number, current: number, active: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let bit = bits - 1; bit >= 0; bit -= 1) {
        const stored = basis[bit] ?? 0;
        const col = bits - 1 - bit;
        cells.push({
            id: `basis-${bit}`,
            type: "cell" as const,
            label: stored === 0 ? "0" : `b${bit}=${stored}`,
            value: stored,
            state: (bit === active
                ? "comparing"
                : stored !== 0
                  ? "sorted"
                  : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col, bit },
        });
    }
    cells.push({
        id: "current",
        type: "cell" as const,
        label: `x=${current}`,
        value: current,
        state: "highlight" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0 },
    });
    return cells;
}

/** Index of the highest set bit, or -1 for zero. */
function highestBit(value: number): number {
    return value === 0 ? -1 : 31 - Math.clz32(value);
}

/**
 * The XOR basis generator.
 *
 * @param input `{ values, bits }` – the numbers to insert and the displayed
 *        word width (defaults to the smallest width covering every value).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as XorBasisInput | null) ?? {};
    const values = task.values ?? [3, 5, 6, 12];
    const maxValue = values.reduce((best, value) => Math.max(best, value), 0);
    const bits = Math.max(1, task.bits ?? Math.max(4, highestBit(maxValue) + 1));

    const basis: number[] = Array.from({ length: bits }, () => 0);
    let rank = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(basis, bits, 0, -1),
        edges: [],
        description: `Empty XOR basis with ${bits} bit slots – every slot starts at zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rank, maxXor: 0 },
    };
    step += 1;

    for (let index = 0; index < values.length; index += 1) {
        let x = values[index] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(basis, bits, x, -1),
            edges: [],
            description: `Inserting value ${x} (item ${index + 1} of ${values.length}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rank, maxXor: 0, inserting: index },
        };
        step += 1;

        for (;;) {
            const bit = highestBit(x);
            if (bit < 0 || (basis[bit] ?? 0) === 0) {
                break;
            }
            const reducer = basis[bit] ?? 0;
            const before = x;
            x ^= reducer;
            yield {
                stepNumber: step,
                entities: makeCells(basis, bits, x, bit),
                edges: [],
                description: `Reduced with slot ${bit}: x ← ${before} XOR ${reducer} = ${x}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { rank, maxXor: 0, inserting: index },
            };
            step += 1;
        }

        if (x === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(basis, bits, 0, -1),
                edges: [],
                description: `Value ${values[index]} is dependent – it reduces to zero and adds no rank.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rank, maxXor: 0, dependent: values[index] ?? 0 },
            };
            step += 1;
            continue;
        }

        const slot = highestBit(x);
        basis[slot] = x;
        rank += 1;
        yield {
            stepNumber: step,
            entities: makeCells(basis, bits, x, slot),
            edges: [],
            description: `Stored ${x} in slot ${slot}; rank is now ${rank}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rank, maxXor: 0, inserted: x },
        };
        step += 1;
    }

    let best = 0;
    for (let bit = bits - 1; bit >= 0; bit -= 1) {
        const vector = basis[bit] ?? 0;
        if (vector === 0) {
            continue;
        }
        if ((best ^ vector) > best) {
            const before = best;
            best ^= vector;
            yield {
                stepNumber: step,
                entities: makeCells(basis, bits, best, bit),
                edges: [],
                description: `Greedy maximum: ${before} XOR ${vector} = ${best} improves the answer.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { rank, maxXor: best },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(basis, bits, best, -1),
        edges: [],
        description: `Rank ${rank}: the basis spans the input and the maximum subset XOR is ${best}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rank, maxXor: best },
    };
}

/** The XOR basis module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Track one independent vector per leading bit. To insert a value, cancel its highest bit with the stored vector for that bit and repeat; the value either dies at zero (dependent) or finds an empty slot (independent). A greedy high-to-low pass then builds the largest XOR.",
        invariants: [
            "Each stored vector has a distinct highest set bit.",
            "Every prefix of the input has the same span as the final basis.",
            "The rank equals the number of stored vectors.",
        ],
        correctness:
            "Reduction never changes the span of the stored vectors plus the current value, because replacing x by x XOR b keeps both combinations reachable. A value that reduces to zero is already in the span, so it adds no rank. Stored vectors are independent by their distinct high bits. For the maximum query, whenever a high bit can be turned on it dominates all lower bits, so the greedy choice is safe at every step.",
        complexityRationale:
            "Each insertion performs at most one reduction per bit, O(B) with B-bit words, so all n values cost O(n·B). The maximum query scans the slots once, O(B). Only one vector per bit is stored, O(B) space.",
        uses: [
            "Maximum subset XOR and XOR-subsequence problems",
            "Linear algebra over GF(2), such as rank and solvability of XOR systems",
            "Combinational reasoning in cryptography and error-correcting codes",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, linear algebra over GF(2) exercises",
            "Golub and Van Loan, Matrix Computations, Gaussian elimination with XOR arithmetic",
        ],
        workedExample:
            "Insert 3 (0011): slot 1 holds 3. Insert 5 (0101): slot 2 holds 5. Insert 6 (0110): it cancels against 5 to 3, then against 3 to 0, so it is dependent. Insert 12 (1100): slot 3 holds 12. Rank 3. The greedy maximum starts at 0, takes 12, skips 5 (12 XOR 5 = 9 < 12), then takes 3 for 15.",
    },
    id: "xor-basis",
    name: "XOR Basis",
    category: "data-structures",
    complexity: { time: "O(n·B)", space: "O(B)" },
    defaultInput: { values: [3, 5, 6, 12], bits: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "basis[b] ← 0 for every bit b, rank ← 0",
        "for each value x in the input sequence:",
        "    while x ≠ 0 and basis[highestBit(x)] ≠ 0: x ← x XOR basis[highestBit(x)]",
        "    if x = 0: x is dependent, skip it",
        "    else: basis[highestBit(x)] ← x, rank ← rank + 1",
        "best ← 0; for b from high to low: if best XOR basis[b] > best: best ← best XOR basis[b]",
        "done: rank independent vectors span the input, best is the maximum subset XOR",
    ],
};

export default module;
