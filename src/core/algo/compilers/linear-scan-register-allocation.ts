/**
 * linear-scan-register-allocation.ts - Linear Scan Allocation (Poletto-Sarkar)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Linear scan allocation treats each live range as one interval [start, end]
 * and sweeps intervals in order of increasing start. A set of active intervals
 * is kept sorted by end point; intervals that ended before the current start
 * release their registers. If no register is free, the interval with the
 * farthest end is compared against the current one: the shorter-lived interval
 * is spilled so the longer-lived one can keep a register. It runs in near
 * linear time and is popular in just-in-time compilers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting plus O(n * k) for the active list
 *   Space: O(n + k) for intervals, active list, and register map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per live interval shows its name and span.
 *   - Assigned intervals are green, spilled ones red, active ones amber.
 *   - meta carries the register map and the active list.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Interval {
    name: string;
    start: number;
    end: number;
}

const DEFAULT_INTERVALS: Interval[] = [
    { name: "A", start: 0, end: 3.5 },
    { name: "B", start: 1, end: 5 },
    { name: "C", start: 2, end: 4 },
    { name: "E", start: 3.2, end: 9 },
    { name: "D", start: 6, end: 8 },
];

function normalize(input: unknown): { k: number; intervals: Interval[] } {
    const task = (input as { k?: unknown; intervals?: unknown } | null) ?? {};
    const k = typeof task.k === "number" && task.k >= 1 ? Math.floor(task.k) : 2;
    let intervals: Interval[] = DEFAULT_INTERVALS.map((i) => ({ ...i }));
    if (Array.isArray(task.intervals)) {
        intervals = (task.intervals as Array<{ name?: unknown; start?: unknown; end?: unknown }>)
            .filter((i) => typeof i.name === "string" && typeof i.start === "number" && typeof i.end === "number")
            .map((i) => ({ name: i.name as string, start: i.start as number, end: i.end as number }));
    }
    return { k, intervals };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { k, intervals } = normalize(input);
    const sorted = [...intervals].sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
    const active: Interval[] = [];
    const registerOf = new Map<string, number>();
    const spilled = new Set<string>();
    let step = 0;

    const frame = (
        description: string,
        line: number,
        currentName: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = sorted.map((interval, index) => {
            let state: EntityState = "idle";
            if (interval.name === currentName) state = "comparing";
            else if (spilled.has(interval.name)) state = "error";
            else if (registerOf.has(interval.name)) state = "sorted";
            else if (active.some((a) => a.name === interval.name)) state = "pivot";
            return {
                id: `interval-${interval.name}`,
                type: "cell" as const,
                label: `${interval.name} [${interval.start}, ${interval.end}]`,
                value: registerOf.get(interval.name) ?? -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, start: interval.start, end: interval.end },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 1,
                cols: sorted.length,
                k,
                registers: [...registerOf.entries()].sort().map(([name, r]) => `${name}=${r}`),
                spilled: [...spilled].sort(),
                active: [...active].sort((a, b) => a.end - b.end).map((a) => a.name),
                ...extra,
            },
        };
    };

    yield frame("Compute the live intervals of every variable.", 0, "");
    yield frame(`Sort the ${sorted.length} intervals by increasing start point.`, 1, "", {
        order: sorted.map((i) => i.name),
    });

    for (const cur of sorted) {
        const expired = active.filter((a) => a.end < cur.start);
        for (const interval of expired) {
            yield frame(`${interval.name} ends at ${interval.end}, before ${cur.name} starts at ${cur.start}.`, 2, interval.name);
            const index = active.findIndex((a) => a.name === interval.name);
            if (index >= 0) active.splice(index, 1);
            yield frame(`Release register ${registerOf.get(interval.name) ?? "-"} of ${interval.name}.`, 3, interval.name);
        }

        const used = new Set<number>();
        for (const interval of active) {
            const register = registerOf.get(interval.name);
            if (register !== undefined) used.add(register);
        }
        let free = -1;
        for (let r = 0; r < k; r += 1) {
            if (!used.has(r)) {
                free = r;
                break;
            }
        }

        if (free >= 0) {
            registerOf.set(cur.name, free);
            yield frame(`Register ${free} is free, so assign it to ${cur.name}.`, 4, cur.name);
        } else {
            yield frame(`No register is free for ${cur.name}; compare with the active intervals.`, 5, cur.name);
            let victim = active[0] as Interval | undefined;
            for (const interval of active) {
                if (victim === undefined || interval.end > victim.end || (interval.end === victim.end && interval.name.localeCompare(victim.name) < 0)) {
                    victim = interval;
                }
            }
            if (victim !== undefined && victim.end > cur.end) {
                const register = registerOf.get(victim.name) ?? 0;
                registerOf.delete(victim.name);
                spilled.add(victim.name);
                const index = active.findIndex((a) => a.name === victim.name);
                if (index >= 0) active.splice(index, 1);
                registerOf.set(cur.name, register);
                yield frame(`${victim.name} ends later (${victim.end} > ${cur.end}); spill it and reuse register ${register}.`, 6, cur.name);
            } else {
                spilled.add(cur.name);
                yield frame(`${cur.name} ends no earlier than every active interval, so spill it.`, 7, cur.name);
            }
        }

        if (!spilled.has(cur.name)) {
            active.push(cur);
            active.sort((a, b) => a.end - b.end || a.name.localeCompare(b.name));
        }
        yield frame(`Update the active list after ${cur.name}.`, 8, cur.name, {
            assigned: registerOf.get(cur.name) ?? -1,
        });
    }

    yield frame("Done: report each interval's register or its spill.", 9, "", {
        assigned: registerOf.size,
        spillCount: spilled.size,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Use the simplest summary of a variable's life: one interval from its first definition to its last use. Sweeping those intervals in start order, a register only has to be freed when an interval ends, and the only interesting decision is who to give a scarce register to when several intervals overlap. Keeping the longest-lived interval maximizes how many future intervals fit.",
        invariants: [
            "The active list contains only intervals overlapping the current start, sorted by end.",
            "An interval's register is never shared with another active interval.",
            "Expired intervals are removed before a register is chosen.",
            "A spilled interval is never added back to the active list.",
        ],
        correctness:
            "By induction over the sweep, every active interval overlaps the current one and holds a distinct register, so the assignment is conflict free. When no register is free, all k registers are held by intervals overlapping the current one; spilling either the farthest-ending active interval or the current one leaves a valid assignment, and choosing the later end preserves a register for the interval that will block the fewest future ones. Expired intervals cannot overlap anything starting later, so releasing them is safe.",
        complexityRationale:
            "Sorting the intervals costs O(n log n). Each interval enters and leaves the active list once, and scanning the active list to find the farthest end costs O(k) at most, so the sweep is O(n * k) with a small constant. The maps and lists use O(n + k) space.",
        uses: [
            "Just-in-time compilers that need fast allocation",
            "Register allocation in embedded and baseline compilers",
            "Live-range packing in garbage collectors and linkers",
        ],
        references: [
            "M. Poletto, V. Sarkar, \"Linear Scan Register Allocation\", ACM TOPLAS 1999",
            "C. Wimmer, M. Franz, \"Linear Scan Register Allocation on SSA Form\", CGO 2010",
        ],
        workedExample:
            "With two registers and intervals A [0, 3.5], B [1, 5], C [2, 4], E [3.2, 9], D [6, 8], A gets r0 and B gets r1. C finds both taken and spills B because B ends later. E finds both taken again and is spilled because it ends later than every active interval. D starts after the others end and reuses r0.",
    },
    id: "linear-scan-register-allocation",
    name: "Linear Scan Register Allocation",
    category: "compilers",
    complexity: { time: "O(n log n + n*k)", space: "O(n + k)" },
    defaultInput: { k: 2, intervals: DEFAULT_INTERVALS },
    visualType: "grid",
    run,
    pseudocode: [
        "compute live intervals for every variable",
        "sort intervals by increasing start point",
        "expire active intervals that ended before the current start",
        "free the registers of expired intervals",
        "if a register is free, assign it to the interval",
        "otherwise find the active interval with the farthest end",
        "if that interval ends after the current one, spill it and reuse its register",
        "otherwise spill the current interval",
        "add the chosen interval to the active list by end point",
        "done: report assignments and spills",
    ],
};

export default module;
