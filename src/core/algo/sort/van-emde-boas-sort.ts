/**
 * van-emde-boas-sort.ts – Van Emde Boas Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Values are first mapped to ranks, so the sort only has to order integers in
 * [0, u). A van Emde Boas (vEB) tree stores that universe as a bit hierarchy:
 * each tree has a minimum, a maximum, a summary tree over its clusters, and one
 * recursive cluster per high-order part of a key. Insert, delete, and
 * find-minimum all run in O(log log u) time. Sorting is then n inserts
 * followed by repeated extract-minimum, with a multiplicity counter so
 * duplicate values are emitted the right number of times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log log n) – n vEB operations over a universe of size O(n)
 *   Space: O(n) for the vEB hierarchy and the rank table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - During insertion the original array is drawn, with the current value
 *     YELLOW (comparing).
 *   - During extraction the sorted prefix is GREEN (sorted) and the remaining
 *     values keep their order.
 *   - The value just extracted is GOLD (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Not comparison based: it uses the integer structure of the ranks.
 *   - The universe is rounded up to a power of two.
 *   - Duplicates are handled with a count per rank.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * A recursive van Emde Boas set over [0, u).
 *
 * The sentinel -1 means "empty" for both `min` and `max`.
 */
class VanEmdeBoas {
    readonly u: number;
    min = -1;
    max = -1;
    private readonly summary: VanEmdeBoas | null;
    private readonly clusters: VanEmdeBoas[];

    constructor(u: number) {
        this.u = u;
        if (u <= 2) {
            this.summary = null;
            this.clusters = [];
        } else {
            const lowerBits = Math.ceil(Math.log2(u) / 2);
            const lower = 2 ** lowerBits;
            const upper = u / lower;
            this.summary = new VanEmdeBoas(upper);
            this.clusters = Array.from({ length: upper }, () => new VanEmdeBoas(lower));
        }
    }

    private get lowerBits(): number {
        return Math.ceil(Math.log2(this.u) / 2);
    }

    private high(x: number): number {
        return x >> this.lowerBits;
    }

    private low(x: number): number {
        return x & ((1 << this.lowerBits) - 1);
    }

    private index(high: number, low: number): number {
        return (high << this.lowerBits) | low;
    }

    isEmpty(): boolean {
        return this.min === -1;
    }

    contains(x: number): boolean {
        if (this.min === -1) {
            return false;
        }
        if (x === this.min || x === this.max) {
            return true;
        }
        if (this.u === 2) {
            return false;
        }
        return (this.clusters[this.high(x)] as VanEmdeBoas).contains(this.low(x));
    }

    insert(x: number): void {
        if (this.min === -1) {
            this.min = x;
            this.max = x;
            return;
        }
        if (x < this.min) {
            const previousMin = this.min;
            this.min = x;
            x = previousMin;
        }
        if (this.u > 2) {
            const high = this.high(x);
            const cluster = this.clusters[high] as VanEmdeBoas;
            if (cluster.isEmpty()) {
                (this.summary as VanEmdeBoas).insert(high);
            }
            cluster.insert(this.low(x));
        }
        if (x > this.max) {
            this.max = x;
        }
    }

    delete(x: number): void {
        if (this.min === this.max) {
            this.min = -1;
            this.max = -1;
            return;
        }
        if (this.u === 2) {
            // Exactly one element remains.
            this.min = x === 0 ? 1 : 0;
            this.max = this.min;
            return;
        }
        if (x === this.min) {
            const firstCluster = (this.summary as VanEmdeBoas).min;
            x = this.index(firstCluster, (this.clusters[firstCluster] as VanEmdeBoas).min);
            this.min = x;
        }
        const high = this.high(x);
        (this.clusters[high] as VanEmdeBoas).delete(this.low(x));
        if ((this.clusters[high] as VanEmdeBoas).isEmpty()) {
            (this.summary as VanEmdeBoas).delete(high);
        }
        if (x === this.max) {
            if ((this.summary as VanEmdeBoas).isEmpty()) {
                this.max = this.min;
            } else {
                const lastCluster = (this.summary as VanEmdeBoas).max;
                this.max = this.index(lastCluster, (this.clusters[lastCluster] as VanEmdeBoas).max);
            }
        }
    }
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with initial positions.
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
 * The Van Emde Boas Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const source = Array.isArray(input) ? [...(input as number[])] : [8, 3, 12, 1, 7, 3, 10, 5];

    let step = 0;
    let operations = 0;

    const sortedUnique = [...new Set(source)].sort((a, b) => a - b);
    const rank = new Map<number, number>();
    sortedUnique.forEach((value, index) => rank.set(value, index));

    const counts = new Array<number>(sortedUnique.length).fill(0);
    let universe = 2;
    while (universe < sortedUnique.length) {
        universe *= 2;
    }
    const vanEmdeBoas = new VanEmdeBoas(universe);

