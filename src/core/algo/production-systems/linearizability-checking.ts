/**
 * linearizability-checking.ts - Checking a Register History for Linearizability
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A concurrent history lists operations with the real time they were invoked
 * and the time they responded. The history is linearizable if the operations
 * can be put in a total order that respects real time (if i finished before j
 * started, i comes first) and that a sequential register could have produced,
 * where a read must return the most recent write. The checker searches the
 * possible orders, trying a pending operation only when no other pending
 * operation must precede it, and backtracks when a choice dead-ends.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) in the worst case for n operations, far less with pruning
 *   Space: O(n) for the recursion and the chosen order
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per operation, labeled with its kind, value, and interval.
 *   - Linearized operations are green, the current candidate is yellow,
 *     and a dead-end operation is red.
 *   - A register cell shows the value a sequential execution would hold.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HistoryOp {
    op: "write" | "read";
    value: number;
    start: number;
    end: number;
}

function makeEntities(
    ops: HistoryOp[],
    linearized: number[],
    candidate: number,
    failed: Set<number>,
    register: number,
): VisualEntity[] {
    const done = new Set(linearized);
    const entities: VisualEntity[] = ops.map((op, index) => ({
        id: `op-${index}`,
        type: "cell" as const,
        label: `${op.op === "write" ? "W" : "R"}${index}(${op.value})[${op.start},${op.end}]`,
        value: op.value,
        state: (index === candidate
            ? "comparing"
            : done.has(index)
              ? "sorted"
              : failed.has(index)
                ? "error"
                : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, start: op.start, end: op.end, kind: op.op },
    }));
    entities.push({
        id: "register",
        type: "cell",
        label: `register = ${register}`,
        value: register,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0 },
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { history?: HistoryOp[] } | null) ?? {};
    const ops: HistoryOp[] =
        Array.isArray(task.history) && task.history.length > 0
            ? task.history.slice(0, 8).map((op) => ({
                  op: op.op === "write" ? "write" : "read",
                  value: Math.floor(Number(op.value ?? 0)),
                  start: Math.floor(Number(op.start ?? 0)),
                  end: Math.floor(Number(op.end ?? 0)),
              }))
            : [
                  { op: "write", value: 1, start: 0, end: 5 },
                  { op: "read", value: 0, start: 1, end: 2 },
                  { op: "read", value: 1, start: 3, end: 4 },
                  { op: "write", value: 2, start: 6, end: 8 },
                  { op: "read", value: 2, start: 9, end: 10 },
              ];

    let step = 0;
    let attempts = 0;
    const maxAttempts = 80;
    let order: number[] | null = null;
    const failed = new Set<number>();

    const frame = (
        line: number,
        description: string,
        linearized: number[],
        candidate: number,
        register: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(ops, linearized, candidate, failed, register),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            ...meta,
            register,
            order: linearized.map((i) => (ops[i]!.op === "write" ? `W${i}` : `R${i}`)).join(" "),
        },
    });

    yield frame(
        0,
        `Checking a history of ${ops.length} register operations for linearizability.`,
        [],
        -1,
        0,
        {
            phase: "init",
            operations: ops.length,
        },
    );

    yield frame(
        1,
        "Real-time order: an operation must precede any operation that started after it ended.",
        [],
        -1,
        0,
        {
            phase: "constraints",
            operations: ops.length,
        },
    );

    const precedes = (i: number, j: number): boolean => ops[i]!.end < ops[j]!.start;

    function* search(
        remaining: number[],
        register: number,
        linearized: number[],
    ): Generator<VisualFrame, number[] | null, unknown> {
        if (remaining.length === 0) return linearized;
        if (attempts >= maxAttempts) return null;

        for (const index of remaining) {
            // A candidate must have no other pending operation that must precede it.
            if (remaining.some((other) => other !== index && precedes(other, index))) continue;
            attempts += 1;
            const op = ops[index]!;
            const rest = remaining.filter((other) => other !== index);

            yield frame(
                2,
                `Consider ${op.op === "write" ? "W" : "R"}${index} as the next operation at depth ${linearized.length}; nothing pending must precede it.`,
                linearized,
                index,
                register,
                {
                    phase: "consider",
                    candidate: index,
                    depth: linearized.length,
                    attempts,
                },
            );

            if (op.op === "write") {
                yield frame(
                    3,
                    `Try W${index}(${op.value}) next; a write is always legal and sets the register to ${op.value}.`,
                    linearized,
                    index,
                    register,
                    {
                        phase: "try-write",
                        candidate: index,
                        depth: linearized.length,
                        attempts,
                    },
                );
                const result = yield* search(rest, op.value, [...linearized, index]);
                if (result) {
                    yield frame(
                        5,
                        `The suffix after W${index} succeeded, so keep it in the linearization.`,
                        result,
                        -1,
                        op.value,
                        {
                            phase: "commit",
                            candidate: index,
                            depth: result.length,
                            attempts,
                        },
                    );
                    return result;
                }
            } else if (op.value === register) {
                yield frame(
                    4,
                    `Try R${index} next; it returned ${op.value} and the register holds ${register}, so it is legal.`,
                    linearized,
                    index,
                    register,
                    {
                        phase: "try-read",
                        candidate: index,
                        depth: linearized.length,
                        attempts,
                    },
                );
                const result = yield* search(rest, register, [...linearized, index]);
                if (result) {
                    yield frame(
                        5,
                        `The suffix after R${index} succeeded, so keep it in the linearization.`,
                        result,
                        -1,
                        register,
                        {
                            phase: "commit",
                            candidate: index,
                            depth: result.length,
                            attempts,
                        },
                    );
                    return result;
                }
            } else {
                failed.add(index);
                yield frame(
                    4,
                    `Reject R${index}: it returned ${op.value} but the register holds ${register}.`,
                    linearized,
                    index,
                    register,
                    {
                        phase: "illegal-read",
                        candidate: index,
                        depth: linearized.length,
                        attempts,
                    },
                );
                continue;
            }

            failed.add(index);
            yield frame(
                6,
                `Backtrack: the prefix ending with ${index} cannot be completed, so undo it.`,
                linearized,
                index,
                register,
                {
                    phase: "backtrack",
                    candidate: index,
                    depth: linearized.length,
                    attempts,
                },
            );
        }

        yield frame(
            6,
            `No pending operation can extend the prefix of length ${linearized.length}.`,
            linearized,
            -1,
            register,
            {
                phase: "dead-end",
                depth: linearized.length,
                attempts,
            },
        );
        return null;
    }

    order = yield* search(
        ops.map((_, index) => index),
        0,
        [],
    );

    if (order) {
        let register = 0;
        const replay: number[] = [];
        for (const index of order) {
            const op = ops[index]!;
            register = op.op === "write" ? op.value : register;
            replay.push(index);
        }
        yield frame(
            7,
            `Linearizable: ${order.map((i) => (ops[i]!.op === "write" ? `W${i}` : `R${i}`)).join(" -> ")} is a valid order.`,
            replay,
            -1,
            register,
            {
                phase: "done",
                linearizable: true,
                attempts,
            },
        );
    } else {
        yield frame(
            7,
            `Not linearizable: no total order respects real time and the register semantics (after ${attempts} attempts).`,
            [],
            -1,
            0,
            {
                phase: "done",
                linearizable: false,
                attempts,
            },
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A history says what operations happened and when, but not in which order they took effect. If two operations overlap in time, either could have gone first. Linearizability asks whether some order, consistent with the real-time constraints, makes a simple sequential register explain every returned value. The checker tries orders one operation at a time and abandons an order as soon as a read disagrees with the register.",
        invariants: [
            "The chosen order always respects real time: a completed operation precedes any operation that starts later.",
            "The register value after a prefix is exactly the result of applying that prefix sequentially.",
            "A read is only accepted when its returned value equals the current register.",
            "Backtracking removes exactly the last chosen operation and restores the earlier register value.",
        ],
        correctness:
            "The search explores every total order that is a linear extension of the real-time partial order, because at each level it tries every pending operation that no other pending operation must precede. By induction on the depth, the register argument equals the sequential result of the chosen prefix. A read is accepted only if it matches that register, so every complete order the search returns is a valid linearization. If the search exhausts all branches it has visited every linear extension, so none exists and the history is not linearizable.",
        complexityRationale:
            "In the worst case the real-time order leaves all pairs unordered and the search tries every permutation, which is n factorial. In practice the register check prunes most branches early, and the attempt cap bounds the work for the visualization. The recursion holds at most n frames and the chosen order at most n entries.",
        uses: [
            "Validating concurrent data structures and databases",
            "Jepsen-style testing of distributed stores",
            "Teaching the difference between linearizability and sequential consistency",
        ],
        references: [
            "Herlihy and Wing, Linearizability: A Correctness Condition for Concurrent Objects, 1990",
            "Wing and Gong, Testing and Verifying Concurrent Objects, 1993",
            "Kingsbury and others, Elle: Inferring Isolation Anomalies from Experimental Observations, 2020",
        ],
        workedExample:
            "Take W1 during [0,5], R0 during [1,2], and R1 during [3,4]. Trying W1 first sets the register to 1, so R0 returning 0 is rejected and that branch dead-ends. Trying R0 first returns 0 legally, then W1 sets 1, then R1 returns 1, so the order R0, W1, R1 is a linearization.",
    },
    id: "linearizability-checking",
    name: "Linearizability Checking (Wing-Gong Search)",
    category: "production-systems",
    complexity: { time: "O(n!) worst case", space: "O(n)" },
    defaultInput: {
        history: [
            { op: "write", value: 1, start: 0, end: 5 },
            { op: "read", value: 0, start: 1, end: 2 },
            { op: "read", value: 1, start: 3, end: 4 },
            { op: "write", value: 2, start: 6, end: 8 },
            { op: "read", value: 2, start: 9, end: 10 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the history of operations with start and end times",
        "operation i must precede j when i ends before j starts",
        "choose a pending operation that no other pending operation must precede",
        "a write is legal and replaces the register value",
        "a read is legal only when the register holds the value it returned",
        "linearize the operation, recurse, and undo if the branch fails",
        "if no branch succeeds this prefix cannot be extended",
        "done: report a linearization or that the history is not linearizable",
    ],
};

export default module;
