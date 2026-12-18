/**
 * two-queue-sort.ts - Two Queues in Parallel Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-queues-in-parallel machine has one input stream and two FIFO queues
 * that both receive input and both feed the output. On every move it may
 * enqueue the next input value on either queue, or dequeue the front of either
 * queue to the output. A permutation is sortable when some sequence of those
 * moves emits 1, 2, ..., n.
 *
 * The module searches the machine's state graph breadth first, keeps the parent
 * operation of every discovered state, and replays the first sorted path it
 * finds. If the graph is exhausted without reaching sorted output, it reports
 * that the permutation is not sortable.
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
 *   - Bars show the output prefix, then queue 1 front to back, then queue 2
 *     front to back, then the unread input.
 *   - The value just enqueued is YELLOW (active).
 *   - The value just emitted is GREEN (sorted).
 *   - The next input value is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Both queues are FIFO, so values leave each queue in arrival order.
 *   - A permutation is sortable exactly when it can be split into two
 *     increasing subsequences, which by Dilworth's theorem means its longest
 *     decreasing subsequence has length at most two.
 *   - The machine is nondeterministic; the search explores every legal move.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One reachable configuration of the two-queue machine. */
interface MachineState {
    /** How many input values have been read. */
    i: number;
    /** Queue 1, front to back. */
    q1: number[];
    /** Queue 2, front to back. */
    q2: number[];
    /** How many values have been emitted. */
    k: number;
}

