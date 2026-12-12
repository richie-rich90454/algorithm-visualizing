/**
 * visibility-timeout.ts - Queue Visibility Timeout and Redelivery
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A message queue hands a message to one consumer and hides it from the others
 * for a visibility timeout. If the consumer acknowledges in time the message is
 * deleted; if it crashes or is slow the timeout expires, the message becomes
 * visible again, and its delivery count grows. After a maximum number of
 * deliveries the message is moved to a dead-letter queue instead of being
 * handed out again. This module simulates receive, acknowledge, and expiry
 * events on a small queue.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e log e) for e events, dominated by ordering
 *   Space: O(m + e) for m messages and the event list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each row is a message with deliveries, state, visibility expiry, and the
 *     last consumer.
 *   - The message touched by the current event is yellow; finished messages
 *     are green or red.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type MessageState = "visible" | "in-flight" | "acked" | "dead";

interface Receive {
    message: number;
    at: number;
    ackAt: number | null;
}

interface QueueInput {
    messages?: number;
    visibility?: number;
    maxReceives?: number;
    receives?: Receive[];
}

interface MessageStateRecord {
    deliveries: number;
    state: MessageState;
    visibleAt: number;
    consumer: number;
}

type EventKind = "ack" | "expiry" | "receive";

interface Event {
    time: number;
    order: number;
    message: number;
    kind: EventKind;
    sequence: number;
    ackAt: number | null;
    token: number;
}

const defaultReceives: Receive[] = [
    { message: 0, at: 0, ackAt: 5 },
    { message: 1, at: 2, ackAt: null },
    { message: 2, at: 4, ackAt: null },
    { message: 2, at: 6, ackAt: null },
    { message: 1, at: 12, ackAt: null },
    { message: 2, at: 16, ackAt: null },
    { message: 1, at: 22, ackAt: null },
    { message: 1, at: 40, ackAt: null },
];
const COLUMNS = ["deliveries", "state", "visibleAt", "consumer"];
const ORDER: Record<EventKind, number> = { ack: 0, expiry: 1, receive: 2 };

/** Build the message table with four columns per message. */
function makeCells(states: MessageStateRecord[], active: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < states.length; row += 1) {
        const message = states[row]!;
        const values = [
            String(message.deliveries),
            message.state === "in-flight" ? "IN-FLIGHT" : message.state.toUpperCase(),
            message.state === "in-flight" ? message.visibleAt.toFixed(1) : "-",
            message.state === "visible" ? "-" : `C${message.consumer}`,
        ];
        for (let col = 0; col < COLUMNS.length; col += 1) {
            const label = values[col] ?? "-";
            let entityState: EntityState = "idle";
            if (row === active) {
                entityState =
                    message.state === "dead"
                        ? "error"
                        : message.state === "acked"
                          ? "sorted"
                          : "comparing";
            } else if (message.state === "acked") {
                entityState = "sorted";
            } else if (message.state === "dead") {
                entityState = "error";
            } else if (message.state === "in-flight") {
                entityState = "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: Number.parseFloat(label) || 0,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: COLUMNS[col]!, messageState: message.state },
            });
        }
    }
    return cells;
}

