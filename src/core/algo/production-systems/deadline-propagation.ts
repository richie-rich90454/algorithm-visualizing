/**
 * deadline-propagation.ts - End-to-End Deadline Propagation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A request carries one absolute deadline through a chain of services. Each
 * service receives the remaining budget on arrival, clamps its own deadline
 * to the smaller of the global deadline and now plus its configured timeout,
 * performs its work, and recomputes the budget. If the budget is exhausted the
 * service fails fast instead of calling downstream, which stops wasted work.
 * Otherwise it forwards the smaller budget. Clamping is what prevents one slow
 * hop from extending the caller's deadline.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(h) for h services
 *   Space: O(h) for the per-hop table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one service with arrival budget, local deadline, work,
 *     finish time, remaining budget, and outcome.
 *   - The cell being computed is yellow; completed hops are green.
 *   - A timeout is red and all later rows stay empty.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Hop {
    service: string;
    work: number;
    timeout: number;
}

interface DeadlineInput {
    deadline?: number;
    hops?: Hop[];
}

const defaultDeadline = 100;
const defaultHops: Hop[] = [
    { service: "gateway", work: 10, timeout: 80 },
    { service: "auth", work: 15, timeout: 50 },
    { service: "inventory", work: 20, timeout: 30 },
    { service: "payment", work: 25, timeout: 20 },
];
const COLUMNS = ["arrival", "local", "work", "finish", "remaining", "outcome"];

/** Build the hop table with six columns per service. */
function makeCells(table: string[][], active: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        for (let col = 0; col < COLUMNS.length; col += 1) {
            const label = table[row]?.[col] ?? "-";
            let state: EntityState = "idle";
            if (label !== "-") {
                if (row === active && label === "timeout") {
                    state = "error";
                } else if (row === active) {
                    state = "comparing";
                } else if (row < active) {
                    state = "sorted";
                }
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: Number.parseFloat(label) || 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: COLUMNS[col]! },
            });
        }
    }
    return cells;
}

