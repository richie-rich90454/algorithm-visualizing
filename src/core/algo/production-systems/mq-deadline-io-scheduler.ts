/**
 * mq-deadline-io-scheduler.ts - Multi-Queue Deadline I/O Scheduler
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MQ-Deadline gives every hardware queue its own pair of deadline-ordered
 * request trees, one for reads and one for writes. A request is assigned to a
 * queue by its block sector, stamped with a deadline (short for reads, long for
 * writes), and dispatched in a fixed priority order: expired requests first by
 * earliest deadline, then pending reads before pending writes, and within an
 * operation the earliest deadline wins. This teaching model keeps the pending
 * requests in an array and scans them, so it shows the policy without the
 * red-black trees a production kernel uses.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n requests with a linear scan per dispatch
 *   Space: O(n) for the request table and the queues
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per hardware queue, plus a final row for completed requests.
 *   - Expired requests are red, the chosen request is yellow, and served
 *     requests turn green.
 *   - meta reports the dispatch time, pending order, and completion order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Op = "read" | "write";

interface Request {
    index: number;
    op: Op;
    sector: number;
    arrival: number;
    deadline: number;
    queue: number;
}

/** Lexicographic comparison of two priority keys. */
function compareKeys(a: number[], b: number[]): number {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

/** Priority key: expired first, then deadline for expired, then reads, then deadline. */
function priorityKey(request: Request, time: number): number[] {
    const expired = request.deadline <= time ? 0 : 1;
    const opRank = request.op === "read" ? 0 : 1;
    return [
        expired,
        expired === 0 ? request.deadline : opRank,
        opRank,
        request.deadline,
        request.queue,
        request.arrival,
        request.index,
    ];
}

function makeCells(
    requests: Request[],
    pending: Set<number>,
    served: number[],
    chosen: number,
    time: number,
    queues: number,
): VisualEntity[] {
    return requests.map((request) => {
        const doneAt = served.indexOf(request.index);
        const isPending = pending.has(request.index);
        const expired = isPending && request.deadline <= time;
        let state: EntityState;
        if (doneAt >= 0) state = "sorted";
        else if (request.index === chosen) state = "active";
        else if (expired) state = "error";
        else if (isPending) state = "visited";
        else state = "unvisited";
        return {
            id: `req-${request.index}`,
            type: "cell" as const,
            label: `${request.op === "read" ? "R" : "W"}${request.sector}/d${request.deadline}`,
            value: request.sector,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: doneAt >= 0 ? queues : request.queue,
                col: doneAt >= 0 ? doneAt : request.index,
                queue: request.queue,
                deadline: request.deadline,
                arrival: request.arrival,
                op: request.op,
                served: doneAt >= 0,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            queues?: number;
            readTimeout?: number;
            writeTimeout?: number;
            requests?: Array<{ op?: string; sector?: number; arrival?: number; deadline?: number }>;
        } | null) ?? {};
    const queueCount =
        typeof task.queues === "number" && Number.isFinite(task.queues)
            ? Math.max(1, Math.min(4, Math.floor(task.queues)))
            : 3;
    const readTimeout =
        typeof task.readTimeout === "number" && Number.isFinite(task.readTimeout)
            ? Math.max(1, Math.floor(task.readTimeout))
            : 3;
    const writeTimeout =
        typeof task.writeTimeout === "number" && Number.isFinite(task.writeTimeout)
            ? Math.max(readTimeout, Math.floor(task.writeTimeout))
            : 12;
    const rawRequests =
        Array.isArray(task.requests) && task.requests.length > 0
            ? task.requests.slice(0, 32)
            : [
                  { op: "read", sector: 4, arrival: 0 },
                  { op: "write", sector: 6, arrival: 0 },
                  { op: "read", sector: 10, arrival: 0 },
                  { op: "read", sector: 14, arrival: 0 },
                  { op: "read", sector: 22, arrival: 0 },
                  { op: "write", sector: 12, arrival: 1 },
                  { op: "read", sector: 18, arrival: 1 },
                  { op: "write", sector: 16, arrival: 2 },
                  { op: "read", sector: 20, arrival: 2 },
              ];
    const requests: Request[] = rawRequests.map((item, index) => {
        const op: Op = item?.op === "write" ? "write" : "read";
        const sector =
            typeof item?.sector === "number" && Number.isFinite(item.sector)
                ? Math.max(0, Math.floor(item.sector))
                : index * 4;
        const arrival =
            typeof item?.arrival === "number" && Number.isFinite(item.arrival)
                ? Math.max(0, Math.floor(item.arrival))
                : 0;
        const deadline =
            typeof item?.deadline === "number" && Number.isFinite(item.deadline)
                ? Math.floor(item.deadline)
                : arrival + (op === "read" ? readTimeout : writeTimeout);
        return { index, op, sector, arrival, deadline, queue: sector % queueCount };
    });

    const pending = new Set<number>();
    const served: number[] = [];
    const completion = new Map<number, number>();
    let time = Math.min(...requests.map((request) => request.arrival));
    let admitted = 0;
    const ordered = [...requests].sort((a, b) => a.arrival - b.arrival || a.index - b.index);

    let step = 0;
    const meta = (
        chosen: number,
        expired: number[],
        extra: Record<string, number | string | boolean | number[]> = {},
    ) => ({
        rows: queueCount + 1,
        cols: requests.length,
        queues: queueCount,
        time,
        pending: [...pending].sort((a, b) =>
            compareKeys(priorityKey(requests[a]!, time), priorityKey(requests[b]!, time)),
        ),
        served: [...served],
        chosen,
        expired,
        completion: [...completion.entries()]
            .sort((a, b) => a[1] - b[1])
            .map(([index, at]) => `${index}@${at}`),
        ...extra,
    });

    const snap = (
        description: string,
        line: number,
        chosen: number,
        expired: number[],
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: 0,
        entities: makeCells(requests, pending, served, chosen, time, queueCount),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: meta(chosen, expired, extra),
    });

    const emit = (frame: VisualFrame): VisualFrame => {
        frame.stepNumber = step;
        step += 1;
        return frame;
    };

    yield emit(
        snap(
            `Start with ${queueCount} hardware queue(s); reads time out after ${readTimeout} and writes after ${writeTimeout} ticks.`,
            0,
            -1,
            [],
        ),
    );

    while (served.length < requests.length) {
        const arrivals: number[] = [];
        while (admitted < ordered.length && ordered[admitted]!.arrival <= time) {
            const request = ordered[admitted]!;
            pending.add(request.index);
            arrivals.push(request.index);
            admitted += 1;
        }
        if (arrivals.length > 0) {
            yield emit(
                snap(
                    `Insert ${arrivals.length} arriving request(s) into their sector queues: ${arrivals.join(", ")}.`,
                    1,
                    -1,
                    [],
                ),
            );
        }
        if (pending.size === 0) {
            const next = ordered[admitted]?.arrival ?? time;
            time = Math.max(time, next);
            yield emit(snap(`No pending request; idle until time ${time}.`, 4, -1, []));
            continue;
        }

        const pendingList = [...pending].map((index) => requests[index]!);
        const expired = pendingList
            .filter((request) => request.deadline <= time)
            .map((request) => request.index)
            .sort((a, b) =>
                compareKeys(priorityKey(requests[a]!, time), priorityKey(requests[b]!, time)),
            );
        yield emit(
            snap(
                expired.length > 0
                    ? `${expired.length} request(s) have passed their deadline: ${expired.join(", ")}.`
                    : `No request has passed its deadline at time ${time}.`,
                2,
                -1,
                expired,
                { expiredCount: expired.length },
            ),
        );

        let chosen: Request;
        if (expired.length > 0) {
            chosen = [...expired]
                .map((index) => requests[index]!)
                .sort((a, b) => compareKeys(priorityKey(a, time), priorityKey(b, time)))[0]!;
            yield emit(
                snap(
                    `Serve expired request ${chosen.index} (${chosen.op} ${chosen.sector}) with the earliest deadline.`,
                    3,
                    chosen.index,
                    expired,
                ),
            );
        } else {
            const reads = pendingList.filter((request) => request.op === "read");
            const readPool = reads.length > 0 ? reads : pendingList;
            yield emit(
                snap(
                    reads.length > 0
                        ? `No deadline expired, so prefer one of the ${reads.length} pending read(s).`
                        : `No deadline expired and no read is pending, so consider the writes.`,
                    3,
                    -1,
                    [],
                    { readPool: readPool.map((request) => request.index) },
                ),
            );
            chosen = [...readPool].sort((a, b) =>
                compareKeys(priorityKey(a, time), priorityKey(b, time)),
            )[0]!;
            yield emit(
                snap(
                    `Among the same operation, request ${chosen.index} has the earliest deadline ${chosen.deadline}.`,
                    3,
                    chosen.index,
                    [],
                ),
            );
        }

        pending.delete(chosen.index);
        served.push(chosen.index);
        completion.set(chosen.index, time);
        yield emit(
            snap(
                `Dispatch ${chosen.index} from queue ${chosen.queue}; completed at time ${time}.`,
                4,
                chosen.index,
                [],
            ),
        );
        time += 1;
        yield emit(snap(`Time advances to ${time}.`, 4, -1, []));
    }

    yield emit(snap(`Done: all ${requests.length} request(s) served exactly once.`, 5, -1, []));
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give each disk queue two deadline-ordered lines, one for reads and one for writes. Reads get short deadlines because a blocked process waits on them; writes can wait longer. At every dispatch, anything already past its deadline goes first, then reads are drained before writes, and each group is served in deadline order.",
        invariants: [
            "A request is dispatched exactly once and never after it is removed.",
            "Any expired request is dispatched before any request that is not expired.",
            "With no expired request, a pending read is dispatched before a pending write.",
            "Within the same expiration class and operation, the earliest deadline goes first.",
        ],
        correctness:
            "The priority key totally orders pending requests, so each dispatch removes its minimum and the served list grows by one. Expiration is checked against the current time, which only increases, so a request can only move earlier in the order, never later. Every request is eventually admitted and eventually chosen because the pending set is finite and time advances after each dispatch.",
        complexityRationale:
            "This model scans all pending requests to build the priority order, so n dispatches cost O(n^2) time; the production scheduler keeps red-black trees per queue for O(n log n). Storing every request and its completion takes O(n) space.",
        uses: [
            "The Linux block layer default for many multi-queue storage devices",
            "Balancing read latency against write throughput on NVMe and SATA disks",
            "Teaching deadline scheduling with multiple hardware queues",
        ],
        references: [
            "Axboe, Linux block layer mq-deadline scheduler documentation",
            "Corbet, The multi-queue block layer, LWN.net, 2013",
        ],
        workedExample:
            "With a read deadline of 4 and a write deadline of 12, a read that arrives at time 0 expires at time 4 and jumps ahead of waiting writes. If no read is pending, writes are served by earliest deadline. The completed row shows the dispatch order for the default eight requests.",
    },
    id: "mq-deadline-io-scheduler",
    name: "MQ-Deadline I/O Scheduler",
    category: "production-systems",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        queues: 3,
        readTimeout: 3,
        writeTimeout: 12,
        requests: [
            { op: "read", sector: 4, arrival: 0 },
            { op: "write", sector: 6, arrival: 0 },
            { op: "read", sector: 10, arrival: 0 },
            { op: "read", sector: 14, arrival: 0 },
            { op: "read", sector: 22, arrival: 0 },
            { op: "write", sector: 12, arrival: 1 },
            { op: "read", sector: 18, arrival: 1 },
            { op: "write", sector: 16, arrival: 2 },
            { op: "read", sector: 20, arrival: 2 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize one deadline queue per hardware queue",
        "insert each arriving request into its queue by sector",
        "at each dispatch, mark requests whose deadline has passed",
        "serve the expired request with the earliest deadline first; otherwise prefer a pending read over a pending write and, among the same operation, serve the earliest deadline",
        "remove the chosen request, record its completion, and advance time to admit newly arrived requests",
        "done: every request is served exactly once",
    ],
};

export default module;
