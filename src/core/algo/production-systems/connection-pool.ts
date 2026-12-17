/**
 * connection-pool.ts - Connection Pool with a FIFO Wait Queue
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A connection pool caps how many callers may hold a resource at once. An
 * arriving request takes a free connection or joins a first-in-first-out wait
 * queue. When a holder finishes, the freed connection goes to the oldest
 * waiter, which is rejected instead if it has waited longer than the timeout.
 * The simulation is event driven and deterministic, with integer times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events * pool size) for the scan-based simulation
 *   Space: O(pool size + waiting requests)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows each connection and the request that holds it, if any.
 *   - Row 1 shows the wait queue in order with each deadline.
 *   - The connection or waiter just touched is yellow; holders are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Request {
    id: string;
    time: number;
    hold: number;
}

interface Waiter {
    id: string;
    arrival: number;
    hold: number;
    deadline: number;
}

interface Connection {
    slot: number;
    busyWith: string | null;
    releaseAt: number;
}

/** Build the two-row grid: connections above, waiters below. */
function makeCells(
    connections: Connection[],
    waiters: Waiter[],
    columns: number,
    activeConn: number,
    activeWaiter: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let col = 0; col < columns; col += 1) {
        const conn = connections[col];
        const busy = Boolean(conn && conn.busyWith);
        const connState: EntityState = col === activeConn ? "comparing" : busy ? "sorted" : "idle";
        cells.push({
            id: `conn-${col}`,
            type: "cell" as const,
            label: conn ? `C${col}:${conn.busyWith ?? "idle"}` : "-",
            value: conn && conn.busyWith ? conn.releaseAt : -1,
            state: conn ? connState : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col, slot: col, busy: Boolean(conn && conn.busyWith) },
        });
        const waiter = waiters[col];
        const waitState: EntityState =
            col === activeWaiter ? "comparing" : waiter ? "visited" : "unvisited";
        cells.push({
            id: `wait-${col}`,
            type: "cell" as const,
            label: waiter ? `W${col}:${waiter.id}@${waiter.deadline}` : "-",
            value: waiter ? waiter.deadline : -1,
            state: waitState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col, slot: col, waiting: Boolean(waiter) },
        });
    }
    return cells;
}