/** The deadline propagation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DeadlineInput | null) ?? {};
    const deadline =
        typeof task.deadline === "number" && task.deadline > 0 ? task.deadline : defaultDeadline;
    const hops: Hop[] =
        Array.isArray(task.hops) && task.hops.length > 0
            ? task.hops
                  .filter(
                      (hop) => hop && Number.isFinite(Number(hop.work)) && Number(hop.work) >= 0,
                  )
                  .map((hop) => ({
                      service: typeof hop.service === "string" ? hop.service : "service",
                      work: Number(hop.work),
                      timeout:
                          Number.isFinite(Number(hop.timeout)) && Number(hop.timeout) > 0
                              ? Number(hop.timeout)
                              : deadline,
                  }))
            : defaultHops.map((hop) => ({ ...hop }));
    const safeHops = hops.length > 0 ? hops : defaultHops.map((hop) => ({ ...hop }));
    const table: string[][] = safeHops.map(() => new Array(COLUMNS.length).fill("-"));
    let now = 0;
    let remaining = deadline;
    let step = 0;
    const base = {
        rows: safeHops.length,
        cols: COLUMNS.length,
        deadline,
        now,
        remaining,
        hop: -1,
        service: "",
        localDeadline: deadline,
        outcome: "running",
        done: false,
    };

    yield {
        stepNumber: step++,
        entities: makeCells(table, -1),
        edges: [],
        description: `A request starts at time 0 with an absolute deadline of ${deadline}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };

    let outcome = "ok";
    let failedHop = -1;
    for (let index = 0; index < safeHops.length; index += 1) {
        const hop = safeHops[index]!;
        const arrival = remaining;
        table[index]![0] = arrival.toFixed(1);
        const meta = {
            ...base,
            hop: index,
            service: hop.service,
            timeout: hop.timeout,
            now,
            remaining,
            localDeadline: Math.min(now + remaining, now + hop.timeout),
        };

        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `${hop.service} receives a remaining budget of ${arrival.toFixed(1)} at time ${now.toFixed(1)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta,
        };

        const localDeadline = Math.min(now + remaining, now + hop.timeout);
        table[index]![1] = localDeadline.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Clamp the local deadline to min(${now.toFixed(1)} + ${arrival.toFixed(1)}, ${now.toFixed(1)} + ${hop.timeout}) = ${localDeadline.toFixed(1)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...meta, localDeadline },
        };

        now += hop.work;
        table[index]![2] = hop.work.toFixed(1);
        table[index]![3] = now.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `${hop.service} performs ${hop.work} unit(s) of work and finishes at time ${now.toFixed(1)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...meta, now, localDeadline },
        };

        remaining = localDeadline - now;
        table[index]![4] = remaining.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Remaining budget after the work is ${remaining.toFixed(1)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { ...meta, now, remaining, localDeadline },
        };

        if (remaining <= 0) {
            outcome = "timeout";
            failedHop = index;
            table[index]![5] = "timeout";
            yield {
                stepNumber: step++,
                entities: makeCells(table, index),
                edges: [],
                description: `${hop.service} is out of budget, so it fails fast and never calls downstream.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { ...meta, now, remaining, localDeadline, outcome, done: true },
            };
            break;
        }

        table[index]![5] = "ok";
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `${hop.service} passes the ${remaining.toFixed(1)} remaining budget to the next service.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { ...meta, now, remaining, localDeadline, outcome: "running" },
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(table, failedHop >= 0 ? failedHop : safeHops.length - 1),
        edges: [],
        description:
            outcome === "timeout"
                ? `Done: timed out at ${safeHops[failedHop]!.service} with ${remaining.toFixed(1)} remaining; later services were skipped.`
                : `Done: all ${safeHops.length} service(s) completed with ${remaining.toFixed(1)} budget to spare.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            ...base,
            now,
            remaining,
            hop: failedHop >= 0 ? failedHop : safeHops.length - 1,
            outcome,
            done: true,
        },
    };
}

/** The deadline propagation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A caller sets one deadline for the whole request and every service passes the leftover time along. Before doing work, a service caps its own deadline at now plus its timeout, so it can never wait longer than it was configured to. After the work it subtracts the elapsed time; a nonpositive result means there is no point starting the next call, so it returns an error immediately.",
        invariants: [
            "The local deadline never exceeds the global deadline.",
            "The local deadline never exceeds now plus the service timeout.",
            "The remaining budget is the local deadline minus the finish time.",
            "A service with a nonpositive budget makes no downstream call.",
        ],
        correctness:
            "By induction, the budget handed to a service is the global deadline minus the elapsed time, clamped by every earlier local deadline. Clamping only lowers the deadline, so it can never grant more time than the caller allowed. If the work finishes before the local deadline the remaining value is positive and the next hop receives a correct smaller budget. If it is nonpositive the request cannot complete within the contract, so failing fast is equivalent to a downstream call that would time out, but without spending the work. The final outcome is therefore the same as running the full chain with the earliest deadline applied.",
        complexityRationale:
            "Each hop does a constant number of arithmetic operations and writes one table row, so h hops cost O(h) time and O(h) space.",
        uses: [
            "gRPC and microservice request deadlines",
            "Cancelling work that can no longer finish in time",
            "Preventing retry and queue amplification under overload",
        ],
        references: [
            "Beyer, Jones, Petoff, and Murphy, Site Reliability Engineering, O'Reilly, 2016",
            "Kleppmann, Designing Data-Intensive Applications, Chapter 8",
            "The gRPC documentation on deadline propagation",
        ],
        workedExample:
            "With deadline 100 and hops of work 10, 15, 20, 25 and timeouts 80, 50, 30, 20, the local deadlines are 80, 60, 55, and 65, each tighter than 100. The first three hops finish at times 10, 25, and 45 with budgets 70, 35, and 10. The fourth hop finishes at 70, past its local deadline of 65, so it reports timeout with minus five remaining and skips anything after it.",
    },
    id: "deadline-propagation",
    name: "Deadline Propagation",
    category: "production-systems",
    complexity: { time: "O(h)", space: "O(h)" },
    defaultInput: { deadline: defaultDeadline, hops: defaultHops },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an absolute deadline for the whole request",
        "each service receives the remaining budget on arrival",
        "clamp the local deadline to now plus the service timeout",
        "perform the local work",
        "recompute the remaining budget after the work",
        "if the budget is exhausted, fail fast without calling downstream",
        "otherwise pass the remaining budget to the next service",
        "done: report the final service, remaining time, and outcome",
    ],
};

export default module;
