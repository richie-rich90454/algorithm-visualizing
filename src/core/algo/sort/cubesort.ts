/**
 * cubesort.ts - Cubesort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cubesort keeps a collection of sorted "cubes" whose lengths are powers of
 * two, much like the set bits of a binary counter. Each arriving element starts
 * as a size-1 cube. Whenever two cubes of the same size meet, they merge into a
 * single cube of double the size and the carry continues upward, exactly like
 * adding one in binary. Once every element has been inserted, the remaining
 * cubes are merged into one sorted run. It is an online merge/insertion hybrid:
 * elements are accepted one at a time and never need to be known in advance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - each element is carried through at most log2(n) levels
 *   Space: O(n) - the cubes together always hold exactly the inserted elements
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the values currently held by the cubes, smallest level first.
 *   - The cube being merged is YELLOW (comparing) and the carry is GOLD (pivot).
 *   - A freshly merged carry flashes RED (swapped).
 *   - A stored cube is PINK (highlight) and the final run is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: merging takes the left cube first on ties.
 *   - Online: it can sort a stream it sees one element at a time.
 *   - The occupied levels are exactly the set bits of the element count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The values to display, in display order.
 * @param states Optional index to state overrides for this frame.
 * @returns Bar entities with neutral positions that the layout engine fills in.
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

/**
 * Merge two sorted runs into one sorted run.
 *
 * The left run wins ties so the overall sort stays stable. The number of
 * element comparisons is returned so the caller can report it.
 *
 * @param a The first sorted run.
 * @param b The second sorted run.
 * @returns The merged run and the comparison count.
 */
function mergeRuns(a: number[], b: number[]): { merged: number[]; comparisons: number } {
    const merged: number[] = [];
    let i = 0;
    let j = 0;
    let comparisons = 0;
    while (i < a.length && j < b.length) {
        comparisons += 1;
        const left = a[i] as number;
        const right = b[j] as number;
        if (left <= right) {
            merged.push(left);
            i += 1;
        } else {
            merged.push(right);
            j += 1;
        }
    }
    while (i < a.length) {
        merged.push(a[i] as number);
        i += 1;
    }
    while (j < b.length) {
        merged.push(b[j] as number);
        j += 1;
    }
    return { merged, comparisons };
}

