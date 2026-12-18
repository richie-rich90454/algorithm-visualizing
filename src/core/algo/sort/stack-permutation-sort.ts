/**
 * stack-permutation-sort.ts – Stack Permutation Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This module tests whether a single stack can turn the input into sorted
 * order using only push and pop operations. Values are pushed in input order;
 * whenever the stack top is the next value needed by the sorted output it is
 * popped. If the stack still holds values at the end, the input is not
 * stack sortable. It links sorting to stack-sortable (231-avoiding)
 * permutations and language theory.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bar being pushed is YELLOW (comparing); pops flash RED (swapped).
 *   - The bars between the stack bottom and top are PINK (highlight).
 *   - Values already written to the output are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every input value is pushed exactly once and popped at most once.
 *   - The stack holds a subsequence of the unread input in its original order.
 *   - Popped values form an increasing prefix of the sorted output.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

interface StackEvent {
    kind: "push" | "pop";
    index: number;
    value: number;
    stackDepth: number;
    outLength: number;
    text: string;
}
/** Knuth's stack-sorting test. Works for any multiset, not only permutations. */
export function stackSortTrace(values: number[]): {
    events: StackEvent[];
    sortable: boolean;
    output: number[];
    stack: number[];
} {
    const expected = [...values].sort((a, b) => a - b);
    const stack: number[] = [];
    const output: number[] = [];
    const events: StackEvent[] = [];
    let next = 0;

    values.forEach((value, index) => {
        stack.push(value);
        events.push({
            kind: "push",
            index,
            value,
            stackDepth: stack.length,
            outLength: output.length,
            text: `Push ${value} onto the stack (depth ${stack.length}).`,
        });
        while (stack.length > 0 && stack[stack.length - 1] === expected[next]) {
            const popped = stack.pop() as number;
            output.push(popped);
            next += 1;
            events.push({
                kind: "pop",
                index,
                value: popped,
                stackDepth: stack.length,
                outLength: output.length,
                text: `Pop ${popped}: it is the next value of the sorted output.`,
            });
        }
    });
    const sortable = stack.length === 0;
    return { events, sortable, output, stack };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [3, 1, 2];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const trace = stackSortTrace(arr);
    const n = arr.length;
    let step = 0;
    const emit = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { stackDepth: 0, ...extra },
    });

    yield emit(new Map(), "Elements queued before the stack.", 0);
    if (n === 0) {
        yield emit(new Map(), "Empty array – nothing to sort.", 0, { sortable: true });
        return;
    }
    const onStack: number[] = [];
    let budget = 40;
    for (const event of trace.events) {
        if (budget <= 0) break;
        budget -= 1;
        let poppedSource: number | undefined;
        if (event.kind === "push") {
            onStack.push(event.index);
        } else {
            poppedSource = onStack.pop();
        }
        const states = new Map<number, EntityState>();
        for (const index of onStack) states.set(index, "highlight");
        if (event.kind === "push") states.set(event.index, "comparing");
        else if (poppedSource !== undefined) states.set(poppedSource, "swapped");
        yield emit(states, event.text, event.kind === "push" ? 1 : 2, {
            stackDepth: event.stackDepth,
            output: event.outLength,
        });
    }
    yield emit(
        new Map<number, EntityState>(),
        `Input exhausted: ${trace.stack.length} value(s) still on the stack.`,
        3,
        { stackDepth: trace.stack.length, output: trace.output.length },
    );
    if (trace.sortable) {
        const sorted = [...arr].sort((a, b) => a - b);
        yield emit(
            new Map<number, EntityState>(sorted.map((_, i) => [i, "sorted" as EntityState])),
            `Stack sortable: the stack drained in order, output ${sorted.join(", ")}.`,
            4,
            { sortable: true },
        );
    } else {
        yield emit(
            new Map<number, EntityState>(),
            `Not stack sortable: ${trace.stack.length} value(s) remain blocked on the stack, so no push schedule can produce sorted output.`,
            4,
            { sortable: false },
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "This module asks whether a single stack can reorder the input into sorted output using only push and pop operations. Values are pushed in input order and popped as soon as the top is the next value the sorted output needs. If a smaller value gets buried under a larger one, the stack blocks and the input is not stack sortable.",
        invariants: [
            "Stack contents are always a subsequence of the unread input in original order.",
            "Popped values form an increasing prefix of the sorted output.",
        ],
        correctness:
            "The greedy push-then-pop-while-matching strategy is Knuth's test for stack sortability: a permutation is sortable exactly when it avoids the pattern 231. If the stack empties, the output is the sorted input; if a value remains on the stack, the next needed value is buried under a larger one and no alternative push schedule can free it, since all pushes are forced by the input order.",
        complexityRationale:
            "Each input value is pushed once and popped at most once, so O(n) time and O(n) stack space.",
        uses: [
            "Recognizing stack-sortable permutations",
            "Compiler parsing with stack disciplines",
            "Teaching relationships between data structures and patterns",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 1, Section 2.2.1 (stack permutations)",
            "Bona, Combinatorics of Permutations, chapter on stack-sortable permutations",
        ],
        workedExample:
            "For [3, 1, 2]: push 3, push 1, pop 1, push 2, pop 2, pop 3, output [1, 2, 3]. The pattern [2, 3, 1] blocks 1 behind 3 on the stack and is not stack sortable.",
    },
    id: "stack-permutation-sort",
    name: "Stack Permutation Sort",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: [3, 1, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with input queued before the stack",
        "push the next element onto the stack",
        "pop while the top matches the next needed value",
        "after the input ends, check whether the stack drained completely",
        "done: report whether the stack drained to sorted output",
    ],
};
export default module;
