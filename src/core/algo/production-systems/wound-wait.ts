/**
 * wound-wait.ts - Wound-Wait Deadlock Prevention
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wound-wait avoids deadlock by giving every transaction a fixed timestamp,
 * where smaller means older. When a transaction requests a lock held by
 * another, the older one wins: an older requester wounds the younger holder,
 * which aborts and releases everything; a younger requester waits. Wait-for
 * edges therefore always run from younger to older, so a cycle would need a
 * strictly increasing then decreasing chain of timestamps, which is impossible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * t) for r requests over t transactions   Space: O(r + t)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per transaction with its timestamp, status, and held locks.
 *   - Wounded holders turn red; waiters are highlighted.
 *   - The final frame reports the wait-for direction invariant.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

export interface LockOp {
    type: "lock" | "release";
    txn: string;
    resource: string;
}

export interface WoundWaitEvent {
    opIndex: number;
    codeLine: number;
    action: string;
    txn: string;
    resource: string;
    victim: string | null;
    grants: Array<{ resource: string; txn: string }>;
    owners: Record<string, string | null>;
    waiters: Record<string, string[]>;
    status: Record<string, "running" | "waiting" | "aborted">;
    held: Record<string, string[]>;
}

/** Run wound-wait over a request stream and record every decision. */
export function simulateWoundWait(ops: LockOp[], transactionOrder: string[]): WoundWaitEvent[] {
    const order =
        transactionOrder.length > 0 ? transactionOrder : [...new Set(ops.map((op) => op.txn))];
    const timestamps = new Map(order.map((txn, index) => [txn, index + 1]));
    const resources = [...new Set(ops.map((op) => op.resource))];
    const owners = new Map<string, string | null>(resources.map((resource) => [resource, null]));
    const waits = new Map<string, string[]>(resources.map((resource) => [resource, []]));
    const held = new Map<string, string[]>(order.map((txn) => [txn, []]));
    const status = new Map<string, "running" | "waiting" | "aborted">(
        order.map((txn) => [txn, "running"]),
    );
    const events: WoundWaitEvent[] = [];

    const snapshot = () => ({
        owners: Object.fromEntries(owners),
        waiters: Object.fromEntries([...waits].map(([resource, queue]) => [resource, [...queue]])),
        status: Object.fromEntries(status),
        held: Object.fromEntries([...held].map(([txn, locks]) => [txn, [...locks]])),
    });

    const emit = (
        opIndex: number,
        codeLine: number,
        action: string,
        txn: string,
        resource: string,
        victim: string | null,
        grants: Array<{ resource: string; txn: string }>,
    ): void => {
        events.push({ opIndex, codeLine, action, txn, resource, victim, grants, ...snapshot() });
    };

    /** Hand each free resource to its oldest queued waiter. */
    const grantWaiters = (freed: string[]): Array<{ resource: string; txn: string }> => {
        const grants: Array<{ resource: string; txn: string }> = [];
        for (const resource of freed) {
            const queue = waits.get(resource) ?? [];
            if ((owners.get(resource) ?? null) !== null || queue.length === 0) continue;
            queue.sort((a, b) => (timestamps.get(a) ?? 0) - (timestamps.get(b) ?? 0));
            const next = queue.shift();
            if (!next) continue;
            owners.set(resource, next);
            held.get(next)?.push(resource);
            status.set(next, "running");
            grants.push({ resource, txn: next });
        }
        return grants;
    };

    ops.forEach((op, opIndex) => {
        if (op.type === "release") {
            if (owners.get(op.resource) === op.txn) {
                owners.set(op.resource, null);
                held.set(
                    op.txn,
                    (held.get(op.txn) ?? []).filter((resource) => resource !== op.resource),
                );
                status.set(op.txn, "running");
                emit(
                    opIndex,
                    6,
                    "released",
                    op.txn,
                    op.resource,
                    null,
                    grantWaiters([op.resource]),
                );
            } else {
                emit(opIndex, 6, "release-ignored", op.txn, op.resource, null, []);
            }
            return;
        }

        if (status.get(op.txn) === "waiting") return;
        if (status.get(op.txn) === "aborted") status.set(op.txn, "running");

        const owner = owners.get(op.resource) ?? null;
        if (owner === null || owner === op.txn) {
            if (owner === null && !(held.get(op.txn) ?? []).includes(op.resource)) {
                owners.set(op.resource, op.txn);
                held.get(op.txn)?.push(op.resource);
            }
            status.set(op.txn, "running");
            emit(
                opIndex,
                2,
                owner === op.txn ? "reentrant" : "granted",
                op.txn,
                op.resource,
                null,
                [],
            );
            return;
        }

        const requester = timestamps.get(op.txn) ?? 0;
        const holder = timestamps.get(owner) ?? 0;
        if (requester < holder) {
            emit(opIndex, 3, "wounds", op.txn, op.resource, owner, []);
            const freed = [...(held.get(owner) ?? [])];
            held.set(owner, []);
            for (const resource of freed) owners.set(resource, null);
            for (const queue of waits.values()) {
                const index = queue.indexOf(owner);
                if (index >= 0) queue.splice(index, 1);
            }
            status.set(owner, "aborted");
            const grants = grantWaiters(freed.filter((resource) => resource !== op.resource));
            emit(opIndex, 4, "victim-aborts", op.txn, op.resource, owner, grants);
            owners.set(op.resource, op.txn);
            held.get(op.txn)?.push(op.resource);
            status.set(op.txn, "running");
            emit(opIndex, 2, "granted-after-wound", op.txn, op.resource, null, []);
            return;
        }

        const queue = waits.get(op.resource) ?? [];
        if (!queue.includes(op.txn)) queue.push(op.txn);
        waits.set(op.resource, queue);
        status.set(op.txn, "waiting");
        emit(opIndex, 5, "waits", op.txn, op.resource, owner, []);
    });

    return events;
}

