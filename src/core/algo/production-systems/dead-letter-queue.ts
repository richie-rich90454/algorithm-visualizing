/**
 * dead-letter-queue.ts - Dead-Letter Queue with Retry Backoff
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A consumer processes messages that can fail. A failed message is retried a
 * bounded number of times with exponential backoff; if every attempt fails it
 * is moved to a dead-letter queue (DLQ) for later inspection instead of being
 * retried forever. This simulation walks a list of messages, each with a
 * scripted sequence of attempt outcomes, and records delivered, retrying, and
 * dead-lettered events.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(attempts), at most maxAttempts per message
 *   Space: O(attempts) for the event log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two grid rows: message ids on top, status on the bottom.
 *   - The current message is highlighted; dead letters are errors.
 *   - The final frame reports delivered, retried, and dead-lettered counts.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface DlqMessage {
    id: string;
    results: string[];
}

export interface DlqAttempt {
    message: string;
    attempt: number;
    outcome: "success" | "failure";
    status: "delivered" | "retrying" | "dead-lettered";
    delay: number;
}

export interface DlqResult {
    attempts: DlqAttempt[];
    delivered: number;
    deadLettered: number;
    retries: number;
    totalDelay: number;
}

const isSuccess = (value: string | undefined): boolean =>
    value === "S" || value === "success" || value === "ok";

/** Process every message with bounded retries and exponential backoff. */
export function simulateDeadLetter(
    messages: DlqMessage[],
    maxAttempts: number,
    baseDelay: number,
    maxDelay: number,
): DlqResult {
    const limit = Math.max(1, Math.floor(maxAttempts));
    const base = Math.max(1, Math.floor(baseDelay));
    const cap = Math.max(base, Math.floor(maxDelay));
    const attempts: DlqAttempt[] = [];
    let delivered = 0;
    let deadLettered = 0;
    let retries = 0;
    let totalDelay = 0;

    for (const message of messages) {
        for (let attempt = 1; attempt <= limit; attempt += 1) {
            const outcome = isSuccess(message.results[attempt - 1]) ? "success" : "failure";
            if (outcome === "success") {
                attempts.push({
                    message: message.id,
                    attempt,
                    outcome,
                    status: "delivered",
                    delay: 0,
                });
                delivered += 1;
                break;
            }
            if (attempt < limit) {
                const delay = Math.min(cap, base * 2 ** (attempt - 1));
                attempts.push({ message: message.id, attempt, outcome, status: "retrying", delay });
                retries += 1;
                totalDelay += delay;
            } else {
                attempts.push({
                    message: message.id,
                    attempt,
                    outcome,
                    status: "dead-lettered",
                    delay: 0,
                });
                deadLettered += 1;
            }
        }
    }

    return { attempts, delivered, deadLettered, retries, totalDelay };
}

