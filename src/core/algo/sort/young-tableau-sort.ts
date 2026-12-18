/**
 * young-tableau-sort.ts – Young Tableau Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Young tableau is a grid whose rows and columns both increase left-to-right
 * and top-to-bottom, so the smallest value always sits in the top-left corner.
 * Insertion drops a value into the next free cell and then swaps it up and left
 * until both neighbors are no larger. Extraction reads the corner, moves the
 * last occupied cell there, and swaps it down and right until both children are
 * no smaller. Repeating the extraction yields the values in sorted order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · (rows + cols)) – every swap moves one row or one column
 *   Space: O(n) – the tableau plus the extracted output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tableau cells are labeled with their value, empty cells with a dot.
 *   - The cell under inspection is YELLOW (comparing).
 *   - Cells that just moved flash RED (swapped).
 *   - Extracted values collect in a sorted row below the tableau (GREEN).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable in general; equal values may be reordered by the swaps.
 *   - The shape stays a valid Young diagram because cells are used in
 *     row-major order and the last cell is always the one removed.
 *   - A useful bridge between heap-like structures and 2D tableaux.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the cell entities for a frame: one cell per tableau position plus one
 * cell per already-extracted value.
 */
function makeCells(
    flat: number[],
    size: number,
    capacity: number,
    cols: number,
    output: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const rows = Math.max(1, Math.ceil(capacity / cols));
    const entities: VisualEntity[] = [];
    for (let i = 0; i < capacity; i += 1) {
        const occupied = i < size;
        entities.push({
            id: `cell-${i}`,
            type: "cell" as const,
            label: occupied ? String(flat[i]) : "·",
            value: occupied ? (flat[i] as number) : 0,
            state: occupied ? (states.get(i) ?? "idle") : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(i / cols), col: i % cols, position: i },
        });
    }
    output.forEach((value, j) => {
        entities.push({
            id: `out-${j}`,
            type: "cell" as const,
            label: String(value),
            value,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: rows + Math.floor(j / cols),
                col: j % cols,
                output: j,
            },
        });
    });
    return entities;
}

