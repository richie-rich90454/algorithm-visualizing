/**
 * non-repeating-numbers.ts - Two Non-Repeating Numbers by XOR
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An array contains exactly two values that appear once and every other value
 * exactly twice. XORing the whole array cancels every duplicated pair, leaving
 * the XOR of the two unique values. That XOR is nonzero, so it has a set bit;
 * the two unique values differ on that bit. Partitioning the array by that bit
 * puts one unique value in each group, and XORing each group cancels its pairs
 * and reveals the unique value. One pass to find the mask, one pass to split.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - two scans of the array
 *   Space: O(1) - two accumulators and one mask
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the values; already scanned bars are BLUE (visited).
 *   - The bar under inspection is YELLOW (comparing).
 *   - In the split phase, group A is PINK (highlight) and group B is TEAL
 *     (active); the two unique values end PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires exactly two values with odd frequency; with a different
 *     multiplicity the result is not the set of unique values.
 *   - XOR is its own inverse, which is why pairs cancel.
 *   - The mask isolates the lowest set bit: m = x AND (NOT x + 1) = x AND -x.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [2, 3, 7, 9, 11, 2, 3, 11];

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const values = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value));

    let step = 0;
    let xorAll = 0;
    let mask = 0;
    let a = 0;
    let b = 0;
    let group = "A";

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { xorAll, mask, a, b, group, ...extra },
    });

    yield frame("Initial array - XOR every value together.", 0);
    step += 1;

    for (let i = 0; i < values.length; i += 1) {
        const value = values[i] as number;
        const before = xorAll;
        xorAll ^= value;
        const states = new Map<number, EntityState>();
        for (let j = 0; j < i; j += 1) states.set(j, "visited");
        states.set(i, "comparing");
        yield frame(`${before} XOR ${value} = ${xorAll}.`, 1, states, { xorAll });
        step += 1;
    }

    yield frame(`All pairs cancelled - the two unique values XOR to ${xorAll}.`, 2, new Map());
    step += 1;

    mask = xorAll & -xorAll;
    yield frame(`Lowest set bit of ${xorAll} is ${mask}; split values on this bit.`, 3, new Map());
    step += 1;

    for (let i = 0; i < values.length; i += 1) {
        const value = values[i] as number;
        if ((value & mask) !== 0) {
            a ^= value;
            group = "A";
        } else {
            b ^= value;
            group = "B";
        }
        const states = new Map<number, EntityState>();
        for (let j = 0; j <= i; j += 1) {
            states.set(j, ((values[j] as number) & mask) !== 0 ? "highlight" : "active");
        }
        states.set(i, "comparing");
        yield frame(
            `${value} has bit ${mask} ${group === "A" ? "set" : "clear"} - ${group} becomes ${group === "A" ? a : b}.`,
            4,
            states,
            { group },
        );
        step += 1;
    }

    yield frame(
        `Group XORs are ${a} and ${b} - each pair cancelled inside its group.`,
        5,
        new Map(),
    );
    step += 1;

    const result = [a, b].sort((left, right) => left - right);
    const uniqueIndices = new Set<number>();
    values.forEach((value, index) => {
        if (value === result[0] || value === result[1]) uniqueIndices.add(index);
    });
    yield frame(
        `Done: the non-repeating values are ${result[0]} and ${result[1]}.`,
        6,
        new Map(Array.from(uniqueIndices, (index) => [index, "pivot" as EntityState])),
        { result },
    );
}

/** The Non-Repeating Numbers module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "XOR cancels equal values. XORing everything therefore leaves the XOR of the two unique values. Any set bit of that XOR distinguishes them, so splitting the input on that bit separates the two values into different groups, where each group's XOR is one unique value.",
        invariants: [
            "xorAll always equals the XOR of every value scanned so far.",
            "mask is a bit where the two unique values differ.",
            "After the split pass, a is the XOR of group A and b is the XOR of group B.",
        ],
        correctness:
            "Because every duplicated value appears exactly twice, its contribution to any XOR is v XOR v = 0. The first pass therefore yields u XOR v for the two unique values u and v. Since u != v, u XOR v is nonzero and has at least one set bit; u and v disagree on every set bit, so the mask places them in different groups. Each group's XOR cancels its duplicates and leaves exactly one unique value. Hence a and b are u and v in some order.",
        complexityRationale:
            "The first scan touches n values, the second scan touches n values, and the mask is one bit operation. Only three integers are stored, so time is O(n) and space is O(1).",
        uses: [
            "Finding two odd-frequency items with no extra memory",
            "Detecting corrupted duplicates in a stream",
            "Teaching bitwise invariants and XOR cancellation",
        ],
        references: [
            "LeetCode 260, Single Number III",
            "Warren, Hacker's Delight, 2nd ed., Chapter 2",
        ],
        workedExample:
            "For [2, 3, 7, 9, 11, 2, 3, 11] the XOR is 7 XOR 9 = 14 (1110). The lowest set bit is 2. Group A (bit 2 set) contains 2, 3, 7, 11, 2, 3, 11 and XORs to 7; group B contains 9 and XORs to 9. The answer is {7, 9}.",
    },
    id: "non-repeating-numbers",
    name: "Non-Repeating Numbers",
    category: "searching",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: read the array; xorAll ← 0",
        "for each value v: xorAll ← xorAll XOR v",
        "the two unique values are all that survive: xorAll = u XOR v",
        "mask ← lowest set bit of xorAll (xorAll AND -xorAll)",
        "for each v: if v AND mask ≠ 0 then a ← a XOR v else b ← b XOR v",
        "a and b now hold the two values that appear once",
        "done: return a and b in ascending order",
    ],
};

export default module;
