/**
 * two-stacks-in-series-sortable.ts – Two Stacks in Series Sortable Permutations
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-stack-in-series machine feeds its input into the first stack, moves
 * elements from the first stack to the second, and emits from the second stack
 * to the output. Each structure is last-in-first-out, so the machine is a
 * two-stage automaton rather than a comparison sort. A permutation is sortable
 * when some sequence of pushes, transfers, and pops emits 1, 2, ..., n.
 *
 * The module searches the machine's state graph breadth first, records the
 * first operation sequence that reaches sorted output, and replays it. If the
 * graph is exhausted without a solution it reports that the permutation is not
 * sortable. The search is exact: a state is the pair of stack contents plus the
 * input position, and a visited set prevents repeating states.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · S) where S is the number of reachable machine states
 *   Space: O(S) for the visited set and the search queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the output prefix, then stack 1 bottom to top, stack 2 bottom
 *     to top, then the unread input.
 *   - The top of a stack is YELLOW (comparing).
 *   - The next input value is PINK (highlight).
 *   - A just-emitted value is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The machine is nondeterministic; the search explores every legal choice.
 *   - A pop is forced when the next needed value is on top of stack 2, because
 *     any transfer would bury it under a larger value.
 *   - Not every permutation is sortable, which is the point of the class.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One reachable configuration of the machine. */
interface MachineState {
    /** How many input values have been pushed onto stack 1. */
    i: number;
    /** Stack 1, bottom to top. */
    s1: number[];
    /** Stack 2, bottom to top. */
    s2: number[];
    /** How many values have been emitted. */
    k: number;
}

/** The three operations of the machine. */
type Operation = "push" | "transfer" | "pop";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current display values.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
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

/** A canonical key for a machine state. */
function stateKey(state: MachineState): string {
    return `${state.i}|${state.s1.join(",")}|${state.s2.join(",")}|${state.k}`;
}

