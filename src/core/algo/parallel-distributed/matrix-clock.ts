/**
 * matrix-clock.ts - Matrix Logical Clocks
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A vector clock records how many events of every process one process knows.
 * A matrix clock records that same vector for every process, so each entry
 * M[p][q] answers "how many events of q does p know about, as far as I know".
 * On a local event or a send a process increments its own diagonal entry. On a
 * receive it takes the entrywise maximum with the sender's matrix, learning
 * everything the sender knew about everyone, and then increments its own
 * diagonal. The diagonal is the ordinary logical clock, while the off-diagonal
 * rows carry second-hand knowledge that lets a process detect when a message
 * it has not seen yet must already be known elsewhere.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) per receive for an n-process system
 *   Space: O(n^2) per process
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the n by n matrix of the process involved in the event.
 *   - Entries changed by the event are CYAN; the diagonal is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One clock event: a local step, a send, or a receive. */
export interface ClockEvent {
    kind: "local" | "send" | "receive";
    process: string;
    from?: string;
}

const DEFAULT_EVENTS: ClockEvent[] = [
    { kind: "local", process: "A" },
    { kind: "send", process: "A" },
    { kind: "receive", process: "B", from: "A" },
    { kind: "local", process: "B" },
    { kind: "send", process: "B" },
    { kind: "receive", process: "C", from: "B" },
    { kind: "send", process: "C" },
    { kind: "receive", process: "A", from: "C" },
];

/** A process name to a square matrix. */
export type Matrices = Record<string, number[][]>;

/** Apply one event to the matrices and return the cells that changed. */
export function applyEvent(
    matrices: Matrices,
    order: string[],
    event: ClockEvent,
): Array<{ process: string; row: number; col: number; value: number }> {
    const index = order.indexOf(event.process);
    const own = matrices[event.process];
    if (!own || index < 0) return [];
    const changed: Array<{ process: string; row: number; col: number; value: number }> = [];
    if (event.kind === "receive") {
        const sender = event.from ? matrices[event.from] : undefined;
        if (sender) {
            for (let row = 0; row < order.length; row += 1) {
                for (let col = 0; col < order.length; col += 1) {
                    const value = Math.max(own[row]?.[col] ?? 0, sender[row]?.[col] ?? 0);
                    if (value !== (own[row]?.[col] ?? 0)) {
                        own[row]![col] = value;
                        changed.push({ process: event.process, row, col, value });
                    }
                }
            }
        }
    }
    own[index]![index] = (own[index]?.[index] ?? 0) + 1;
    changed.push({ process: event.process, row: index, col: index, value: own[index]![index]! });
    return changed;
}

/** Fresh matrices, one per process. */
export function blankMatrices(order: string[]): Matrices {
    const matrices: Matrices = {};
    for (const process of order) {
        matrices[process] = Array.from({ length: order.length }, () => new Array<number>(order.length).fill(0));
    }
    return matrices;
}

/** Build the n by n cells of one process's matrix. */
function makeCells(
    matrix: number[][],
    changed: Set<string>,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix.length; col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            const state: EntityState = done
                ? "sorted"
                : changed.has(`${row}-${col}`)
                  ? "comparing"
                  : row === col
                    ? "sorted"
                    : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, diagonal: row === col },
            });
        }
    }
    return entities;
}

