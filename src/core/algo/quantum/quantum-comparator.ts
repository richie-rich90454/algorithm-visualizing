/**
 * quantum-comparator.ts - Reversible n-Bit Magnitude Comparator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A comparator decides whether one binary register is smaller than, equal to,
 * or greater than another. The reversible version used inside quantum circuits
 * keeps three flag bits and updates them one bit position at a time from the
 * most significant end: while the prefixes seen so far are equal, a 0 versus 1
 * sets the less flag and a 1 versus 0 sets the greater flag, and any difference
 * clears the equal flag. Because every gate is a controlled-NOT or a Toffoli,
 * the whole comparison is a permutation of the basis states and can be run
 * backward by uncomputing the flags.
 *
 * This demo evaluates the circuit on a computational basis state, so every
 * frame is a single definite register value rather than a superposition. The
 * flag updates are the exact reversible logic; measurement randomness is not
 * modeled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(bits) gates
 *   Space: O(bits) flag and register wires
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero shows the bits of register a, most significant on the left.
 *   - Row one shows the matching bits of register b.
 *   - Row two shows the less, equal, and greater flags.
 *   - The bit pair being compared is yellow; set flags are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ComparatorInput {
    a?: number;
    b?: number;
    bits?: number;
}

const FLAGS = ["less", "equal", "greater"] as const;

/** Extract one bit of a non-negative integer. */
function bitAt(value: number, position: number): number {
    return (value >> position) & 1;
}

/** Build the register and flag cells for one frame. */
function makeCells(
    a: number,
    b: number,
    bits: number,
    less: number,
    equal: number,
    greater: number,
    focus: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const flags = [less, equal, greater];
    for (let i = 0; i < bits; i += 1) {
        const shift = bits - 1 - i;
        const ai = bitAt(a, shift);
        const bi = bitAt(b, shift);
        const state: EntityState = i === focus ? "comparing" : "idle";
        entities.push({
            id: `cell-a-${i}`,
            type: "cell",
            label: `a${shift}=${ai}`,
            value: ai,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, register: "a", bit: shift },
        });
        entities.push({
            id: `cell-b-${i}`,
            type: "cell",
            label: `b${shift}=${bi}`,
            value: bi,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: i, register: "b", bit: shift },
        });
    }
    FLAGS.forEach((name, index) => {
        const value = flags[index] ?? 0;
        entities.push({
            id: `cell-flag-${name}`,
            type: "cell",
            label: `${name}=${value}`,
            value,
            state: value === 1 ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: index, flag: name },
        });
    });
    return entities;
}

/** The reversible comparator generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ComparatorInput | null) ?? {};
    const bits = Math.max(1, Math.min(4, Math.floor(Number(task.bits ?? 3)) || 3));
    const limit = 2 ** bits;
    const a = Math.max(0, Math.min(limit - 1, Math.floor(Number(task.a ?? 5)) || 0));
    const b = Math.max(0, Math.min(limit - 1, Math.floor(Number(task.b ?? 3)) || 0));
    const cols = Math.max(bits, FLAGS.length);
    let less = 0;
    let equal = 0;
    let greater = 0;
    let step = 0;

    const emit = (description: string, codeLine: number, focus: number) => ({
        stepNumber: step++,
        entities: makeCells(a, b, bits, less, equal, greater, focus),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: { rows: 3, cols, a, b, bits, less, equal, greater, focus },
    });

    yield emit(
        `Load a = ${a} and b = ${b} into ${bits}-bit registers and clear the three flags.`,
        0,
        -1,
    );
    equal = 1;
    yield emit("Initialize the equal flag to one; less and greater start at zero.", 1, -1);

    for (let i = 0; i < bits; i += 1) {
        const shift = bits - 1 - i;
        const ai = bitAt(a, shift);
        const bi = bitAt(b, shift);

        yield emit(
            `Bit ${shift}: compare a = ${ai} with b = ${bi} while the prefix flag equal is ${equal}.`,
            2,
            i,
        );

        const lessNext = less === 1 || (equal === 1 && ai === 0 && bi === 1) ? 1 : 0;
        less = lessNext;
        yield emit(
            `Bit ${shift}: less becomes ${less} from equal ${equal === 1 ? 1 : 0} and the pair (${ai}, ${bi}).`,
            3,
            i,
        );

        const greaterNext = greater === 1 || (equal === 1 && ai === 1 && bi === 0) ? 1 : 0;
        greater = greaterNext;
        yield emit(
            `Bit ${shift}: greater becomes ${greater} from equal ${equal === 1 ? 1 : 0} and the pair (${ai}, ${bi}).`,
            4,
            i,
        );

        const equalNext = equal === 1 && ai === bi ? 1 : 0;
        equal = equalNext;
        yield emit(
            `Bit ${shift}: the prefixes ${ai === bi ? "still match" : "now differ"}, so equal becomes ${equal}.`,
            5,
            i,
        );
    }

    const verdict = less === 1 ? "a < b" : greater === 1 ? "a > b" : "a = b";
    yield emit(`Comparison complete: ${a} versus ${b} gives ${verdict}.`, 6, -1);
}

/** The reversible comparator module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Compare two binary numbers the way you compare words in a dictionary: scan from the most significant position and let the first difference decide. Until that difference appears the prefixes are equal, so a smaller bit in a means less and a larger bit means greater. Once a difference is seen, later bits cannot change the answer, which is why the flags are sticky and the equal flag only ever turns off.",
        invariants: [
            "At most one of the less, equal, and greater flags is set after every bit position.",
            "Once less or greater is set it stays set for the rest of the scan.",
            "The equal flag is one exactly while every processed bit pair has matched.",
        ],
        correctness:
            "Suppose the first differing position is the most significant one. All earlier pairs matched, so equal is still one when that position is processed, and exactly one of the less or greater updates fires according to which bit is larger. Every later position sees equal equal to zero, so no flag changes. If no position differs the numbers are identical, equal stays one, and both ordering flags remain zero. This is exactly the lexicographic comparison of the bit strings, which agrees with numeric comparison for fixed-width binary numbers.",
        complexityRationale:
            "Each of the n bit positions performs a constant number of controlled updates on three flag bits, so the circuit has O(n) gates and touches O(n) wires. The visualized state stores the two registers and the flags, which is O(n) cells.",
        uses: [
            "The comparison step inside quantum arithmetic circuits",
            "Reversible implementations of conditional branches and sorting networks",
            "A building block for quantum binary search and amplitude amplification oracles",
        ],
        references: [
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 4",
            "Vedral, Barenco, and Ekert, Quantum networks for elementary arithmetic operations, 1996",
            "Wille and Drechsler, Towards a Design Flow for Reversible Logic, 2010",
        ],
        workedExample:
            "Compare a = 5 (101) with b = 3 (011). At the leading bit the pair is (1, 0), the prefixes were equal, so greater is set and equal is cleared. The remaining pairs (0, 1) and (1, 1) cannot change the flags because equal is already zero. The final flags are less 0, equal 0, greater 1, matching 5 > 3.",
    },
    id: "quantum-comparator",
    name: "Quantum Comparator",
    category: "quantum",
    complexity: { time: "O(bits)", space: "O(bits)" },
    defaultInput: { a: 5, b: 3, bits: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "load the two n-bit registers and clear the comparison flags",
        "set the equal flag to one",
        "for each bit from most significant to least significant",
        "update less with equal and (not a) and b",
        "update greater with equal and a and (not b)",
        "update equal with a equals b",
        "done: report exactly one of less, equal, or greater",
    ],
};

export default module;
