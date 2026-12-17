/**
 * heap-permutation.ts – Heap's Permutation Generation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Heap's algorithm lists all n! permutations of n distinct items by swapping a
 * single pair at each step. For k items it recursively generates the first
 * k-1 items k-1 times, swapping one element with the last position between
 * calls: A[i] with A[k-1] when k is even, A[0] with A[k-1] when k is odd. The
 * final recursive call after the loop finishes the block. Every permutation
 * appears exactly once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) – one swap per generated permutation apart from recursion
 *   Space: O(n) for the working array and the recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current permutation is drawn as bars.
 *   - The two swapped positions flash RED (swapped).
 *   - An emitted permutation turns GREEN (sorted) for one frame.
 *   - The subproblem size k is reported in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Generates each of the n! permutations exactly once.
 *   - Uses only swaps, so it is easy to implement with an array.
 *   - The recursion depth is n.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_N = 4;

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
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.floor(task.n) : DEFAULT_N;
    const n = requested >= 1 && requested <= 7 ? requested : DEFAULT_N;

    const a: number[] = Array.from({ length: n }, (_, index) => index + 1);
    let step = 0;
    let permutations = 0;
    let swaps = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(a, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { n, permutations, swaps, ...extra },
    });

    yield frame(new Map(), `Start with A = [${a.join(", ")}] and k = ${n}.`, 0);
    step += 1;

    function* generate(k: number): Generator<VisualFrame, void, unknown> {
        if (k === 1) {
            permutations += 1;
            const states = new Map<number, EntityState>();
            for (let i = 0; i < a.length; i += 1) {
                states.set(i, "sorted");
            }
            yield frame(states, `Permutation ${permutations}: [${a.join(", ")}].`, 1);
            step += 1;
            return;
        }

        for (let i = 0; i < k - 1; i += 1) {
            yield frame(new Map(), `k = ${k}, i = ${i}: loop over the first ${k - 1} items.`, 2, {
                k,
                i,
            });
            step += 1;

            yield frame(new Map(), `Recurse to generate permutations of size ${k - 1}.`, 3, {
                k,
                i,
            });
            step += 1;
            yield* generate(k - 1);

            const partner = k % 2 === 0 ? i : 0;
            const last = k - 1;
            const left = a[partner] as number;
            const right = a[last] as number;
            a[partner] = right;
            a[last] = left;
            swaps += 1;
            const states = new Map<number, EntityState>([
                [partner, "swapped"],
                [last, "swapped"],
            ]);
            yield frame(
                states,
                k % 2 === 0
                    ? `k = ${k} is even: swap A[${partner}] and A[${last}] (${left} ↔ ${right}).`
                    : `k = ${k} is odd: swap A[0] and A[${last}] (${left} ↔ ${right}).`,
                4,
                { k, i },
            );
            step += 1;
        }

        yield frame(new Map(), `Final recursion for k = ${k} after the loop.`, 3, { k });
        step += 1;
        yield* generate(k - 1);
    }

    yield* generate(n);

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < a.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(finalStates, `Done: ${permutations} permutations emitted with ${swaps} swaps.`, 5, {
        permutationCount: permutations,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Heap's algorithm builds permutations of k items from permutations of the first k-1 items. After each recursive block it swaps one element into the last position, choosing the partner based on whether k is even or odd. That single rule guarantees the next block is a fresh set of permutations, so no permutation repeats.",
        invariants: [
            "The array always holds a permutation of the original n items.",
            "Before each recursive call the first k-1 items are in a state not yet emitted for that block.",
            "After the loop and the final call, every permutation of the first k items has been emitted exactly once.",
        ],
        correctness:
            "Induct on k. For k = 1 the only permutation is emitted. For k > 1, the loop runs k-1 recursive blocks, each emitting all (k-1)! permutations of the first k-1 positions with the last position fixed. The swap then changes which element sits last, and the even/odd partner rule cycles through all k choices of last element. The final recursive call covers the last choice, giving k · (k-1)! = k! distinct permutations.",
        complexityRationale:
            "There are n! emitted permutations and each swap advances to the next one, so the total work is O(n!). The working array has n entries and the recursion goes n levels deep, so space is O(n) plus the emitted frames.",
        uses: [
            "Enumerating permutations for brute-force search",
            "Generating test cases for permutation-based algorithms",
            "Teaching recursion and in-place generation",
        ],
        references: [
            "Heap, Permutations by Interchanges, Computer Journal, 1963",
            "Knuth, The Art of Computer Programming, Vol. 4A, Section 7.2.1.2",
            "Sedgewick, Permutation Generation Methods, ACM Computing Surveys, 1977",
        ],
        workedExample:
            "For n = 3 the emissions are 123, 213, 312, 132, 231, 321. Each step swaps exactly one pair: 123 → 213 swaps positions 0 and 1 (k = 3 is odd, so A[0] with A[2] after the first recursion), and the pattern continues until all six appear.",
    },
    id: "heap-permutation",
    name: "Heap's Permutation",
    category: "math",
    complexity: { time: "O(n!)", space: "O(n)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "array",
    run,
    pseudocode: [
        "start with A = [1..n] and k ← n",
        "if k = 1: emit the current permutation",
        "for i ← 0 to k-2:",
        "recurse with k-1 (and once more after the loop)",
        "swap A[i] and A[k-1] when k is even, else A[0] and A[k-1]",
        "done: all n! permutations emitted",
    ],
};

export default module;
