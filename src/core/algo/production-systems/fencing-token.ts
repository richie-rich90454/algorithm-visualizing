/**
 * fencing-token.ts - Fencing Tokens for Stale Lock Holders
 *
 * A distributed lock alone cannot stop a paused client from writing after its
 * lease expired. Fencing fixes that: every lock grant carries a strictly
 * increasing token, and the storage service remembers the highest token it has
 * seen. A write carrying an older token is rejected even if the client still
 * believes it holds the lock. This is what makes lock-based mutual exclusion
 * safe across long garbage-collection pauses or network partitions.
 *
 * Time:  O(e) for e events
 * Space: O(c) client state plus O(e) trace
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type FencingOp = "acquire" | "release" | "write" | "pause" | "resume";

export interface FencingEvent {
    client: number;
    op: FencingOp;
}

export interface FencingStep {
    event: FencingEvent;
    token: number | null;
    highest: number;
    counter: number;
    accepted: boolean | null;
    paused: boolean;
}

/** Replay an event trace and record the storage view after every event. */
export function replayFencing(events: FencingEvent[], clientCount = 2): FencingStep[] {
    const count = Math.max(1, Math.trunc(clientCount));
    const tokens = new Array<number | null>(count).fill(null);
    const paused = new Array<boolean>(count).fill(false);
    let counter = 0;
    let highest = 0;
    const steps: FencingStep[] = [];

    for (const event of events) {
        const client = Math.max(0, Math.min(count - 1, Math.trunc(event.client)));
        let accepted: boolean | null = null;
        if (event.op === "acquire") {
            counter += 1;
            tokens[client] = counter;
        } else if (event.op === "release") {
            tokens[client] = null;
        } else if (event.op === "pause") {
            paused[client] = true;
        } else if (event.op === "resume") {
            paused[client] = false;
        } else if (event.op === "write") {
            const token = tokens[client];
            accepted = token !== null && token >= highest;
            if (accepted && token !== null) highest = token;
        }
        steps.push({
            event: { client, op: event.op },
            token: tokens[client] ?? null,
            highest,
            counter,
            accepted,
            paused: paused[client] ?? false,
        });
    }
    return steps;
}

interface FencingInput {
    events?: FencingEvent[];
    clients?: number;
}

