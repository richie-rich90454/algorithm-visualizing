/**
 * bitcask.ts - Bitcask Log-Structured Key-Value Store
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bitcask keeps every write in one append-only data file and an in-memory
 * keydir that maps each live key to the file offset of its newest record. A
 * read is a single keydir lookup plus one read at that offset, so it never
 * scans the log. A delete appends a tombstone and removes the key from the
 * keydir. Because old versions and tombstones accumulate, a compaction pass
 * copies only live records into a fresh file and rebuilds the keydir.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per put, get, or delete; O(n) for one compaction
 *   Space: O(n) for the log plus O(live keys) for the keydir
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is the append-only log, one cell per record in file order.
 *   - Row one shows the keydir pointer under the record it references.
 *   - Live records are green, stale versions gray, and tombstones red.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LogRecord {
    key: string;
    value: string;
    deleted: boolean;
}

interface Operation {
    op: "put" | "get" | "delete" | "compact";
    key?: string;
    value?: string;
}

/** Build the two-row log and keydir view. */
function makeCells(
    log: LogRecord[],
    keydir: Map<string, number>,
    activeIndex = -1,
): VisualEntity[] {
    const cols = Math.max(1, log.length);
    const pointerAt = new Map<number, string>();
    for (const [key, index] of keydir) pointerAt.set(index, key);
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const record = log[col];
            let label = "";
            let value: number | string = -1;
            let state: EntityState = "unvisited";
            if (row === 0 && record) {
                label = record.deleted ? `${record.key}:DEL` : `${record.key}=${record.value}`;
                value = record.value;
                if (col === activeIndex) {
                    state = "comparing";
                } else if (record.deleted) {
                    state = "error";
                } else if (keydir.get(record.key) === col) {
                    state = "sorted";
                }
            } else if (row === 1 && pointerAt.has(col)) {
                const key = pointerAt.get(col) as string;
                label = `^${key}`;
                value = key;
                state = col === activeIndex ? "comparing" : "sorted";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, role: row === 0 ? "log" : "keydir" },
            });
        }
    }
    return cells;
}

function summarize(log: LogRecord[], keydir: Map<string, number>) {
    const live = [...keydir.keys()].sort();
    return {
        rows: 2,
        cols: Math.max(1, log.length),
        records: log.length,
        liveKeys: live,
        liveRecords: keydir.size,
        deadRecords: log.length - keydir.size,
    };
}

