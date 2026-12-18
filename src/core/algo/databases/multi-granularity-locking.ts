/**
 * multi-granularity-locking.ts - Multi-Granularity Locking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A database object is a hierarchy: database, table, page, tuple. Locking a
 * single tuple is precise but a scan of a million tuples would need a million
 * locks, while locking the whole table is cheap but blocks everyone. Multiple
 * granularity locking mixes both: a transaction that wants a node in shared
 * mode first takes intention-shared (IS) on every ancestor, and one that wants
 * a node exclusively takes intention-exclusive (IX) on every ancestor. The
 * intention locks are cheap and tell other transactions which descendants are
 * busy, so a coarse exclusive request can wait on exactly the right subtrees.
 *
 * Compatibility is a matrix between modes. IS is compatible with everything
 * except X, IX conflicts with S, X, and SIX, and X conflicts with everything.
 * A request that fails at any level is queued and retried in arrival order
 * when a lock is released.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(O * H * L) for O operations, hierarchy height H, locks per node L
 *   Space: O(N + K + Q) for N nodes, K held locks, and Q queued requests
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per node, arranged by level: database, tables, pages, tuples.
 *   - The node being locked is YELLOW (comparing); locked nodes are GREEN.
 *   - A conflict is RED (error); a queued request is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every held lock has the required intention locks on all its ancestors.
 *   - No two transactions hold incompatible modes on the same node.
 *   - Releasing a lock drops empty intention locks above it.
 *   - The wait queue is served in arrival order.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Mode = "IS" | "IX" | "S" | "X" | "SIX";

const MODES: Mode[] = ["IS", "IX", "S", "X", "SIX"];

/** True when the two modes can be held at the same node at the same time. */
const COMPATIBLE: Record<Mode, Record<Mode, boolean>> = {
    IS: { IS: true, IX: true, S: true, X: false, SIX: true },
    IX: { IS: true, IX: true, S: false, X: false, SIX: false },
    S: { IS: true, IX: false, S: true, X: false, SIX: false },
    X: { IS: false, IX: false, S: false, X: false, SIX: false },
    SIX: { IS: true, IX: false, S: false, X: false, SIX: false },
};

/** Merge a new request into a mode the transaction already holds. */
function upgrade(current: Mode, requested: Mode): Mode {
    if (current === requested) return current;
    const caps = new Set<string>();
    for (const mode of [current, requested]) {
        if (mode === "IS") caps.add("is");
        else if (mode === "IX") caps.add("ix");
        else if (mode === "S") caps.add("s");
        else if (mode === "X") caps.add("x");
        else {
            caps.add("s");
            caps.add("ix");
        }
    }
    if (caps.has("x")) return "X";
    if (caps.has("s") && caps.has("ix")) return "SIX";
    if (caps.has("s")) return "S";
    if (caps.has("ix")) return "IX";
    return "IS";
}

const HIERARCHY = [
    "db",
    "db.t0",
    "db.t1",
    "db.t0.p0",
    "db.t0.p1",
    "db.t0.p0.r0",
    "db.t0.p0.r1",
    "db.t0.p1.r2",
    "db.t1.p2",
];

const DEFAULT_OPERATIONS = [
    "lock T1 S db.t0.p0.r0",
    "lock T2 X db.t0.p1.r2",
    "lock T3 X db.t0",
    "lock T4 S db.t1.p2",
    "unlock T1 db.t0.p0.r0",
    "unlock T2 db.t0.p1.r2",
];

interface Operation {
    kind: "lock" | "unlock";
    txn: string;
    mode: Mode;
    node: string;
}

interface Held {
    txn: string;
    mode: Mode;
}

function parentOf(node: string): string | null {
    const index = node.lastIndexOf(".");
    return index < 0 ? null : node.slice(0, index);
}

function levelOf(node: string): number {
    return node.split(".").length - 1;
}

