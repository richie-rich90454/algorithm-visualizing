/**
 * readers-writers-lock.ts - Writer-Preferred Readers-Writers Lock
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A readers-writers lock lets any number of readers share the resource but
 * gives a writer exclusive access. Under writer preference an arriving writer
 * blocks new readers, so a steady stream of readers cannot starve it. The
 * simulation replays an event list such as R1+ (reader arrives), W1+ (writer
 * arrives), and R1- (reader releases) and records who is granted the lock.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n events
 *   Space: O(n) for the request cells and grant history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per request id.
 *   - Waiting requests are yellow, granted ones blue, released ones green.
 *   - Counters for active readers, the active writer, and both wait queues
 *     travel in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type RequestType = "R" | "W";
type RequestStatus = "idle" | "waiting" | "active" | "released";

interface Request {
    id: string;
    type: RequestType;
    status: RequestStatus;
}

/** Parse "R1+" into an id, a type, and an arrival or release action. */
function parseEvent(event: string): { id: string; type: RequestType; action: "+" | "-" } | null {
    const match = /^([RW])(\d+)([+-])$/.exec(event.trim().toUpperCase());
    if (!match) return null;
    return {
        id: `${match[1]}${match[2]}`,
        type: match[1] as RequestType,
        action: match[3] as "+" | "-",
    };
}

/** Request cells in first-arrival order. */
function makeCells(requests: Request[], active: string | null): VisualEntity[] {
    return requests.map((request, index) => {
        let state: EntityState = "idle";
        if (request.status === "waiting") state = "comparing";
        else if (request.status === "active") state = "active";
        else if (request.status === "released") state = "sorted";
        if (request.id === active) state = "highlight";
        return {
            id: `request-${request.id}`,
            type: "cell" as const,
            label: request.id,
            value: request.id,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, type: request.type, status: request.status },
        };
    });
}

