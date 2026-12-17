/**
 * two-stacks-in-parallel-sortable.ts - Two Stacks in Parallel Sortable Permutations
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-stacks-in-parallel machine has one input stream and two stacks that
 * both receive input and both feed the output. On every move it may push the
 * next input value onto either stack, or pop the top of either stack to the
 * output. A permutation is sortable when some sequence of those moves emits
 * 1, 2, ..., n.
 *
 * The module searches the machine's state graph breadth first, keeps the parent
 * operation of every discovered state, and replays the first sorted path it
 * finds. If the graph is exhausted without reaching sorted output, it reports
 * that the permutation is not sortable. Unlike the series machine, both stacks
 * can serve the output directly, so the reachable-state set and the sortable
 * permutations differ.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^n) worst case over reachable states
 *   Space: O(n * 2^n) for the visited set and parent links
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the output prefix, then stack 1 bottom to top, stack 2 bottom
 *     to top, then the unread input.
 *   - The value just pushed is YELLOW (active).
 *   - The value just emitted is GREEN (sorted).
 *   - The next input value is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The machine is nondeterministic; the search explores every legal move.
 *   - Not every permutation is sortable, so the exhausted-search branch is a
 *     real outcome rather than an error.
 *   - A state is the input position, both stack contents, and the output count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One reachable configuration of the parallel-stack machine. */
interface MachineState {
    /** How many input values have been read. */
    i: number;
    /** Stack 1, bottom to top. */
    s1: number[];
    /** Stack 2, bottom to top. */
    s2: number[];
    /** How many values have been emitted. */
    k: number;
}

/** The four operations of the machine. */
type Operation = "push1" | "push2" | "pop1" | "pop2";

