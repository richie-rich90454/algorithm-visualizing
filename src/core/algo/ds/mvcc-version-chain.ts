/**
 * mvcc-version-chain.ts – MVCC Version Chain
 *
 * Multi-version concurrency control keeps every committed value of a key in a
 * chain ordered by timestamp. A writer closes the newest version with its own
 * timestamp and appends a fresh open version; a reader walks the chain newest
 * to oldest and takes the first version whose interval contains its snapshot.
 * Garbage collection drops versions that no active snapshot can still see.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Write:  O(1) amortized
 *   Read:   O(versions) worst case
 *   Space:  O(versions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per key, one cell per version, labeled value@[begin,end).
 *   - The version being tested is COMPARING.
 *   - The open newest version is a PIVOT.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Intervals of one chain never overlap.
 *   - A read at snapshot s returns the value written last at or before s.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Operation {
    kind: "write" | "read" | "gc";
    key?: string;
    value?: string;
    ts?: number;
    oldest?: number;
}

interface Version {
    value: string;
    begin: number;
    end: number;
}

const OPEN = Number.POSITIVE_INFINITY;

/** The MVCC Version Chain generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: Operation[] } | null) ?? {};
    const operations: Operation[] = Array.isArray(task.operations)
        ? task.operations
        : [
              { kind: "write", key: "x", value: "A", ts: 1 },
              { kind: "write", key: "x", value: "B", ts: 2 },
              { kind: "read", key: "x", ts: 1 },
              { kind: "read", key: "x", ts: 2 },
              { kind: "write", key: "y", value: "C", ts: 3 },
              { kind: "read", key: "y", ts: 3 },
              { kind: "write", key: "x", value: "D", ts: 4 },
              { kind: "gc", oldest: 2 },
              { kind: "read", key: "x", ts: 4 },
          ];
    const keys = Array.from(
        new Set([
            "x",
            "y",
            ...operations.map((operation) => operation.key).filter((key): key is string => key !== undefined),
        ]),
    ).sort();
    const chains = new Map<string, Version[]>(keys.map((key) => [key, []]));
    let step = 0;

    const build = (
        message: string,
        line: number,
        hot: Set<string>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        let versions = 0;
        keys.forEach((key, row) => {
            (chains.get(key) ?? []).forEach((version, col) => {
                const id = `${key}-${col}`;
                versions += 1;
                entities.push({
                    id,
                    type: "cell" as const,
                    label: `${version.value}@[${version.begin},${version.end === OPEN ? "inf" : version.end})`,
                    value: version.begin,
                    state: hot.has(id) ? "comparing" : version.end === OPEN ? "pivot" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        key,
                        begin: version.begin,
                        end: version.end === OPEN ? -1 : version.end,
                    },
                });
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { keys: keys.length, versions, ...extra },
        };
    };

    yield build("Empty version chain for every key.", 0, new Set());
    step += 1;

    for (const operation of operations) {
        const key = operation.key ?? "x";
        if (operation.kind === "write") {
            const ts = operation.ts ?? 0;
            const value = operation.value ?? "?";
            const chain = chains.get(key) ?? [];
            const newest = chain[chain.length - 1];
            if (newest !== undefined && newest.end === OPEN) {
                newest.end = ts;
                yield build(
                    `Close version ${newest.value} of ${key} with end timestamp ${ts}.`,
                    2,
                    new Set([`${key}-${chain.length - 1}`]),
                    { key, ts },
                );
                step += 1;
            }
            chain.push({ value, begin: ts, end: OPEN });
            chains.set(key, chain);
            yield build(`Append version ${value} of ${key} with begin timestamp ${ts}.`, 1, new Set([`${key}-${chain.length - 1}`]), {
                key,
                ts,
            });
            step += 1;
        } else if (operation.kind === "read") {
            const ts = operation.ts ?? 0;
            const chain = chains.get(key) ?? [];
            yield build(`Snapshot ${ts} scans the chain of ${key} newest to oldest.`, 3, new Set(), {
                key,
                snapshot: ts,
            });
            step += 1;
            let visible: Version | null = null;
            for (let index = chain.length - 1; index >= 0; index -= 1) {
                const version = chain[index];
                if (version === undefined) {
                    continue;
                }
                const ok = version.begin <= ts && ts < version.end;
                yield build(
                    `Version ${version.value} has interval [${version.begin},${version.end === OPEN ? "inf" : version.end}) and is ${ok ? "visible" : "not visible"} at ${ts}.`,
                    4,
                    new Set([`${key}-${index}`]),
                    { key, snapshot: ts, candidate: version.value },
                );
                step += 1;
                if (ok) {
                    visible = version;
                    break;
                }
            }
            yield build(
                visible === null
                    ? `No version of ${key} is visible at snapshot ${ts}.`
                    : `Snapshot ${ts} reads ${visible.value} from ${key}.`,
                4,
                new Set(),
                { key, snapshot: ts, visible: visible === null ? null : visible.value },
            );
            step += 1;
        } else {
            const oldest = operation.oldest ?? 0;
            for (const key of keys) {
                const chain = chains.get(key) ?? [];
                const kept = chain.filter((version) => version.end > oldest);
                if (kept.length !== chain.length) {
                    chains.set(key, kept);
                    yield build(
                        `Prune ${chain.length - kept.length} version(s) of ${key} ending at or before ${oldest}.`,
                        5,
                        new Set(),
                        { key, oldest, pruned: chain.length - kept.length },
                    );
                    step += 1;
                }
            }
        }
    }

    yield build("Done: every read returned its snapshot-visible value.", 6, new Set());
}

/** The MVCC Version Chain module, registered with the engine. */
const module: AlgorithmModule = {
    id: "mvcc-version-chain",
    name: "MVCC Version Chain",
    category: "production-systems",
    complexity: { time: "O(versions) read", space: "O(versions)" },
    defaultInput: {
        operations: [
            { kind: "write", key: "x", value: "A", ts: 1 },
            { kind: "write", key: "x", value: "B", ts: 2 },
            { kind: "read", key: "x", ts: 1 },
            { kind: "read", key: "x", ts: 2 },
            { kind: "write", key: "y", value: "C", ts: 3 },
            { kind: "read", key: "y", ts: 3 },
            { kind: "write", key: "x", value: "D", ts: 4 },
            { kind: "gc", oldest: 2 },
            { kind: "read", key: "x", ts: 4 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty version chain for every key",
        "a write appends a new version with its begin timestamp",
        "the previous version is closed with an end timestamp",
        "a read uses a snapshot timestamp to test visibility",
        "scan newest to oldest until begin <= snapshot < end",
        "garbage collect versions ending below the oldest snapshot",
        "done: each read returned its snapshot-visible value",
    ],
    education: {
        intuition:
            "Readers should never block writers. MVCC achieves that by never overwriting a value: each write adds a version tagged with the time it became valid, and closes the previous one. A reader brings its snapshot time and picks the version whose interval covers it, so old and new readers see different values at the same moment.",
        invariants: [
            "Versions of one key have disjoint half-open intervals [begin, end).",
            "Exactly the newest version of a key has end = infinity.",
            "A version is visible at snapshot s exactly when begin <= s < end.",
        ],
        correctness:
            "A write closes the current newest version at its timestamp and opens a new one there, so intervals stay contiguous and disjoint. A read scans from newest to oldest and returns the first interval containing its snapshot, which is the value written last at or before that snapshot. Pruning versions whose end is at or below the oldest active snapshot removes only versions no live reader can select.",
        complexityRationale:
            "A write touches the chain tail, O(1) amortized, while a read may scan the whole chain, O(versions). Every version is stored once until collected, O(versions) space.",
        uses: [
            "Snapshot isolation in relational databases",
            "Copy-on-write state in storage engines",
            "Time-travel queries over append-only histories",
        ],
        references: [
            "P. Bernstein and N. Goodman, \"Multiversion Concurrency Control\", ACM TODS 1983",
            "A. Kemper and T. Neumann, \"HyPer: A Hybrid OLTP and OLAP Main Memory Database\", ICDE 2011",
        ],
        workedExample:
            "Writing A at 1 then B at 2 gives A@[1,2) and B@[2,inf). A read at 1 returns A, a read at 2 returns B. Writing D at 4 closes B at 4, and collecting below snapshot 2 drops A, after which a read at 4 returns D.",
    },
};

export default module;