/**
 * The Two Stacks in Series generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? [...(input as number[])] : [3, 1, 4, 2];
    const n = source.length;
    const target = [...source].sort((a, b) => a - b);
    const limit = 200000;

    let step = 0;
    let explored = 0;
    let skipped = 0;

    const display = (state: MachineState): number[] => [
        ...target.slice(0, state.k),
        ...state.s1,
        ...state.s2,
        ...source.slice(state.i),
    ];

    const frame = (
        codeLineNumber: number,
        description: string,
        state: MachineState,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display(state), states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            explored,
            skipped,
            emitted: state.k,
            sortable: extra["sortable"] ?? false,
            ...extra,
        },
    });

    const start: MachineState = { i: 0, s1: [], s2: [], k: 0 };
    const startKey = stateKey(start);
    const parent = new Map<string, { from: string; operation: Operation }>();
    const states = new Map<string, MachineState>([[startKey, start]]);
    const queue: MachineState[] = [start];
    parent.set(startKey, { from: "", operation: "push" });

    let goalKey: string | null = null;
    let truncated = false;

    while (queue.length > 0 && goalKey === null) {
        const current = queue.shift() as MachineState;
        explored += 1;
        if (
            current.i === n &&
            current.s1.length === 0 &&
            current.s2.length === 0 &&
            current.k === n
        ) {
            goalKey = stateKey(current);
            break;
        }
        if (states.size > limit) {
            truncated = true;
            break;
        }

        const nextNeeded = target[current.k];
        const top1 = current.s1[current.s1.length - 1];
        const top2 = current.s2[current.s2.length - 1];

        const moves: Operation[] = [];
        if (top2 !== undefined && top2 === nextNeeded) {
            // Forced: any transfer would bury the needed value under a larger one.
            moves.push("pop");
        } else {
            if (current.i < n) moves.push("push");
            if (top1 !== undefined && (top2 === undefined || top1 <= top2)) moves.push("transfer");
        }

        for (const operation of moves) {
            const next: MachineState = {
                i: current.i,
                s1: [...current.s1],
                s2: [...current.s2],
                k: current.k,
            };
            if (operation === "push") {
                next.s1.push(source[next.i] as number);
                next.i += 1;
            } else if (operation === "transfer") {
                next.s2.push(next.s1.pop() as number);
            } else {
                next.s2.pop();
                next.k += 1;
            }
            const key = stateKey(next);
            if (states.has(key)) {
                skipped += 1;
                continue;
            }
            states.set(key, next);
            parent.set(key, { from: stateKey(current), operation });
            queue.push(next);
        }
    }

    // Rebuild the winning path, if any.
    const path: Operation[] = [];
    if (goalKey !== null) {
        let key = goalKey;
        while (parent.get(key)?.from) {
            const entry = parent.get(key) as { from: string; operation: Operation };
            path.push(entry.operation);
            key = entry.from;
        }
        path.reverse();
    }

    // Line 0: the empty machine.
    yield frame(0, "Initial array – both stacks and the output are empty.", start);
    step += 1;

    // Replay the discovered operation sequence.
    const replay: MachineState = { i: 0, s1: [], s2: [], k: 0 };
    for (const operation of path) {
        if (operation === "push") {
            replay.s1.push(source[replay.i] as number);
            replay.i += 1;
        } else if (operation === "transfer") {
            replay.s2.push(replay.s1.pop() as number);
        } else {
            replay.s2.pop();
            replay.k += 1;
        }

        const s1Start = replay.k;
        const s2Start = s1Start + replay.s1.length;
        const statesForFrame = new Map<number, EntityState>();
        if (operation === "push") {
            statesForFrame.set(s1Start + replay.s1.length - 1, "highlight");
        } else if (operation === "transfer") {
            statesForFrame.set(s1Start + replay.s1.length - 1, "comparing");
            statesForFrame.set(s2Start + replay.s2.length - 1, "swapped");
        } else {
            statesForFrame.set(replay.k - 1, "sorted");
        }

        const line = operation === "push" ? 1 : operation === "transfer" ? 2 : 3;
        const description =
            operation === "push"
                ? `Push ${source[replay.i - 1]} onto stack 1.`
                : operation === "transfer"
                  ? `Move ${replay.s2[replay.s2.length - 1]} from stack 1 to stack 2.`
                  : `Pop ${target[replay.k - 1]} to the output.`;
        yield frame(line, description, replay, statesForFrame);
        step += 1;
    }

    // Line 4: the search summary.
    yield frame(
        4,
        `Search visited ${explored} state(s) and skipped ${skipped} repeated one(s).`,
        replay,
        new Map(),
        { goal: goalKey !== null },
    );
    step += 1;

    // Line 5: why the search stopped.
    yield frame(
        5,
        truncated
            ? "Search limit reached before the state graph was exhausted."
            : goalKey !== null
              ? "The output is complete – stop."
              : "No states remain – every choice was tried.",
        replay,
        new Map(),
        { goal: goalKey !== null, truncated },
    );
    step += 1;

    // Line 6: the result.
    const sortable = goalKey !== null;
    const finalStates = new Map<number, EntityState>(
        sortable ? display(replay).map((_, index) => [index, "sorted" as EntityState]) : [],
    );
    yield frame(
        6,
        sortable
            ? `Done: ${target.join(", ")} is reachable with ${path.length} machine operation(s).`
            : "Done: this permutation is not sortable by two stacks in series.",
        replay,
        finalStates,
        { sortable, truncated },
    );
}

/** The Two Stacks in Series module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of two piles of plates in a row. You may add an input plate to the first pile, move the top plate of the first pile to the second, and hand the top plate of the second pile to the output. The question is whether some order of those moves can hand out the values in increasing order.",
        invariants: [
            "The output prefix always equals the smallest emitted values in sorted order.",
            "The union of the output, both stacks, and the unread input is the original multiset.",
            "Stack 2 is decreasing from bottom to top whenever a transfer is allowed.",
        ],
        correctness:
            "A state records everything that can affect the future: the input position, both stack contents, and how many values were emitted. Breadth-first search enumerates every legal operation from every reachable state exactly once. Therefore it finds a path to the goal state (all input consumed, both stacks empty, all values emitted in order) if and only if one exists. Forcing a pop when the needed value is exposed is safe because any transfer would place a larger value above it and block sorted output forever.",
        complexityRationale:
            "There are at most (n+1) input positions and exponentially many stack configurations, so the state graph has S states in the worst case. Each state expands at most three operations, giving O(n · S) time for the path copies and O(S) space for the visited set and queue. For small n the search is tiny; the exponential bound is the reason the machine is studied as a permutation class rather than as a practical sort.",
        uses: [
            "Characterizing two-stack-sortable permutations",
            "Teaching nondeterministic search with a visited set",
            "A concrete bridge between automata and sorting",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 1, Section 2.2.1",
            "Bona, Combinatorics of Permutations, chapter on sortable permutations",
        ],
        workedExample:
            "For [3, 1, 2]: push 3, push 1, transfer 1, pop 1, push 2, transfer 2, pop 2, transfer 3, pop 3. The output is 1, 2, 3, so the permutation is sortable.",
    },
    id: "two-stacks-in-series-sortable",
    name: "Two Stacks in Series Sortable Permutations",
    category: "sorting",
    complexity: { time: "O(n · S)", space: "O(S)" },
    defaultInput: [3, 1, 4, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start: stack 1, stack 2, and output are empty",
        "push the next input value onto stack 1",
        "move the top of stack 1 onto stack 2",
        "if the top of stack 2 is the next needed value: pop it to output",
        "enqueue every legal move; skip states already seen",
        "repeat until the output is complete or no states remain",
        "done: output is sorted, or the permutation is not sortable",
    ],
};

export default module;
