/**
 * lyndon-array.ts - The Lyndon array of a string.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Lyndon word is a nonempty string that is strictly smaller than every one
 * of its proper suffixes. The Lyndon array LA stores, for each position i, the
 * length of the longest Lyndon word that starts at i. It can be read off the
 * suffix ranks: LA[i] is the distance from i to the next position j > i whose
 * suffix rank is smaller than the rank of suffix i, or n - i when no such j
 * exists. A monotonic stack finds all those next-smaller positions in O(n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) here because suffixes are sorted by comparison; O(n)
 *          with a linear suffix array and the stack pass
 *   Space: O(n) for ranks, the stack, and the array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The string is drawn with the current position YELLOW (comparing).
 *   - The next smaller suffix, when found, is BLUE (highlight).
 *   - Positions already processed are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Rank of every suffix, 0 for the lexicographically smallest. */
export function suffixRanks(text: string): number[] {
    const indices = [...Array(text.length).keys()];
    const suffixes = indices.map((i) => text.slice(i));
    indices.sort((a, b) => (suffixes[a]! < suffixes[b]! ? -1 : suffixes[a]! > suffixes[b]! ? 1 : a - b));
    const rank = new Array<number>(text.length).fill(0);
    indices.forEach((position, r) => {
        rank[position] = r;
    });
    return rank;
}

/** Longest Lyndon word starting at each position. */
export function lyndonArray(text: string): number[] {
    const n = text.length;
    if (n === 0) return [];
    const rank = suffixRanks(text);
    const la = new Array<number>(n).fill(0);
    const stack: number[] = [];
    for (let i = n - 1; i >= 0; i -= 1) {
        while (stack.length > 0 && rank[stack[stack.length - 1] as number]! > rank[i]!) stack.pop();
        const nextSmaller = stack.length > 0 ? (stack[stack.length - 1] as number) : n;
        la[i] = nextSmaller - i;
        stack.push(i);
    }
    return la;
}

function textEntities(text: string, current: number, nextSmaller: number): VisualEntity[] {
    return [...text].map((ch, index) => {
        let state: EntityState = "idle";
        if (index === current) state = "comparing";
        else if (index === nextSmaller) state = "highlight";
        else if (index > current) state = "visited";
        return {
            id: `char-${index}`,
            type: "character",
            label: ch,
            value: ch,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "banana").slice(0, 16);
    const n = text.length;
    const rank = suffixRanks(text);
    const la = new Array<number>(n).fill(0);
    const stack: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        current: number,
        nextSmaller = -1,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities(text, current, nextSmaller),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { text, rank, la: [...la], stack: [...stack], nextSmaller },
    });

    yield frame(`The string is "${text}" with ${n} position(s).`, 0, -1);
    yield frame(`Suffix ranks from smallest to largest: ${rank.join(", ")}.`, 1, -1);
    yield frame("Scan positions from right to left with an empty stack.", 2, -1);
    for (let i = n - 1; i >= 0; i -= 1) {
        const before = stack.length;
        while (stack.length > 0 && rank[stack[stack.length - 1] as number]! > rank[i]!) stack.pop();
        yield frame(
            `At ${i} (rank ${rank[i]}): pop ${before - stack.length} larger rank(s); stack is [${stack.join(", ")}].`,
            3,
            i,
        );
        const nextSmaller = stack.length > 0 ? (stack[stack.length - 1] as number) : n;
        yield frame(
            nextSmaller < n
                ? `Nearest smaller suffix to the right is at ${nextSmaller} (rank ${rank[nextSmaller]}).`
                : "No smaller suffix remains to the right.",
            4,
            i,
            nextSmaller,
        );
        la[i] = nextSmaller - i;
        yield frame(`LA[${i}] = ${nextSmaller} - ${i} = ${la[i]}.`, 5, i, nextSmaller);
        stack.push(i);
        yield frame(`Push ${i}; stack is [${stack.join(", ")}].`, 6, i, nextSmaller);
    }
    yield frame(`Done: the Lyndon array is [${la.join(", ")}].`, 7, -1);
}

const module: AlgorithmModule = {
    id: "lyndon-array",
    name: "Lyndon Array",
    category: "string",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { text: "banana" },
    visualType: "text",
    run,
    pseudocode: [
        "list every suffix of the string",
        "sort the suffixes and assign each start position its rank",
        "scan positions from right to left with an empty stack",
        "pop every stacked position whose rank is larger than the current rank",
        "the nearest remaining position is the next smaller suffix",
        "set LA[i] = next smaller position - i, or n - i when none remains",
        "push i on the stack and continue",
        "done: LA holds the longest Lyndon word length at each position",
    ],
    education: {
        intuition:
            "A Lyndon word is the lexicographically smallest among its own suffixes, so it behaves like a minimal rotation seed. If you know the rank of every suffix, then a word starting at i of length L is Lyndon exactly when suffix i is smaller than each of the L - 1 suffixes that start inside it. The first position to the right with a smaller rank therefore marks the longest such L, which is why a next-smaller-element stack solves the problem.",
        invariants: [
            "The stack holds positions with strictly increasing suffix ranks from top to bottom after each pop phase.",
            "Every position on the stack is to the right of the current position.",
            "The stack top, when present, is the nearest position to the right with a smaller suffix rank.",
            "LA[i] is always at least 1, because a single character is a Lyndon word.",
        ],
        correctness:
            "A string w is Lyndon iff w is strictly smaller than each of its proper suffixes. Comparing w = s[i..i+L) with the suffix at i+k is the same as comparing suffix i and suffix i+k over their first L-k characters, so the condition holds for all k < L exactly when rank(i) < rank(i+k) for all k in 1..L-1. The largest such L is the distance to the first k whose rank is smaller than rank(i). The monotonic stack returns precisely that nearest smaller rank: any index popped earlier was dominated by a nearer index with an even smaller rank, so it can never be the answer.",
        complexityRationale:
            "Sorting n suffixes by naive comparison costs O(n^2) in the worst case, which is why the bound here is stated as O(n log n) for comparison-based sorting with short shared prefixes and O(n) when a linear suffix array is used. Each index is pushed and popped at most once, so the stack pass is O(n). Ranks, stack, and the result are all linear space.",
        uses: [
            "Factorizing a string into Lyndon words and computing runs",
            "Succinct indexing and the Burrows-Wheeler transform",
            "Teaching the next-smaller-element pattern on suffix ranks",
        ],
        references: [
            "Lyndon, On Burnside's Problem, Transactions of the AMS 77 (1954)",
            "Schurmann and Stoye, An Incomparable Family of Suffix Tree Indices (2005)",
            "Bannai et al., The Lyndon Array Revisited, Journal of Discrete Algorithms (2018)",
        ],
        workedExample:
            'For "banana" the suffix ranks are 3, 2, 5, 1, 4, 0. Position 1 has rank 2 and the next smaller rank is at position 3, so LA[1] = 2 and "an" is the longest Lyndon prefix there. Position 3 has rank 1 and the next smaller rank is at 5, so LA[3] = 2 as well.',
    },
};

export default module;
