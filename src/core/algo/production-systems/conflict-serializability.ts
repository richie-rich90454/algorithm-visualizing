/**
 * conflict-serializability.ts - Conflict Serializability by Precedence Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A database schedule interleaves the reads and writes of several transactions.
 * It is conflict serializable when it produces the same result as some serial
 * order of the same transactions. The classical test builds a precedence graph:
 * for every pair of operations on the same item, if at least one is a write and
 * they belong to different transactions, the earlier transaction must come
 * first. The schedule is serializable exactly when this graph has no cycle, and
 * a topological order then gives an equivalent serial schedule.
 *
 * This demo uses a deterministic in-memory schedule and an explicit matrix view
 * of the graph. It does not model recoverability, cascading aborts, or conflict
 * equivalence for operations other than reads and writes on named items.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^2 + n^2) for m operations and n transactions
 *   Space: O(m + n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero lists the operations in schedule order as transaction, kind,
 *     and item.
 *   - Rows one and below are the precedence matrix: a filled cell marks an
 *     edge from the row transaction to the column transaction.
 *   - The pair under test is yellow and a newly added edge is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Operation {
    txn: number;
    op: "r" | "w";
    item: string;
}

interface SerialInput {
    schedule?: Operation[];
}

function makeCells(
    schedule: Operation[],
    matrix: boolean[][],
    pair: [number, number],
    activeEdge: [number, number],
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const n = matrix.length;
    schedule.forEach((operation, index) => {
        const state: EntityState = index === pair[0] || index === pair[1] ? "comparing" : "idle";
        entities.push({
            id: `cell-op-${index}`,
            type: "cell",
            label: `T${operation.txn}${operation.op}${operation.item}`,
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, txn: operation.txn, kind: operation.op },
        });
    });
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const hasEdge = matrix[i]?.[j] === true;
            const state: EntityState =
                i === activeEdge[0] && j === activeEdge[1]
                    ? "sorted"
                    : hasEdge
                      ? "visited"
                      : "idle";
            entities.push({
                id: `cell-m-${i}-${j}`,
                type: "cell",
                label: hasEdge ? "1" : ".",
                value: hasEdge ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1 + i, col: j, from: i, to: j, edge: hasEdge ? 1 : 0 },
            });
        }
    }
    return entities;
}

/** The conflict serializability generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SerialInput | null) ?? {};
    const raw =
        Array.isArray(task.schedule) && task.schedule.length > 0
            ? task.schedule
            : [
                  { txn: 1, op: "r" as const, item: "A" },
                  { txn: 2, op: "r" as const, item: "B" },
                  { txn: 1, op: "w" as const, item: "A" },
                  { txn: 2, op: "w" as const, item: "B" },
                  { txn: 3, op: "r" as const, item: "A" },
                  { txn: 3, op: "w" as const, item: "B" },
              ];
    const schedule: Operation[] = raw.slice(0, 20).map((operation) => ({
        txn: Math.floor(Number(operation?.txn ?? 0)),
        op: operation?.op === "w" ? "w" : "r",
        item: String(operation?.item ?? "A").slice(0, 4),
    }));
    const txnIds = [...new Set(schedule.map((operation) => operation.txn))];
    const indexOf = new Map(txnIds.map((txn, index) => [txn, index]));
    const n = txnIds.length;
    const matrix: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    const edges: Array<[number, number]> = [];
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        pair: [number, number] = [-1, -1],
        activeEdge: [number, number] = [-1, -1],
    ) => ({
        stepNumber: step++,
        entities: makeCells(schedule, matrix, pair, activeEdge),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: {
            rows: 1 + n,
            cols: Math.max(schedule.length, n, 1),
            transactions: [...txnIds],
            edges: edges.map((edge) => [...edge]),
            order: [] as number[],
            serializable: false,
            cycle: false,
            pair: [...pair],
        },
    });

    yield emit(`Read a schedule of ${schedule.length} operation(s) over ${n} transaction(s).`, 0);

    for (let i = 0; i < schedule.length; i += 1) {
        for (let j = i + 1; j < schedule.length; j += 1) {
            const first = schedule[i]!;
            const second = schedule[j]!;
            if (first.item !== second.item) continue;
            yield emit(`Operations ${i} and ${j} both touch item ${first.item}.`, 1, [i, j]);
            if (first.txn === second.txn || (first.op === "r" && second.op === "r")) {
                continue;
            }
            yield emit(
                `${first.op}${first.item} by T${first.txn} conflicts with ${second.op}${second.item} by T${second.txn}.`,
                2,
                [i, j],
            );
            const from = indexOf.get(first.txn) ?? 0;
            const to = indexOf.get(second.txn) ?? 0;
            if (matrix[from]?.[to]) {
                yield emit(
                    `Edge T${first.txn} to T${second.txn} is already present.`,
                    4,
                    [i, j],
                    [from, to],
                );
            } else {
                matrix[from]![to] = true;
                edges.push([first.txn, second.txn]);
                yield emit(`Add edge T${first.txn} to T${second.txn}.`, 3, [i, j], [from, to]);
            }
        }
    }

    const indegree = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if (matrix[i]?.[j]) indegree[j] = (indegree[j] ?? 0) + 1;
        }
    }
    const available: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if ((indegree[i] ?? 0) === 0) available.push(i);
    }
    available.sort((a, b) => a - b);
    const order: number[] = [];
    while (available.length > 0) {
        const next = available.shift() as number;
        order.push(next);
        for (let j = 0; j < n; j += 1) {
            if (!matrix[next]?.[j]) continue;
            indegree[j] = (indegree[j] ?? 0) - 1;
            if (indegree[j] === 0) {
                available.push(j);
                available.sort((a, b) => a - b);
            }
        }
        yield emit(
            `Topological sort removes T${txnIds[next]}; order is [${order.map((index) => txnIds[index]).join(", ")}].`,
            5,
            [-1, -1],
            [next, -1],
        );
    }

    const cycle = order.length !== n;
    yield emit(
        cycle
            ? "Some transactions still have incoming edges, so the graph contains a cycle."
            : "Every transaction was removed, so the precedence graph is acyclic.",
        6,
    );
    if (!cycle) {
        yield emit(
            `Equivalent serial order: [${order.map((index) => txnIds[index]).join(", ")}].`,
            7,
        );
    }

    const finalFrame = emit(
        cycle
            ? `Not conflict serializable: the cycle forbids any equivalent serial order.`
            : `Conflict serializable with serial order [${order.map((index) => txnIds[index]).join(", ")}].`,
        8,
    );
    finalFrame.meta.serializable = !cycle;
    finalFrame.meta.cycle = cycle;
    finalFrame.meta.order = order.map((index) => txnIds[index] ?? 0);
    yield finalFrame;
}

/** The conflict serializability module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two operations conflict when they touch the same item and at least one of them writes, because their order can change the outcome. Draw an arrow from the transaction that runs first to the transaction that runs second for every conflict. If the arrows can be arranged in a line with no loop, that line is a serial schedule with the same behavior. A loop means each transaction is waiting on the next, so no serial order can match.",
        invariants: [
            "An edge is added only for two operations on the same item from different transactions where at least one is a write.",
            "Every edge points from the earlier operation to the later one in the schedule.",
            "A topological order respects every edge, so it is a candidate equivalent serial schedule.",
        ],
        correctness:
            "Two schedules are conflict equivalent when every pair of conflicting operations appears in the same order in both. In a serial schedule all operations of one transaction precede all operations of the next, so the order is fixed by the transaction order. The precedence graph records exactly the orders forced by conflicts, so a topological order exists if and only if some serial order respects all of them. A cycle means the forced orders contradict each other, so no serial order is equivalent. This is the standard theorem behind the precedence-graph test.",
        complexityRationale:
            "Comparing every pair of operations costs O(m^2), and building and topologically sorting the n by n matrix costs O(n^2). The schedule and matrix need O(m + n^2) space.",
        uses: [
            "Verifying database schedules in concurrency-control courses and tools",
            "Reasoning about isolation levels and anomalies such as write skew",
            "A baseline against which lock-based and optimistic protocols are compared",
        ],
        references: [
            "Bernstein, Hadzilacos, and Goodman, Concurrency Control and Recovery in Database Systems, 1987",
            "Silberschatz, Korth, and Sudarshan, Database System Concepts, serializability chapter",
            "Papadimitriou, The Theory of Database Concurrency Control, 1986",
        ],
        workedExample:
            "Consider T1 reading A, T2 reading B, T1 writing A, T2 writing B, T3 reading A, and T3 writing B. The pairs on A give T1 to T3, and the pairs on B give T2 to T3, while T2 to T3 is discovered twice. The graph has no cycle, so the schedule is serializable with order T1, T2, T3. Swapping T1's write before T3's read but T3's write before T1's read would create a two-cycle instead.",
    },
    id: "conflict-serializability",
    name: "Conflict Serializability",
    category: "production-systems",
    complexity: { time: "O(m^2 + n^2)", space: "O(m + n^2)" },
    defaultInput: {
        schedule: [
            { txn: 1, op: "r", item: "A" },
            { txn: 2, op: "r", item: "B" },
            { txn: 1, op: "w", item: "A" },
            { txn: 2, op: "w", item: "B" },
            { txn: 3, op: "r", item: "A" },
            { txn: 3, op: "w", item: "B" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the interleaved schedule of reads and writes",
        "for each pair of operations on the same item, in schedule order",
        "when at least one is a write and the transactions differ, they conflict",
        "add an edge from the earlier transaction to the later one",
        "ignore an edge that is already present",
        "topologically sort the precedence graph",
        "if a cycle remains the schedule is not serializable",
        "otherwise the topological order is an equivalent serial schedule",
        "done: report the graph and the verdict",
    ],
};

export default module;
