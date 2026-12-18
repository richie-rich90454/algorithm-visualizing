/**
 * volcano-iterator-model.ts - Volcano Iterator Query Execution
 *
 * The Volcano model executes a query plan as a tree of operators, each with
 * open, next, and close. The root's next() pulls one tuple at a time: limit
 * asks project, project asks filter, filter asks scan, and scan returns the
 * next stored row. Control returns upward one tuple at a time, so no operator
 * materializes the whole input. This pull-based interface is the classic
 * tuple-at-a-time execution engine used by many relational databases.
 *
 * Time:  O(r) for r scanned rows
 * Space: O(d) for plan depth plus O(output)
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export type Row = number[];

export interface TraceEvent {
    kind: "open" | "pull" | "skip" | "project" | "limit-stop";
    node: string;
    row?: Row;
}

export interface VolcanoResult {
    output: Row[];
    trace: TraceEvent[];
    scanPulls: number;
}

interface Operator {
    id: string;
    kind: string;
    children: Operator[];
    next(): Row | null;
}

function pull(operator: Operator, trace: TraceEvent[]): Row | null {
    const event: TraceEvent = { kind: "pull", node: operator.id };
    trace.push(event);
    const row = operator.next();
    if (row) event.row = row;
    return row;
}

function buildPlan(
    rows: Row[],
    divisor: number,
    factor: number,
    limit: number,
    trace: TraceEvent[],
): Operator {
    let cursor = 0;
    const scan: Operator = {
        id: "scan",
        kind: "Scan",
        children: [],
        next() {
            const row = rows[cursor] ?? null;
            if (row) cursor += 1;
            return row;
        },
    };

    const filter: Operator = {
        id: "filter",
        kind: "Filter",
        children: [scan],
        next() {
            for (;;) {
                const row = pull(scan, trace);
                if (!row) return null;
                if ((row[0] ?? 0) % divisor === 0) return row;
                trace.push({ kind: "skip", node: "filter", row });
            }
        },
    };

    const project: Operator = {
        id: "project",
        kind: "Project",
        children: [filter],
        next() {
            const row = pull(filter, trace);
            if (!row) return null;
            const mapped = row.map((value) => value * factor);
            trace.push({ kind: "project", node: "project", row: mapped });
            return mapped;
        },
    };

    let emitted = 0;
    const limitOp: Operator = {
        id: "limit",
        kind: "Limit",
        children: [project],
        next() {
            if (emitted >= limit) {
                trace.push({ kind: "limit-stop", node: "limit" });
                return null;
            }
            const row = pull(project, trace);
            if (row) emitted += 1;
            return row;
        },
    };

    const openOrder = [limitOp, project, filter, scan];
    for (const operator of openOrder) trace.push({ kind: "open", node: operator.id });
    return limitOp;
}

/** Execute the plan and return the output plus the recorded operator trace. */
export function executeVolcano(
    rows: Row[],
    divisor: number,
    factor: number,
    limit: number,
): VolcanoResult {
    const safeDivisor = Math.max(1, Math.trunc(divisor));
    const safeLimit = Math.max(0, Math.trunc(limit));
    const trace: TraceEvent[] = [];
    const root = buildPlan(
        rows.map((row) => row.slice()),
        safeDivisor,
        factor,
        safeLimit,
        trace,
    );
    const output: Row[] = [];
    for (;;) {
        const row = pull(root, trace);
        if (!row) break;
        output.push(row);
    }
    return {
        output,
        trace,
        scanPulls: trace.filter(
            (event) => event.kind === "pull" && event.node === "scan" && event.row !== undefined,
        ).length,
    };
}

const NODES: Array<{ id: string; kind: string; depth: number; parentId: string }> = [
    { id: "limit", kind: "Limit", depth: 0, parentId: "" },
    { id: "project", kind: "Project", depth: 1, parentId: "limit" },
    { id: "filter", kind: "Filter", depth: 2, parentId: "project" },
    { id: "scan", kind: "Scan", depth: 3, parentId: "filter" },
];

function treeEntities(activeId: string, touched: Set<string>): VisualEntity[] {
    return NODES.map((node) => ({
        id: node.id,
        type: "node" as const,
        label: node.kind,
        value: node.kind,
        state: (node.id === activeId
            ? "active"
            : touched.has(node.id)
              ? "visited"
              : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: node.parentId, depth: node.depth, kind: node.kind },
    }));
}

function planEdges(): VisualEdge[] {
    return NODES.filter((node) => node.parentId !== "").map((node) => ({
        id: `edge-${node.parentId}-${node.id}`,
        sourceId: node.parentId,
        targetId: node.id,
        label: "",
        state: "idle" as EntityState,
        directed: true,
    }));
}

