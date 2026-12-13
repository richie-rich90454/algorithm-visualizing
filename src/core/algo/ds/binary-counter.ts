/**
 * binary-counter.ts - Binary Counter (amortized analysis)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary counter stores a nonnegative integer as an array of bits and
 * supports one operation: increment by one. Incrementing flips every trailing
 * 1 bit to 0 and then flips the first 0 bit to 1. A single increment can touch
 * many bits, but across a sequence of increments the average cost is constant.
 *
 * The potential method makes that precise. Let Phi be the number of 1 bits.
 * An increment that flips t bits ends with at most one more 1 bit than it
 * started with, so the amortized cost is t + (Phi' - Phi) <= 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Increment: O(b) worst case, O(1) amortized
 *   Space:     O(b)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bit is one cell in a row, most significant bit on the left.
 *   - The bit being flipped is YELLOW (comparing).
 *   - Bits already cleared or set in this increment are ORANGE (swapped).
 *   - 1 bits are GREEN (sorted); 0 bits are neutral.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The classic first example of amortized analysis.
 *   - The total number of flips for m increments is at most 2m.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the bit cells for one frame.
 *
 * @param bits The current bit array, least significant bit first.
 * @param highlight Index of the bit under inspection, or -1.
 * @param touched Indices already flipped during this increment.
 * @returns One `cell` entity per bit.
 */
function makeCells(bits: number[], highlight = -1, touched = new Set<number>()): VisualEntity[] {
    return bits.map((bit, index) => ({
        id: `bit-${index}`,
        type: "cell" as const,
        label: String(bit),
        value: bit,
        state:
            index === highlight
                ? "comparing"
                : touched.has(index)
                  ? "swapped"
                  : bit === 1
                    ? "sorted"
                    : "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, bit },
    }));
}

/**
 * The binary counter generator.
 *
 * @param input `{ bits, increments }` - counter width and number of increments.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bits?: number; increments?: number } | null) ?? {};
    const width = Math.max(1, Math.floor(task.bits ?? 6));
    const increments = Math.max(0, Math.floor(task.increments ?? 8));

    const bits = Array.from({ length: width }, () => 0);
    let step = 0;
    let ones = 0;
    let totalFlips = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | number[]> = {},
        highlight = -1,
        touched = new Set<number>(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(bits, highlight, touched),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 1,
            cols: width,
            ones,
            totalFlips,
            bits: [...bits],
            ...extra,
        },
    });

    yield frame("Counter starts at zero: every bit is 0 and the potential is 0.", 0);

    for (let increment = 1; increment <= increments; increment += 1) {
        step += 1;
        yield frame(`Increment ${increment}: add one to the counter.`, 1, { increment, flips: 0 });

        const previousOnes = ones;
        let index = 0;
        let flips = 0;
        const touched = new Set<number>();

        step += 1;
        yield frame("Start at the least significant bit.", 2, { increment, flips }, 0);

        while (index < width && bits[index] === 1) {
            bits[index] = 0;
            touched.add(index);
            flips += 1;
            step += 1;
            yield frame(
                `Bit ${index} is 1: clear it to 0 and carry into the next bit.`,
                3,
                { increment, flips },
                index,
                touched,
            );
            index += 1;
        }

        if (index < width) {
            bits[index] = 1;
            touched.add(index);
            flips += 1;
            step += 1;
            yield frame(
                `Bit ${index} is 0: set it to 1 and stop; the carry is absorbed.`,
                4,
                { increment, flips },
                index,
                touched,
            );
        }

        ones = bits.reduce((sum, bit) => sum + bit, 0);
        totalFlips += flips;
        const amortized = flips + (ones - previousOnes);

        step += 1;
        yield frame(
            `Potential is now the number of 1 bits: ${ones}.`,
            5,
            { increment, flips, amortized },
            -1,
            touched,
        );

        step += 1;
        yield frame(
            `Increment ${increment}: ${flips} flip(s) plus potential change ${ones - previousOnes} gives amortized cost ${amortized}.`,
            6,
            { increment, flips, amortized },
            -1,
            touched,
        );
    }

    step += 1;
    yield frame(
        `Done: ${increments} increment(s) used ${totalFlips} flips, at most ${2 * increments}.`,
        7,
        { amortized: increments === 0 ? 0 : totalFlips / increments },
    );
}

/** The binary counter module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A binary counter is the simplest structure whose worst-case operation is expensive but whose long-run cost is cheap. Increment flips a run of trailing 1 bits to 0 and one 0 bit to 1, so the work equals the length of that carry chain. Low-order bits flip often, high-order bits rarely, and the geometric decay of those frequencies averages out to a constant.",
        invariants: [
            "The bit array is exactly the binary representation of the counter value, least significant bit first.",
            "The potential Phi equals the number of 1 bits, which is never negative.",
            "After each increment the value increases by exactly one.",
        ],
        correctness:
            "Clearing trailing 1 bits and setting the next 0 bit is exactly the carry rule of binary addition, so each increment adds one to the represented value. If every bit is 1 the counter wraps to all zeros, which is the correct representation modulo 2^b. The amortized bound follows because one increment changes the number of 1 bits by at most one: it clears t 1 bits and sets at most one 0 bit, so flips plus the potential change is at most (t + 1) - t + 1 = 2.",
        complexityRationale:
            "An increment can flip all b bits, giving O(b) worst case. Summed over m increments, bit i flips at most floor(m / 2^i) times, so the total is at most m * (1 + 1/2 + 1/4 + ...) < 2m: O(1) amortized. The bit array is the only storage, so space is O(b).",
        uses: [
            "Amortized analysis as taught with the potential method",
            "Backing the counter in binary reflected Gray code generators",
            "The doubling argument behind dynamic arrays and binary carries",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 17 (Amortized Analysis)",
            "Tarjan, Amortized Computational Complexity, SIAM Journal on Algebraic Discrete Methods, 1985",
        ],
        workedExample:
            "Starting from 0000, increment to 0001 (1 flip), 0010 (2 flips), 0011 (1 flip), 0100 (3 flips), 0101 (1), 0110 (2), 0111 (1), 1000 (4). The eight increments used 15 flips, comfortably under 2 * 8 = 16, and every increment had amortized cost 2.",
    },
    id: "binary-counter",
    name: "Binary Counter",
    category: "data-structures",
    complexity: { time: "O(1) amortized per increment", space: "O(b)" },
    defaultInput: { bits: 6, increments: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize b bits to 0 and potential Phi to 0",
        "repeat for each increment operation",
        "set index i to 0 and flip count to 0",
        "while bit i is 1: clear it to 0, count a flip, and advance i",
        "if i is within range: set bit i to 1 and count a flip",
        "update potential Phi to the number of 1 bits",
        "amortized cost = flips + change in Phi = 2",
        "done: m increments cost at most 2m flips in total",
    ],
};

export default module;