/** The matrix clock generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { processes?: string[]; events?: ClockEvent[] } | null) ?? {};
    const order = Array.isArray(task.processes) && task.processes.length > 0 ? task.processes : ["A", "B", "C"];
    const events = Array.isArray(task.events) && task.events.length > 0 ? task.events : DEFAULT_EVENTS;
    const matrices = blankMatrices(order);
    let step = 0;

    const snapshot = () => order.map((process) => matrices[process]?.map((row) => [...row]) ?? []);
    const meta = (event: ClockEvent | null, changedCount: number, done: boolean) => ({
        processes: order.length,
        events: events.length,
        kind: event?.kind ?? "init",
        process: event?.process ?? "",
        from: event?.from ?? "",
        changed: changedCount,
        clocks: order.map((process) => `${process}=${matrices[process]?.[order.indexOf(process)]?.[order.indexOf(process)] ?? 0}`),
        matrices: snapshot(),
        done,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(blankMatrices(order)[order[0] ?? "A"] ?? [], new Set(), false),
        edges: [],
        description: `${order.length} processes each start with a zero ${order.length} by ${order.length} matrix.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(null, 0, false),
    };

    for (const event of events) {
        const changed = applyEvent(matrices, order, event);
        const changeSet = new Set(changed.map((entry) => `${entry.row}-${entry.col}`));
        const actionLine = event.kind === "local" ? 1 : event.kind === "send" ? 2 : 3;
        yield {
            stepNumber: step++,
            entities: makeCells(matrices[event.process] ?? [], changeSet, false),
            edges: [],
            description: event.kind === "receive"
                ? `${event.process} receives from ${event.from} and merges every entry by maximum.`
                : `${event.process} performs a ${event.kind} and advances its diagonal.`,
            codeLineNumber: actionLine,
            layout: "grid",
            meta: meta(event, changed.length, false),
        };
        if (event.kind === "receive") {
            yield {
                stepNumber: step++,
                entities: makeCells(matrices[event.process] ?? [], new Set([`${order.indexOf(event.process)}-${order.indexOf(event.process)}`]), false),
                edges: [],
                description: `${event.process} increments its own diagonal after the merge.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(event, 1, false),
            };
        }
        yield {
            stepNumber: step++,
            entities: makeCells(matrices[event.process] ?? [], changeSet, false),
            edges: [],
            description: `Recording the matrix of ${event.process} after the ${event.kind} event.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta(event, changed.length, false),
        };
    }

    yield {
        stepNumber: step++,
        entities: makeCells(matrices[order[0] ?? "A"] ?? [], new Set(), false),
        edges: [],
        description: `Repeated the rules over all ${events.length} events in causal order.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(null, 0, false),
    };

    yield {
        stepNumber: step,
        entities: makeCells(matrices[order[0] ?? "A"] ?? [], new Set(), true),
        edges: [],
        description: `Final clocks ${order.map((process) => `${process}=${matrices[process]?.[order.indexOf(process)]?.[order.indexOf(process)] ?? 0}`).join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta(null, 0, true),
    };
}

/** The matrix clock module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A vector clock lets one process know how far behind it is. A matrix clock lets it know how far behind everyone else is too, because each received matrix carries the sender's entire picture of the system. Merging by maximum never loses knowledge, and incrementing only the receiver's diagonal keeps its own clock accurate. The extra rows are what allow a process to decide that a message it is still holding has already been superseded everywhere.",
        invariants: [
            "The diagonal entry M[i][i] equals the number of events executed by process i.",
            "Every entry is nondecreasing over time.",
            "After a receive, the receiver's matrix dominates the sender's matrix entry by entry.",
            "If event e at p causally precedes event f at q, then q's matrix has M[p][p] at least p's clock at e.",
            "No entry M[p][q] exceeds the number of events of q that have actually happened.",
        ],
        correctness:
            "A send attaches the sender's matrix, which contains its diagonal clock. A receive takes the entrywise maximum, so every causal predecessor's diagonal count is preserved into the receiver, and then the receiver's own diagonal increments for the receive event itself. Induction on events shows the diagonal always equals the local event count and that causal chains never lose a diagonal value. The entrywise maximum is monotone and idempotent, so repeated delivery of the same knowledge changes nothing, and since no matrix ever invents a value larger than a real clock, every entry stays a valid lower bound.",
        complexityRationale:
            "A receive compares n squared entries once and writes the changed ones, so it costs O(n^2) time. Each of n processes stores one n by n matrix, so space is O(n^2) per process.",
        uses: [
            "Detecting when a message is obsolete in distributed systems",
            "Garbage collection of causal logs and stable snapshots",
            "Debugging causal relationships in message-passing programs",
        ],
        references: [
            "Raynal and Singhal, Logical Time: Capturing Causality in Distributed Systems, 1996",
            "Mattern, Virtual Time and Global States of Distributed Systems, 1989",
            "Fidge, Logical Time in Distributed Computing Systems, 1991",
        ],
        workedExample:
            "With three processes A, B, C, A's first local event sets A's matrix entry AA to 1. A send makes it 2 and B's receive merges A's matrix, so B's matrix has BB = 1 and BA = 2, then BB = 2 after the receive increment. When B later sends to C, C learns both A's and B's counts, and a final message back to A lets A see that B and C have advanced even though A has not received their individual messages.",
    },
    id: "matrix-clock",
    name: "Matrix Logical Clock",
    category: "parallel-distributed",
    complexity: { time: "O(n^2) per receive", space: "O(n^2) per process" },
    defaultInput: { processes: ["A", "B", "C"], events: DEFAULT_EVENTS },
    visualType: "grid",
    run,
    pseudocode: [
        "give every process an n by n matrix of zeros",
        "on a local event increment the process's own diagonal entry",
        "on a send increment the diagonal entry and attach the whole matrix",
        "on a receive merge every entry with the sender's matrix using the maximum",
        "then increment the receiver's own diagonal entry",
        "record the matrix after each event",
        "repeat for every event in causal order",
        "done: report the matrices and the diagonal clocks",
    ],
};

export default module;