interface VolcanoInput {
    rows?: number[][];
    divisor?: number;
    factor?: number;
    limit?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VolcanoInput | null) ?? {};
    const rows: Row[] =
        Array.isArray(task.rows) && task.rows.length > 0
            ? task.rows.map((row) =>
                  Array.isArray(row) ? row.map((value) => Math.trunc(value)) : [],
              )
            : [[3], [8], [1], [12], [5], [10], [7]];
    const divisor = typeof task.divisor === "number" ? Math.max(1, Math.trunc(task.divisor)) : 3;
    const factor = typeof task.factor === "number" ? Math.trunc(task.factor) : 10;
    const limit = typeof task.limit === "number" ? Math.max(0, Math.trunc(task.limit)) : 2;
    const result = executeVolcano(rows, divisor, factor, limit);

    let step = 0;
    let output: Row[] = [];
    let pulled = 0;
    let skipped = 0;
    const touched = new Set<string>();
    const push = (
        codeLineNumber: number,
        description: string,
        activeId: string,
        meta: Record<string, number | string | boolean | number[] | number[][]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: treeEntities(activeId, touched),
            edges: planEdges(),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Built the plan Limit -> Project -> Filter -> Scan over ${rows.length} row(s); keep multiples of ${divisor}, scale by ${factor}, limit ${limit}.`,
        "",
        {
            family: "volcano-iterator",
            phase: "plan",
            output: [],
            pulled: 0,
            skipped: 0,
        },
    );

    for (const event of result.trace) {
        touched.add(event.node);
        if (event.kind === "open") {
            yield push(
                1,
                `Opened ${event.node}; every operator initializes its cursor from the root down.`,
                event.node,
                {
                    family: "volcano-iterator",
                    phase: "open",
                    node: event.node,
                    output: [...output],
                    pulled,
                    skipped,
                },
            );
        } else if (event.kind === "pull") {
            pulled += 1;
            yield push(
                event.node === "limit" ? 2 : 3,
                `${event.node}.next() pulled one tuple from its child.`,
                event.node,
                {
                    family: "volcano-iterator",
                    phase: "pull",
                    node: event.node,
                    output: [...output],
                    pulled,
                    skipped,
                },
            );
        } else if (event.kind === "skip") {
            skipped += 1;
            yield push(
                4,
                `Filter dropped [${(event.row ?? []).join(", ")}] because it fails the predicate.`,
                "filter",
                {
                    family: "volcano-iterator",
                    phase: "skip",
                    node: "filter",
                    row: event.row ?? [],
                    output: [...output],
                    pulled,
                    skipped,
                },
            );
        } else if (event.kind === "project") {
            output = [...output, event.row ?? []];
            yield push(
                5,
                `Project emitted [${(event.row ?? []).join(", ")}] after scaling the surviving row.`,
                "project",
                {
                    family: "volcano-iterator",
                    phase: "project",
                    node: "project",
                    row: event.row ?? [],
                    output: [...output],
                    pulled,
                    skipped,
                },
            );
        } else {
            yield push(
                6,
                `Limit reached ${limit} row(s) and stopped pulling; the scan is never asked again.`,
                "limit",
                {
                    family: "volcano-iterator",
                    phase: "limit-stop",
                    node: "limit",
                    output: [...output],
                    pulled,
                    skipped,
                },
            );
        }
    }

    yield push(
        7,
        `Result ${JSON.stringify(output)} after pulling ${result.scanPulls} scan row(s) and skipping ${skipped}.`,
        "",
        {
            family: "volcano-iterator",
            phase: "done",
            output: result.output.flat(),
            resultRows: result.output.map((row) => row.join(",")).join(" | "),
            scanPulls: result.scanPulls,
            skipped,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A query plan is a tree where each operator only knows how to hand back one tuple at a time. The root asks its child for a tuple, the child asks its own child, and the request travels down to the scan. Each operator returns a single tuple up the same path. Because nothing is materialized in bulk, memory stays proportional to the depth of the plan.",
        invariants: [
            "Every next() call on a parent produces exactly one pull on its child, unless the parent short-circuits.",
            "Filter returns only rows that satisfy the predicate.",
            "Project returns one transformed row for each row it receives from filter.",
            "Limit pulls at most limit rows from project.",
        ],
        correctness:
            "By induction over the tree, each operator returns exactly the tuples its semantics prescribe: scan returns the stored rows in order, filter removes failing rows, project maps survivors, and limit truncates. The root therefore yields the first limit rows that pass the filter, each scaled by the factor. The brute-force reference filters and slices the same input, so the two outputs match for every configured limit.",
        complexityRationale:
            "A tuple-at-a-time engine does constant work per operator per tuple, so r scanned rows cost O(r) time across the plan. Storage is the plan's call stack, which is proportional to depth, plus the output rows.",
        uses: [
            "Explaining pull-based database execution",
            "Teaching open, next, and close operator lifecycles",
            "Contrasting tuple-at-a-time with vectorized execution",
        ],
        references: [
            "Graefe, Encapsulation of Parallelism in the Volcano Query Processing System, SIGMOD, 1990",
            "Graefe, Volcano: An Extensible and Parallel Query Evaluation System, IEEE TKDE, 1994",
            "Ramakrishnan and Gehrke, Database Management Systems, chapter on query evaluation",
        ],
        workedExample:
            "With rows 3, 8, 1, 12, 5, 10, 7, the filter keeps multiples of three: 3 and 12. Project scales them to 30 and 120, and the limit of two stops after both. The scan is pulled once per candidate row, and the eighth pull never happens because limit already stopped.",
    },
    id: "volcano-iterator-model",
    name: "Volcano Iterator Query Execution",
    category: "production-systems",
    complexity: { time: "O(r)", space: "O(d)" },
    defaultInput: { rows: [[3], [8], [1], [12], [5], [10], [7]], divisor: 3, factor: 10, limit: 2 },
    visualType: "tree",
    run,
    pseudocode: [
        "build the operator tree: scan below filter below project below limit",
        "open every operator from the root down to the scan",
        "call next on the root to ask for one output row",
        "each operator calls next on its child when it needs a row",
        "the filter skips rows that fail the predicate",
        "the project maps surviving rows to the output shape",
        "the limit stops after the requested number of rows",
        "close the tree and report the result rows",
    ],
};

export default module;