/** The readers-writers lock generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { events?: string[] } | null) ?? {};
    const events = Array.isArray(task.events)
        ? task.events.map(String)
        : ["R1+", "R2+", "W1+", "R3+", "R1-", "R2-", "W2+", "W1-", "W2-", "R3-"];

    const requests: Request[] = [];
    const byId = new Map<string, Request>();
    const activeReaders = new Set<string>();
    let activeWriter: string | null = null;
    const waitingReaders: string[] = [];
    const waitingWriters: string[] = [];
    const grants: string[] = [];

    const ensure = (id: string, type: RequestType): Request => {
        let request = byId.get(id);
        if (!request) {
            request = { id, type, status: "idle" };
            byId.set(id, request);
            requests.push(request);
        }
        return request;
    };

    const grant = (id: string): void => {
        const request = byId.get(id)!;
        request.status = "active";
        grants.push(id);
        if (request.type === "W") activeWriter = id;
        else activeReaders.add(id);
    };

    const meta = (phase: string, event: string | null) => ({
        phase,
        event,
        readerCount: activeReaders.size,
        writerActive: activeWriter,
        waitingReaders: [...waitingReaders],
        waitingWriters: [...waitingWriters],
        grants: [...grants],
        readers: [...activeReaders],
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(requests, null),
        edges: [],
        description: "Lock starts free: no readers, no writer, and empty wait queues.",
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", null),
    };
    step += 1;

    for (const raw of events) {
        const parsed = parseEvent(raw);
        if (!parsed) continue;
        const request = ensure(parsed.id, parsed.type);
        let line = 0;
        let description = "";

        if (parsed.action === "+") {
            if (request.status !== "idle") continue;
            request.status = "waiting";
            if (request.type === "R") {
                line = 1;
                if (activeWriter === null && waitingWriters.length === 0) {
                    grant(request.id);
                    description = `Reader ${request.id} arrives and enters: no writer is active or waiting.`;
                } else {
                    waitingReaders.push(request.id);
                    description = `Reader ${request.id} waits because writer preference is in effect.`;
                }
            } else {
                line = 2;
                if (activeWriter === null && activeReaders.size === 0) {
                    grant(request.id);
                    description = `Writer ${request.id} arrives and enters the free lock.`;
                } else {
                    waitingWriters.push(request.id);
                    description = `Writer ${request.id} waits for readers and writers to drain.`;
                }
            }
        } else if (parsed.type === "R") {
            if (!activeReaders.has(request.id)) continue;
            activeReaders.delete(request.id);
            request.status = "released";
            if (activeReaders.size === 0 && waitingWriters.length > 0) {
                const next = waitingWriters.shift()!;
                grant(next);
                line = 5;
                description = `Reader ${request.id} releases; the last reader leaves, so writer ${next} is granted.`;
            } else {
                line = 3;
                description = `Reader ${request.id} releases; ${activeReaders.size} reader(s) remain.`;
            }
        } else {
            if (activeWriter !== request.id) continue;
            activeWriter = null;
            request.status = "released";
            if (waitingWriters.length > 0) {
                const next = waitingWriters.shift()!;
                grant(next);
                line = 4;
                description = `Writer ${request.id} releases; waiting writer ${next} is granted next.`;
            } else if (waitingReaders.length > 0) {
                const woke: string[] = [];
                while (waitingReaders.length > 0) {
                    const next = waitingReaders.shift()!;
                    grant(next);
                    woke.push(next);
                }
                line = 5;
                description = `Writer ${request.id} releases; readers ${woke.join(", ")} are all granted.`;
            } else {
                line = 4;
                description = `Writer ${request.id} releases; the lock is now free.`;
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells(requests, request.id),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: meta(parsed.action === "+" ? "arrive" : "release", raw),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(requests, null),
        edges: [],
        description: `Done: grant history ${grants.join(" -> ") || "none"}; ${activeReaders.size} reader(s) and ${activeWriter ?? "no"} writer still hold the lock.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("done", null),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Readers can share the resource, but a writer needs it alone. Writer preference means that once a writer is queued, new readers wait behind it, so a busy read stream cannot lock the writer out forever. The cost is that readers may wait longer than they strictly need to.",
        invariants: [
            "No reader and writer hold the lock at the same time.",
            "At most one writer is active.",
            "While a writer waits, no newly arriving reader is granted.",
        ],
        correctness:
            "A writer is granted only when there are no active readers and no active writer, and a reader only when no writer is active and none is waiting. Releases hand the lock to a waiting writer first, and only when no writer waits do all waiting readers wake together. These rules preserve mutual exclusion between the two classes and guarantee that each waiting writer is eventually served, because the set of readers is finite and no new reader can jump ahead of it.",
        complexityRationale:
            "Each event updates a few sets and queues in constant time, so n events take O(n) time. The request cells and the grant history store one entry per event, giving O(n) space.",
        uses: [
            "Protecting configuration or index structures with many readers",
            "Teaching fairness trade-offs in concurrent data structures",
            "Modeling database lock managers that mix shared and exclusive modes",
        ],
        references: [
            "Courtois, Heymans, and Parnas, Concurrent Control with Readers and Writers, 1971",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 8",
        ],
        workedExample:
            "Two readers enter. A writer and a third reader then arrive and both wait. When the two readers leave, the writer goes first; a second writer that arrived meanwhile also goes before the queued reader. Only after both writers finish is the third reader granted.",
    },
    id: "readers-writers-lock",
    name: "Readers-Writers Lock",
    category: "production-systems",
    complexity: { time: "O(n) events", space: "O(n)" },
    defaultInput: {
        events: ["R1+", "R2+", "W1+", "R3+", "R1-", "R2-", "W2+", "W1-", "W2-", "R3-"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with no readers, no writer, and empty wait queues",
        "on a reader arrival: enter if no writer is active or waiting, otherwise wait",
        "on a writer arrival: enter if the lock is free, otherwise wait",
        "on a reader release: grant a waiting writer when the last reader leaves",
        "on a writer release: grant a waiting writer, otherwise all waiting readers",
        "grant transitions never mix readers with a writer",
        "done: report the grant history and the final state",
    ],
};

export default module;
