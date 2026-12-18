/**
 * predicate-locking.ts - Predicate Locking Against Phantoms
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A transaction that reads a range of an index must keep that range stable
 * until it commits, or a concurrent insert could add a row that the first
 * transaction never saw: a phantom. Predicate locking attaches a lock to the
 * predicate (here the key range [lo, hi]) rather than to the rows that happen
 * to match. Any later insert whose key falls inside the range conflicts with
 * the lock and must wait or abort, while inserts outside it proceed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + q) log n) for n index keys and q operations with sorted lookup
 *   Space: O(n + q) for the index and the operation log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns are the distinct candidate keys in sorted order.
 *   - Row 0 is the key, row 1 shows whether it is present, row 2 whether the
 *     predicate lock covers it.
 *   - A locked key is PURPLE (pivot); the key under test is YELLOW; a
 *     conflicting insert is RED (error) and an applied one is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    keys?: unknown;
    range?: unknown;
    inserts?: unknown;
}

const DEFAULT_KEYS = [10, 20, 30, 40, 50];
const DEFAULT_RANGE: [number, number] = [15, 35];
const DEFAULT_INSERTS = [25, 45, 18, 60];

function normalize(input: unknown): { keys: number[]; range: [number, number]; inserts: number[] } {
    const task = (input as Task | null) ?? {};
    const keys = Array.isArray(task.keys)
        ? [
              ...new Set(
                  (task.keys as unknown[])
                      .map(Number)
                      .filter((value) => Number.isInteger(value) && value >= 0),
              ),
          ].sort((a, b) => a - b)
        : [...DEFAULT_KEYS];
    const rawRange = Array.isArray(task.range) ? task.range.map(Number) : DEFAULT_RANGE;
    const lo = Number.isFinite(rawRange[0]) ? Number(rawRange[0]) : DEFAULT_RANGE[0];
    const hi = Number.isFinite(rawRange[1]) ? Number(rawRange[1]) : DEFAULT_RANGE[1];
    const inserts = Array.isArray(task.inserts)
        ? (task.inserts as unknown[])
              .map(Number)
              .filter((value) => Number.isInteger(value) && value >= 0)
              .slice(0, 12)
        : [...DEFAULT_INSERTS];
    return {
        keys: keys.length > 0 ? keys : [...DEFAULT_KEYS],
        range: [Math.min(lo, hi), Math.max(lo, hi)],
        inserts: inserts.length > 0 ? inserts : [...DEFAULT_INSERTS],
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { keys: initial, range, inserts } = normalize(input);
    const [lo, hi] = range;
    const index = new Set<number>(initial);
    const candidates = [...new Set([...initial, ...inserts])].sort((a, b) => a - b);
    const applied: number[] = [];
    const blocked: number[] = [];
    let currentKey = -1;
    let executed = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < candidates.length; col += 1) {
                const key = candidates[col]!;
                const present = index.has(key);
                const locked = key >= lo && key <= hi;
                let state: EntityState = "idle";
                if (row === 0 && key === currentKey) state = "comparing";
                else if (row === 1) state = present ? "sorted" : "unvisited";
                else if (row === 2) state = locked ? "pivot" : "idle";
                else state = present ? "sorted" : "unvisited";
                entities.push({
                    id: `key-${row}-${col}`,
                    type: "cell",
                    label:
                        row === 0
                            ? String(key)
                            : row === 1
                              ? present
                                  ? "1"
                                  : "0"
                              : locked
                                ? "1"
                                : "0",
                    value: row === 0 ? key : row === 1 ? (present ? 1 : 0) : locked ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, key, present, locked },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                range: [lo, hi],
                candidates: [...candidates],
                present: candidates.map((key) => index.has(key)),
                locked: candidates.map((key) => key >= lo && key <= hi),
                index: [...index].sort((a, b) => a - b),
                applied: [...applied],
                blocked: [...blocked],
                currentKey,
                executed,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${initial.length} index key(s), the predicate [${lo}, ${hi}], and ${inserts.length} insert(s).`,
        0,
    );

    yield frame(
        `Transaction T1 scans [${lo}, ${hi}] and takes a predicate lock over that range.`,
        1,
        { lockRange: [lo, hi] },
    );

    for (let op = 0; op < inserts.length; op += 1) {
        const key = inserts[op]!;
        currentKey = key;
        executed = op;
        yield frame(`Operation ${op + 1} of ${inserts.length}: insert key ${key}.`, 2);
        yield frame(`The key under test is k = ${key}.`, 3);

        const inside = key >= lo && key <= hi;
        yield frame(
            inside
                ? `${lo} <= ${key} <= ${hi}, so this insert falls inside the locked predicate.`
                : `${key} lies outside [${lo}, ${hi}], so the predicate lock does not cover it.`,
            4,
        );

        if (inside) {
            blocked.push(key);
            yield frame(
                `Predicate lock conflict on ${key}: the insert must wait or abort to avoid a phantom.`,
                5,
                {
                    conflict: true,
                },
            );
        } else {
            const fresh = !index.has(key);
            index.add(key);
            if (fresh) applied.push(key);
            yield frame(
                fresh
                    ? `No conflict: insert ${key}; the index now has ${index.size} key(s).`
                    : `No conflict: ${key} is already present, so the insert changes nothing.`,
                6,
                { conflict: false },
            );
        }
    }
    currentKey = -1;

    yield frame(
        `Done: ${blocked.length} blocked insert(s) and ${applied.length} applied insert(s); no key inside the range was added.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "predicate-locking",
    name: "Predicate Locking",
    category: "databases",
    complexity: { time: "O((n+q) log n)", space: "O(n+q)" },
    defaultInput: {
        keys: [...DEFAULT_KEYS],
        range: [...DEFAULT_RANGE],
        inserts: [...DEFAULT_INSERTS],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the index keys, the range [lo, hi], and the insert keys",
        "T1 scans the range and takes a predicate lock on [lo, hi]",
        "for each insert key k of T2",
        "  test the key k against the locked predicate",
        "  if lo <= k <= hi then k could create a phantom",
        "    the predicate lock conflicts: T2 waits or aborts",
        "  else apply the insert to the index",
        "done: report conflicts and the final index",
    ],
    education: {
        intuition:
            "Row locks protect rows that exist, but a query over a range also depends on the absence of rows. If another transaction inserts a matching row after the scan, re-running the query returns something new: a phantom. Locking the predicate itself closes that gap, because the lock describes the set of possible rows rather than the rows currently stored.",
        invariants: [
            "Every insert inside the locked range is blocked.",
            "Every applied insert lies outside the locked range.",
            "The locked set never changes while T1 holds the predicate lock.",
            "The final index equals the initial index plus the applied inserts.",
        ],
        correctness:
            "Suppose T1 reads the range and commits with a key k in [lo, hi] added afterward. That insert either happened while the predicate lock was held, which the protocol forbids, or after T1 released it, in which case serializing T1 before T2 gives the same read. Hence every execution is equivalent to one where T1 runs atomically with respect to inserts that touch its predicate, which is exactly serializability for this conflict. Inserts outside the range cannot change the result of a scan of [lo, hi], so allowing them is safe.",
        complexityRationale:
            "Keeping the index as a sorted structure gives logarithmic membership and insertion for each of q operations, O((n+q) log n), and the range test itself is constant time. The index holds at most n+q keys and the operation log holds q entries.",
        uses: [
            "Serializable isolation in database engines",
            "Preventing phantoms under two-phase locking",
            "Index-range locks in MySQL InnoDB and SQL Server",
            "Teaching the difference between row locks and predicate locks",
        ],
        references: [
            "K. P. Eswaran, J. N. Gray, R. A. Lorie, I. L. Traiger, The Notions of Consistency and Predicate Locks in a Database System, Communications of the ACM 19 (1976)",
            "P. A. Bernstein, V. Hadzilacos, N. Goodman, Concurrency Control and Recovery in Database Systems, Addison-Wesley (1987)",
            "H. Berenson, P. Bernstein, J. Gray, J. Melton, E. O'Neil, P. O'Neil, A Critique of ANSI SQL Isolation Levels, SIGMOD 1995",
        ],
        workedExample:
            "With keys 10, 20, 30, 40, 50 and a predicate lock on [15, 35], inserting 25 is blocked because a later scan of [15, 35] would see it, while inserting 45 proceeds because it lies outside. Inserting 18 is also blocked. The final index is 10, 20, 30, 40, 45, 50, 60, and no key in [15, 35] was added while the lock was held.",
    },
};

export default module;