/**
 * The Young Tableau Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 1, 4, 2, 6, 3];
    const n = arr.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(Math.max(n, 1))));
    const capacity = Math.max(n, 1);
    const flat: number[] = new Array<number>(capacity).fill(0);
    let size = 0;
    const output: number[] = [];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(flat, size, capacity, cols, output, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            size,
            extracted: output.length,
            comparisons,
            swaps,
            sorted: [...output],
        },
    });

    // Line 0: an empty tableau.
    yield frame(
        0,
        `Empty ${capacity}-cell tableau; insert ${n} value(s), then extract the minimum repeatedly.`,
    );
    step += 1;

    for (let k = 0; k < n; k += 1) {
        const value = arr[k] as number;
        let pos = size;
        flat[pos] = value;
        size += 1;
        // Line 1: place the new value in the next free cell.
        yield frame(
            1,
            `Place ${value} at cell ${pos} (row ${Math.floor(pos / cols)}, column ${pos % cols}).`,
            new Map([[pos, "comparing"]]),
        );
        step += 1;

        // Line 2: bubble the value up and left until the tableau order holds.
        while (pos > 0) {
            const up = pos >= cols ? pos - cols : -1;
            const left = pos % cols !== 0 ? pos - 1 : -1;
            const current = flat[pos] as number;
            const upValue = up >= 0 ? (flat[up] as number) : undefined;
            const leftValue = left >= 0 ? (flat[left] as number) : undefined;
            const upBigger = upValue !== undefined && current < upValue;
            const leftBigger = leftValue !== undefined && current < leftValue;
            comparisons += 1;

            if (!upBigger && !leftBigger) {
                yield frame(
                    2,
                    `${current} is no smaller than its upper and left neighbors, so it stays.`,
                    new Map([[pos, "highlight"]]),
                );
                step += 1;
                break;
            }

            let swapWith: number;
            if (upBigger && leftBigger) {
                swapWith = (upValue as number) >= (leftValue as number) ? up : left;
            } else {
                swapWith = upBigger ? up : left;
            }
            const displaced = flat[swapWith] as number;
            flat[swapWith] = current;
            flat[pos] = displaced;
            swaps += 1;
            const from = pos;
            pos = swapWith;
            yield frame(
                2,
                `Swap ${current} with the larger offending neighbor ${displaced} to restore order.`,
                new Map<number, EntityState>([
                    [from, "swapped"],
                    [pos, "comparing"],
                ]),
            );
            step += 1;
        }

        // Line 3: the shape and order are valid again.
        yield frame(3, `Tableau holds ${size} value(s) with rows and columns nondecreasing.`);
        step += 1;
    }

    while (size > 0) {
        const min = flat[0] as number;
        // Line 4: read the minimum at the corner.
        yield frame(
            4,
            `The minimum ${min} sits at the top-left corner.`,
            new Map([[0, "comparing"]]),
        );
        step += 1;
        output.push(min);
        size -= 1;

        if (size === 0) {
            // Line 5: nothing left to move into the corner.
            yield frame(5, "The tableau is empty; there is no last cell to move.");
            step += 1;
            continue;
        }

        const last = flat[size] as number;
        flat[0] = last;
        // Line 5: move the last occupied cell into the corner.
        yield frame(
            5,
            `Move the last occupied cell (${last}) into the top-left corner.`,
            new Map([[0, "swapped"]]),
        );
        step += 1;

        let pos = 0;
        // Line 6: sift down until both children are no smaller.
        while (true) {
            const right = pos % cols !== cols - 1 && pos + 1 < size ? pos + 1 : -1;
            const down = pos + cols < size ? pos + cols : -1;
            const current = flat[pos] as number;
            const rightValue = right >= 0 ? (flat[right] as number) : undefined;
            const downValue = down >= 0 ? (flat[down] as number) : undefined;
            const rightSmaller = rightValue !== undefined && current > rightValue;
            const downSmaller = downValue !== undefined && current > downValue;
            comparisons += 1;

            if (!rightSmaller && !downSmaller) {
                yield frame(
                    6,
                    `${current} is no larger than its right and lower neighbors, so it stays.`,
                    new Map([[pos, "highlight"]]),
                );
                step += 1;
                break;
            }

            let swapWith: number;
            if (rightSmaller && downSmaller) {
                swapWith = (rightValue as number) <= (downValue as number) ? right : down;
            } else {
                swapWith = rightSmaller ? right : down;
            }
            const displaced = flat[swapWith] as number;
            flat[swapWith] = current;
            flat[pos] = displaced;
            swaps += 1;
            const from = pos;
            pos = swapWith;
            yield frame(
                6,
                `Swap ${current} with the smaller neighbor ${displaced} to restore order.`,
                new Map<number, EntityState>([
                    [from, "swapped"],
                    [pos, "comparing"],
                ]),
            );
            step += 1;
        }
    }

    // Line 7: every value has been extracted in order.
    yield frame(
        7,
        `Done: ${output.join(", ")} is sorted after ${comparisons} comparisons and ${swaps} swaps.`,
    );
}

/** The Young Tableau Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep a grid whose rows and columns both increase. The smallest value is always in the corner, so sorting is just: insert everything, then repeatedly take the corner and repair the grid.",
        invariants: [
            "Every row increases from left to right and every column from top to bottom.",
            "The top-left cell holds the minimum of all values still in the tableau.",
            "The occupied cells always form a Young diagram in row-major order.",
        ],
        correctness:
            "Insertion swaps a value upward or leftward only past a larger neighbor, so the row and column order is restored after each swap and the corner remains the global minimum. Extraction removes that minimum, refills the corner with the last cell, and sifts the value down toward smaller children; the same argument restores the order. Emitting one minimum per extraction therefore produces a nondecreasing sequence containing every input exactly once.",
        complexityRationale:
            "A value moves at most one full row plus one full column per insertion or extraction, so each operation costs O(rows + cols) swaps and there are n operations. The tableau and output together store n values, giving O(n) space.",
        uses: [
            "Teaching the link between heaps and 2D tableau shapes",
            "Combinatorial proofs that use the hook-length formula",
            "Exercises on maintaining a partially ordered grid",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.1.4",
            "Fulton, Young Tableaux, Cambridge University Press, 1997",
        ],
        workedExample:
            "Insert 3 and 1 into a 2-column tableau: 3 goes to cell 0, then 1 goes to cell 1 and swaps left with 3, giving [1, 3]. Insert 2 into cell 2; it is smaller than the 3 above it, so it swaps up, yielding rows [1, 2] and [3]. Extracting reads 1, then 2, then 3.",
    },
    id: "young-tableau-sort",
    name: "Young Tableau Sort",
    category: "sorting",
    complexity: { time: "O(n · (rows + cols))", space: "O(n)" },
    defaultInput: [5, 1, 4, 2, 6, 3],
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty Young tableau of rows × columns cells",
        "for each value x: place x in the next empty cell in row-major order",
        "while x is smaller than its upper or left neighbor: swap x with the larger offending neighbor",
        "the rows and columns stay nondecreasing, so the minimum is at the top-left",
        "to emit a value: read the minimum at the top-left corner",
        "move the last occupied cell into the corner and shrink the shape by one",
        "while x is larger than its right or lower neighbor: swap x with the smaller neighbor",
        "done: the emitted values are in sorted order",
    ],
};

export default module;
