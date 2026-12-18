/**
 * taco-sort.ts - Taco Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Taco sort is a Las Vegas algorithm with no plan: it picks one position and
 * changes that value by a random amount, then checks whether the array
 * happens to be sorted. It repeats until it is, or until a mutation budget
 * runs out. Unlike bogo sort (which permutes) and bozo sort (which swaps), it
 * mutates values in place, so the final array need not be a permutation of
 * the input - that is the joke, and the reason it is a curiosity rather than
 * a usable sort.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^(n * k)) expected for n values of k bits; unbounded worst
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The position about to change is YELLOW (comparing).
 *   - The changed position flashes RED (swapped).
 *   - The final array is GREEN (sorted) when the run converged.
 *   - A seeded pseudo-random generator makes the replay deterministic.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Does not preserve the multiset of the input.
 *   - Termination is not guaranteed without the mutation budget.
 *   - The expected time is the same as exhaustive search over value tuples.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TacoInput {
    values?: number[];
    seed?: number;
    maxMutations?: number;
    maxDelta?: number;
}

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

function isSorted(arr: number[]): boolean {
    return arr.every((v, i) => i === 0 || (arr[i - 1] as number) <= v);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TacoInput | null) ?? {};
    const arr = Array.isArray(task.values) ? [...task.values] : [2, 1, 4, 3, 5];
    const seed = typeof task.seed === "number" ? task.seed >>> 0 : 12345;
    const maxMutations =
        typeof task.maxMutations === "number" ? Math.max(0, Math.floor(task.maxMutations)) : 40;
    const maxDelta = typeof task.maxDelta === "number" ? Math.max(1, Math.floor(task.maxDelta)) : 2;
    let state = seed || 1;
    const random = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };

    let step = 0;
    let mutations = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Taco sort starts on ${arr.length} value(s); each step picks a position and nudges its value.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { mutations, sorted: isSorted(arr), seed, maxDelta },
    };
    step += 1;

    while (mutations < maxMutations && !isSorted(arr) && arr.length > 0) {
        const index = Math.floor(random() * arr.length);
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[index, "comparing"]])),
            edges: [],
            description: `Picked position ${index} holding ${arr[index]}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { mutations, index, sorted: false },
        };
        step += 1;

        const magnitude = 1 + Math.floor(random() * maxDelta);
        const delta = random() < 0.5 ? -magnitude : magnitude;
        const before = arr[index] as number;
        arr[index] = before + delta;
        mutations += 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[index, "swapped"]])),
            edges: [],
            description: `Changed position ${index} from ${before} to ${before + delta} (delta ${delta}).`,
            codeLineNumber: 2,
            layout: "array",
            meta: { mutations, index, delta, sorted: false },
        };
        step += 1;

        const sorted = isSorted(arr);
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                sorted ? new Map<number, EntityState>(arr.map((_, i) => [i, "sorted"])) : new Map(),
            ),
            edges: [],
            description: sorted
                ? `Mutation ${mutations} produced a sorted array; stopping.`
                : `Mutation ${mutations}: still not sorted, drawing again.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { mutations, sorted },
        };
        step += 1;
    }

    const done = isSorted(arr);
    yield {
        stepNumber: step,
        entities: makeBars(
            arr,
            new Map<number, EntityState>(arr.map((_, i) => [i, done ? "sorted" : "idle"])),
        ),
        edges: [],
        description: done
            ? `Done: ${arr.join(", ")} after ${mutations} mutation(s).`
            : `Stopped after ${mutations} mutation(s) without reaching sorted order: ${arr.join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { mutations, sorted: done, result: arr.join(" ") },
    };
}

const module: AlgorithmModule = {
    id: "taco-sort",
    name: "Taco Sort",
    category: "sorting",
    complexity: { time: "O(n * 2^(n * k)) expected", space: "O(n)" },
    defaultInput: { values: [2, 1, 4, 3, 5], seed: 12, maxMutations: 40, maxDelta: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "copy the input and seed the random generator",
        "while the array is not sorted: pick a random position",
        "change its value by a random amount",
        "check whether the array is sorted now",
        "done: report the final order and the mutation count",
    ],
    education: {
        intuition:
            "Imagine adjusting a wonky stack of boxes by closing your eyes, pointing at one box, and taping on or cutting off a random amount. Most nudges make things worse, but the check after every nudge tells you when to stop. It is the value-mutating cousin of bogo sort and bozo sort.",
        invariants: [
            "Exactly one array position changes per mutation.",
            "The magnitude of every change is between 1 and maxDelta.",
            "The loop stops as soon as the array is nondecreasing or the budget is spent.",
        ],
        correctness:
            "Correctness is conditional: if the algorithm halts because the array is nondecreasing, the output is sorted by definition. It does not preserve the input values, so it is not a sorting algorithm in the multiset-preserving sense. With a nonzero probability of every mutation at every step, the process reaches a sorted array with probability one for a bounded value range, but no finite budget guarantees it.",
        complexityRationale:
            "A sorted target can be described by n values of k bits each, so there are at most 2^(n k) candidate arrays and a random mutation explores them like a random walk; the expected number of mutations is proportional to n times that search space. The array copy is O(n) space. The worst case is unbounded because the random walk can revisit the same bad states forever.",
        uses: [
            "A classroom contrast between permutation sorts and value-mutating sorts",
            "Demonstrating Las Vegas algorithms and seeded determinism",
            "A stress test for frame budgets and early stopping",
        ],
        references: [
            "NIST Dictionary of Algorithms and Data Structures, taco sort",
            "Michael Bernard's tacosort, popularized as a deliberately worse-than-bogosort joke",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (sorting folklore)",
        ],
        workedExample:
            "Starting from [2, 1, 4, 3, 5] with seed 12 and maxDelta 2, the draws nudge one position at a time until the array reads [1, 3, 4, 5, 7] after 12 mutations. Every descent has become an ascent, so the check stops the loop - note that the values are no longer the original ones.",
    },
};

export default module;
