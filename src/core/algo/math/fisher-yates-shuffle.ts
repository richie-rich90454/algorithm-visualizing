/**
 * fisher-yates-shuffle.ts - Uniform random permutation by the inside-out
 * Fisher-Yates (Knuth) shuffle.
 *
 * Walk i from the last index down to 1, draw j uniformly from 0..i, and swap
 * entries i and j. After processing i, the suffix i..n-1 is a uniformly random
 * permutation of the values that ended there, so every one of the n! orders is
 * equally likely. Randomness comes from a seeded linear congruential generator
 * so the visualization is fully deterministic.
 *
 *   Time:  O(n)
 *   Space: O(1) beyond the array and the frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
    return {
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
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; seed?: number } | null) ?? {};
    const values =
        Array.isArray(task.values) && task.values.length > 0
            ? task.values.slice(0, 10).map((value) => (Number.isFinite(value) ? Number(value) : 0))
            : [1, 2, 3, 4, 5];
    const seed = typeof task.seed === "number" && Number.isFinite(task.seed) ? Math.trunc(task.seed) >>> 0 : 42;
    const array = values.slice();
    const n = array.length;

    let rng = seed >>> 0;
    const nextInt = (bound: number): number => {
        rng = (rng + 0x9e3779b9) >>> 0;
        let z = rng;
        z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
        z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
        z = (z ^ (z >>> 15)) >>> 0;
        return Math.floor((z / 4294967296) * bound);
    };

    let step = 0;
    let i = n - 1;
    let j = -1;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = array.map((value, index) =>
            cell(
                0,
                index,
                `${value}`,
                value,
                index === i ? "active" : index === j ? "comparing" : index > i ? "sorted" : "idle",
            ),
        );
        entities.push(cell(1, 0, `i=${i}`, i, "highlight"));
        entities.push(cell(1, 1, `j=${j}`, j, "highlight"));
        entities.push(cell(1, 2, `rng=${rng}`, rng, "idle"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { array: array.slice(), i, j, seed, rngState: rng, ...meta },
        };
    };

    yield frame(`Shuffle (${values.join(", ")}) with seed ${seed}.`, 0);
    step += 1;

    while (i > 0) {
        yield frame(`Let i = ${i} index the last position not yet fixed.`, 1);
        step += 1;

        j = nextInt(i + 1);
        yield frame(`Draw j = ${j} uniformly from 0 through ${i}.`, 2);
        step += 1;

        const swapped = array[i] as number;
        array[i] = array[j] as number;
        array[j] = swapped;
        yield frame(`Swap positions ${i} and ${j}; the suffix ${i}..${n - 1} is now fixed.`, 3);
        step += 1;

        i -= 1;
        yield frame(`Decrement i to ${i}.`, 4);
        step += 1;

        if (i > 0) {
            yield frame("More positions remain, so draw again.", 5);
            step += 1;
        }
    }

    yield frame(`Done: (${array.join(", ")}) is a permutation of the input.`, 6, { result: array.slice() });
}

const module: AlgorithmModule = {
    id: "fisher-yates-shuffle",
    name: "Fisher-Yates Shuffle",
    category: "math",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { values: [1, 2, 3, 4, 5], seed: 42 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the array in order and a seed for the random source",
        "let i index the last position not yet fixed",
        "draw j uniformly from 0 through i",
        "swap the entries at i and j",
        "decrement i",
        "if i is greater than zero, go back to step 2",
        "done: every permutation is equally likely",
    ],
    education: {
        intuition:
            "Instead of picking a random order and hoping it is uniform, fix the last position first: choose any of the i+1 remaining entries for it with equal probability, then never touch it again. Repeating this leaves each position with an equally likely value, so the final order is uniform over all permutations.",
        invariants: [
            "After processing index i, the suffix i..n-1 is a uniformly random permutation of the values placed there.",
            "Each value appears exactly once, since the shuffle only swaps entries.",
            "At the start of an iteration, the prefix 0..i is an unshuffled copy of the remaining values.",
        ],
        correctness:
            "At step i there are i+1 equally likely choices for the value placed at i, and conditionally on that choice the prefix is shuffled independently by the remaining steps. By induction the suffix is uniform, and the base case i = 0 leaves a single value. The product of the choices is n!, matching the number of permutations, so each one has probability exactly 1/n!.",
        complexityRationale:
            "The loop runs n-1 times with one swap and one random draw each, so time is O(n). Besides the array, only the loop indices and the generator state are stored, so extra space is O(1).",
        uses: [
            "Randomizing test and training data",
            "Monte Carlo simulation and randomized algorithms",
            "Sampling without replacement in games and lotteries",
        ],
        references: [
            "Fisher and Yates, Statistical Tables for Biological, Agricultural and Medical Research, 1938",
            "Knuth, The Art of Computer Programming, Volume 2, Section 3.4.2",
            "Durstenfeld, Algorithm 235: Random permutation, Communications of the ACM 7 (1964)",
        ],
        workedExample:
            "For (1, 2, 3, 4, 5) with seed 42: i = 4 draws j = 0 and swaps to (5, 2, 3, 4, 1); i = 3 draws j = 0 and swaps to (4, 2, 3, 5, 1); i = 2 draws j = 0 and swaps to (3, 2, 4, 5, 1); i = 1 draws j = 1, a no-op, leaving (3, 2, 4, 5, 1). Each step fixes one more position at the end.",
    },
};

export default module;