/** The four operations of the machine. */
type Operation = "enqueue1" | "enqueue2" | "dequeue1" | "dequeue2";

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
    return `${state.i}|${state.q1.join(",")}|${state.q2.join(",")}|${state.k}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input)
        ? (input as unknown[]).filter(
              (v): v is number => typeof v === "number" && Number.isFinite(v),
          )
        : [3, 1, 4, 2];
    const n = source.length;
    const target = [...source].sort((a, b) => a - b);
    const limit = 200000;

    let step = 0;
    let pushes = 0;
    let pops = 0;

    const display = (state: MachineState): number[] => [
        ...target.slice(0, state.k),
        ...state.q1,
        ...state.q2,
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

    const start: MachineState = { i: 0, q1: [], q2: [], k: 0 };
    yield frame(0, "Start with two empty queues and no values emitted.", start);
    step += 1;

    const root: PathNode = { state: start, prev: null, op: null };
    const queue: PathNode[] = [root];
    const seen = new Set<string>([stateKey(start)]);
    yield frame(1, "Queue the start state and mark it visited.", start);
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
                state: { ...state, i: state.i + 1, q1: [...state.q1, value] },
                op: "enqueue1",
                value,
            });
            next.push({
                state: { ...state, i: state.i + 1, q2: [...state.q2, value] },
                op: "enqueue2",
                value,
            });
        }
        const need = target[state.k];
        if (state.q1.length > 0 && state.q1[0] === need) {
            next.push({
                state: { ...state, q1: state.q1.slice(1), k: state.k + 1 },
                op: "dequeue1",
                value: need as number,
            });
        }
        if (state.q2.length > 0 && state.q2[0] === need) {
            next.push({
                state: { ...state, q2: state.q2.slice(1), k: state.k + 1 },
                op: "dequeue2",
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

    if (goal !== null) {
        yield frame(
            5,
            "A goal state was reached: every value has been emitted in order.",
            goal.state,
            new Map(),
            {
                explored,
                solved: true,
            },
        );
        step += 1;
    }

    yield frame(
        6,
        goal === null
            ? "The frontier emptied without a sorted path: this permutation is not sortable."
            : "The search settled before the frontier emptied, so a sorted path exists.",
        goal?.state ?? start,
        new Map(),
        { explored, solved: goal !== null, ops: goal === null ? "" : "pending" },
    );
    step += 1;

    if (goal === null) {
        yield frame(
            8,
            "Done: no sequence of queue operations produces 1, 2, ..., n.",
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

    yield frame(7, "Replay the recorded operations from the start state.", start, new Map(), {
        explored,
        solved: true,
    });
    step += 1;

    let state = start;
    for (const op of path) {
        if (op.type === "enqueue1") {
            state = { ...state, i: state.i + 1, q1: [...state.q1, op.value] };
            pushes += 1;
            const back = state.k + state.q1.length - 1;
            yield frame(
                3,
                `Enqueue ${op.value} at the back of queue 1.`,
                state,
                new Map([[back, "active"]]),
                {
                    explored,
                },
            );
        } else if (op.type === "enqueue2") {
            state = { ...state, i: state.i + 1, q2: [...state.q2, op.value] };
            pushes += 1;
            const back = state.k + state.q1.length + state.q2.length - 1;
            yield frame(
                3,
                `Enqueue ${op.value} at the back of queue 2.`,
                state,
                new Map([[back, "active"]]),
                {
                    explored,
                },
            );
        } else if (op.type === "dequeue1") {
            state = { ...state, q1: state.q1.slice(1), k: state.k + 1 };
            pops += 1;
            yield frame(
                4,
                `Dequeue ${op.value} from queue 1 to the output.`,
                state,
                new Map([[state.k - 1, "sorted"]]),
                {
                    explored,
                },
            );
        } else {
            state = { ...state, q2: state.q2.slice(1), k: state.k + 1 };
            pops += 1;
            yield frame(
                4,
                `Dequeue ${op.value} from queue 2 to the output.`,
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
        `Done: emitted ${n} value(s) using ${pushes} enqueue(s) and ${pops} dequeue(s).`,
        state,
        solvedStates,
        { explored, solved: true, ops: path.map((op) => op.type).join(" ") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two queues in parallel give the machine two FIFO buffers that can both receive input and both feed output. Because a queue releases values in arrival order, the input must split into two increasing subsequences: one per queue. Searching the state graph answers the question exactly for small inputs and reconstructs a legal sequence of enqueues and dequeues.",
        invariants: [
            "The output prefix is always the smallest values in increasing order.",
            "The concatenation of the output prefix, both queues, and the unread input is a permutation of the original values.",
            "Within each queue, values leave in the order they arrived.",
        ],
        correctness:
            "Breadth-first search visits every reachable machine state once. A state is a goal exactly when all n values have been emitted, and emission only accepts the next needed value, so a goal state has output 1, 2, ..., n. Parent links store one legal operation per transition, so replaying them from the start reproduces the goal. If the search exhausts the frontier, no legal operation sequence reaches the goal, so the permutation is not sortable.",
        complexityRationale:
            "After i values are read and k are emitted, the i - k values still in the machine are split between two queues, giving at most 2^(i-k) configurations for each (i, k). Summing over k and i bounds the states by O(2^n). Each state does constant work apart from building its string key, which costs O(n), so the total is O(n * 2^n) time and space.",
        uses: [
            "Teaching FIFO automata and permutation classes",
            "Comparing queue-based and stack-based sorting machines",
            "Modeling two-lane buffering where either lane can serve output",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.2.1 (queues)",
            "Bona, Combinatorics of Permutations, chapter on sortable permutations",
        ],
        workedExample:
            "For [3, 1, 4, 2], enqueue 3 on queue 1 and 1 on queue 2, then dequeue 1. Enqueue 4 on queue 1 and 2 on queue 2, dequeue 2, dequeue 3, and finally dequeue 4. The output is 1, 2, 3, 4. The permutation [3, 2, 1] is not sortable because it needs three increasing subsequences.",
    },
    id: "two-queue-sort",
    name: "Two Queues in Parallel Sort",
    category: "sorting",
    complexity: { time: "O(n · 2^n)", space: "O(n · 2^n)" },
    defaultInput: [3, 1, 4, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start: two empty queues Q1 and Q2, output count k ← 0",
        "enqueue the start state and mark it visited",
        "dequeue a state and expand its legal moves",
        "enqueue the next input value at the back of Q1 or Q2",
        "dequeue the front of Q1 or Q2 when it is the next needed value",
        "if k = n, a sorted path has been found",
        "the search is settled: report whether a sorted path exists",
        "replay the recorded operations from the start state",
        "done: the output is 1, 2, ..., n",
    ],
};

export default module;