/** The Bitcask generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: unknown } | null) ?? {};
    const operations: Operation[] = Array.isArray(task.operations)
        ? (task.operations as Operation[])
        : [
              { op: "put", key: "a", value: "1" },
              { op: "put", key: "b", value: "2" },
              { op: "get", key: "a" },
              { op: "put", key: "a", value: "3" },
              { op: "delete", key: "b" },
              { op: "get", key: "b" },
              { op: "get", key: "a" },
              { op: "compact" },
              { op: "put", key: "c", value: "4" },
          ];

    const log: LogRecord[] = [];
    const keydir = new Map<string, number>();
    let hits = 0;
    let misses = 0;
    let reclaimed = 0;
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeCells(log, keydir),
        edges: [],
        description: "The data file and the keydir both start empty.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...summarize(log, keydir), phase: "start", hits, misses, reclaimed },
    };

    for (let i = 0; i < operations.length; i += 1) {
        const operation = operations[i] as Operation;
        const key = String(operation.key ?? "");
        if (operation.op === "put") {
            const value = String(operation.value ?? "");
            log.push({ key, value, deleted: false });
            keydir.set(key, log.length - 1);
            yield {
                stepNumber: step++,
                entities: makeCells(log, keydir, log.length - 1),
                edges: [],
                description: `Put ${key}=${value}: append record ${log.length - 1} and point keydir[${key}] at it.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: {
                    ...summarize(log, keydir),
                    phase: "put",
                    key,
                    value,
                    offset: log.length - 1,
                    hits,
                    misses,
                    reclaimed,
                },
            };
        } else if (operation.op === "get") {
            const index = keydir.get(key);
            const record = index === undefined ? undefined : log[index];
            const found = record !== undefined && !record.deleted;
            if (found) hits += 1;
            else misses += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(log, keydir, index ?? -1),
                edges: [],
                description: found
                    ? `Get ${key}: keydir points at offset ${index}, which holds ${key}=${record?.value}.`
                    : `Get ${key}: no live keydir entry, so the read misses without touching the log.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    ...summarize(log, keydir),
                    phase: "get",
                    key,
                    found,
                    value: found ? (record?.value ?? "") : "",
                    offset: index ?? -1,
                    hits,
                    misses,
                    reclaimed,
                },
            };
        } else if (operation.op === "delete") {
            log.push({ key, value: "", deleted: true });
            keydir.delete(key);
            yield {
                stepNumber: step++,
                entities: makeCells(log, keydir, log.length - 1),
                edges: [],
                description: `Delete ${key}: append a tombstone at offset ${log.length - 1} and drop keydir[${key}].`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { ...summarize(log, keydir), phase: "delete", key, hits, misses, reclaimed },
            };
        } else {
            const live = [...keydir.entries()].sort((left, right) => left[1] - right[1]);
            const compacted = live.map(([liveKey]) => {
                const record = log[keydir.get(liveKey) as number] as LogRecord;
                return { key: liveKey, value: record.value, deleted: false };
            });
            reclaimed += log.length - compacted.length;
            log.length = 0;
            log.push(...compacted);
            keydir.clear();
            compacted.forEach((record, index) => keydir.set(record.key, index));
            yield {
                stepNumber: step++,
                entities: makeCells(log, keydir),
                edges: [],
                description: `Compact: keep ${compacted.length} live record(s), drop stale versions and tombstones, and rebuild the keydir.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { ...summarize(log, keydir), phase: "compact", hits, misses, reclaimed },
            };
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(log, keydir),
        edges: [],
        description: `Done: live keys ${[...keydir.keys()].sort().join(", ") || "none"}; ${reclaimed} record(s) reclaimed by compaction.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...summarize(log, keydir), phase: "done", hits, misses, reclaimed, done: true },
    };
}

/** The Bitcask module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Writes never modify old bytes: they append a new record to the end of one file. A dictionary in memory remembers where the newest record for each key lives, so a read is one dictionary lookup and one seek. Deleting writes a tombstone and forgets the key. Old bytes pile up until a merge pass rewrites only the records that are still reachable.",
        invariants: [
            "keydir[key] always points at the newest record for that key.",
            "A key is readable exactly when it has a keydir entry.",
            "Tombstones are never pointed at by the keydir.",
            "Compaction preserves every live key and value and drops everything else.",
        ],
        correctness:
            "Each put appends a record and updates the single keydir entry, so after any sequence the entry names the last write for that key. A get follows that entry, which therefore returns the most recent value, and a missing entry means the key was never written or was deleted. Compaction copies exactly the records referenced by the keydir in offset order, so every live key keeps its newest value and no dead record or tombstone survives; rebuilding the keydir restores the same lookup function on the shorter file.",
        complexityRationale:
            "A put, get, or delete touches one record and one hash map entry, so each is O(1) on average. Compaction reads the whole log once, O(n). The log grows with the number of writes and the keydir with the number of live keys.",
        uses: [
            "Embedded key-value stores and local caches",
            "The storage layer of message queues and commit logs",
            "Teaching log-structured design before moving to LSM trees",
        ],
        references: [
            "O'Neil, Cheng, Gawlick, and O'Neil, The Log-Structured Merge-Tree, 1996",
            "Shetty, Villa, and Aeluri, Bitcask: A Log-Structured Hash Table for Fast Key/Value Data, 2010",
            "Riak, Bitcask backend documentation",
        ],
        workedExample:
            "Put a=1, put b=2, then get a reads offset 0 and returns 1. Put a=3 appends offset 2 and repoints keydir[a] to it, so the old record is stale. Delete b appends a tombstone and drops keydir[b], so get b misses. Compaction rewrites only a=3 into a one-record file and reclaims the other three records.",
    },
    id: "bitcask",
    name: "Bitcask Storage Engine",
    category: "production-systems",
    complexity: { time: "O(1) per operation", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "put", key: "a", value: "1" },
            { op: "put", key: "b", value: "2" },
            { op: "get", key: "a" },
            { op: "put", key: "a", value: "3" },
            { op: "delete", key: "b" },
            { op: "get", key: "b" },
            { op: "get", key: "a" },
            { op: "compact" },
            { op: "put", key: "c", value: "4" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty append-only log and an empty keydir",
        "on put append the record and point keydir at its offset",
        "on get read the record at the keydir offset without scanning",
        "on delete append a tombstone and remove the keydir entry",
        "on compaction copy only live records to a new file and rebuild keydir",
        "done: report the live keys and the reclaimed records",
    ],
};

export default module;
