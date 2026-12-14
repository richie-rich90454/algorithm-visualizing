/**
 * capacity-expansion-planning-dp.ts - Capacity Expansion Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A planner faces a demand for capacity in each of T periods. Existing
 * capacity carries over, and in any period the planner may add capacity in
 * fixed-size blocks. Adding blocks costs a fixed charge plus a per-block
 * price, and capacity below demand incurs a shortage penalty. The goal is the
 * cheapest total of expansion and shortage costs.
 *
 * With f(t, c) the best cost from period t onward when c units are installed:
 *
 *   f(T, c) = 0
 *   f(t, c) = min over blocks a of
 *             expansion(a) + penalty(c + a, demand[t]) + f(t+1, c + a)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * C * (C / block))
 *   Space: O(T * C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are periods, columns are installed capacity levels.
 *   - The state being filled is YELLOW (active).
 *   - The capacity level chosen by the best action is CYAN (path).
 *   - Completed rows below are GREEN (sorted); future rows are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - More capacity never hurts demand satisfaction, but it costs money.
 *   - A fixed charge makes the expansion cost concave in the number of blocks.
 *   - The optimal plan is recovered by following the argmin choices forward.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(lo, Math.min(hi, parsed));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            years?: number;
            demand?: number[];
            initialCapacity?: number;
            block?: number;
            maxCapacity?: number;
            unitCost?: number;
            fixedCost?: number;
            shortagePenalty?: number;
        } | null) ?? {};
    const years = clampInt(task.years, 4, 1, 6);
    const block = clampInt(task.block, 2, 1, 3);
    const maxCapacity = clampInt(task.maxCapacity, 10, block, 12);
    const initialCapacity = clampInt(task.initialCapacity, 0, 0, maxCapacity);
    const unitCost = clampInt(task.unitCost, 3, 1, 9);
    const fixedCost = clampInt(task.fixedCost, 2, 0, 9);
    const shortagePenalty = clampInt(task.shortagePenalty, 5, 1, 9);
    const rawDemand = task.demand ?? [2, 4, 6, 7];
    const demand = Array.from({ length: years }, (_, t) =>
        clampInt(rawDemand[t] ?? rawDemand[rawDemand.length - 1], maxCapacity, 0, maxCapacity),
    );

    const expansion = (added: number): number =>
        added === 0 ? 0 : fixedCost + unitCost * (added / block);
    const penalty = (capacity: number, need: number): number =>
        shortagePenalty * Math.max(0, need - capacity);

    const value: number[][] = Array.from({ length: years + 1 }, () =>
        new Array<number>(maxCapacity + 1).fill(0),
    );
    const choice: number[][] = Array.from({ length: years + 1 }, () =>
        new Array<number>(maxCapacity + 1).fill(0),
    );

    let step = 0;
    const cursor = { time: years, capacity: maxCapacity };

    const cells = (): VisualEntity[] =>
        Array.from({ length: years + 1 }, (_, time) =>
            Array.from({ length: maxCapacity + 1 }, (_, capacity) => {
                const filled =
                    time > cursor.time ||
                    (time === cursor.time &&
                        (time === years || capacity <= cursor.capacity));
                const current = time === cursor.time && capacity === cursor.capacity;
                const state: EntityState = current
                    ? "active"
                    : filled
                      ? "sorted"
                      : "idle";
                const shown = filled ? value[time]?.[capacity] : undefined;
                return {
                    id: `cell-${time}-${capacity}`,
                    type: "cell" as const,
                    label: shown === undefined ? "·" : String(shown),
                    value: shown ?? "·",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: time, col: capacity, time, capacity },
                };
            }),
        ).flat();

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            years,
            block,
            maxCapacity,
            initialCapacity,
            demand: [...demand],
            time: cursor.time,
            capacity: cursor.capacity,
            ...extra,
        },
    });

    yield frame(0, `Plan ${years} periods with demand ${demand.join(", ")} and blocks of ${block} units.`);
    yield frame(1, "After the last period nothing is left to pay, so the terminal row is zero.");

    for (let time = years - 1; time >= 0; time -= 1) {
        cursor.time = time;
        cursor.capacity = -1;
        yield frame(2, `Move to period ${time}, whose demand is ${demand[time]}.`, {
            periodDemand: demand[time] ?? 0,
        });
        for (let capacity = 0; capacity <= maxCapacity; capacity += 1) {
            cursor.capacity = capacity - 1;
            yield frame(3, `Solve for ${capacity} installed units at period ${time}.`, {
                installed: capacity,
            });
            yield frame(4, "Scan every block addition that fits under the cap.", {
                installed: capacity,
                actions: Math.floor((maxCapacity - capacity) / block) + 1,
            });

            let best = Number.POSITIVE_INFINITY;
            let bestAction = 0;
            for (let added = 0; added + capacity <= maxCapacity; added += block) {
                const next = capacity + added;
                const candidate =
                    expansion(added) +
                    penalty(next, demand[time] ?? 0) +
                    (value[time + 1]?.[next] ?? 0);
                if (candidate < best) {
                    best = candidate;
                    bestAction = added;
                }
            }
            yield frame(5, `Best addition is ${bestAction} units for a cost of ${best}.`, {
                installed: capacity,
                action: bestAction,
                candidate: best,
            });

            value[time]![capacity] = best;
            choice[time]![capacity] = bestAction;
            cursor.capacity = capacity;
            yield frame(6, `Store f(${time}, ${capacity}) = ${best}.`, {
                installed: capacity,
                action: bestAction,
                stored: best,
            });
        }
    }

    const plan: number[] = [];
    let installed = initialCapacity;
    for (let time = 0; time < years; time += 1) {
        const added = choice[time]?.[installed] ?? 0;
        plan.push(added);
        installed = Math.min(maxCapacity, installed + added);
    }
    const answer = value[0]?.[initialCapacity] ?? 0;
    cursor.time = 0;
    cursor.capacity = initialCapacity;
    yield frame(7, `Minimum total cost is ${answer}; one optimal plan adds ${plan.join(", ")}.`, {
        answer,
        plan,
    });
}

const module: AlgorithmModule = {
    id: "capacity-expansion-planning-dp",
    name: "Capacity Expansion Planning",
    category: "dynamic-programming",
    complexity: { time: "O(T * C * (C / block))", space: "O(T * C)" },
    defaultInput: {
        years: 4,
        demand: [2, 4, 6, 7],
        initialCapacity: 0,
        block: 2,
        maxCapacity: 10,
        unitCost: 3,
        fixedCost: 2,
        shortagePenalty: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the demand forecast, block size, and cost parameters",
        "set the terminal row f[T][c] <- 0 for every capacity c",
        "for period t from T-1 down to 0",
        "for each installed capacity c from 0 to C",
        "for each block addition a that fits under C",
        "candidate <- expansion(a) + penalty(c+a, demand[t]) + f[t+1][c+a]",
        "keep the smallest candidate in f[t][c] and remember its a",
        "report f[0][initial] and the plan recovered from the choices",
    ],
    education: {
        intuition:
            "Capacity is the only memory the planner needs: once c units are installed, the past matters only through c. Each period trades a certain expansion bill against the risk of a shortage penalty. Solving the last period first means every continuation cost is already known when an earlier period is evaluated.",
        invariants: [
            "f(t,c) is the cheapest cost from period t onward with c units installed.",
            "The terminal row is zero for every capacity.",
            "Every stored entry equals the minimum over all legal block additions.",
        ],
        correctness:
            "For a fixed period and capacity, every admissible decision adds some number of blocks and then follows an optimal continuation. The candidate formula prices exactly that decision, and the minimum ranges over all of them, so f(t,c) is optimal whenever row t+1 is. The terminal row is trivially optimal, so backward induction proves every row. Following the recorded argmin from the initial state reconstructs an optimal plan.",
        complexityRationale:
            "There are T rows and C+1 columns. Each entry scans at most C/block+1 actions, so the time is O(T * C * (C / block)). Storing the value and choice tables takes O(T * C) space.",
        uses: [
            "Electricity generation and transmission expansion planning",
            "Factory and data-center capacity provisioning under growing demand",
            "Telecom or cloud capacity purchased in fixed increments",
            "Any inventory of durable capacity with a fixed charge",
        ],
        references: [
            "Manne, A. S., 'Capacity Expansion and Probabilistic Growth', Econometrica, 1961",
            "Bellman, R., Dynamic Programming, Princeton University Press, 1957",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "With one period of demand 4, block 2, unit cost 3, fixed charge 2, and shortage penalty 5: adding no capacity costs 4*5 = 20, adding two blocks costs 2+6 = 8 with no shortage, and adding one block costs 2+3+2*5 = 15. The minimum is 8, so the plan installs 4 units.",
    },
};

export default module;
