/**
 * incremental-view-maintenance.ts - Incremental View Maintenance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A materialized view is built once by scanning a base table, then kept up to
 * date as small deltas arrive instead of being rebuilt from scratch. For a
 * GROUP BY aggregate that keeps a count and a sum per group, an inserted tuple
 * adds one to its group count and its value to the group sum, and a deleted
 * tuple subtracts them. A group that loses its last tuple disappears. The cost
 * of each update is proportional to the size of the delta, not the table.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to build, O(1) per delta tuple
 *   Space: O(g) for g groups in the view
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the base tuples as cells.
 *   - Row 1 shows the maintained groups as count slash sum cells.
 *   - Row 2 shows the delta stream, with the current change highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Row {
    group: string;
    value: number;
}

interface Delta extends Row {
    sign: 1 | -1;
}

interface GroupState {
    count: number;
    sum: number;
}

interface IvmInput {
    rows?: Row[];
    deltas?: Delta[];
}

const DEFAULT_ROWS: Row[] = [
    { group: "a", value: 3 },
    { group: "b", value: 5 },
    { group: "a", value: 2 },
    { group: "c", value: 4 },
];

const DEFAULT_DELTAS: Delta[] = [
    { group: "a", value: 7, sign: 1 },
    { group: "c", value: 4, sign: -1 },
    { group: "b", value: 5, sign: -1 },
    { group: "a", value: 3, sign: -1 },
    { group: "a", value: 2, sign: -1 },
    { group: "a", value: 7, sign: -1 },
];

function makeEntities(
    rows: Row[],
    groups: Map<string, GroupState>,
    deltas: Delta[],
    currentDelta: number,
    activeGroup: string | null,
    dropped: Set<string>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const keys = [...groups.keys()].sort();
    const cols = Math.max(rows.length, keys.length, deltas.length, 1);

    rows.forEach((row, index) => {
        entities.push({
            id: `base-${index}`,
            type: "cell",
            label: `${row.group}:${row.value}`,
            value: row.value,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, group: row.group },
        });
    });

    keys.forEach((key, index) => {
        const group = groups.get(key) ?? { count: 0, sum: 0 };
        let state: EntityState = "visited";
        if (key === activeGroup) state = "sorted";
        entities.push({
            id: `group-${key}`,
            type: "cell",
            label: `${key} ${group.count}/${group.sum}`,
            value: group.sum,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, count: group.count, sum: group.sum },
        });
    });

    for (const key of dropped) {
        entities.push({
            id: `dropped-${key}`,
            type: "cell",
            label: `${key} dropped`,
            value: 0,
            state: "swapped",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: keys.length, group: key, dropped: true },
        });
    }

    deltas.forEach((delta, index) => {
        const state: EntityState =
            index === currentDelta ? "comparing" : index < currentDelta ? "visited" : "idle";
        entities.push({
            id: `delta-${index}`,
            type: "cell",
            label: `${delta.sign > 0 ? "+" : "-"}${delta.group}:${delta.value}`,
            value: delta.value * delta.sign,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: index, sign: delta.sign, group: delta.group },
        });
    });

    return entities;
}

function viewMeta(
    rows: Row[],
    groups: Map<string, GroupState>,
    deltas: Delta[],
    applied: number,
): Record<string, number | string | boolean | Array<string | number>> {
    const keys = [...groups.keys()].sort();
    return {
        rows: 3,
        cols: Math.max(rows.length, keys.length, deltas.length, 1),
        groups: keys,
        counts: keys.map((key) => groups.get(key)?.count ?? 0),
        sums: keys.map((key) => groups.get(key)?.sum ?? 0),
        applied,
        baseSize: rows.length,
        view: keys
            .map((key) => `${key}:${groups.get(key)?.count ?? 0}/${groups.get(key)?.sum ?? 0}`)
            .join(","),
    };
}

/** Recompute the view from scratch, used to state the final equality. */
function fullRecompute(rows: Row[]): Map<string, GroupState> {
    const groups = new Map<string, GroupState>();
    for (const row of rows) {
        const group = groups.get(row.group) ?? { count: 0, sum: 0 };
        group.count += 1;
        group.sum += row.value;
        groups.set(row.group, group);
    }
    return groups;
}

