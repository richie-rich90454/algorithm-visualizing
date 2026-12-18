/**
 * wisckey.ts - WiscKey key-value separation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An LSM tree stores keys sorted, so compaction rewrites every key it moves.
 * If the value is large, that is a lot of wasted I/O. WiscKey separates the
 * two: the LSM tree holds only the key and a small pointer (offset, length)
 * into an append-only value log, while the values live in the log. Compaction
 * then moves tiny key entries, and a read follows the pointer to fetch the
 * value. A garbage collector reclaims log entries that no key references.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) lookup plus O(1) value read
 *   Space: O(keys + values) with temporary garbage before collection
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the LSM key entries as key@offset+length.
 *   - Row 1 shows the value log entries in append order.
 *   - The final frame reports the value read for the requested key.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Put {
    key: string;
    value: string;
}

interface LogEntry {
    offset: number;
    key: string;
    value: string;
    length: number;
}

interface KeyEntry {
    key: string;
    offset: number;
    length: number;
}

function parsePuts(value: unknown): Put[] {
    if (!Array.isArray(value)) return [];
    const puts: Put[] = [];
    for (const entry of value) {
        if (!entry || typeof entry !== "object") continue;
        const key = String((entry as Put).key ?? "");
        const text = String((entry as Put).value ?? "");
        if (key.length > 0) puts.push({ key, value: text });
    }
    return puts;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { puts?: unknown; get?: unknown } | null) ?? {};
    const parsed = parsePuts(task.puts);
    const puts: Put[] =
        parsed.length > 0
            ? parsed
            : [
                  { key: "a", value: "alpha" },
                  { key: "b", value: "beta" },
                  { key: "a", value: "gamma" },
                  { key: "c", value: "delta" },
              ];
    const get = typeof task.get === "string" ? task.get : "a";

    const vlog: LogEntry[] = [];
    let lsm: KeyEntry[] = [];
    const index = new Map<string, KeyEntry>();
    let nextOffset = 0;
    let answer: string | undefined;
    let step = 0;

    const snap = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        lsm.forEach((entry, position) => {
            entities.push({
                id: `lsm-${position}`,
                type: "cell" as const,
                label: `${entry.key}@${entry.offset}+${entry.length}`,
                value: entry.key,
                state: "sorted" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: position, offset: entry.offset },
            });
        });
        vlog.forEach((entry, position) => {
            entities.push({
                id: `vlog-${position}`,
                type: "cell" as const,
                label: `@${entry.offset} ${entry.key}=${entry.value}`,
                value: entry.value,
                state: (entry.key === get ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: position, offset: entry.offset },
            });
        });
        return {
            stepNumber: step,
            entities:
                entities.length > 0
                    ? entities
                    : [
                          {
                              id: "empty",
                              type: "cell" as const,
                              label: "(empty)",
                              value: 0,
                              state: "idle" as EntityState,
                              x: 0,
                              y: 0,
                              width: 0,
                              height: 0,
                              metadata: { row: 0, col: 0 },
                          },
                      ],
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                lsm: lsm.map((entry) => `${entry.key}@${entry.offset}+${entry.length}`),
                vlog: vlog.map((entry) => `@${entry.offset} ${entry.key}=${entry.value}`),
                value: answer ?? null,
                get,
            },
        };
    };

    yield snap("Initialize an empty LSM key index and an empty value log.", 0);
    step += 1;

    for (const put of puts) {
        const length = put.value.length;
        const offset = nextOffset;
        vlog.push({ offset, key: put.key, value: put.value, length });
        nextOffset += length;
        yield snap(`Append ${put.key}=${put.value} to the value log at offset ${offset}.`, 1);
        step += 1;

        const entry: KeyEntry = { key: put.key, offset, length };
        lsm.push(entry);
        index.set(put.key, entry);
        yield snap(`Insert ${put.key}@${offset}+${length} into the LSM tree.`, 2);
        step += 1;
    }

    const latest = new Map<string, KeyEntry>();
    for (const entry of lsm) latest.set(entry.key, entry);
    lsm = [...latest.values()].sort((a, b) => a.key.localeCompare(b.key));
    yield snap(`Compact: only ${lsm.length} key entries remain, values stay in the log.`, 3);
    step += 1;

    const pointer = index.get(get);
    yield snap(
        pointer
            ? `Lookup key "${get}" gives pointer ${pointer.offset}+${pointer.length}.`
            : `Lookup key "${get}" finds no pointer.`,
        4,
    );
    step += 1;

    // Match the key too: zero-length values can share an offset.
    const located = pointer
        ? vlog
              .filter(
                  (entry) =>
                      entry.key === get &&
                      entry.offset === pointer.offset &&
                      entry.length === pointer.length,
              )
              .pop()
        : undefined;
    answer = located?.value;
    yield snap(
        answer === undefined
            ? `No value for "${get}".`
            : `Seek the log at ${pointer?.offset} and read "${answer}".`,
        5,
    );
    step += 1;

    const referenced = new Set([...index.values()].map((entry) => entry.offset));
    const reclaimed = vlog.length - vlog.filter((entry) => referenced.has(entry.offset)).length;
    for (let position = vlog.length - 1; position >= 0; position -= 1) {
        const entry = vlog[position] as LogEntry;
        if (!referenced.has(entry.offset)) vlog.splice(position, 1);
    }
    yield snap(`Garbage-collect ${reclaimed} unreferenced value(s) from the log.`, 6);
    step += 1;

    yield snap(`Done: get("${get}") returns ${answer ?? "not found"} from separated storage.`, 7);
}

const module: AlgorithmModule = {
    id: "wisckey",
    name: "WiscKey Key-Value Separation",
    category: "databases",
    complexity: { time: "O(log n) + O(1) value read", space: "O(keys + values)" },
    defaultInput: {
        puts: [
            { key: "a", value: "alpha" },
            { key: "b", value: "beta" },
            { key: "a", value: "gamma" },
            { key: "c", value: "delta" },
        ],
        get: "a",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the LSM key index and the value log",
        "for each put, append the value to the log and note its offset",
        "insert the key with its pointer (offset, length) into the LSM tree",
        "compact the LSM tree; only keys and pointers move",
        "on get, look up the key to find its pointer",
        "seek the log at the offset and read the value",
        "garbage-collect values no longer referenced by any key",
        "done: keys and values live in separate structures",
    ],
    education: {
        intuition:
            "Compaction rewrites whatever the LSM tree stores. Keeping big values out of the tree makes compaction cheap: the tree holds short keys and pointers, and the values sit in an append-only log where they are written once. A read pays one extra seek to fetch the value.",
        invariants: [
            "Every LSM pointer refers to a log entry whose key and length match.",
            "The newest entry for a key wins during lookup.",
            "Compaction never changes the answer for any key.",
            "After collection every remaining log entry is referenced by some key.",
        ],
        correctness:
            "Appending a value and storing its offset is atomic in the model, so each pointer identifies exactly the value written for that key. The index keeps the newest pointer per key, so lookup returns the latest value. Compaction rewrites only key entries, leaving pointers intact, and collection removes only entries no pointer references, so reads are unaffected.",
        complexityRationale:
            "Looking up a key in the LSM tree costs O(log n) in the number of keys, and following the pointer is a single O(1) seek plus the value length. The log and tree together store each key once and each live value once, so space is O(keys + values) plus garbage until collection.",
        uses: [
            "LSM-based key-value stores with large values",
            "Object and blob storage engines",
            "Write-optimized storage for flash devices",
            "Log-structured databases that separate hot metadata from payloads",
        ],
        references: [
            "Lu, Pillai, Arpaci-Dusseau, and Arpaci-Dusseau, WiscKey: Separating Keys from Values in SSD-Conscious Storage, FAST 2016",
            "O'Neil et al., The Log-Structured Merge-Tree (LSM-Tree), Acta Informatica, 1996",
            "Chang et al., Bigtable: A Distributed Storage System for Structured Data, OSDI 2006",
        ],
        workedExample:
            "Putting a=alpha, b=beta, a=gamma, c=delta appends four values at offsets 0, 5, 9 and 14. The key index keeps a@9, b@5, c@14. Compaction leaves those three pointers, get(a) seeks offset 9 and reads gamma, and collection drops the stale alpha at offset 0.",
    },
};

export default module;