/** A search node with a parent link so a solution path can be replayed. */
interface PathNode {
    state: MachineState;
    prev: PathNode | null;
    op: { type: Operation; value: number } | null;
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

function stateKey(state: MachineState): string {
    return `${state.i}|${state.s1.join(",")}|${state.s2.join(",")}|${state.k}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? [...(input as number[])] : [3, 1, 4, 2];
    const n = source.length;
    const target = [...source].sort((a, b) => a - b);
    const limit = 200000;

    let step = 0;
    let pushes = 0;
    let pops = 0;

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
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display(state), states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { pushes, pops, ...extra },
    });

    const start: MachineState = { i: 0, s1: [], s2: [], k: 0 };
    yield frame(0, "Start with empty stacks and no values emitted.", start);
    step += 1;

    const root: PathNode = { state: start, prev: null, op: null };
    const queue: PathNode[] = [root];
    const seen = new Set<string>([stateKey(start)]);
    yield frame(1, "Queue the start state and mark it visited.", start, new Map());
    step += 1;

    let goal: PathNode | null = null;
    let explored = 0;
    let head = 0;

    while (head < queue.length && explored < limit) {
        const node = queue[head] as PathNode;
        head += 1;
        explored += 1;
        const state = node.state;

        if (state.k === n) {
            goal = node;
            break;
        }

        const next: Array<{ state: MachineState; op: Operation; value: number }> = [];
        if (state.i < n) {
            const value = source[state.i] as number;
            next.push({
                state: { ...state, i: state.i + 1, s1: [...state.s1, value] },
                op: "push1",
                value,
            });
            next.push({
                state: { ...state, i: state.i + 1, s2: [...state.s2, value] },
                op: "push2",
                value,
            });
        }
        const need = target[state.k];
        if (state.s1.length > 0 && state.s1[state.s1.length - 1] === need) {
            next.push({
                state: { ...state, s1: state.s1.slice(0, -1), k: state.k + 1 },
                op: "pop1",
                value: need as number,
            });
        }
        if (state.s2.length > 0 && state.s2[state.s2.length - 1] === need) {
            next.push({
                state: { ...state, s2: state.s2.slice(0, -1), k: state.k + 1 },
                op: "pop2",
                value: need as number,
            });
        }

        for (const move of next) {
            const key = stateKey(move.state);
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            queue.push({ state: move.state, prev: node, op: { type: move.op, value: move.value } });
        }
    }

    yield frame(
        2,
        `Breadth-first search expanded ${explored} state(s) and recorded ${seen.size} reachable state(s).`,
        start,
        new Map(),
        { explored, solved: goal !== null },
    );
    step += 1;

    if (goal === null) {
        yield frame(
            6,
            "The queue emptied without a sorted path: this permutation is not sortable.",
            start,
            new Map(),
            {
                explored,
                solved: false,
                ops: "",
            },
        );
        step += 1;
        yield frame(
            8,
            "Done: no sequence of stack operations produces 1, 2, ..., n.",
            start,
            new Map(),
            {
                explored,
                solved: false,
                ops: "",
            },
        );
        return;
    }

    const path: Array<{ type: Operation; value: number }> = [];
    for (let node: PathNode | null = goal; node && node.op; node = node.prev) {
        path.push(node.op);
    }
    path.reverse();

    yield frame(
        5,
        "A goal state was reached: all values have been emitted in order.",
        goal.state,
        new Map(),
        {
            explored,
            solved: true,
        },
    );
    step += 1;
    yield frame(
        6,
        "The search stopped before the queue emptied, so a sorted path exists.",
        goal.state,
        new Map(),
        {
            explored,
            solved: true,
        },
    );
    step += 1;
    yield frame(7, "Replay the recorded operations from the start state.", start, new Map(), {
        explored,
        solved: true,
    });
    step += 1;

    let state = start;
    for (const op of path) {
        if (op.type === "push1") {
            state = { ...state, i: state.i + 1, s1: [...state.s1, op.value] };
            pushes += 1;
            const top = state.k + state.s1.length - 1;
            yield frame(3, `Push ${op.value} onto stack 1.`, state, new Map([[top, "active"]]), {
                explored,
            });
        } else if (op.type === "push2") {
            state = { ...state, i: state.i + 1, s2: [...state.s2, op.value] };
            pushes += 1;
            const top = state.k + state.s1.length + state.s2.length - 1;
            yield frame(3, `Push ${op.value} onto stack 2.`, state, new Map([[top, "active"]]), {
                explored,
            });
        } else if (op.type === "pop1") {
            state = { ...state, s1: state.s1.slice(0, -1), k: state.k + 1 };
            pops += 1;
            yield frame(
                4,
                `Pop ${op.value} from stack 1 to the output.`,
                state,
                new Map([[state.k - 1, "sorted"]]),
                {
                    explored,
                },
            );
        } else {
            state = { ...state, s2: state.s2.slice(0, -1), k: state.k + 1 };
            pops += 1;
            yield frame(
                4,
                `Pop ${op.value} from stack 2 to the output.`,
                state,
                new Map([[state.k - 1, "sorted"]]),
                {
                    explored,
                },
            );
        }
        step += 1;
    }

    const solvedStates = new Map<number, EntityState>(target.map((_, index) => [index, "sorted"]));
    yield frame(
        8,
        `Done: emitted ${n} value(s) using ${pushes} push(es) and ${pops} pop(s).`,
        state,
        solvedStates,
        { explored, solved: true, ops: path.map((op) => op.type).join(" ") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two stacks in parallel give the machine two places to park input and two places to read output. Because either stack can pop directly, a value does not have to travel through a second stack before it leaves, which changes exactly which permutations can be sorted. Searching the state graph answers the question exactly for small inputs: each state records what has been read, what sits in each stack, and what has been emitted.",
        invariants: [
            "The output prefix is always the smallest values in increasing order.",
            "The concatenation of the output prefix, both stacks, and the unread input is a permutation of the original values.",
            "A value can leave the machine only from the top of one of the two stacks.",
        ],
        correctness:
            "Breadth-first search visits every reachable machine state once. A state is a goal exactly when all n values have been emitted, and because emission only accepts the next needed value, a goal state has output 1, 2, ..., n. The parent links store one legal operation per transition, so replaying them from the start reproduces the goal. If the search exhausts the queue, no legal operation sequence reaches the goal, so the permutation is not sortable.",
        complexityRationale:
            "After i values are read and k are emitted, the i - k values still in the machine are split between two stacks, giving at most 2^(i-k) configurations for each (i, k). Summing over k and i bounds the states by O(2^n). Each state does constant work apart from building its string key, which costs O(n), so the total is O(n * 2^n) time and space.",
        uses: [
            "Teaching nondeterministic stack automata and permutation classes",
            "Comparing machine models in formal language theory",
            "Modeling two-buffer scheduling where either buffer can serve output",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.2.1",
            "Pratt, Testing whether a permutation is sortable by a stack, 1973 (stack automata background)",
        ],
        workedExample:
            "For [3, 1, 4, 2], push 3 on stack 1 and 1 on stack 2, then pop 1. Push 4 on stack 2 and 2 on stack 1, pop 2 from stack 1, then 3 from stack 1, and finally 4 from stack 2. The output is 1, 2, 3, 4.",
    },
    id: "two-stacks-in-parallel-sortable",
    name: "Two Stacks in Parallel Sortable Permutations",
    category: "sorting",
    complexity: { time: "O(n · 2^n)", space: "O(n · 2^n)" },
    defaultInput: [3, 1, 4, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with empty stacks S1 and S2 and output count k ← 0",
        "enqueue the start state and mark it visited",
        "dequeue a state and expand its legal operations",
        "push the next input value onto S1 or S2",
        "pop the needed value from S1 or S2 to the output",
        "if k = n, a sorted path has been found",
        "if the queue empties first, the permutation is not sortable",
        "replay the recorded operations from the start state",
        "done: the output is 1, 2, ..., n",
    ],
};

export default module;
