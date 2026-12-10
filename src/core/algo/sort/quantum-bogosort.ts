/**
 * quantum-bogosort.ts - Quantum Bogosort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Quantum bogosort leans on the many-worlds interpretation: shuffle the array
 * once and every possible ordering exists in some branch of the universe. If
 * the array is not sorted in this branch, destroy the universe and keep the
 * branch where it is. The joke is that the algorithm is O(n) "because we only
 * care about the universe where it worked".
 *
 * This module models the branching deterministically. Universe indices are
 * visited with a stride coprime to n!, so every index ordering is measured
 * exactly once before the search could repeat. A factoradic unranking turns a
 * universe index into an ordering of the input positions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · n!) worst case (the sorted universe is guaranteed to appear)
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The superposition frame highlights every bar PURPLE (highlight).
 *   - The measured universe is YELLOW (comparing) while it is checked.
 *   - A discarded universe flashes RED (error).
 *   - The surviving sorted universe is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the same input always visits the same universes.
 *   - Terminates: the stride is coprime to n!, so all orderings are visited.
 *   - Honest: it reports how many universes were discarded.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface QuantumInput {
    values?: number[];
    seed?: number;
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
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

/** True when the array is nondecreasing. */
function isSorted(arr: number[]): boolean {
    return arr.every((value, index) => index === 0 || (arr[index - 1] as number) <= value);
}

/** n! for a small nonnegative n. */
function factorial(n: number): number {
    let result = 1;
    for (let i = 2; i <= n; i += 1) {
        result *= i;
    }
    return result;
}

/** Greatest common divisor. */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/**
 * Turn a universe index into a permutation of 0..n-1 using the factoradic
 * number system.
 */
function unrankPermutation(n: number, rank: number): number[] {
    const pool = Array.from({ length: n }, (_, index) => index);
    const order: number[] = [];
    let rest = rank;
    for (let size = n; size >= 1; size -= 1) {
        const block = factorial(size - 1);
        const digit = Math.floor(rest / block);
        rest %= block;
        order.push(pool.splice(digit, 1)[0] as number);
    }
    return order;
}

/**
 * The Quantum Bogosort generator.
 *
 * @param input Either an array of numbers or a configuration object.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task: QuantumInput = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as QuantumInput | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [3, 1, 4, 2];
    const seed = typeof task.seed === "number" ? task.seed >>> 0 : 20240607;
    const n = arr.length;
    const universes = factorial(n);

    let stride = 1;
    if (universes > 2) {
        stride = 2;
        while (stride < universes && gcd(stride, universes) !== 1) {
            stride += 1;
        }
    }
    let universe = universes > 1 ? seed % universes : 0;

    let current = [...arr];
    let measured = 0;
    let discarded = 0;
    let step = 0;

    const frame = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { universe, measured, discarded, universes, sorted: isSorted(current) },
    });

    yield frame(current, new Map(), `Quantum bogosort: ${universes} universe(s) exist at once.`, 0);

    while (!isSorted(current) && measured < universes) {
        yield frame(
            current,
            new Map<number, EntityState>(current.map((_, index) => [index, "highlight"])),
            "Entering the superposition: every ordering is present in some branch.",
            1,
        );

        universe = (universe + stride) % universes;
        const order = unrankPermutation(n, universe);
        current = order.map((index) => arr[index] as number);
        measured += 1;

        yield frame(
            current,
            new Map<number, EntityState>(current.map((_, index) => [index, "comparing"])),
            `Measured universe ${universe}: [${current.join(", ")}].`,
            2,
        );

        if (!isSorted(current)) {
            discarded += 1;
            yield frame(
                current,
                new Map<number, EntityState>(current.map((_, index) => [index, "error"])),
                `Universe ${universe} is not sorted - discarding it and branching on.`,
                3,
            );
        } else {
            yield frame(
                current,
                new Map<number, EntityState>(current.map((_, index) => [index, "sorted"])),
                `Universe ${universe} is sorted - this is the branch that survives.`,
                4,
            );
        }
    }

    yield frame(
        current,
        new Map<number, EntityState>(current.map((_, index) => [index, "sorted"])),
        `Done: the sorted universe survived after ${discarded} discard(s).`,
        5,
    );
}

/** The Quantum Bogosort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Shuffle the array once, and in the many-worlds picture every ordering exists in some branch. Check the current branch; if it is not sorted, destroy that universe and continue in a branch where it is. The joke is that an O(n) 'answer' is hiding an exponential search across branches.",
        invariants: [
            "Every measured universe is a permutation of the input multiset.",
            "The stride is coprime to n!, so the universe indices never repeat before all are visited.",
            "The loop stops only when the current ordering is sorted or every universe has been measured.",
        ],
        correctness:
            "There are n! orderings of the positions. Because the stride is coprime to n!, adding it repeatedly modulo n! visits every residue exactly once, so every ordering is measured within n! steps. The sorted ordering is one of them, so the loop cannot exhaust the universes without having found it. The final array is therefore sorted.",
        complexityRationale:
            "At most n! universes are measured, and each measurement materializes an n-element ordering, so the worst case is O(n · n!) time. Only the working copy is stored, O(n) space. The many-worlds joke would like to claim O(n), but the deterministic simulation pays for every branch it discards.",
        uses: [
            "A parody of complexity claims that hide work in another branch",
            "Teaching factoradic unranking and coprime strides",
            "Contrasting random search with exhaustive-but-scrambled search",
        ],
        references: [
            "Deutsch, D., The Fabric of Reality (many-worlds interpretation)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (sorting folklore)",
            "Wikipedia, Bogosort",
        ],
        workedExample:
            "For [3, 1, 4, 2] there are 24 universes. Starting at index 5 with stride 5, the measured indices are 10, 15, 20, 1, ... Each index unranks to a different ordering until the sorted one, [1, 2, 3, 4], finally appears and survives.",
    },
    id: "quantum-bogosort",
    name: "Quantum Bogosort",
    category: "sorting",
    complexity: { time: "O(n · n!)", space: "O(n)" },
    defaultInput: { values: [3, 1, 4, 2], seed: 20240607 },
    visualType: "array",
    run,
    pseudocode: [
        "start: copy A and count the n! possible universes",
        "enter the superposition: every ordering exists at once",
        "measure one universe by materializing the next ordering",
        "if this universe is not sorted, discard it and continue",
        "otherwise the array is sorted in this universe",
        "done: return the surviving sorted array",
    ],
};

export default module;