/**
 * The Cubesort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [6, 3, 8, 1, 5, 2, 7, 4];

    const levels: Array<number[] | null> = [];
    let comparisons = 0;
    let merges = 0;
    let step = 0;

    const flatten = (): number[] => {
        const out: number[] = [];
        for (const cube of levels) {
            if (cube) {
                for (const value of cube) {
                    out.push(value);
                }
            }
        }
        return out;
    };

    const occupied = (): number => levels.reduce((total, cube) => total + (cube ? 1 : 0), 0);

    const offsetOfLevel = (target: number): { start: number; length: number } => {
        let offset = 0;
        for (let k = 0; k < target; k += 1) {
            const cube = levels[k];
            offset += cube ? cube.length : 0;
        }
        const cube = levels[target];
        return { start: offset, length: cube ? cube.length : 0 };
    };

    const markRange = (
        states: Map<number, EntityState>,
        start: number,
        end: number,
        state: EntityState,
    ): void => {
        for (let i = start; i < end; i += 1) {
            states.set(i, state);
        }
    };

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Start with no cubes: elements will be inserted one at a time.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, merges, cubes: 0 },
    };
    step += 1;

    for (let e = 0; e < arr.length; e += 1) {
        const value = arr[e] as number;

        const arriving = [...flatten(), value];
        const arrivingStates = new Map<number, EntityState>();
        markRange(arrivingStates, arriving.length - 1, arriving.length, "highlight");
        yield {
            stepNumber: step,
            entities: makeBars(arriving, arrivingStates),
            edges: [],
            description: `Next element ${value} arrives.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, merges, cubes: occupied(), element: e },
        };
        step += 1;

        let carry: number[] = [value];
        let level = 0;
        const base = (): number => flatten().length;

        {
            const display = [...flatten(), ...carry];
            const states = new Map<number, EntityState>();
            markRange(states, base(), display.length, "highlight");
            yield {
                stepNumber: step,
                entities: makeBars(display, states),
                edges: [],
                description: `Carry the size-1 cube [${value}] up from level 0.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, merges, cubes: occupied(), level },
            };
            step += 1;
        }

        while ((levels[level] ?? null) !== null) {
            const cube = levels[level] as number[];
            const range = offsetOfLevel(level);

            {
                const display = [...flatten(), ...carry];
                const states = new Map<number, EntityState>();
                markRange(states, range.start, range.start + range.length, "comparing");
                markRange(states, base(), display.length, "pivot");
                yield {
                    stepNumber: step,
                    entities: makeBars(display, states),
                    edges: [],
                    description: `Level ${level} already holds ${cube.length} element(s): merge the two cubes.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { comparisons, merges, cubes: occupied(), level },
                };
                step += 1;
            }

            const result = mergeRuns(cube, carry);
            carry = result.merged;
            comparisons += result.comparisons;
            merges += 1;
            levels[level] = null;

            {
                const display = [...flatten(), ...carry];
                const states = new Map<number, EntityState>();
                markRange(states, base(), display.length, "swapped");
                yield {
                    stepNumber: step,
                    entities: makeBars(display, states),
                    edges: [],
                    description: `Merged into a sorted cube of ${carry.length} elements.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: { comparisons, merges, cubes: occupied(), level },
                };
                step += 1;
            }

            level += 1;

            {
                const display = [...flatten(), ...carry];
                const states = new Map<number, EntityState>();
                markRange(states, base(), display.length, "highlight");
                yield {
                    stepNumber: step,
                    entities: makeBars(display, states),
                    edges: [],
                    description: `Carry the cube up to level ${level}.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { comparisons, merges, cubes: occupied(), level },
                };
                step += 1;
            }
        }

        levels[level] = carry;

        {
            const range = offsetOfLevel(level);
            const states = new Map<number, EntityState>();
            markRange(states, range.start, range.start + range.length, "highlight");
            yield {
                stepNumber: step,
                entities: makeBars(flatten(), states),
                edges: [],
                description: `Store the cube of ${carry.length} element(s) at level ${level}.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { comparisons, merges, cubes: occupied(), level },
            };
            step += 1;
        }
    }

    const remaining = levels.filter((cube): cube is number[] => cube !== null);
    let result: number[] = [];
    for (let r = 0; r < remaining.length; r += 1) {
        const cube = remaining[r] as number[];
        const merged = mergeRuns(result, cube);
        result = merged.merged;
        comparisons += merged.comparisons;
        merges += 1;
        const rest = remaining.slice(r + 1).flat();
        const states = new Map<number, EntityState>();
        markRange(states, 0, result.length, "sorted");
        yield {
            stepNumber: step,
            entities: makeBars([...result, ...rest], states),
            edges: [],
            description: `Merge the next cube (${cube.length} elements); ${result.length} elements are in one run.`,
            codeLineNumber: 7,
            layout: "array",
            meta: { comparisons, merges, cubes: occupied() },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    markRange(finalStates, 0, result.length, "sorted");
    yield {
        stepNumber: step,
        entities: makeBars(result, finalStates),
        edges: [],
        description: `Done: one sorted cube of ${result.length} elements after ${merges} merges.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { comparisons, merges, cubes: 1, sorted: true },
    };
}

/** The Cubesort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "cubesort",
    name: "Cubesort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [6, 3, 8, 1, 5, 2, 7, 4],
    visualType: "array",
    run,
    pseudocode: [
        "levels ← empty list of sorted cubes",
        "for each element e of the input:",
        "    carry ← [e]; level ← 0",
        "    while levels[level] is occupied:",
        "        carry ← merge(levels[level], carry); levels[level] ← empty",
        "        level ← level + 1",
        "    levels[level] ← carry",
        "merge all remaining cubes into one run",
        "done: the single run is sorted",
    ],
    education: {
        intuition:
            "Cubesort grows a set of sorted cubes whose sizes are powers of two. Each new element starts as a size-1 cube; whenever two cubes of the same size meet they merge into one cube of double the size, just like carrying in binary addition. When every element has been inserted, the remaining cubes are merged into one sorted run.",
        invariants: [
            "Every occupied level k holds a sorted cube of exactly 2^k elements.",
            "The occupied levels are exactly the set bits of the number of elements inserted so far.",
            "The multiset of values across all cubes is exactly the prefix of the input processed so far.",
        ],
        correctness:
            "Induct on the number of inserted elements. Inserting one element and performing binary carries preserves the invariant: each merge combines two sorted cubes of equal size into a sorted cube of double the size, and clearing the lower level keeps the set-bit accounting exact. Merging two sorted runs yields a sorted run, so merging all remaining cubes at the end produces a single sorted run that contains every input element.",
        complexityRationale:
            "An element is carried through at most log2(n) levels, and each merge costs time proportional to the combined size of the two cubes. Charging each element once per level it passes gives O(n log n) total time. The cubes together always hold exactly n elements, so the auxiliary space is O(n).",
        uses: [
            "Online sorting of a stream whose elements arrive one at a time",
            "Teaching how a binary counter organizes merge passes",
            "Maintaining stable sorted runs with bounded work per insertion",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3: Sorting and Searching, Section 5.2.4",
            "Cormen, Leiserson, Rivest and Stein, Introduction to Algorithms, 4th ed., Chapter 2",
        ],
        workedExample:
            "Insert 5, 2, 9, 1. 5: level 0 = [5]. 2: level 0 holds [5], merge to level 1 = [2, 5]. 9: level 0 = [9]. 1: level 0 holds [9], merge to [1, 9]; level 1 holds [2, 5], merge to level 2 = [1, 2, 5, 9]. Only one cube remains, so the run [1, 2, 5, 9] is already sorted.",
    },
};

export default module;