    // Frame 0: the untouched input.
    yield {
        stepNumber: step,
        entities: makeBars(source),
        edges: [],
        description: `Initial array – values mapped to ranks 0..${Math.max(0, sortedUnique.length - 1)} in a universe of ${universe}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { operations, universe },
    };
    step += 1;

    // Phase 1: insert every rank, keeping a multiplicity per rank.
    for (let i = 0; i < source.length; i += 1) {
        const value = source[i] as number;
        const valueRank = rank.get(value) as number;
        if (counts[valueRank] === 0) {
            vanEmdeBoas.insert(valueRank);
        }
        counts[valueRank] += 1;
        operations += 1;

        const states = new Map<number, EntityState>([[i, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeBars(source, states),
            edges: [],
            description: `Inserted rank ${valueRank} for ${value} (multiplicity ${counts[valueRank]}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { operations, universe },
        };
        step += 1;
    }

    // Phase 2: repeatedly extract the minimum rank.
    const output: number[] = [];
    const remaining = [...source];
    while (!vanEmdeBoas.isEmpty()) {
        const valueRank = vanEmdeBoas.min;
        const value = sortedUnique[valueRank] as number;
        const readStates = new Map<number, EntityState>();
        output.forEach((_, index) => readStates.set(index, "sorted"));
        yield {
            stepNumber: step,
            entities: makeBars([...output, ...remaining], readStates),
            edges: [],
            description: `Extract-min: the vEB minimum rank is ${valueRank} (${value}).`,
            codeLineNumber: 2,
            layout: "array",
            meta: { operations, universe },
        };
        step += 1;
        counts[valueRank] -= 1;
        if (counts[valueRank] === 0) {
            vanEmdeBoas.delete(valueRank);
            const deletedStates = new Map<number, EntityState>();
            output.forEach((_, index) => deletedStates.set(index, "sorted"));
            yield {
                stepNumber: step,
                entities: makeBars([...output, ...remaining], deletedStates),
                edges: [],
                description: `Multiplicity of rank ${valueRank} hit zero – deleted it from the vEB.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { operations, universe },
            };
            step += 1;
        }
        operations += 1;

        const position = remaining.indexOf(value);
        if (position >= 0) {
            remaining.splice(position, 1);
        }
        output.push(value);

        const states = new Map<number, EntityState>();
        output.forEach((_, index) => states.set(index, "sorted"));
        states.set(output.length - 1, "pivot");

        yield {
            stepNumber: step,
            entities: makeBars([...output, ...remaining], states),
            edges: [],
            description: `Extract-min rank ${valueRank} → ${value}; ${remaining.length} values remain.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { operations, universe },
        };
        step += 1;
    }

    // Final frame: every value emitted.
    const sortedStates = new Map<number, EntityState>();
    output.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(output, sortedStates),
        edges: [],
        description: `Array sorted with ${operations} van Emde Boas operations over universe ${universe}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { operations, universe, values: [...output] },
    };
}

/** The Van Emde Boas Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "van-emde-boas-sort",
    name: "Van Emde Boas Sort",
    category: "sorting",
    complexity: { time: "O(n log log n)", space: "O(n)" },
    defaultInput: [8, 3, 12, 1, 7, 3, 10, 5],
    visualType: "array",
    run,
    pseudocode: [
        "start: map values to ranks, build an empty vEB over [0, 2^k)",
        "for each value: insert its rank (with multiplicity); update min/max, split x into high and low, insert high into the summary when its cluster was empty",
        "extract-min: read the vEB minimum rank",
        "emit that value once and decrement its multiplicity",
        "if the multiplicity hits zero, delete the rank from the vEB",
        "done: emitted values are in sorted order",
    ],
    education: {
        intuition:
            "If keys are small integers, you can trade comparisons for address arithmetic. A vEB tree stores a universe of size u as a summary of u^0.5 clusters, each of size u^0.5, recursively. Finding the minimum is then a constant-time field read, and inserting or deleting touches only one path of clusters, of length log log u.",
        invariants: [
            "Every nonempty vEB tree has its true minimum in `min` and maximum in `max`.",
            "A cluster is nonempty exactly when its bit appears in the summary.",
            "After k extractions, the output prefix is the k smallest input values.",
        ],
        correctness:
            "Insert keeps the minimum in the root field and pushes the old minimum down recursively, so no cluster ever stores a key smaller than its own minimum invariant allows. Delete promotes the next minimum from the first nonempty cluster. Reading `min` therefore always returns the global smallest stored rank; repeating it emits all values in order.",
        complexityRationale:
            "Each operation recurses into one cluster plus one summary operation of half the universe's bits, giving T(u) = T(u^0.5) + O(1) = O(log log u). With the universe rounded to O(n), n operations cost O(n log log n). The recursion stores O(u) total nodes, which is O(n) after rank compression.",
        uses: [
            "Predecessor and successor queries on integer keys",
            "Priority queues with small universes",
            "Teaching how word-RAM tricks beat comparison lower bounds",
        ],
        references: [
            "van Emde Boas, Preserving Order in a Forest in Less Than Logarithmic Time (1975)",
            "CLRS, Introduction to Algorithms, Chapter 20",
        ],
        workedExample:
            "Input [4, 2, 7, 2] ranks the values as 0→2, 1→4, 2→7. Insert 2, 4, 7, 2: the vEB holds {2, 4, 7} with multiplicity 2 at rank 0. Extract-min returns 2 twice, then 4, then 7 → [2, 2, 4, 7].",
    },
};

export default module;