function parseOperations(value: unknown): Operation[] {
    if (!Array.isArray(value)) return [];
    const operations: Operation[] = [];
    for (const entry of value) {
        if (typeof entry !== "string") continue;
        const parts = entry.trim().split(/\s+/);
        const kind = parts[0];
        if (kind === "lock" && parts.length === 4) {
            const mode = parts[2]?.toUpperCase() as Mode;
            if (!MODES.includes(mode) || !HIERARCHY.includes(parts[3] as string)) continue;
            operations.push({
                kind: "lock",
                txn: parts[1] as string,
                mode,
                node: parts[3] as string,
            });
        } else if (kind === "unlock" && parts.length === 3) {
            if (!HIERARCHY.includes(parts[2] as string)) continue;
            operations.push({
                kind: "unlock",
                txn: parts[1] as string,
                mode: "IS",
                node: parts[2] as string,
            });
        }
    }
    return operations;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: unknown } | null) ?? {};
    const parsed = parseOperations(task.operations);
    const operations =
        parsed.length > 0
            ? parsed
            : DEFAULT_OPERATIONS.map((entry) => parseOperations([entry])[0]).filter(
                  (op): op is Operation => op !== undefined,
              );

    const locks = new Map<string, Held[]>(HIERARCHY.map((node) => [node, []]));
    const queue: Array<{ txn: string; mode: Mode; node: string }> = [];
    let activeNode = "";
    let conflictNode = "";
    let queuedNode = "";
    let step = 0;

    const held = (node: string): Held[] => locks.get(node) ?? [];
    const modeOf = (node: string, txn: string): Mode | null =>
        held(node).find((entry) => entry.txn === txn)?.mode ?? null;
    const compatible = (node: string, txn: string, mode: Mode): boolean =>
        held(node).every(
            (entry) => entry.txn === txn || (COMPATIBLE[mode] as Record<Mode, boolean>)[entry.mode],
        );
    const covers = (node: string, txn: string, needed: Mode): boolean => {
        const current = modeOf(node, txn);
        if (current === null) return false;
        if (needed === "IS")
            return (
                current !== "X" &&
                (current === "IS" || current === "IX" || current === "S" || current === "SIX")
            );
        return current === "IX" || current === "X" || current === "SIX";
    };
    const descendants = (node: string): string[] =>
        HIERARCHY.filter((other) => other.startsWith(`${node}.`));
    const pathTo = (node: string): string[] => {
        const path: string[] = [];
        let cursor: string | null = node;
        while (cursor !== null) {
            path.unshift(cursor);
            cursor = parentOf(cursor);
        }
        return path;
    };

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const rows = new Map<number, string[]>();
        for (const node of HIERARCHY) {
            const level = levelOf(node);
            rows.set(level, [...(rows.get(level) ?? []), node]);
        }
        const entities: VisualEntity[] = [];
        for (const [level, nodes] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
            nodes.forEach((node, col) => {
                const entries = held(node);
                const waiting = queue.some((request) => request.node === node);
                let state: EntityState = entries.length > 0 ? "sorted" : "idle";
                if (node === activeNode) state = "comparing";
                if (node === conflictNode) state = "error";
                if (node === queuedNode || (waiting && node === activeNode)) state = "highlight";
                entities.push({
                    id: `node-${node}`,
                    type: "cell",
                    label: `${node.split(".").pop()}${entries.length > 0 ? `[${entries.map((entry) => `${entry.txn}:${entry.mode}`).join(",")}]` : ""}`,
                    value: entries.length,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: level,
                        col,
                        node,
                        locks: entries.map((entry) => `${entry.txn}:${entry.mode}`).join(","),
                        waiting,
                    },
                });
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: rows.size,
                cols: 3,
                locks: HIERARCHY.flatMap((node) =>
                    held(node).map((entry) => `${node}:${entry.txn}:${entry.mode}`),
                ),
                queue: queue.map((request) => `${request.txn}:${request.node}:${request.mode}`),
                granted: HIERARCHY.reduce((sum, node) => sum + held(node).length, 0),
                waiting: queue.length,
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Hierarchy of ${HIERARCHY.length} nodes: database, tables, pages, tuples; ${operations.length} operation(s).`,
    );

    const tryLock = function* (
        txn: string,
        node: string,
        mode: Mode,
    ): Generator<VisualFrame, boolean, unknown> {
        yield frame(2, `${txn} walks from the root to ${node}.`);
        for (const ancestor of pathTo(node)) {
            const isTarget = ancestor === node;
            activeNode = ancestor;
            conflictNode = "";
            queuedNode = "";
            const needed: Mode = isTarget ? mode : mode === "S" || mode === "IS" ? "IS" : "IX";
            if (covers(ancestor, txn, needed)) {
                yield frame(4, `${txn} already holds an intention-covering lock at ${ancestor}.`);
                continue;
            }
            if (!isTarget) yield frame(2, `${txn} needs ${needed} on ${ancestor}.`);
            if (!compatible(ancestor, txn, needed)) {
                conflictNode = ancestor;
                queuedNode = ancestor;
                queue.push({ txn, mode, node });
                yield frame(
                    3,
                    `${needed} on ${ancestor} conflicts: queue ${txn}'s ${mode} request on ${node}.`,
                );
                return false;
            }
            const existing = held(ancestor).find((entry) => entry.txn === txn);
            if (existing) existing.mode = upgrade(existing.mode, needed);
            else held(ancestor).push({ txn, mode: needed });
            yield frame(4, `Grant ${needed} on ${ancestor} to ${txn}.`);
        }
        activeNode = node;
        conflictNode = "";
        queuedNode = "";
        return true;
    };

    const release = function* (txn: string, node: string): Generator<VisualFrame, void, unknown> {
        activeNode = node;
        const entries = held(node);
        const index = entries.findIndex((entry) => entry.txn === txn);
        if (index >= 0) entries.splice(index, 1);
        yield frame(5, `${txn} releases ${node}.`);
        let cursor = parentOf(node);
        while (cursor !== null) {
            const busy = descendants(cursor).some((other) => modeOf(other, txn) !== null);
            if (busy) break;
            const ancestorEntries = held(cursor);
            const ancestorIndex = ancestorEntries.findIndex((entry) => entry.txn === txn);
            if (ancestorIndex < 0) break;
            ancestorEntries.splice(ancestorIndex, 1);
            yield frame(5, `No ${txn} lock remains below ${cursor}: drop its intention lock.`);
            cursor = parentOf(cursor);
        }
        activeNode = "";
        const pending = queue.splice(0, queue.length);
        for (const request of pending) {
            yield frame(5, `Retry queued ${request.txn} ${request.mode} on ${request.node}.`);
            const granted = yield* tryLock(request.txn, request.node, request.mode);
            if (!granted) continue;
        }
    };

    for (const operation of operations) {
        activeNode = operation.node;
        conflictNode = "";
        queuedNode = "";
        if (operation.kind === "lock") {
            yield frame(
                1,
                `Operation: ${operation.txn} requests ${operation.mode} on ${operation.node}.`,
            );
            yield* tryLock(operation.txn, operation.node, operation.mode);
        } else {
            yield frame(1, `Operation: ${operation.txn} releases ${operation.node}.`);
            yield* release(operation.txn, operation.node);
        }
    }

    activeNode = "";
    conflictNode = "";
    queuedNode = "";
    yield frame(
        6,
        `Done: ${HIERARCHY.reduce((sum, node) => sum + held(node).length, 0)} lock(s) granted, ${queue.length} request(s) waiting.`,
    );
}

