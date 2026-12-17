/**
 * output-restricted-deque-sort.ts - Output-Restricted Deque Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An output-restricted deque accepts new values at either end but releases
 * them from one end only (the front). The module searches the machine's state
 * graph breadth first for a sequence of moves that emits the input values in
 * increasing order, records the parent operation of each discovered state, and
 * replays the first sorted path it finds.
 *
 * The two input ends let the machine park large values at the back while small
 * values are pushed in front, so it sorts more permutations than a plain queue
 * while still releasing output in a single stream.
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
 *   - Bars show the emitted prefix, then the deque front to back, then the
 *     unread input.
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
 *   - A state is the input position, the deque contents, and the output count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One reachable configuration of the output-restricted deque machine. */
interface MachineState {
    /** How many input values have been read. */
    i: number;
    /** Deque contents, front to back. */
    d: number[];
    /** How many values have been emitted. */
    k: number;
}

/** The three operations of the machine. */
type Operation = "pushFront" | "pushBack" | "popFront";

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
    return `${state.i}|${state.d.join(",")}|${state.k}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input)
        ? (input as unknown[]).filter(
              (v): v is number => typeof v === "number" && Number.isFinite(v),
          )
        : [2, 1, 3];
    const n = source.length;
    const target = [...source].sort((a, b) => a - b);
    const limit = 200000;

    let step = 0;
    let pushes = 0;
    let pops = 0;

    const display = (state: MachineState): number[] => [
        ...target.slice(0, state.k),
        ...state.d,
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

    const start: MachineState = { i: 0, d: [], k: 0 };
    yield frame(
        0,
        "Start with an empty deque: input may enter at either end, output leaves the front.",
        start,
    );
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
                state: { ...state, i: state.i + 1, d: [value, ...state.d] },
                op: "pushFront",
                value,
            });
            next.push({
                state: { ...state, i: state.i + 1, d: [...state.d, value] },
                op: "pushBack",
                value,
            });
        }
        const need = target[state.k];
        if (state.d.length > 0 && state.d[0] === need) {
            next.push({
                state: { ...state, d: state.d.slice(1), k: state.k + 1 },
                op: "popFront",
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
            "Done: no sequence of deque operations produces 1, 2, ..., n.",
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
        if (op.type === "pushFront") {
            state = { ...state, i: state.i + 1, d: [op.value, ...state.d] };
            pushes += 1;
            yield frame(
                3,
                `Push ${op.value} at the front of the deque.`,
                state,
                new Map([[state.k, "active"]]),
                {
                    explored,
                },
            );
        } else if (op.type === "pushBack") {
            state = { ...state, i: state.i + 1, d: [...state.d, op.value] };
            pushes += 1;
            const back = state.k + state.d.length - 1;
            yield frame(
                3,
                `Push ${op.value} at the back of the deque.`,
                state,
                new Map([[back, "active"]]),
                {
                    explored,
                },
            );
        } else {
            state = { ...state, d: state.d.slice(1), k: state.k + 1 };
            pops += 1;
            yield frame(
                4,
                `Pop ${op.value} from the front to the output.`,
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
            "An output-restricted deque is a line where new values may join at either end but only the front may leave. Pushing a large value to the back parks it, while a small value can be pushed to the front and released immediately. Searching the state graph answers exactly which permutations this discipline can sort and reconstructs one legal sequence of moves.",
        invariants: [
            "The output prefix is always the smallest values in increasing order.",
            "The concatenation of the output prefix, the deque, and the unread input is a permutation of the original values.",
            "A value can leave only from the front of the deque.",
        ],
        correctness:
            "Breadth-first search visits every reachable machine state once. A state is a goal exactly when all n values have been emitted, and emission only accepts the next needed value, so a goal state has output 1, 2, ..., n. Parent links store one legal operation per transition, so replaying them from the start reproduces the goal. If the search exhausts the frontier, no legal operation sequence reaches the goal, so the permutation is not sortable.",
        complexityRationale:
            "After i values are read and k are emitted, the i - k values still in the machine sit in one deque whose order can vary, giving a coarse O(2^n) bound on states. Each state does constant work apart from building its string key, which costs O(n), so the total is O(n * 2^n) time and space.",
        uses: [
            "Teaching output-restricted deque automata",
            "Contrasting one-way output with two-way input",
            "Modeling an inbox that accepts at both ends but serves one stream",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.2.1 (deques)",
            "Bona, Combinatorics of Permutations, chapter on sortable permutations",
        ],
        workedExample:
            "For [2, 1, 3], push 2 at the back, push 1 at the front, pop 1, pop 2, push 3 at the back, and pop 3. The output is 1, 2, 3. If the input were restricted to the back as well, 1 could never pass 2 on the way in, so the two restrictions are not equivalent.",
    },
    id: "output-restricted-deque-sort",
    name: "Output-Restricted Deque Sort",
    category: "sorting",
    complexity: { time: "O(n · 2^n)", space: "O(n · 2^n)" },
    defaultInput: [2, 1, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: empty deque D and output count k ← 0",
        "enqueue the start state and mark it visited",
        "dequeue a state and expand its legal moves",
        "push the next input value at the front or the back of D",
        "pop the front of D when it is the next needed value",
        "if k = n, a sorted path has been found",
        "the search is settled: report whether a sorted path exists",
        "replay the recorded operations from the start state",
        "done: the output is 1, 2, ..., n",
    ],
};

export default module;