/** The incremental view maintenance generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IvmInput | null) ?? {};
    const rows: Row[] = Array.isArray(task.rows)
        ? task.rows.map((row) => ({ group: String(row.group), value: Number(row.value) }))
        : DEFAULT_ROWS.map((row) => ({ ...row }));
    const deltas: Delta[] = Array.isArray(task.deltas)
        ? task.deltas.map((delta) => ({
              group: String(delta.group),
              value: Number(delta.value),
              sign: delta.sign === -1 ? -1 : 1,
          }))
        : DEFAULT_DELTAS.map((delta) => ({ ...delta }));

    const groups = new Map<string, GroupState>();
    const dropped = new Set<string>();
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        currentDelta: number,
        activeGroup: string | null,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(rows, groups, deltas, currentDelta, activeGroup, dropped),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: viewMeta(rows, groups, deltas, currentDelta),
        };
        step += 1;
        return frame;
    };

    yield emit("Start with the base table and an empty materialized view.", 0, -1, null);

    for (const row of rows) {
        yield emit(`Scan base tuple ${row.group}:${row.value} into the view.`, 0, -1, null);
        const group = groups.get(row.group) ?? { count: 0, sum: 0 };
        group.count += 1;
        group.sum += row.value;
        groups.set(row.group, group);
        yield emit(
            `Store count ${group.count} and sum ${group.sum} for group ${row.group}.`,
            1,
            -1,
            row.group,
        );
    }

    for (let index = 0; index < deltas.length; index += 1) {
        const delta = deltas[index]!;
        yield emit(
            `Next delta ${delta.sign > 0 ? "inserts" : "deletes"} ${delta.group}:${delta.value}.`,
            2,
            index,
            delta.group,
        );
        const group = groups.get(delta.group) ?? { count: 0, sum: 0 };
        group.count += delta.sign;
        group.sum += delta.sign * delta.value;
        if (delta.sign > 0) {
            rows.push({ group: delta.group, value: delta.value });
            dropped.delete(delta.group);
        } else {
            const at = rows.findIndex(
                (row) => row.group === delta.group && row.value === delta.value,
            );
            if (at >= 0) rows.splice(at, 1);
        }
        if (group.count <= 0) {
            groups.delete(delta.group);
            dropped.add(delta.group);
            yield emit(
                `Group ${delta.group} lost its last tuple, so drop it from the view.`,
                5,
                index,
                delta.group,
            );
        } else {
            groups.set(delta.group, group);
            if (delta.sign > 0) {
                yield emit(
                    `Insert applied: group ${delta.group} is now ${group.count}/${group.sum}.`,
                    3,
                    index,
                    delta.group,
                );
            } else {
                yield emit(
                    `Delete applied: group ${delta.group} is now ${group.count}/${group.sum}.`,
                    4,
                    index,
                    delta.group,
                );
            }
        }
    }

    const recomputed = fullRecompute(rows);
    const keys = [...groups.keys()].sort();
    const matches =
        keys.length === recomputed.size &&
        keys.every((key) => {
            const kept = groups.get(key);
            const fresh = recomputed.get(key);
            return (
                kept !== undefined &&
                fresh !== undefined &&
                kept.count === fresh.count &&
                kept.sum === fresh.sum
            );
        });
    yield emit(
        matches
            ? "The maintained view matches a full recomputation of the base table."
            : "The maintained view differs from a full recomputation.",
        6,
        deltas.length,
        null,
    );
    yield emit(
        `Done: ${groups.size} group(s) remain in the view after ${deltas.length} delta(s).`,
        7,
        deltas.length,
        null,
    );
}

/** The incremental view maintenance module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rebuilding an aggregate over a huge table after every small change is wasteful. Because count and sum are decomposable, a single inserted or deleted tuple only shifts two numbers in one group: add or subtract one from the count and the tuple value from the sum. The view therefore stays correct after every delta while each update touches one group entry, and a group disappears exactly when its count falls to zero.",
        invariants: [
            "After each delta the group count equals the number of live base tuples in that group and the sum equals their total value.",
            "The sum of all group counts equals the number of live base tuples.",
            "A group present in the view always has a positive count.",
        ],
        correctness:
            "Count and sum are commutative monoids under addition, so applying a delta of plus or minus one tuple is exactly adding or subtracting its contribution. By induction over the delta stream, the stored pair for every group equals the aggregate of the multiset of live tuples: the base case is the initial full scan, and each step adds or removes one tuple from both the multiset and the stored pair. Deleting a group at count zero is safe because no live tuple references it, and a later insert recreates it from zero.",
        complexityRationale:
            "The initial scan touches every base tuple once, so it costs O(n). Each delta tuple updates a single hash map entry, which is O(1) expected time, and the view stores one pair per group, O(g) space. A full recomputation would cost O(n) per change, which is the cost this algorithm removes.",
        uses: [
            "Streaming dashboards that keep running aggregates over changing events",
            "Materialized views in databases that are refreshed from change logs",
            "Incremental computation in spreadsheet and dataflow engines",
        ],
        references: [
            "Gupta and Mumick, Maintenance of Materialized Views: Problems, Techniques, and Applications, 1995",
            "Koch, Incremental Query Evaluation in a Ring of Databases, PODS 2010",
            "Green, Karvounarakis, and Tannen, Provenance Semirings, PODS 2007",
        ],
        workedExample:
            "Starting from a:3, b:5, a:2, c:4 the view is a 2/5, b 1/5, c 1/4. Inserting a:7 makes a 3/12. Deleting c:4 drops c. Deleting a:2, then a:3, then a:7 walks a down to 0 and removes it. A full rescan at any point returns exactly the same pairs.",
    },
    id: "incremental-view-maintenance",
    name: "Incremental View Maintenance",
    category: "production-systems",
    complexity: { time: "O(n) build, O(1) per delta", space: "O(groups)" },
    defaultInput: {
        rows: DEFAULT_ROWS.map((row) => ({ ...row })),
        deltas: DEFAULT_DELTAS.map((delta) => ({ ...delta })),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the view once by scanning the base table",
        "store one count and one sum for each group",
        "for each change in the delta stream",
        "if the change inserts a tuple, add one to the count and its value to the sum",
        "if the change deletes a tuple, subtract them instead",
        "when a group count reaches zero, drop the group",
        "the maintained view equals a full recomputation",
        "done: report the final groups",
    ],
};

export default module;
