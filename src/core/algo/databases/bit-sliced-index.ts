/**
 * bit-sliced-index.ts - Bit-Sliced Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bit-sliced index stores, for every bit position, one bitmap with a 1 for
 * each tuple whose value has that bit set. The value of a tuple is recovered
 * by reading its bits across the slices, and whole-column questions become
 * bitwise operations over the slices:
 *
 *   equality   EQ starts all ones and is intersected with each slice (or its
 *              complement) according to the target's bit.
 *   range v>x  scan from the high bit with GT empty and EQ all ones. When the
 *              target bit is 0, candidates that are still equal and have a 1
 *              move to GT; when it is 1, only equal candidates with a 1 stay.
 *   sum        the popcount of slice j times 2^j, summed over j.
 *
 * Each slice is a machine word in practice, so a comparison costs one pass of
 * word-level AND/OR/NOT over the column instead of one pass per tuple.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b * n / w) for b bits, n tuples, and w bits per machine word
 *   Space: O(b * n / w) for the slices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..b-1 are the slices, highest bit first, one column per tuple.
 *   - Rows b and b+1 are the equality and greater-than masks.
 *   - The slice or mask being updated is YELLOW (comparing).
 *   - Completed slices are GREEN (sorted); excluded tuples turn RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    values?: number[];
    target?: number;
}

const DEFAULT_VALUES = [3, 5, 2, 7, 1, 6, 4];
const DEFAULT_TARGET = 4;

function normalize(input: unknown): { values: number[]; target: number } {
    const task = (input as Task | null) ?? {};
    const values = Array.isArray(task.values)
        ? task.values
              .map((value) => Math.floor(Number(value)))
              .filter((value) => Number.isFinite(value) && value >= 0 && value <= 255)
              .slice(0, 16)
        : [];
    const target = Number.isFinite(task.target)
        ? Math.max(0, Math.min(255, Math.floor(Number(task.target))))
        : DEFAULT_TARGET;
    return {
        values: values.length > 0 ? values : [...DEFAULT_VALUES],
        target,
    };
}

function bitLength(value: number): number {
    let bits = 1;
    let rest = Math.floor(value);
    while (rest >= 2) {
        bits += 1;
        rest = Math.floor(rest / 2);
    }
    return bits;
}

function popcount(bits: boolean[]): number {
    return bits.reduce((count, bit) => count + (bit ? 1 : 0), 0);
}

function toBitString(bits: boolean[]): string {
    return bits.map((bit) => (bit ? "1" : "0")).join("");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { values, target } = normalize(input);
    const n = values.length;
    const bits = bitLength(Math.max(target, ...values));
    const slices: boolean[][] = Array.from({ length: bits }, () =>
        new Array<boolean>(n).fill(false),
    );
    const equal = new Array<boolean>(n).fill(true);
    const greater = new Array<boolean>(n).fill(false);
    let activeRow = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < bits + 2; row += 1) {
            for (let col = 0; col < n; col += 1) {
                let label: string;
                let value: number;
                let state: EntityState;
                if (row < bits) {
                    const bit = bits - 1 - row;
                    const set = slices[bit]?.[col] ?? false;
                    label = set ? "1" : "0";
                    value = set ? 1 : 0;
                    state = row === activeRow ? "comparing" : row < activeRow ? "sorted" : "idle";
                } else if (row === bits) {
                    const set = equal[col] ?? false;
                    label = set ? "=" : "x";
                    value = set ? 1 : 0;
                    state = row === activeRow ? "comparing" : set ? "highlight" : "error";
                } else {
                    const set = greater[col] ?? false;
                    label = set ? ">" : "x";
                    value = set ? 1 : 0;
                    state = row === activeRow ? "comparing" : set ? "highlight" : "idle";
                }
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label,
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: bits + 2,
                cols: n,
                values: [...values],
                target,
                bits,
                slices: slices.map(toBitString),
                equal: toBitString(equal),
                greater: toBitString(greater),
                equalCount: popcount(equal),
                greaterCount: popcount(greater),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} tuple value(s) and the target ${target}.`, 0, {
        values: [...values],
        target,
    });

    for (let bit = bits - 1; bit >= 0; bit -= 1) {
        activeRow = bits - 1 - bit;
        yield frame(`Consider bit ${bit} with weight ${2 ** bit}.`, 1, { bit });
        for (let col = 0; col < n; col += 1) {
            (slices[bit] as boolean[])[col] = (((values[col] as number) >> bit) & 1) === 1;
        }
        yield frame(
            `Slice ${bit} = ${toBitString(slices[bit] as boolean[])} (values with bit ${bit} set).`,
            2,
            {
                bit,
                popcount: popcount(slices[bit] as boolean[]),
            },
        );
    }
    activeRow = -1;
    yield frame(`Stored ${bits} slice(s); every tuple now has one bit per slice.`, 3, {
        slices: slices.map(toBitString),
    });

    for (let bit = bits - 1; bit >= 0; bit -= 1) {
        activeRow = bits;
        const targetBit = ((target >> bit) & 1) === 1;
        for (let col = 0; col < n; col += 1) {
            const slice = slices[bit]?.[col] ?? false;
            equal[col] = (equal[col] ?? false) && (targetBit ? slice : !slice);
        }
        yield frame(
            `Equality at bit ${bit} (target bit ${targetBit ? 1 : 0}): EQ = ${toBitString(equal)}.`,
            4,
            { bit, targetBit },
        );
    }
    const equalityMask = [...equal];
    activeRow = bits + 1;
    yield frame("Range query v > x starts with GT empty and EQ all ones.", 5, {
        equal: toBitString(new Array<boolean>(n).fill(true)),
        greater: toBitString(new Array<boolean>(n).fill(false)),
    });
    for (let col = 0; col < n; col += 1) {
        equal[col] = true;
        greater[col] = false;
    }
    for (let bit = bits - 1; bit >= 0; bit -= 1) {
        activeRow = bits + 1;
        const targetBit = ((target >> bit) & 1) === 1;
        for (let col = 0; col < n; col += 1) {
            const slice = slices[bit]?.[col] ?? false;
            if (targetBit) {
                equal[col] = (equal[col] ?? false) && slice;
            } else {
                if ((equal[col] ?? false) && slice) greater[col] = true;
                equal[col] = (equal[col] ?? false) && !slice;
            }
        }
        yield frame(
            targetBit
                ? `Target bit ${bit} is 1: EQ keeps only tuples with the slice set.`
                : `Target bit ${bit} is 0: equal tuples with the slice set move to GT.`,
            targetBit ? 7 : 6,
            { bit, targetBit, equal: toBitString(equal), greater: toBitString(greater) },
        );
    }

    let sum = 0;
    for (let bit = 0; bit < bits; bit += 1) {
        sum += 2 ** bit * popcount(slices[bit] as boolean[]);
    }
    activeRow = -1;
    yield frame(`Sum the column: ${sum} from the slice popcounts and bit weights.`, 8, { sum });

    const matches = values.filter((_value, index) => greater[index]);
    const equality = values.filter((_value, index) => equalityMask[index]);
    yield frame(
        `Done: equals ${target} at [${equality.join(", ")}]; greater than ${target} at [${matches.join(", ")}].`,
        9,
        {
            sum,
            equalCount: equality.length,
            greaterCount: matches.length,
            equalValues: equality,
            greaterValues: matches,
            equalityMask: toBitString(equalityMask),
        },
    );
}

const module: AlgorithmModule = {
    id: "bit-sliced-index",
    name: "Bit-Sliced Index",
    category: "databases",
    complexity: { time: "O(b * n / w)", space: "O(b * n / w)" },
    defaultInput: { values: DEFAULT_VALUES, target: DEFAULT_TARGET },
    visualType: "grid",
    run,
    pseudocode: [
        "read the tuples and their integer values",
        "for each bit position from the highest down",
        "set the bit in the slice when the value has it",
        "store one bitmap per bit position",
        "to test equality, intersect the slices that match the target bits",
        "to test v > x, start with GT empty and EQ full",
        "at a bit where x has 0, move equal candidates that are set into GT",
        "at a bit where x has 1, keep only equal candidates that are set",
        "sum the values from the popcounts and the bit weights",
        "return the slices, the matching counts, and the sum",
    ],
    education: {
        intuition:
            "Storing each tuple's value as rows is wasteful when the question is about the whole column. Turning the column on its side, one bitmap per bit, makes comparisons operations on sets: intersect, union, complement. A range query becomes a walk from the most significant bit, where a 0 in the target lets any tuple that is still equal and has a 1 graduate to strictly greater, while a 1 forces the equal set to keep only tuples that have that bit.",
        invariants: [
            "After bit j is processed, EQ holds exactly the tuples whose top bits equal the target's top bits.",
            "GT holds only tuples already known to exceed the target at a higher bit.",
            "The popcount-weighted sum over the slices equals the sum of the values.",
            "EQ and GT are disjoint at every step.",
        ],
        correctness:
            "The range walk maintains that every tuple is in exactly one of three states: already greater, still equal, or already smaller. When the target bit is 0, a still-equal tuple with a 1 becomes greater and is removed from EQ; the rest stay equal. When it is 1, a still-equal tuple with a 0 becomes smaller and is dropped, while the rest stay equal. After the lowest bit, the tuples left in GT are exactly those greater than the target at the first differing bit. Equality is the same argument with all bits required to match, and the sum follows because a value is the sum of its set bit weights.",
        complexityRationale:
            "Each of the b slices is built with one bit extraction per tuple, and each mask update touches every tuple once per bit. In hardware those updates are single word operations over n / w words, giving O(b * n / w) time and space for the stored slices.",
        uses: [
            "Column stores answering range predicates and aggregates on the same index",
            "Data warehouses with bitmap-friendly, low-cardinality columns",
            "Combining several predicates with bitwise AND before fetching rows",
        ],
        references: [
            "O'Neil, P. and Quass, D., 'Improved Query Performance with Variant Indexes', SIGMOD 1997",
            "Chan, C.-Y. and Ioannidis, Y., 'Bitmap Index Design and Evaluation', SIGMOD 1998",
            "Lemire, D., Kaser, O., and Aouiche, K., 'Sorting Improves Word-Aligned Bitmap Indexes', Data and Knowledge Engineering, 2010",
        ],
        workedExample:
            "Values 3, 5, 2, 7, 1, 6, 4 with target 4: the 3-bit slices are 0 1 0 1 0 1 1 (bit 2), 1 0 1 1 0 1 0 (bit 1), 1 1 0 1 1 0 0 (bit 0). For v > 4 the top bit (target 1) keeps 5, 7, 6, 4 as equal, the next bit (target 0) moves 7, 6 to GT, and the last bit moves 5, leaving GT = {5, 6, 7}. The sum of the column is 28.",
    },
};

export default module;