const COLUMNS = ["timestamp", "status", "held"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ops?: LockOp[]; transactions?: string[] } | null) ?? {};
    const ops: LockOp[] =
        Array.isArray(task.ops) && task.ops.length > 0
            ? task.ops
            : [
                  { type: "lock", txn: "T2", resource: "R" },
                  { type: "lock", txn: "T1", resource: "R" },
                  { type: "lock", txn: "T3", resource: "R" },
                  { type: "lock", txn: "T1", resource: "S" },
                  { type: "release", txn: "T1", resource: "R" },
                  { type: "lock", txn: "T2", resource: "S" },
                  { type: "release", txn: "T1", resource: "S" },
                  { type: "release", txn: "T3", resource: "R" },
              ];
    const transactions =
        Array.isArray(task.transactions) && task.transactions.length > 0
            ? task.transactions
            : ["T1", "T2", "T3"];
    const events = simulateWoundWait(ops, transactions);
    const rows = transactions.length;

    const entities = (event: WoundWaitEvent | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        transactions.forEach((txn, row) => {
            const status = event?.status[txn] ?? "running";
            const locks = event?.held[txn] ?? [];
            const values: Array<[string, string, EntityState]> = [
                [
                    `ts ${transactions.indexOf(txn) + 1}`,
                    String(transactions.indexOf(txn) + 1),
                    "idle",
                ],
                [
                    `${status}`,
                    status,
                    status === "aborted" ? "error" : status === "waiting" ? "comparing" : "sorted",
                ],
                [
                    locks.length > 0 ? locks.join(",") : "-",
                    locks.join(","),
                    locks.length > 0 ? "active" : "idle",
                ],
            ];
            values.forEach(([label, value, state], col) => {
                out.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: `${COLUMNS[col]} ${label}`,
                    value,
                    state: event?.victim === txn ? "error" : state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, txn },
                });
            });
        });
        return out;
    };

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        event: WoundWaitEvent | null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(event),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows,
                cols: COLUMNS.length,
                action: event?.action ?? "init",
                txn: event?.txn ?? "",
                resource: event?.resource ?? "",
                victim: event?.victim ?? "",
                owners: event
                    ? Object.entries(event.owners)
                          .map(([resource, owner]) => `${resource}:${owner ?? "-"}`)
                          .join(" ")
                    : "",
                waiters: event
                    ? Object.entries(event.waiters)
                          .map(([resource, queue]) => `${resource}:${queue.join("/") || "-"}`)
                          .join(" ")
                    : "",
                grants: event ? event.grants.map((grant) => `${grant.resource}->${grant.txn}`) : [],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Transactions ${transactions.join(", ")} receive fixed timestamps; smaller is older.`,
        null,
    );
    yield push(1, "Process the stream of lock and release requests in order.", null);

    const ACTION_TEXT: Record<string, string> = {
        granted: "is free, so it is granted",
        reentrant: "is already held by the requester, so it is granted again",
        "granted-after-wound": "is handed to the older requester after the wound",
        wounds: "is held by a younger transaction, so the requester wounds it",
        "victim-aborts": "the wounded holder aborts and releases its locks",
        waits: "is held by an older transaction, so the requester waits",
        released: "is released",
        "release-ignored": "was not held by the releaser, so nothing changes",
    };

    for (const event of events) {
        const detail = ACTION_TEXT[event.action] ?? event.action;
        const grants =
            event.grants.length > 0
                ? ` Grants: ${event.grants.map((grant) => `${grant.resource} to ${grant.txn}`).join(", ")}.`
                : "";
        yield push(
            event.codeLine,
            `${event.txn} requests ${event.resource}, which ${detail}.${grants}`,
            event,
            {
                opIndex: event.opIndex,
            },
        );
    }

    const final = events[events.length - 1];
    yield push(
        7,
        "Done: every wait-for edge points from a younger to an older transaction, so no cycle can form.",
        final ?? null,
        {
            done: true,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Deadlock happens when transactions wait on each other in a cycle. Wound-wait breaks the symmetry with age: if you are older, you preempt the holder; if you are younger, you wait. Waiting is only ever allowed toward an older transaction, so following wait edges always increases seniority and can never come back around.",
        invariants: [
            "Timestamps never change, even after a transaction aborts and restarts.",
            "A resource has at most one owner.",
            "Every wait-for edge goes from a younger transaction to an older one.",
            "An aborted transaction holds no locks.",
        ],
        correctness:
            "Suppose a wait-for cycle existed. Along each edge the waiter is younger than the holder, so traversing the cycle would strictly increase timestamp at every step and return to the start with a larger timestamp than itself, a contradiction. Wounding preserves mutual exclusion because the victim's locks are released before the requester takes the contested one, and the requester is older than every remaining waiter, so future edges also point from younger to older. Therefore the system never deadlocks.",
        complexityRationale:
            "Each request touches a constant number of maps, and an abort scans the wait queues and the victim's held locks, so the total is proportional to requests times transactions in the worst case. The event log stores one snapshot per decision.",
        uses: [
            "Database lock managers choosing a deadlock-prevention policy",
            "Distributed transactions with globally ordered timestamps",
            "Teaching prevention versus detection and avoidance",
        ],
        references: [
            "Rosenkrantz, Stearns and Lewis, System Level Concurrency Control for Distributed Database Systems, 1978",
            "Bernstein and Goodman, Concurrency Control in Distributed Database Systems, 1981",
        ],
        workedExample:
            "T1 is older than T2. If T2 holds R and T1 asks for it, T1 wounds T2: T2 aborts and T1 takes R. If instead T2 asks for a lock held by T1, T2 waits, because it is younger. The wait edge T2 to T1 increases seniority and cannot be part of a cycle.",
    },
    id: "wound-wait",
    name: "Wound-Wait Deadlock Prevention",
    category: "production-systems",
    complexity: { time: "O(r * t)", space: "O(r + t)" },
    defaultInput: { transactions: ["T1", "T2", "T3"] },
    visualType: "grid",
    run,
    pseudocode: [
        "give each transaction a fixed timestamp, older is smaller",
        "process the stream of lock and release requests",
        "if the lock is free, grant it to the requester",
        "if the requester is older than the holder, wound the holder",
        "the wounded holder aborts and releases all its locks",
        "if the requester is younger, it waits for the older holder",
        "when a lock is released, grant it to the oldest waiter",
        "done: no wait-for cycle can form",
    ],
};

export default module;