/** The visibility timeout generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QueueInput | null) ?? {};
    const count =
        typeof task.messages === "number" ? Math.min(8, Math.max(1, Math.floor(task.messages))) : 3;
    const visibility =
        typeof task.visibility === "number" && task.visibility > 0
            ? Math.floor(task.visibility)
            : 10;
    const maxReceives =
        typeof task.maxReceives === "number" && task.maxReceives > 0
            ? Math.floor(task.maxReceives)
            : 3;
    const receives: Receive[] =
        Array.isArray(task.receives) && task.receives.length > 0
            ? task.receives
                  .filter(
                      (receive) =>
                          receive &&
                          Number.isInteger(receive.message) &&
                          receive.message >= 0 &&
                          receive.message < count &&
                          Number.isFinite(Number(receive.at)) &&
                          Number(receive.at) >= 0,
                  )
                  .map((receive) => ({
                      message: receive.message,
                      at: Number(receive.at),
                      ackAt:
                          receive.ackAt === null || receive.ackAt === undefined
                              ? null
                              : Number(receive.ackAt),
                  }))
            : defaultReceives.filter((receive) => receive.message < count);
    const messages: MessageStateRecord[] = Array.from({ length: count }, () => ({
        deliveries: 0,
        state: "visible",
        visibleAt: 0,
        consumer: 0,
    }));
    const events: Event[] = [];
    let sequence = 0;
    for (const receive of receives) {
        events.push({
            time: receive.at,
            order: ORDER.receive,
            message: receive.message,
            kind: "receive",
            sequence: sequence++,
            ackAt: receive.ackAt,
            token: -1,
        });
        if (receive.ackAt !== null && Number.isFinite(receive.ackAt)) {
            events.push({
                time: receive.ackAt,
                order: ORDER.ack,
                message: receive.message,
                kind: "ack",
                sequence: sequence++,
                ackAt: receive.ackAt,
                token: -1,
            });
        }
    }
    events.sort(
        (left, right) =>
            left.time - right.time ||
            left.order - right.order ||
            left.message - right.message ||
            left.sequence - right.sequence,
    );

    let step = 0;
    const base = {
        rows: count,
        cols: COLUMNS.length,
        messages: count,
        visibility,
        maxReceives,
        time: 0,
        event: "init",
        deliveries: messages.map((message) => message.deliveries),
        states: messages.map((message) => message.state),
        acked: 0,
        dead: 0,
        done: false,
    };

    yield {
        stepNumber: step++,
        entities: makeCells(messages, -1),
        edges: [],
        description: `Queue of ${count} message(s); visibility timeout ${visibility}, maximum ${maxReceives} deliveries before the dead-letter queue.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(messages, -1),
        edges: [],
        description: `Ordered ${events.length} receive, acknowledge, and expiry event(s) by time, with acknowledge before expiry before receive at a tie.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, events: events.length },
    };

    let acked = 0;
    let dead = 0;
    const snapshot = (active: number, time: number, eventName: string): VisualFrame["meta"] => ({
        ...base,
        time,
        event: eventName,
        deliveries: messages.map((message) => message.deliveries),
        states: messages.map((message) => message.state),
        acked,
        dead,
    });

    while (events.length > 0) {
        const event = events.shift()!;
        const message = messages[event.message]!;
        if (event.kind === "ack") {
            if (message.state === "in-flight" && event.time <= message.visibleAt) {
                message.state = "acked";
                acked += 1;
                yield {
                    stepNumber: step++,
                    entities: makeCells(messages, event.message),
                    edges: [],
                    description: `Consumer C${message.consumer} acknowledges message ${event.message}; it is deleted permanently.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: snapshot(event.message, event.time, "ack"),
                };
            }
        } else if (event.kind === "expiry") {
            if (
                message.state === "in-flight" &&
                message.visibleAt === event.time &&
                message.deliveries === event.token
            ) {
                message.state = "visible";
                yield {
                    stepNumber: step++,
                    entities: makeCells(messages, event.message),
                    edges: [],
                    description: `Visibility timeout expires for message ${event.message} without an acknowledge; it becomes visible again.`,
                    codeLineNumber: 6,
                    layout: "grid",
                    meta: snapshot(event.message, event.time, "expiry"),
                };
            }
        } else {
            if (message.state === "acked" || message.state === "dead") {
                continue;
            }
            if (message.state === "in-flight" && event.time < message.visibleAt) {
                yield {
                    stepNumber: step++,
                    entities: makeCells(messages, event.message),
                    edges: [],
                    description: `Message ${event.message} is still hidden until ${message.visibleAt.toFixed(1)}; the receive at ${event.time} is ignored.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: snapshot(event.message, event.time, "hidden-reject"),
                };
                continue;
            }
            if (message.deliveries >= maxReceives) {
                message.state = "dead";
                dead += 1;
                yield {
                    stepNumber: step++,
                    entities: makeCells(messages, event.message),
                    edges: [],
                    description: `Message ${event.message} has reached ${maxReceives} deliveries; the receive moves it to the dead-letter queue.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: snapshot(event.message, event.time, "dead-letter"),
                };
                continue;
            }
            message.deliveries += 1;
            message.state = "in-flight";
            message.visibleAt = event.time + visibility;
            message.consumer = event.sequence % 3;
            events.push({
                time: message.visibleAt,
                order: ORDER.expiry,
                message: event.message,
                kind: "expiry",
                sequence: sequence++,
                ackAt: null,
                token: message.deliveries,
            });
            events.sort(
                (left, right) =>
                    left.time - right.time ||
                    left.order - right.order ||
                    left.message - right.message ||
                    left.sequence - right.sequence,
            );
            yield {
                stepNumber: step++,
                entities: makeCells(messages, event.message),
                edges: [],
                description: `Consumer C${message.consumer} receives message ${event.message} for delivery ${message.deliveries}; it is hidden until ${message.visibleAt.toFixed(1)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: snapshot(event.message, event.time, "receive"),
            };
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(messages, -1),
        edges: [],
        description: `Done: ${acked} acknowledged, ${dead} dead-lettered, ${messages.filter((message) => message.state !== "acked" && message.state !== "dead").length} still in the queue.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            ...snapshot(-1, events.length > 0 ? events[events.length - 1]!.time : 0, "done"),
            done: true,
        },
    };
}

/** The visibility timeout module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When a consumer takes a message, the queue must stop showing it to everyone else, but it cannot wait forever if that consumer dies. A visibility timeout is a lease: the message stays hidden for a fixed time, then comes back unless it was acknowledged. Each redelivery counts against a limit, and after the limit the message is parked in a dead-letter queue for inspection.",
        invariants: [
            "A message is in flight for exactly one consumer at a time.",
            "An acknowledge only succeeds while the lease is still valid.",
            "A redelivery increments the delivery count.",
            "A message is dead-lettered only after reaching the maximum deliveries.",
        ],
        correctness:
            "The event ordering makes every transition a function of the current state and the event time. A receive is accepted only when the message is visible and below the delivery limit, and it always sets a new expiry and records the delivery. An acknowledge succeeds only during the lease, and an expiry succeeds only for the current lease token, so a stale expiry from an earlier delivery cannot revive a message that was re-received. Because deliveries only increase and each accepted receive schedules exactly one expiry, the simulation terminates and each message ends acknowledged, dead, or visible.",
        complexityRationale:
            "There are e events and each insertion keeps the list sorted in O(e) worst case, or O(e log e) with a heap, so ordering dominates. Storing m message states and the event list uses O(m + e) space.",
        uses: [
            "Amazon SQS and other hosted message queues",
            "At-least-once work distribution with crash recovery",
            "Dead-letter handling for poison messages",
        ],
        references: [
            "Amazon Web Services, Amazon SQS Visibility Timeout documentation",
            "Kleppmann, Designing Data-Intensive Applications, message delivery semantics",
            "Hohpe and Woolf, Enterprise Integration Patterns, dead letter channel",
        ],
        workedExample:
            "With visibility 10 and maximum 3 deliveries, message 0 is received at time 0 and acknowledged at 5, so it is deleted. Message 1 is received at 2, expires at 12, is received again at 12, expires at 22, is received a third time, and the next receive at 40 dead-letters it. A receive of message 2 at 6, while it is hidden until 14, is ignored.",
    },
    id: "visibility-timeout",
    name: "Queue Visibility Timeout",
    category: "production-systems",
    complexity: { time: "O(e log e)", space: "O(m + e)" },
    defaultInput: { messages: 3, visibility: 10, maxReceives: 3, receives: defaultReceives },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every message visible and zero deliveries",
        "order receive, acknowledge, and expiry events by time",
        "on receive, hide the message until now plus the visibility timeout",
        "ignore a receive while the message is still hidden",
        "move a message to the dead-letter queue after the maximum deliveries",
        "on acknowledge, delete the message permanently",
        "on expiry without an acknowledge, make it visible again",
        "done: report acknowledged, dead-lettered, and still-visible messages",
    ],
};

export default module;
