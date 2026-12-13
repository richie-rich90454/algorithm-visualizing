/**
 * project-crashing-series-parallel-dp.ts - Minimum-cost project crashing on a
 * series-parallel network.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A project is a network of activities. Each activity has several
 * (duration, cost) options: the normal plan is slow and cheap, a crashed plan
 * is fast and expensive. Series-parallel networks combine subprojects two ways:
 *
 *   series:   duration = d1 + d2, cost = c1 + c2
 *   parallel: duration = max(d1, d2), cost = c1 + c2
 *
 * For every node the DP keeps the cheapest cost for each achievable duration:
 *
 *   curve[d] = minimum cost that finishes the node in exactly d days
 *
 * A deadline then reads the cheapest entry with d <= deadline.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(nodes * D^2) where D is the duration cap
 *   Space: O(nodes * D)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the duration axis, row 1 the accumulated curve, row 2 the child
 *     or option being combined.
 *   - The pair under test is YELLOW (comparing), the improved result is GREEN
 *     (sorted), and a dominated duration turns RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Costs only ever increase as durations shrink, so dominated entries can
 *     be discarded without losing the deadline optimum.
 *   - Series is min-plus convolution; parallel is the same convolution over
 *     the max semiring.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Expr =
    | { kind: "activity"; name: string; options: Array<{ duration: number; cost: number }> }
    | { kind: "series" | "parallel"; children: Expr[] };

const DEFAULT_PROJECT: Expr = {
    kind: "series",
    children: [
        {
            kind: "activity",
            name: "Survey",
            options: [
                { duration: 3, cost: 0 },
                { duration: 2, cost: 2 },
                { duration: 1, cost: 5 },
            ],
        },
        {
            kind: "parallel",
            children: [
                {
                    kind: "activity",
                    name: "Permit",
                    options: [
                        { duration: 2, cost: 0 },
                        { duration: 1, cost: 3 },
                    ],
                },
                {
                    kind: "activity",
                    name: "Materials",
                    options: [
                        { duration: 4, cost: 0 },
                        { duration: 3, cost: 1 },
                        { duration: 2, cost: 4 },
                    ],
                },
            ],
        },
        {
            kind: "activity",
            name: "Build",
            options: [
                { duration: 2, cost: 0 },
                { duration: 1, cost: 2 },
            ],
        },
    ],
};

const MAX_DURATION = 12;

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function normalizeExpr(raw: unknown, state: { remaining: number }, depth: number): Expr | null {
    if (state.remaining <= 0 || depth < 0) return null;
    const record = (raw as { kind?: unknown; name?: unknown; options?: unknown; children?: unknown } | null) ?? {};
    if (record.kind === "activity") {
        state.remaining -= 1;
        const name = typeof record.name === "string" && record.name.length > 0 ? record.name : "Task";
        const options = Array.isArray(record.options)
            ? record.options
                  .map((entry) => {
                      const option = (entry as { duration?: unknown; cost?: unknown } | null) ?? {};
                      const duration = clampInt(option.duration, 0, 0, 5);
                      const cost = clampInt(option.cost, 0, 0, 99);
                      return { duration, cost };
                  })
                  .slice(0, 4)
            : [];
        return { kind: "activity", name, options: options.length > 0 ? options : [{ duration: 1, cost: 0 }] };
    }
    if (record.kind === "series" || record.kind === "parallel") {
        const children = Array.isArray(record.children)
            ? record.children
                  .map((child) => normalizeExpr(child, state, depth - 1))
                  .filter((child): child is Expr => child !== null)
                  .slice(0, 3)
            : [];
        if (children.length === 0) return null;
        return { kind: record.kind, children };
    }
    return null;
}

function normalize(input: unknown): { project: Expr; deadline: number } {
    const raw = (input as { project?: unknown; deadline?: unknown } | null) ?? {};
    const project =
        normalizeExpr(raw.project, { remaining: 6 }, 3) ??
        normalizeExpr(DEFAULT_PROJECT, { remaining: 6 }, 3) ??
        DEFAULT_PROJECT;
    return { project, deadline: clampInt(raw.deadline, 7, 0, MAX_DURATION) };
}

/** Total of the largest duration of every activity, used to size the axis. */
function maxDuration(expr: Expr): number {
    if (expr.kind === "activity") return Math.max(0, ...expr.options.map((option) => option.duration));
    const values = expr.children.map(maxDuration);
    return expr.kind === "series" ? values.reduce((sum, value) => sum + value, 0) : Math.max(0, ...values);
}