const module: AlgorithmModule = {
    id: "multi-granularity-locking",
    name: "Multi-Granularity Locking",
    category: "databases",
    complexity: { time: "O(O·H·L)", space: "O(N + K + Q)" },
    defaultInput: { operations: [...DEFAULT_OPERATIONS] },
    visualType: "grid",
    run,
    pseudocode: [
        "build the resource hierarchy: database, tables, pages, tuples",
        "while an operation remains: read the next lock or unlock request",
        "walk from the root to the requested node, asking IS on each ancestor for a shared request and IX for an exclusive one",
        "if an intention lock conflicts with another transaction: queue the request",
        "otherwise grant the intention locks, then request the target mode and grant it if compatible",
        "on unlock drop the lock and empty intention locks; after every release retry queued requests in arrival order",
        "done: report granted locks and the waiting queue",
    ],
    education: {
        intuition:
            "Think of a lock as a claim on a subtree. A transaction that will touch one tuple should not have to lock the whole table, but a transaction that wants the whole table must know who is inside. Intention locks are that announcement: IS says I plan to read something below, IX says I plan to write something below. Coarse requests then conflict only with the intention modes that actually matter, so a table-level writer waits for the readers and writers below it, while two writers of different pages can proceed in parallel.",
        invariants: [
            "Every held lock has an ancestor intention lock of the required kind.",
            "No node holds two incompatible modes from different transactions.",
            "A transaction holds at most one mode per node.",
            "Releasing the last lock in a subtree removes the now-empty intention locks above it.",
        ],
        correctness:
            "The intention rules ensure that any transaction holding a lock on a node has announced itself at every ancestor. Therefore a conflicting request at any level meets a lock that exactly describes the conflicting work below it, which is what makes coarse locking as safe as fine locking. The compatibility matrix is symmetric, so checking a new mode against all held modes is enough to exclude every conflicting pair. Dropping an intention lock only when no lock of that transaction remains below keeps the invariant, and a queued request is retried with the same walk, so it is granted exactly when the conflict disappears.",
        complexityRationale:
            "A lock request walks H ancestors and checks each against at most L held modes, so O operations cost O(O·H·L). The hierarchy has N nodes, K locks are held at once, and Q requests can wait, which is the space bound.",
        uses: [
            "Lock managers in relational database engines",
            "Hierarchical access control in file systems",
            "Teaching intention locks before real transaction processing",
        ],
        references: [
            'J. Gray, R. Lorie, G. Putzolu, I. Traiger, "Granularity of Locks and Degrees of Consistency in a Shared Data Base", IFIP 1976',
            "P. Bernstein, V. Hadzilacos, N. Goodman, Concurrency Control and Recovery in Database Systems, Chapter 4",
            "R. Ramakrishnan and J. Gehrke, Database Management Systems, Chapter 16",
        ],
        workedExample:
            "T1 takes S on a tuple, so it holds IS on the database, its table, its page, and S on the tuple. T2 takes X on another tuple of the same table, so it holds IX on the database, table, and its page. T3 now asks for X on the whole table: the database IX is compatible, but the table already has IS from T1 and IX from T2, and X conflicts with both, so T3 waits. When T1 and T2 release their tuples, the intention locks disappear and T3 is granted the table.",
    },
};

export default module;
