/**
 * session-guarantees.ts - Client-Centric Session Guarantees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A replicated store can be eventually consistent, yet a single client session
 * still expects four guarantees: read-your-writes, monotonic reads, monotonic
 * writes, and writes-follow-reads. The session keeps two tokens, the version of
 * its last write and the version of its last read, and every operation must be
 * served by a replica at least as new as the stronger token. If the chosen
 * replica lags, the session waits while it is synchronized from the freshest
 * replica.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(ops * replicas) for the deterministic simulation
 *   Space: O(replicas) for the replica versions and values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero of the grid holds one cell per replica with its version and value.
 *   - Row one holds the write token, the read token, and the operation label.
 *   - The serving replica is yellow, a lagging replica is red, tokens are blue.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Operation {
    type: "write" | "read";
    value?: number;
    replica: number;
}

interface Replica {
    version: number;
    value: number;
}

function makeCells(
    replicas: Replica[],
    lastWrite: number,
    lastRead: number,
    active: number,
    opText: string,
    lagging: Set<number>,
): VisualEntity[] {
    const cells: VisualEntity[] = replicas.map((replica, index) => ({
        id: `replica-${index}`,
        type: "cell" as const,
        label: `R${index} v${replica.version}=${replica.value}`,
        value: replica.value,
        state: (index === active
            ? "comparing"
            : lagging.has(index)
              ? "error"
              : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, version: replica.version, value: replica.value },
    }));
    cells.push({
        id: "token-write",
        type: "cell",
        label: `write token ${lastWrite}`,
        value: lastWrite,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0, version: lastWrite },
    });
    cells.push({
        id: "token-read",
        type: "cell",
        label: `read token ${lastRead}`,
        value: lastRead,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 1, version: lastRead },
    });
    cells.push({
        id: "current-op",
        type: "cell",
        label: opText,
        value: opText,
        state: "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 2 },
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { replicas?: number; ops?: Operation[] } | null) ?? {};
    const replicaCount = Math.min(5, Math.max(2, Math.floor(task.replicas ?? 3)));
    const ops: Operation[] =
        Array.isArray(task.ops) && task.ops.length > 0
            ? task.ops.slice(0, 20).map((op) => ({
                  type: op.type === "write" ? "write" : "read",
                  value: Math.floor(Number(op.value ?? 0)),
                  replica: Math.max(
                      0,
                      Math.min(replicaCount - 1, Math.floor(Number(op.replica ?? 0))),
                  ),
              }))
            : [
                  { type: "write", value: 5, replica: 0 },
                  { type: "read", replica: 1 },
                  { type: "read", replica: 2 },
                  { type: "write", value: 9, replica: 2 },
                  { type: "write", value: 12, replica: 1 },
                  { type: "read", replica: 0 },
              ];

    const replicas: Replica[] = Array.from({ length: replicaCount }, () => ({
        version: 0,
        value: 0,
    }));
    let lastWrite = 0;
    let lastRead = 0;
    let globalVersion = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean>,
        active = -1,
        lagging: Set<number> = new Set(),
        opText = "-",
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(replicas, lastWrite, lastRead, active, opText, lagging),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        `Initialize ${replicaCount} empty replicas and a session whose write and read tokens are both zero.`,
        { phase: "init", replicas: replicaCount, lastWrite, lastRead },
    );

    const log: Array<{
        index: number;
        type: string;
        version: number;
        value: number;
        replica: number;
    }> = [];

    for (let index = 0; index < ops.length; index += 1) {
        const op = ops[index]!;
        const opText =
            op.type === "write"
                ? `W${index}(${op.value})@R${op.replica}`
                : `R${index}@R${op.replica}`;
        const required = Math.max(lastWrite, lastRead);
        yield frame(
            1,
            `Operation ${index + 1}: ${op.type} at replica ${op.replica} carries tokens write ${lastWrite} and read ${lastRead}, so it needs version at least ${required}.`,
            {
                phase: "announce",
                opIndex: index,
                required,
                lastWrite,
                lastRead,
                target: op.replica,
            },
            op.replica,
            new Set(),
            opText,
        );

        if (op.type === "read") {
            yield frame(
                2,
                `Read-your-writes check: the replica must be at least as new as the write token ${lastWrite}.`,
                { phase: "check-write-token", opIndex: index, required, lastWrite },
                op.replica,
                new Set(
                    replicas.map((r, i) => (r.version < lastWrite ? i : -1)).filter((i) => i >= 0),
                ),
                opText,
            );
            yield frame(
                3,
                `Monotonic reads check: the replica must not go backward past the read token ${lastRead}.`,
                { phase: "check-read-token", opIndex: index, required, lastRead },
                op.replica,
                new Set(
                    replicas.map((r, i) => (r.version < lastRead ? i : -1)).filter((i) => i >= 0),
                ),
                opText,
            );
        } else {
            yield frame(
                4,
                `Monotonic writes check: this write is ordered after the session's previous write, version ${lastWrite}.`,
                { phase: "check-write-order", opIndex: index, required, lastWrite },
                op.replica,
                new Set(),
                opText,
            );
            yield frame(
                5,
                `Writes-follow-reads check: a write placed after a read must be at least as new as version ${lastRead}.`,
                { phase: "check-read-order", opIndex: index, required, lastRead },
                op.replica,
                new Set(),
                opText,
            );
        }

        if (replicas[op.replica]!.version < required) {
            let freshest = 0;
            for (let i = 1; i < replicas.length; i += 1) {
                if (replicas[i]!.version > replicas[freshest]!.version) freshest = i;
            }
            const before = replicas[op.replica]!.version;
            replicas[op.replica] = { ...replicas[freshest]! };
            yield frame(
                6,
                `Replica ${op.replica} was at version ${before}, below ${required}; it waits while replica ${freshest} synchronizes it to version ${replicas[op.replica]!.version}.`,
                {
                    phase: "sync",
                    opIndex: index,
                    required,
                    from: freshest,
                    to: op.replica,
                    version: replicas[op.replica]!.version,
                },
                op.replica,
                new Set(),
                opText,
            );
        }

        let servedVersion = 0;
        let servedValue = 0;
        if (op.type === "read") {
            servedVersion = replicas[op.replica]!.version;
            servedValue = replicas[op.replica]!.value;
            lastRead = Math.max(lastRead, servedVersion);
        } else {
            globalVersion = Math.max(globalVersion, ...replicas.map((r) => r.version)) + 1;
            replicas[op.replica] = { version: globalVersion, value: op.value ?? 0 };
            servedVersion = globalVersion;
            servedValue = op.value ?? 0;
            lastWrite = globalVersion;
        }
        log.push({
            index,
            type: op.type,
            version: servedVersion,
            value: servedValue,
            replica: op.replica,
        });

        yield frame(
            op.type === "read" ? 2 : 4,
            op.type === "read"
                ? `Read served by replica ${op.replica} at version ${servedVersion}, returning ${servedValue}; the read token becomes ${lastRead}.`
                : `Write applied at replica ${op.replica} as version ${servedVersion}; the write token becomes ${lastWrite}.`,
            {
                phase: "apply",
                opIndex: index,
                type: op.type,
                version: servedVersion,
                value: servedValue,
                lastWrite,
                lastRead,
            },
            op.replica,
            new Set(),
            opText,
        );
    }

    yield frame(
        7,
        `Done: ${log.length} operations served, final write token ${lastWrite}, final read token ${lastRead}, and every replica holds version ${Math.max(...replicas.map((r) => r.version))} or less.`,
        {
            phase: "done",
            lastWrite,
            lastRead,
            maxVersion: Math.max(...replicas.map((r) => r.version)),
            operations: log.length,
        },
        -1,
        new Set(),
        "done",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A session is one client talking to a replicated store that may be spread over many machines. The client remembers two version numbers, one for what it last wrote and one for what it last read, and refuses to be served by a replica that has seen less. That single rule gives read-your-writes and monotonic reads, and applying it to writes as well gives monotonic writes and writes-follow-reads.",
        invariants: [
            "The write token never decreases and the read token never decreases.",
            "Every read is served by a replica whose version is at least both tokens.",
            "Every write is assigned a version greater than every version the session has seen.",
            "Replica versions never decrease because synchronization only copies a newer state.",
        ],
        correctness:
            "Suppose a session wrote version w and later reads. The read token is at most the write token or the previous read, so the required version is at least w, and the served replica therefore contains that write, giving read-your-writes. Two successive reads require the second replica to be at least as new as the first read's version, giving monotonic reads. Writes take a version above every version the session has observed, so they cannot be reordered behind earlier writes or reads of the same session, giving monotonic writes and writes-follow-reads.",
        complexityRationale:
            "Each operation may scan all replicas to find the freshest one and to color lagging replicas, so the simulation costs O(ops times replicas). The state is one version and value per replica plus two tokens, which is O(replicas).",
        uses: [
            "Client libraries for eventually consistent stores",
            "Mobile apps that must not show stale data after an edit",
            "Teaching the difference between session and global consistency",
        ],
        references: [
            "Terry, Demers, Petersen, Spreitzer, Theimer, and Welch, Session Guarantees for Weakly Consistent Replicated Data, 1994",
            "Vogels, Eventually Consistent, 2009",
        ],
        workedExample:
            "A session writes 5 at replica 0, so the write token is 1. A read at replica 1 finds it at version 0, synchronizes it to version 1, and returns 5. The read token becomes 1, so a later write must be assigned version 2 or higher even if no other client has written anything.",
    },
    id: "session-guarantees",
    name: "Session Guarantees (Client-Centric Consistency)",
    category: "production-systems",
    complexity: { time: "O(ops * replicas)", space: "O(replicas)" },
    defaultInput: {
        replicas: 3,
        ops: [
            { type: "write", value: 5, replica: 0 },
            { type: "read", replica: 1 },
            { type: "read", replica: 2 },
            { type: "write", value: 9, replica: 2 },
            { type: "write", value: 12, replica: 1 },
            { type: "read", replica: 0 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize replicas with a version and the session with zero tokens",
        "each operation carries the session's write and read tokens",
        "a read must be served by a replica at least as new as the write token",
        "a read must also not go backward past the last read version",
        "a write must be ordered after the session's previous writes",
        "a write that follows a read must be placed at least as new as it",
        "if the target replica lags, wait and synchronize it from the freshest replica",
        "done: report each operation, the replica that served it, and its version",
    ],
};

export default module;