function makeCells(messages: DlqMessage[], result: DlqResult, active: number): VisualEntity[] {
    const status = new Map<string, string>();
    for (const event of result.attempts) {
        status.set(
            event.message,
            event.status === "delivered"
                ? "D"
                : event.status === "dead-lettered"
                  ? "X"
                  : `R${event.attempt}`,
        );
    }
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 2; row += 1) {
        messages.forEach((message, col) => {
            const state: EntityState =
                col === active
                    ? "active"
                    : row === 1 && status.get(message.id) === "X"
                      ? "error"
                      : status.has(message.id)
                        ? "visited"
                        : "idle";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: row === 0 ? message.id : (status.get(message.id) ?? "-"),
                value: row === 0 ? message.id : (status.get(message.id) ?? "-"),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, message: message.id },
            });
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            messages?: DlqMessage[];
            maxAttempts?: number;
            baseDelay?: number;
            maxDelay?: number;
        } | null) ?? {};
    const rawMessages =
        Array.isArray(task.messages) && task.messages.length > 0
            ? task.messages
            : [
                  { id: "A", results: ["F", "S"] },
                  { id: "B", results: ["F", "F", "F"] },
                  { id: "C", results: ["S"] },
                  { id: "D", results: ["F", "F", "S"] },
              ];
    const messages: DlqMessage[] = rawMessages.map((message, index) => ({
        id: typeof message?.id === "string" ? message.id : `M${index}`,
        results: Array.isArray(message?.results)
            ? message.results.map((value) => String(value))
            : [],
    }));
    const maxAttempts = Math.max(1, Math.floor(Number(task.maxAttempts ?? 3)) || 3);
    const baseDelay = Math.max(1, Math.floor(Number(task.baseDelay ?? 100)) || 100);
    const maxDelay = Math.max(baseDelay, Math.floor(Number(task.maxDelay ?? 800)) || 800);
    const result = simulateDeadLetter(messages, maxAttempts, baseDelay, maxDelay);
    const base = {
        messages: messages.length,
        maxAttempts,
        baseDelay,
        maxDelay,
        delivered: result.delivered,
        deadLettered: result.deadLettered,
        retries: result.retries,
        totalDelay: result.totalDelay,
    };

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells(messages, result, -1),
        edges: [],
        description: `Retry up to ${maxAttempts} attempt(s) per message with base delay ${baseDelay} and cap ${maxDelay}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, rows: 2, cols: messages.length, done: false },
    };

    let delivered = 0;
    let deadLettered = 0;
    let retries = 0;
    for (const event of result.attempts) {
        const column = messages.findIndex((message) => message.id === event.message);
        yield {
            stepNumber: step++,
            entities: makeCells(messages, result, column),
            edges: [],
            description: `Message ${event.message}, attempt ${event.attempt}: ${event.outcome}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                ...base,
                rows: 2,
                cols: messages.length,
                delivered,
                deadLettered,
                retries,
                current: event.message,
            },
        };
        if (event.status === "delivered") {
            delivered += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(messages, result, column),
                edges: [],
                description: `Message ${event.message} succeeded and is acknowledged after ${event.attempt} attempt(s).`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    ...base,
                    rows: 2,
                    cols: messages.length,
                    delivered,
                    deadLettered,
                    retries,
                    current: event.message,
                },
            };
        } else if (event.status === "retrying") {
            retries += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(messages, result, column),
                edges: [],
                description: `Message ${event.message} failed; scheduling retry number ${event.attempt}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    ...base,
                    rows: 2,
                    cols: messages.length,
                    delivered,
                    deadLettered,
                    retries,
                    current: event.message,
                },
            };
            yield {
                stepNumber: step++,
                entities: makeCells(messages, result, column),
                edges: [],
                description: `Backoff doubles to ${event.delay} for the next attempt of ${event.message}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: {
                    ...base,
                    rows: 2,
                    cols: messages.length,
                    delivered,
                    deadLettered,
                    retries,
                    current: event.message,
                    delay: event.delay,
                },
            };
        } else {
            deadLettered += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(messages, result, column),
                edges: [],
                description: `Message ${event.message} exhausted its attempts and moves to the dead-letter queue.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    ...base,
                    rows: 2,
                    cols: messages.length,
                    delivered,
                    deadLettered,
                    retries,
                    current: event.message,
                },
            };
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(messages, result, -1),
        edges: [],
        description: `Done: ${result.delivered} delivered, ${result.deadLettered} dead-lettered, ${result.retries} retries, ${result.totalDelay} total backoff.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, rows: 2, cols: messages.length, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Retries fix transient failures, but a message that fails every time becomes a poison pill that blocks the queue. A dead-letter queue gives up gracefully: retry a few times with growing delays, then park the message somewhere safe so a human or a repair job can look at it. Exponential backoff also stops a struggling downstream service from being hammered.",
        invariants: [
            "A message is attempted at most maxAttempts times.",
            "Every message ends either delivered or dead-lettered, never both.",
            "A retry delay is never larger than the configured cap.",
        ],
        correctness:
            "The loop is exhaustive: each message consumes attempts until a success breaks out or the attempt limit is reached, at which point it is dead-lettered. Since the delay is the base doubled by attempt number and clamped to the cap, the schedule matches the stated backoff. An independent recursive reference in the tests reproduces the attempt sequence and all counters.",
        complexityRationale:
            "Each message makes at most maxAttempts attempts and each attempt is constant work, so the total is linear in the number of recorded attempts. Storing the event log takes space proportional to that same count.",
        uses: [
            "Message brokers such as RabbitMQ, SQS, and Kafka retry topics",
            "Reliable webhook and email delivery pipelines",
            "Isolating poison messages in stream processing",
        ],
        references: [
            "Hohpe and Woolf, Enterprise Integration Patterns, Dead Letter Channel",
            "Nygard, Release It!, stability patterns for integration points",
        ],
        workedExample:
            "With three attempts, message B fails three times: it is retried after 100 then after 200, and on the third failure it goes to the dead-letter queue. Message A fails once, waits 100, then succeeds and is delivered.",
    },
    id: "dead-letter-queue",
    name: "Dead-Letter Queue",
    category: "production-systems",
    complexity: { time: "O(attempts)", space: "O(attempts)" },
    defaultInput: {
        messages: [
            { id: "A", results: ["F", "S"] },
            { id: "B", results: ["F", "F", "F"] },
            { id: "C", results: ["S"] },
            { id: "D", results: ["F", "F", "S"] },
        ],
        maxAttempts: 3,
        baseDelay: 100,
        maxDelay: 800,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the retry limit, the base delay, and the dead-letter queue",
        "for each message attempt delivery",
        "on success mark the message delivered",
        "on failure with attempts left schedule a retry",
        "double the delay for the next attempt up to the cap",
        "on failure with no attempts left dead-letter the message",
        "done: report delivered, retried, and dead-lettered counts",
    ],
};

export default module;