function gridCells(
    tokens: Array<number | null>,
    accepted: number[],
    paused: boolean[],
    highest: number,
    counter: number,
    acceptedTotal: number,
    rejectedTotal: number,
    activeRow: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const push = (row: number, col: number, label: string, value: number, role: string): void => {
        const state: EntityState =
            row === activeRow ? "active" : row === tokens.length ? "highlight" : "idle";
        entities.push({
            id: `cell-${row}-${col}`,
            type: "cell" as const,
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, role },
        });
    };
    tokens.forEach((token, row) => {
        push(row, 0, token === null ? "-" : `T${token}`, token ?? 0, "token");
        push(row, 1, String(accepted[row] ?? 0), accepted[row] ?? 0, "accepted");
        push(row, 2, paused[row] ? "pause" : "run", paused[row] ? 1 : 0, "status");
    });
    const storageRow = tokens.length;
    push(storageRow, 0, `max ${highest}`, highest, "highest");
    push(storageRow, 1, `ok ${acceptedTotal}`, acceptedTotal, "accepted-total");
    push(storageRow, 2, `fence ${rejectedTotal}`, rejectedTotal, "rejected-total");
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FencingInput | null) ?? {};
    const clients =
        typeof task.clients === "number" ? Math.max(1, Math.min(6, Math.trunc(task.clients))) : 2;
    const events: FencingEvent[] =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events.map((event) => ({ client: Math.trunc(event.client), op: event.op }))
            : [
                  { client: 0, op: "acquire" },
                  { client: 0, op: "write" },
                  { client: 0, op: "pause" },
                  { client: 1, op: "acquire" },
                  { client: 1, op: "write" },
                  { client: 0, op: "resume" },
                  { client: 0, op: "write" },
                  { client: 1, op: "release" },
              ];
    const steps = replayFencing(events, clients);

    const tokens = new Array<number | null>(clients).fill(null);
    const paused = new Array<boolean>(clients).fill(false);
    const accepted = new Array<number>(clients).fill(0);
    let acceptedTotal = 0;
    let rejectedTotal = 0;
    let stepIndex = 0;

    const push = (
        codeLineNumber: number,
        description: string,
        highest: number,
        counter: number,
        activeRow: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: stepIndex,
            entities: gridCells(
                tokens,
                accepted,
                paused,
                highest,
                counter,
                acceptedTotal,
                rejectedTotal,
                activeRow,
            ),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        stepIndex += 1;
        return frame;
    };

    yield push(
        0,
        `Token counter and storage highest token both start at zero for ${clients} client(s).`,
        0,
        0,
        -1,
        {
            family: "fencing-token",
            phase: "init",
            rows: clients + 1,
            cols: 3,
            highest: 0,
            counter: 0,
        },
    );

    let previousHighest = 0;
    for (const step of steps) {
        const client = step.event.client;
        if (step.event.op === "acquire" || step.event.op === "release") {
            tokens[client] = step.token;
            yield push(
                1,
                step.event.op === "acquire"
                    ? `Client ${client} acquired the lock with token ${step.token}.`
                    : `Client ${client} released its lock token.`,
                step.highest,
                step.counter,
                client,
                {
                    family: "fencing-token",
                    phase: step.event.op,
                    rows: clients + 1,
                    cols: 3,
                    highest: step.highest,
                    counter: step.counter,
                    client,
                },
            );
        } else if (step.event.op === "pause" || step.event.op === "resume") {
            paused[client] = step.paused;
            yield push(
                5,
                step.event.op === "pause"
                    ? `Client ${client} paused while still holding token ${step.token}; the token survives the pause.`
                    : `Client ${client} resumed holding its old token ${step.token}.`,
                step.highest,
                step.counter,
                client,
                {
                    family: "fencing-token",
                    phase: step.event.op,
                    rows: clients + 1,
                    cols: 3,
                    highest: step.highest,
                    counter: step.counter,
                    client,
                    token: step.token ?? 0,
                },
            );
        } else {
            yield push(
                2,
                `Client ${client} submits a write with token ${step.token ?? "none"} while storage is at ${previousHighest}.`,
                previousHighest,
                step.counter,
                client,
                {
                    family: "fencing-token",
                    phase: "submit",
                    rows: clients + 1,
                    cols: 3,
                    highest: previousHighest,
                    counter: step.counter,
                    client,
                    token: step.token ?? 0,
                },
            );
            if (step.accepted) {
                accepted[client] = (accepted[client] ?? 0) + 1;
                acceptedTotal += 1;
                yield push(
                    4,
                    `Storage accepted the write and raised its highest token to ${step.highest}.`,
                    step.highest,
                    step.counter,
                    client,
                    {
                        family: "fencing-token",
                        phase: "accepted",
                        rows: clients + 1,
                        cols: 3,
                        highest: step.highest,
                        counter: step.counter,
                        client,
                        token: step.token ?? 0,
                    },
                );
            } else {
                rejectedTotal += 1;
                yield push(
                    3,
                    `Storage rejected the stale write with token ${step.token ?? "none"} below highest ${step.highest}.`,
                    step.highest,
                    step.counter,
                    client,
                    {
                        family: "fencing-token",
                        phase: "rejected",
                        rows: clients + 1,
                        cols: 3,
                        highest: step.highest,
                        counter: step.counter,
                        client,
                        token: step.token ?? 0,
                    },
                );
            }
        }
        previousHighest = step.highest;
    }

    yield push(
        6,
        `Accepted ${acceptedTotal} write(s) and fenced off ${rejectedTotal}; the highest token is ${previousHighest}.`,
        previousHighest,
        steps[steps.length - 1]?.counter ?? 0,
        -1,
        {
            family: "fencing-token",
            phase: "done",
            rows: clients + 1,
            cols: 3,
            highest: previousHighest,
            counter: steps[steps.length - 1]?.counter ?? 0,
            acceptedTotal,
            rejectedTotal,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A lease can expire while its holder is frozen, so two clients can believe they own the lock. Fencing makes the storage service the judge: each grant carries a larger number, and storage refuses any write whose number is below the largest it has already accepted. The stale holder is turned away without needing to know it lost the lock.",
        invariants: [
            "Every lock grant increments the token counter.",
            "Storage never lowers its highest accepted token.",
            "An accepted write carries a token at least as large as the previous highest.",
            "A paused client keeps its token but cannot outrank a newer grant.",
        ],
        correctness:
            "Tokens are issued in strictly increasing order, so if a newer client has written, its token exceeds every older one. Storage accepts only tokens at least as large as its highest, so after that point an older holder's write is rejected. Accepted tokens therefore form a nondecreasing sequence and only the current (or a later) holder can modify storage. The replay records every decision so the final highest token equals the largest accepted token.",
        complexityRationale:
            "Each event updates constant-size client state and appends one record, so e events cost linear time. Space is one slot per client plus the trace of events.",
        uses: [
            "Protecting shared storage behind leases that can expire",
            "Preventing split-brain writes during network partitions",
            "Making distributed locks safe across stop-the-world pauses",
        ],
        references: [
            "Kleppmann, How to do distributed locking, 2016",
            "Kleppmann, Designing Data-Intensive Applications, chapter on distributed systems trouble",
            "Gray and Reuter, Transaction Processing: Concepts and Techniques, section on lock managers",
        ],
        workedExample:
            "Client A acquires token 1 and writes, raising storage to 1. A pauses. Client B acquires token 2 and writes, raising storage to 2. When A resumes it still holds token 1, so its next write is rejected even though A never learned that its lease expired.",
    },
    id: "fencing-token",
    name: "Fencing Tokens for Stale Lock Holders",
    category: "production-systems",
    complexity: { time: "O(e)", space: "O(c + e)" },
    defaultInput: {
        events: [
            { client: 0, op: "acquire" },
            { client: 0, op: "write" },
            { client: 0, op: "pause" },
            { client: 1, op: "acquire" },
            { client: 1, op: "write" },
            { client: 0, op: "resume" },
            { client: 0, op: "write" },
            { client: 1, op: "release" },
        ],
        clients: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start the token counter and storage highest token at zero",
        "on acquire increment the token and hand it out, on release take it back",
        "on write submit the client's token with its request",
        "reject the write when its token is below the storage's highest",
        "otherwise accept it and raise the highest token",
        "a paused client keeps its old token across the pause",
        "report accepted and fenced-off writes",
    ],
};

export default module;