interface NodeResult {
    expr: Expr;
    label: string;
    curve: number[];
    /** For a composite, the child duration that produced each entry; for an activity, the option index. */
    arg: number[][];
    children: NodeResult[];
}

function makeCells(rows: Array<Array<number | string>>, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value: typeof value === "number" ? value : String(value),
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function formatCurve(curve: number[]): string[] {
    return curve.map((value) => (Number.isFinite(value) ? String(value) : "·"));
}

/**
 * The project crashing generator.
 *
 * @param input `{ project, deadline }` with a series-parallel expression.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { project, deadline: rawDeadline } = normalize(input);
    const cap = Math.min(MAX_DURATION, Math.max(1, maxDuration(project)));
    const deadline = Math.min(rawDeadline, cap);
    const durations = Array.from({ length: cap + 1 }, (_v, d) => d);
    let step = 0;

    const frame = (
        line: number,
        rows: Array<Array<number | string>>,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { cap, deadline, ...meta },
    });

    const blankCurve = (): number[] => new Array<number>(cap + 1).fill(Number.POSITIVE_INFINITY);

    yield frame(
        0,
        [durations, Array.from({ length: cap + 1 }, () => "·"), Array.from({ length: cap + 1 }, () => "·")],
        new Map(),
        `Series-parallel project with a ${cap}-day axis and a deadline of ${deadline}.`,
        { activities: [] },
    );

    const evaluate = function* (expr: Expr, path: string): Generator<VisualFrame, NodeResult, unknown> {
        if (expr.kind === "activity") {
            const curve = blankCurve();
            const arg: number[][] = Array.from({ length: cap + 1 }, () => []);
            yield frame(
                1,
                [durations, formatCurve(curve), Array.from({ length: cap + 1 }, () => "·")],
                new Map(),
                `Evaluate activity ${path}${expr.name} with ${expr.options.length} crash options.`,
                { node: expr.name, kind: "activity" },
            );
            for (let option = 0; option < expr.options.length; option += 1) {
                const { duration, cost } = expr.options[option]!;
                if (duration > cap) continue;
                const optionRow = Array.from({ length: cap + 1 }, (_v, d) => (d === duration ? cost : "·"));
                const previous = curve[duration];
                if (cost < (previous ?? Number.POSITIVE_INFINITY)) {
                    curve[duration] = cost;
                    arg[duration] = [option];
                }
                yield frame(
                    2,
                    [durations, formatCurve(curve), optionRow],
                    new Map([
                        [`1,${duration}`, Number.isFinite(previous) ? "comparing" : "sorted"],
                        [`2,${duration}`, "active"],
                    ]),
                    `Option ${option}: ${duration} days for ${cost}; keep the cheaper cost at that duration.`,
                    { node: expr.name, option, duration, cost },
                );
            }
            const pruned = prune(curve, arg);
            yield frame(
                5,
                [durations, formatCurve(pruned.curve), Array.from({ length: cap + 1 }, () => "·")],
                new Map(pruned.curve.map((value, d) => [`1,${d}`, Number.isFinite(value) ? "sorted" : "error"] as [string, EntityState])),
                `Activity ${expr.name} keeps ${pruned.curve.filter(Number.isFinite).length} non-dominated durations.`,
                { node: expr.name, kept: pruned.curve.filter(Number.isFinite).length },
            );
            return { expr, label: expr.name, curve: pruned.curve, arg: pruned.arg, children: [] };
        }

        const children: NodeResult[] = [];
        for (let index = 0; index < expr.children.length; index += 1) {
            children.push(yield* evaluate(expr.children[index]!, `${path}${index + 1}/`));
        }

        let accCurve = children[0]!.curve.slice();
        let accArg: number[][] = accCurve.map((_value, d) => (Number.isFinite(accCurve[d] ?? Infinity) ? [d] : []));
        for (let index = 1; index < children.length; index += 1) {
            const child = children[index]!;
            const nextCurve = blankCurve();
            const nextArg: number[][] = Array.from({ length: cap + 1 }, () => []);
            yield frame(
                1,
                [durations, formatCurve(accCurve), formatCurve(child.curve)],
                new Map(),
                `Combine ${expr.kind} node ${path} with ${child.label}.`,
                { node: path, kind: expr.kind },
            );
            for (let d1 = 0; d1 <= cap; d1 += 1) {
                if (!Number.isFinite(accCurve[d1])) continue;
                for (let d2 = 0; d2 <= cap; d2 += 1) {
                    if (!Number.isFinite(child.curve[d2])) continue;
                    const duration = expr.kind === "series" ? d1 + d2 : Math.max(d1, d2);
                    if (duration > cap) continue;
                    const candidate = (accCurve[d1] ?? 0) + (child.curve[d2] ?? 0);
                    if (candidate < (nextCurve[duration] ?? Number.POSITIVE_INFINITY)) {
                        nextCurve[duration] = candidate;
                        nextArg[duration] = [...(accArg[d1] ?? []), d2];
                    }
                    yield frame(
                        expr.kind === "series" ? 3 : 4,
                        [durations, formatCurve(nextCurve), formatCurve(child.curve)],
                        new Map([
                            [`1,${d1}`, "comparing"],
                            [`2,${d2}`, "comparing"],
                            [`1,${duration}`, "sorted"],
                        ]),
                        `${expr.kind}: ${d1} and ${d2} give ${duration} days at cost ${candidate}.`,
                        { node: path, d1, d2, duration, candidate },
                    );
                }
            }
            accCurve = nextCurve;
            accArg = nextArg;
        }

        const pruned = prune(accCurve, accArg);
        yield frame(
            5,
            [durations, formatCurve(pruned.curve), Array.from({ length: cap + 1 }, () => "·")],
            new Map(pruned.curve.map((value, d) => [`1,${d}`, Number.isFinite(value) ? "sorted" : "error"] as [string, EntityState])),
            `${expr.kind} node ${path} keeps ${pruned.curve.filter(Number.isFinite).length} non-dominated durations.`,
            { node: path, kind: expr.kind, kept: pruned.curve.filter(Number.isFinite).length },
        );
        return { expr, label: path, curve: pruned.curve, arg: pruned.arg, children };
    };

    const root = yield* evaluate(project, "");

    let answerDuration = -1;
    let answer = Number.POSITIVE_INFINITY;
    for (let d = 0; d <= deadline; d += 1) {
        const value = root.curve[d] ?? Number.POSITIVE_INFINITY;
        if (value < answer) {
            answer = value;
            answerDuration = d;
        }
    }
    if (answerDuration < 0) {
        answerDuration = Math.max(0, root.curve.findIndex(Number.isFinite));
        answer = root.curve[answerDuration] ?? 0;
    }

    const plan: string[] = [];
    const reconstruct = (node: NodeResult, duration: number): void => {
        if (node.expr.kind === "activity") {
            const option = node.arg[duration]?.[0] ?? 0;
            const chosen = node.expr.options[option] ?? { duration, cost: 0 };
            plan.push(`${node.expr.name}: ${duration}d $${chosen.cost}`);
            return;
        }
        const childDurations = node.arg[duration] ?? [];
        node.children.forEach((child, index) => {
            const childDuration = childDurations[index];
            if (childDuration !== undefined) reconstruct(child, childDuration);
        });
    };
    reconstruct(root, answerDuration);

    yield frame(
        6,
        [durations, formatCurve(root.curve), root.curve.map((value, d) => (d === answerDuration ? "pick" : value === answer ? "tie" : "·"))],
        new Map([
            [`1,${answerDuration}`, "sorted"],
            ...durations.map((d) => [`2,${d}`, d <= deadline ? "highlight" : "unvisited"] as [string, EntityState]),
        ]),
        `Deadline ${deadline}: the cheapest feasible duration is ${answerDuration} days at cost ${answer}.`,
        { answer, answerDuration, plan },
    );

    yield frame(
        7,
        [durations, formatCurve(root.curve), durations.map((d) => (d === answerDuration ? "chosen" : "·"))],
        new Map([[`1,${answerDuration}`, "sorted"]]),
        `Done: crash to ${answerDuration} days for ${answer} - ${plan.join(", ")}.`,
        { answer, answerDuration, plan, deadline },
    );
}

/** Keep only entries whose cost beats every shorter duration. */
function prune(curve: number[], arg: number[][]): { curve: number[]; arg: number[][] } {
    const nextCurve = curve.slice();
    const nextArg = arg.map((entry) => [...entry]);
    let best = Number.POSITIVE_INFINITY;
    for (let d = 0; d < curve.length; d += 1) {
        const value = curve[d] ?? Number.POSITIVE_INFINITY;
        if (value >= best) {
            nextCurve[d] = Number.POSITIVE_INFINITY;
            nextArg[d] = [];
        } else {
            best = value;
        }
    }
    return { curve: nextCurve, arg: nextArg };
}

/** The project crashing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "project-crashing-series-parallel-dp",
    name: "Project Crashing (Series-Parallel DP)",
    category: "dynamic-programming",
    complexity: { time: "O(nodes · D²)", space: "O(nodes · D)" },
    defaultInput: { project: DEFAULT_PROJECT, deadline: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the series-parallel project tree and the duration cap",
        "evaluate nodes bottom-up: curve[d] <- minimum cost to finish the node in d days",
        "activity: for each crash option, curve[duration] <- min(curve[duration], cost)",
        "series: for each pair of child durations, candidate <- c1 + c2 at d1 + d2",
        "parallel: for each pair, candidate <- c1 + c2 at max(d1, d2)",
        "drop a duration when some shorter duration costs no more",
        "answer <- min curve[d] over d <= deadline, then reconstruct the chosen options",
        "done: report the cheapest plan and its cost",
    ],
    education: {
        intuition:
            "A project network summarizes each subproject by the cheapest cost for every possible duration. Series parts add their durations, parallel parts wait for the slower branch, and costs always add. Once those tables exist for the children, the parent table is a small combination problem, and a deadline just reads the cheapest feasible entry.",
        invariants: [
            "curve[d] is the minimum cost for exactly d days, or infinity when d is unreachable.",
            "The cost curve is nondecreasing after dominated entries are removed.",
            "Series durations add and parallel durations take the maximum, while costs always add.",
        ],
        correctness:
            "Every way to finish a series node in d days splits d into d1 + d2 for its children, and every combination is examined, so the minimum is exact. A parallel node finishes when both branches do, so its duration is max(d1, d2), again over every pair. Induction over the expression tree proves each curve is optimal. Pruning removes a longer duration only when a shorter one is at least as cheap, which cannot change the best cost for any deadline.",
        complexityRationale:
            "A node with duration cap D combines at most D x D child entries, and there are O(nodes) nodes, giving O(nodes * D^2) time. Each node keeps one curve of length D plus one predecessor entry per duration, so total space is O(nodes * D).",
        uses: [
            "Construction and engineering projects with crashable activities",
            "Hardware design where a faster component costs more",
            "Supply contracts that trade lead time against expediting fees",
        ],
        references: [
            "Fulkerson, D. R., 'A network flow computation for project cost curves', Management Science, 1961",
            "Kelley, J. E. and Walker, M. R., 'Critical-path planning and scheduling', Eastern Joint Computer Conference, 1959",
            "Lawler, E. L., Combinatorial Optimization: Networks and Matroids, Holt, Rinehart and Winston, 1976",
        ],
        workedExample:
            "Two parallel activities take 4 and 2 days at zero cost. Crashing the slow one to 3 days costs 1, so the parallel subproject reaches 3 days for 1. In series with a 2-day activity the project takes 5 days, and a deadline of 5 picks that plan while a deadline of 6 keeps the free plan.",
    },
};

export default module;
