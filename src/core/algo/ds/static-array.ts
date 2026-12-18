/**
 * static-array.ts – Static Array
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A static array is a fixed-size, contiguous block of memory. Its defining
 * property is O(1) random access: any element can be read or written directly
 * by index because the layout is contiguous and the base address is known.
 * The cost is that the size is fixed at allocation time – you cannot grow or
 * shrink it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Access: O(1)   Lookup by index: O(1)
 *   Insert/delete at arbitrary position: O(n) (elements must shift)
 *   Append to a full array: impossible (fixed size)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The array is shown as a row of cells.
 *   - The accessed element is YELLOW (comparing).
 *   - Written elements are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The foundation on which nearly every other structure is built.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeArrayCells } from "./ds-util";

/**
 * The Static Array generator.
 *
 * @param input `{ values }` – the array contents.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = task.values ?? [5, 3, 8, 1, 9];

    let step = 0;

    // Frame 0: the array.
    yield {
        stepNumber: step,
        entities: makeArrayCells(values),
        edges: [],
        description: `Static array of size ${values.length} – O(1) random access.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { size: values.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeArrayCells(values),
        edges: [],
        description: `Capacity is fixed at ${values.length}, so no resizing can occur.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { size: values.length },
    };
    step += 1;

    // Access elements in order to show O(1) indexing.
    for (let i = 0; i < values.length; i += 1) {
        const states = new Map<number, EntityState>([[i, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeArrayCells(values, states),
            edges: [],
            description: `Access arr[${i}] = ${values[i]} in O(1).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { size: values.length },
        };
        step += 1;
    }

    // Show a write operation (skipped for an empty array – index 2 would
    // create holes past the end).
    if (values.length > 0) {
        const written = [...values];
        const writeIndex = Math.min(2, written.length - 1);
        written[writeIndex] = 42;
        const writeStates = new Map<number, EntityState>([[writeIndex, "sorted"]]);
        yield {
            stepNumber: step,
            entities: makeArrayCells(written, writeStates),
            edges: [],
            description: `Write arr[${writeIndex}] = 42 in O(1).`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { size: values.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeArrayCells(written),
            edges: [],
            description: `Reject arr[${values.length}] because it is out of range, never wrapped.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { size: values.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeArrayCells(written),
            edges: [],
            description: `Every slot keeps its position: [${written.join(", ")}].`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { size: values.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeArrayCells(written),
            edges: [],
            description: `Done: access and write verified on the fixed array.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { size: values.length },
        };
    }
}

/** The Static Array module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A static array is a fixed-size contiguous block where element i lives at the base address plus i times the element size. That layout gives O(1) random access by index, but the size cannot change after allocation.",
        invariants: [
            "The array length is fixed.",
            "Each in-range index maps to exactly one slot.",
            "Out-of-range indices are rejected, never wrapped.",
        ],
        correctness:
            "Address arithmetic places each index at a unique offset, so reading or writing index i always reaches the correct slot. Because the size never changes, a valid index stays valid for the array lifetime, and rejecting out-of-range indices prevents silent corruption.",
        complexityRationale:
            "Computing an offset and reading or writing one slot is O(1). Storage is n slots, O(n) space; inserting in the middle shifts elements, O(n).",
        uses: [
            "Lookup tables and buffers with known size",
            "Matrix storage",
            "Backing store for many other data structures",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 2",
            "Knuth, The Art of Computer Programming, Vol. 1, Section 2.2.1 on arrays",
        ],
        workedExample:
            "Array [5,3,8,1,9]; accessing index 2 reads 8 directly; writing index 4 sets the last slot; requesting index 5 is rejected because it is outside the fixed capacity.",
    },
    id: "static-array",
    name: "Static Array",
    category: "data-structures",
    complexity: { time: "O(1) access", space: "O(n)" },
    defaultInput: { values: [5, 3, 8, 1, 9] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a fixed-size array holding the initial values",
        "capacity never changes so no resizing can occur",
        "access index: read the slot directly in O(1)",
        "write index: store the new value directly in O(1)",
        "out-of-range indexes are rejected, never wrapped",
        "every slot keeps its position for the whole demo",
        "done: array state holds with access and write verified",
    ],
};

export default module;