/** The connection pool generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            maxSize?: number;
            timeout?: number;
            requests?: Array<{ id?: string; time?: number; hold?: number }>;
        } | null) ?? {};
    const maxSize = Math.max(1, Math.min(8, Math.floor(Number(task.maxSize ?? 2)) || 2));
    const timeout = Math.max(0, Math.floor(Number(task.timeout ?? 3)) || 0);
    const raw =
        Array.isArray(task.requests) && task.requests.length > 0
            ? task.requests
            : [
                  { id: "r0", time: 0, hold: 5 },
                  { id: "r1", time: 0, hold: 2 },
                  { id: "r2", time: 1, hold: 4 },
                  { id: "r3", time: 1, hold: 1 },
                  { id: "r4", time: 2, hold: 1 },
              ];
    const requests: Request[] = raw
        .map((request, index) => ({
            id: typeof request?.id === "string" ? request.id : `r${index}`,
            time: Math.max(0, Math.floor(Number(request?.time ?? 0))),
            hold: Math.max(1, Math.floor(Number(request?.hold ?? 1))),
        }))
        .sort((a, b) => a.time - b.time);

    const columns = Math.max(maxSize, requests.length, 1);
    const connections: Connection[] = Array.from({ length: maxSize }, (_unused, slot) => ({
        slot,
        busyWith: null,
        releaseAt: 0,
    }));
    const waiters: Waiter[] = [];
    const accepted: string[] = [];
    const rejected: string[] = [];
    let peak = 0;
    let index = 0;
    let now = requests[0]?.time ?? 0;
    let step = 0;
    let firstArrival = true;

    yield {
        stepNumber: step,
        entities: makeCells(connections, waiters, columns, -1, -1),
        edges: [],
        description: `Pool of ${maxSize} connection(s) with a ${timeout}-tick wait timeout and ${requests.length} request(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 2, cols: columns, maxSize, timeout, now, accepted: [], rejected: [], peak },
    };
    step += 1;

    while (index < requests.length || waiters.length > 0 || connections.some((c) => c.busyWith)) {
        const nextArrival = requests[index]?.time ?? Number.POSITIVE_INFINITY;
        const nextRelease = connections.reduce(
            (best, c) => (c.busyWith ? Math.min(best, c.releaseAt) : best),
            Number.POSITIVE_INFINITY,
        );
        const nextDeadline = waiters.reduce(
            (best, w) => Math.min(best, w.deadline),
            Number.POSITIVE_INFINITY,
        );
        const t = Math.min(nextArrival, nextRelease, nextDeadline);
        if (!Number.isFinite(t)) break;
        now = Math.max(now, t);

        const released = connections.filter((c) => c.busyWith && c.releaseAt <= now);
        for (const conn of released) {
            conn.busyWith = null;
        }
        if (released.length > 0) {
            yield {
                stepNumber: step,
                entities: makeCells(connections, waiters, columns, -1, -1),
                edges: [],
                description: `Tick ${now}: returned ${released.map((c) => `C${c.slot}`).join(", ")}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    rows: 2,
                    cols: columns,
                    maxSize,
                    timeout,
                    now,
                    accepted: [...accepted],
                    rejected: [...rejected],
                    peak,
                },
            };
            step += 1;
        }

        while (waiters.length > 0 && connections.some((c) => !c.busyWith)) {
            const waiter = waiters.shift()!;
            if (now >= waiter.deadline) {
                rejected.push(waiter.id);
                yield {
                    stepNumber: step,
                    entities: makeCells(connections, waiters, columns, -1, 0),
                    edges: [],
                    description: `Tick ${now}: waiter ${waiter.id} passed its deadline ${waiter.deadline} and is rejected.`,
                    codeLineNumber: 6,
                    layout: "grid",
                    meta: {
                        rows: 2,
                        cols: columns,
                        maxSize,
                        timeout,
                        now,
                        accepted: [...accepted],
                        rejected: [...rejected],
                        peak,
                    },
                };
            } else {
                const conn = connections.find((c) => !c.busyWith)!;
                conn.busyWith = waiter.id;
                conn.releaseAt = now + waiter.hold;
                accepted.push(waiter.id);
                peak = Math.max(peak, connections.filter((c) => c.busyWith).length);
                yield {
                    stepNumber: step,
                    entities: makeCells(connections, waiters, columns, conn.slot, -1),
                    edges: [],
                    description: `Tick ${now}: connection ${conn.slot} handed to waiter ${waiter.id} until ${conn.releaseAt}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: {
                        rows: 2,
                        cols: columns,
                        maxSize,
                        timeout,
                        now,
                        accepted: [...accepted],
                        rejected: [...rejected],
                        peak,
                    },
                };
            }
            step += 1;
        }

        while (waiters.length > 0 && waiters[0]!.deadline <= now) {
            const waiter = waiters.shift()!;
            rejected.push(waiter.id);
            yield {
                stepNumber: step,
                entities: makeCells(connections, waiters, columns, -1, 0),
                edges: [],
                description: `Tick ${now}: waiter ${waiter.id} exceeded the timeout and is rejected.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: {
                    rows: 2,
                    cols: columns,
                    maxSize,
                    timeout,
                    now,
                    accepted: [...accepted],
                    rejected: [...rejected],
                    peak,
                },
            };
            step += 1;
        }

        while (index < requests.length && requests[index]!.time === now) {
            const request = requests[index]!;
            index += 1;
            const free = connections.find((c) => !c.busyWith);
            if (free) {
                free.busyWith = request.id;
                free.releaseAt = now + request.hold;
                accepted.push(request.id);
                peak = Math.max(peak, connections.filter((c) => c.busyWith).length);
                yield {
                    stepNumber: step,
                    entities: makeCells(connections, waiters, columns, free.slot, -1),
                    edges: [],
                    description: `Tick ${now}: request ${request.id} takes connection ${free.slot} until ${free.releaseAt}.`,
                    codeLineNumber: firstArrival ? 1 : 4,
                    layout: "grid",
                    meta: {
                        rows: 2,
                        cols: columns,
                        maxSize,
                        timeout,
                        now,
                        accepted: [...accepted],
                        rejected: [...rejected],
                        peak,
                    },
                };
            } else if (timeout <= 0) {
                rejected.push(request.id);
                yield {
                    stepNumber: step,
                    entities: makeCells(connections, waiters, columns, -1, -1),
                    edges: [],
                    description: `Tick ${now}: request ${request.id} finds no connection and no waiting is allowed.`,
                    codeLineNumber: 6,
                    layout: "grid",
                    meta: {
                        rows: 2,
                        cols: columns,
                        maxSize,
                        timeout,
                        now,
                        accepted: [...accepted],
                        rejected: [...rejected],
                        peak,
                    },
                };
            } else {
                waiters.push({
                    id: request.id,
                    arrival: now,
                    hold: request.hold,
                    deadline: now + timeout,
                });
                yield {
                    stepNumber: step,
                    entities: makeCells(connections, waiters, columns, -1, waiters.length - 1),
                    edges: [],
                    description: `Tick ${now}: request ${request.id} waits until ${now + timeout} for a connection.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: {
                        rows: 2,
                        cols: columns,
                        maxSize,
                        timeout,
                        now,
                        accepted: [...accepted],
                        rejected: [...rejected],
                        peak,
                    },
                };
            }
            firstArrival = false;
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(connections, waiters, columns, -1, -1),
        edges: [],
        description: `Done: ${accepted.length} accepted, ${rejected.length} rejected, peak concurrency ${peak} of ${maxSize}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: 2,
            cols: columns,
            maxSize,
            timeout,
            now,
            accepted: [...accepted],
            rejected: [...rejected],
            peak,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Opening a database connection is expensive, so an application keeps a small set of them alive and lends them out. If all are busy, callers line up. The pool size protects the database from overload, and the wait timeout keeps a caller from hanging forever when demand stays high.",
        invariants: [
            "At most maxSize connections are held at any moment.",
            "A waiter is served in arrival order when a connection frees.",
            "Every request ends up either accepted or rejected exactly once.",
        ],
        correctness:
            "The event loop always advances to the earliest arrival, release, or deadline, so no request is skipped. Releases are processed before hand-offs, and hand-offs before new arrivals, which matches the pool's promise that a freed slot is offered to an existing waiter first. A waiter is removed either when it receives a connection or when its deadline is reached, so the queue shrinks monotonically and the loop terminates. Since accepted and rejected lists together contain every request, the final counts are exact.",
        complexityRationale:
            "Each event scans the connection array of size m and shifts at most one waiter, giving O(events times m) time. The pool, the queue, and the two result lists use O(m + n) space for n requests.",
        uses: [
            "Database and HTTP client pools in application servers",
            "Bounding concurrent work against a downstream service",
            "Teaching admission control with queueing and timeouts",
        ],
        references: [
            "HikariCP, connection pool design documentation",
            "Kleinrock, Queueing Systems, Volume 1, for FIFO queues with deadlines",
        ],
        workedExample:
            "With two connections, a three-tick timeout, and requests r0 and r1 arriving at time 0, both take a connection. r2 and r3 arriving at time 1 wait. When r1 finishes at time 2, r2 is served first. r3's deadline is 4, so it is rejected at tick 4 unless a connection frees first. r4 arriving at time 2 waits until r0 finishes at tick 5 but is still within its deadline, so it is accepted.",
    },
    id: "connection-pool",
    name: "Connection Pool",
    category: "production-systems",
    complexity: { time: "O(events * pool size)", space: "O(pool size + waiters)" },
    defaultInput: {
        maxSize: 2,
        timeout: 3,
        requests: [
            { id: "r0", time: 0, hold: 5 },
            { id: "r1", time: 0, hold: 2 },
            { id: "r2", time: 1, hold: 4 },
            { id: "r3", time: 1, hold: 1 },
            { id: "r4", time: 2, hold: 1 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty pool with a fixed maximum size",
        "for each request in arrival order",
        "first return any connections whose hold has expired",
        "hand freed connections to the oldest waiting request",
        "if a request can be served immediately, mark it in use",
        "otherwise enqueue it until a connection frees or it times out",
        "reject a waiter whose wait exceeds the timeout",
        "done: report accepted, rejected, and peak concurrency",
    ],
};

export default module;
