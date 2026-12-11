/**
 * materialized-view.ts – Materialized View with Incremental Maintenance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A materialized view stores the result of a query so it can be read without
 * rescanning the base table. When a row changes, only the affected group is
 * updated: an insert adds the row's salary to its department, a delete
 * subtracts it, and a group disappears when its last row leaves. The stored
 * answer therefore always equals a fresh GROUP BY over the table.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / delete: O(1) expected with a hash index
 *   Full recompute:  O(rows)
 *   Space:           O(rows + groups)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Upper cells are base-table rows: id, department, salary.
 *   - Lower cells are view rows: department, sum, count.
 *   - Cells touched by the current delta are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - After every change the view equals the query over the base table.
 *   - A group with count zero is removed instead of stored as a stale zero.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Row {
    id: string;
    dept: string;
    salary: number;
}

interface Change {
    op: "insert" | "delete";
    id: string;
    dept?: string;
    salary?: number;
}

interface ViewTask {
    rows?: Row[];
    ops?: Change[];
    queryDept?: string;
}

function normalizeRows(input: Row[] | undefined): Row[] {
    const raw = Array.isArray(input)
        ? input
        : [
              { id: "e1", dept: "eng", salary: 100 },
              { id: "e2", dept: "ops", salary: 80 },
              { id: "e3", dept: "eng", salary: 120 },
          ];
    const seen = new Set<string>();
    const rows: Row[] = [];
    for (const row of raw.slice(0, 8)) {
        const id = String(row?.id ?? `r${rows.length}`);
        if (seen.has(id)) {
            continue;
        }
        seen.add(id);
        rows.push({
            id,
            dept: String(row?.dept ?? "general"),
            salary: Number.isFinite(row?.salary) ? Math.max(0, Math.floor(Number(row.salary))) : 0,
        });
    }
    return rows;
}

function normalizeOps(input: Change[] | undefined): Change[] {
    const raw = Array.isArray(input)
        ? input
        : [
              { op: "insert", id: "e4", dept: "eng", salary: 90 },
              { op: "delete", id: "e2" },
              { op: "insert", id: "e5", dept: "ops", salary: 70 },
              { op: "delete", id: "e4" },
          ];
    return raw.slice(0, 8).map((change) => ({
        op: change?.op === "delete" ? "delete" : "insert",
        id: String(change?.id ?? ""),
        dept: change?.dept === undefined ? undefined : String(change.dept),
        salary:
            change?.salary === undefined || !Number.isFinite(change.salary)
                ? undefined
                : Math.max(0, Math.floor(Number(change.salary))),
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ViewTask | null) ?? {};
    const seedRows = normalizeRows(task.rows);
    const ops = normalizeOps(task.ops);
    const queryDept = String(task.queryDept ?? "eng");

    const base: Row[] = [];
    const view = new Map<string, { sum: number; count: number }>();
    let step = 0;

    const recompute = (): Map<string, { sum: number; count: number }> => {
        const fresh = new Map<string, { sum: number; count: number }>();
        for (const row of base) {
            const group = fresh.get(row.dept) ?? { sum: 0, count: 0 };
            group.sum += row.salary;
            group.count += 1;
            fresh.set(row.dept, group);
        }
        return fresh;
    };

    const matches = (): boolean => {
        const fresh = recompute();
        if (fresh.size !== view.size) {
            return false;
        }
        for (const [dept, group] of fresh) {
            const stored = view.get(dept);
            if (!stored || stored.sum !== group.sum || stored.count !== group.count) {
                return false;
            }
        }
        return true;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string> = new Set(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        base.forEach((row, index) => {
            const fields: Array<[string, string | number]> = [
                ["id", row.id],
                ["dept", row.dept],
                ["salary", row.salary],
            ];
            fields.forEach(([field, value], col) => {
                const id = `base-${row.id}-${field}`;
                entities.push({
                    id,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state: (highlight.has(id) ? "comparing" : "unvisited") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: index, col, kind: "base", field },
                });
            });
        });
        const viewStart = base.length + 1;
        [...view.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .forEach(([dept, group], index) => {
                const fields: Array<[string, string | number]> = [
                    ["dept", dept],
                    ["sum", group.sum],
                    ["count", group.count],
                ];
                fields.forEach(([field, value], col) => {
                    const id = `view-${dept}-${field}`;
                    entities.push({
                        id,
                        type: "cell" as const,
                        label: String(value),
                        value,
                        state: (highlight.has(id) ? "comparing" : "sorted") as EntityState,
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { row: viewStart + index, col, kind: "view", field },
                    });
                });
            });
        if (entities.length === 0) {
            entities.push({
                id: "empty-note",
                type: "cell" as const,
                label: "(empty)",
                value: 0,
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            });
        }
        const viewMeta: Record<string, MetaValue> = {};
        for (const [dept, group] of view) {
            viewMeta[dept] = { sum: group.sum, count: group.count };
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                base: base.map((row) => ({ id: row.id, dept: row.dept, salary: row.salary })),
                view: viewMeta,
                matches: matches(),
                rows: base.length,
                groups: view.size,
                ...extra,
            },
        };
    };

    const insert = (row: Row): VisualFrame[] => {
        if (base.some((existing) => existing.id === row.id)) {
            return [frame(`Insert ${row.id}: the id already exists, so skip it.`, 2)];
        }
        const located = frame(
            `Insert ${row.id}: locate the "${row.dept}" group in the view.`,
            2,
            new Set(),
            { key: row.id, dept: row.dept },
        );
        base.push(row);
        const group = view.get(row.dept) ?? { sum: 0, count: 0 };
        group.sum += row.salary;
        group.count += 1;
        view.set(row.dept, group);
        const changed = new Set([
            `base-${row.id}-id`,
            `base-${row.id}-dept`,
            `base-${row.id}-salary`,
            `view-${row.dept}-sum`,
            `view-${row.dept}-count`,
        ]);
        const applied = frame(
            `Add ${row.salary} to ${row.dept}: sum ${group.sum}, count ${group.count}.`,
            3,
            changed,
            { key: row.id, dept: row.dept, sum: group.sum, count: group.count },
        );
        return [located, applied];
    };

    const remove = (id: string): VisualFrame[] => {
        const index = base.findIndex((row) => row.id === id);
        if (index < 0) {
            return [frame(`Delete ${id}: no such row, so the view is unchanged.`, 4)];
        }
        const row = base.splice(index, 1)[0] as Row;
        const group = view.get(row.dept) ?? { sum: 0, count: 0 };
        group.sum -= row.salary;
        group.count -= 1;
        const frames: VisualFrame[] = [];
        if (group.count === 0) {
            view.delete(row.dept);
            frames.push(
                frame(
                    `Delete ${id}: subtract ${row.salary} from ${row.dept}, leaving count 0.`,
                    4,
                    new Set(),
                    { key: id, dept: row.dept },
                ),
            );
            frames.push(
                frame(
                    `The ${row.dept} group is empty, so drop it from the view.`,
                    5,
                    new Set(),
                    { key: id, dept: row.dept },
                ),
            );
        } else {
            view.set(row.dept, group);
            frames.push(
                frame(
                    `Delete ${id}: subtract ${row.salary} from ${row.dept}, leaving sum ${group.sum} and count ${group.count}.`,
                    4,
                    new Set([`view-${row.dept}-sum`, `view-${row.dept}-count`]),
                    { key: id, dept: row.dept, sum: group.sum, count: group.count },
                ),
            );
        }
        return frames;
    };

    yield frame("Empty base table and empty materialized view.", 0);
    step += 1;
    yield frame('View definition: GROUP BY department, SUM(salary).', 1);
    step += 1;

    for (const row of seedRows) {
        for (const next of insert(row)) {
            yield { ...next, stepNumber: step };
            step += 1;
        }
    }

    for (const change of ops) {
        const frames =
            change.op === "insert"
                ? insert({
                      id: change.id,
                      dept: change.dept ?? "general",
                      salary: change.salary ?? 0,
                  })
                : remove(change.id);
        for (const next of frames) {
            yield { ...next, stepNumber: step };
            step += 1;
        }
    }

    yield frame(
        `Check: the view ${matches() ? "equals" : "differs from"} a fresh GROUP BY over ${base.length} row${base.length === 1 ? "" : "s"}.`,
        6,
        new Set(),
        { matches: matches() },
    );
    step += 1;

    const answer = view.get(queryDept);
    yield frame(
        `Query ${queryDept}: the view answers ${answer?.sum ?? 0} from ${answer?.count ?? 0} row${answer?.count === 1 ? "" : "s"} without scanning the table.`,
        7,
        new Set([`view-${queryDept}-sum`]),
        { queryDept, queryValue: answer?.sum ?? 0 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep the answer to a query next to the base table. When a row arrives or leaves, adjust only the group it belongs to instead of rerunning the query. The stored answer stays equal to the query because every change is applied as an exact delta.",
        invariants: [
            "The view equals GROUP BY department, SUM(salary) over the base table after every change.",
            "Each stored group has a positive count.",
            "A group's sum is the total salary of exactly its counted rows.",
        ],
        correctness:
            "An insert adds one row's salary and one to its group; a delete subtracts the same values. Since sums and counts are additive, applying the delta to a correct view yields the view of the changed table. Removing a group at count zero loses nothing because an empty group contributes nothing to any query. By induction over the operation sequence the view always matches a fresh recomputation.",
        complexityRationale:
            "Each change touches one hash entry and one group, O(1) expected, while a full recompute scans all rows, O(rows). The base table and the view together hold O(rows + groups) entries.",
        uses: [
            "Data warehouses that refresh dashboards incrementally",
            "Streaming aggregation in event pipelines",
            "Cached query results in application databases",
        ],
        references: [
            "Blakeley, Larson, Tompa, \"Efficiently Updating Materialized Views\", SIGMOD 1986",
            "Gupta and Mumick, \"Maintenance of Materialized Views: Problems, Techniques, and Applications\", IEEE Data Engineering Bulletin 1995",
        ],
        workedExample:
            "Start with eng 100 and 120, ops 80. Inserting eng 90 gives eng 310 with count 3. Deleting ops 80 drops the ops group. Inserting ops 70 recreates it, and deleting the eng 90 returns eng to 220, matching a fresh GROUP BY at every step.",
    },
    id: "materialized-view",
    name: "Materialized View",
    category: "data-structures",
    complexity: { time: "O(1) per delta", space: "O(rows + groups)" },
    defaultInput: {
        rows: [
            { id: "e1", dept: "eng", salary: 100 },
            { id: "e2", dept: "ops", salary: 80 },
            { id: "e3", dept: "eng", salary: 120 },
        ],
        ops: [
            { op: "insert", id: "e4", dept: "eng", salary: 90 },
            { op: "delete", id: "e2" },
            { op: "insert", id: "e5", dept: "ops", salary: 70 },
            { op: "delete", id: "e4" },
        ],
        queryDept: "eng",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty base table and an empty materialized view",
        "define the view: group the table by department and sum salary",
        "on insert, locate the new row's group in the view",
        "add the salary to the group sum and increment its count",
        "on delete, subtract the salary and decrement the count",
        "drop a group when its count reaches zero",
        "after each change the view equals the query over the base table",
        "done: answer the requested group from the view",
    ],
};

export default module;
