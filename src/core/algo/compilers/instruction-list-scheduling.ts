/**
 * instruction-list-scheduling.ts - List Scheduling for Instruction DAGs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A basic block is a DAG of instructions: each has a latency and depends on the
 * instructions that produce its operands. The single-issue list scheduler
 * repeatedly picks the ready instruction with the highest *upward rank*
 *
 *   rank(i) = latency(i) + max over successors j of rank(j)
 *
 * which is the length of the longest path from i to a sink, and starts it as
 * early as possible:
 *
 *   start(i) = max( max over deps d of finish(d), issue cursor )
 *
 * The issue cursor enforces one instruction per cycle. Scheduling the longest
 * remaining path first is the classic critical-path heuristic: it keeps the
 * chain that determines the makespan moving and lets short side branches fill
 * the gaps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 + E) for n instructions and E dependency edges
 *   Space: O(n + E + n·makespan) for the state and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (instruction, cycle); row is the instruction.
 *   - A cell is BLUE (active) while its instruction occupies that cycle.
 *   - The start cell of the instruction being scheduled is YELLOW (comparing).
 *   - Ready-but-unscheduled instructions are PINK (highlight) at cycle 0.
 *   - Scheduled rows are GREEN (sorted); the rest stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every instruction starts after each of its dependencies finishes.
 *   - No two instructions start in the same cycle.
 *   - Each instruction is scheduled exactly once.
 *   - The makespan is the largest finish time.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Instr {
    id: string;
    latency: number;
    deps: string[];
}

const DEFAULT_INSTRUCTIONS: Instr[] = [
    { id: "I0", latency: 1, deps: [] },
    { id: "I1", latency: 2, deps: ["I0"] },
    { id: "I2", latency: 1, deps: ["I0"] },
    { id: "I3", latency: 3, deps: ["I1"] },
    { id: "I4", latency: 1, deps: ["I2"] },
    { id: "I5", latency: 2, deps: ["I3", "I4"] },
];

function cloneDefaults(): Instr[] {
    return DEFAULT_INSTRUCTIONS.map((item) => ({ id: item.id, latency: item.latency, deps: [...item.deps] }));
}

function normalize(input: unknown): Instr[] {
    const task = (input as { instructions?: unknown } | null) ?? {};
    if (!Array.isArray(task.instructions)) return cloneDefaults();
    const raw = (task.instructions as unknown[]).slice(0, 10);
    const ids = new Set<string>();
    for (const entry of raw) {
        const item = entry as { id?: unknown } | null;
        if (item && typeof item.id === "string" && item.id.length > 0 && !ids.has(item.id)) ids.add(item.id);
    }
    if (ids.size === 0) return cloneDefaults();
    const list: Instr[] = [];
    for (const entry of raw) {
        const item = entry as { id?: unknown; latency?: unknown; deps?: unknown } | null;
        if (!item || typeof item.id !== "string" || !ids.has(item.id)) continue;
        if (list.some((existing) => existing.id === item.id)) continue;
        const latency = Number.isFinite(item.latency) ? Math.max(1, Math.min(5, Math.trunc(Number(item.latency)))) : 1;
        const deps = Array.isArray(item.deps)
            ? [...new Set(item.deps.filter((dep): dep is string => typeof dep === "string" && dep !== item.id && ids.has(dep)))]
            : [];
        list.push({ id: item.id, latency, deps });
    }
    return list.length > 0 ? list : cloneDefaults();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const instructions = normalize(input);
    const n = instructions.length;
    const byId = new Map(instructions.map((item) => [item.id, item]));
    const successors = new Map<string, string[]>(instructions.map((item) => [item.id, []]));
    for (const item of instructions) {
        for (const dep of item.deps) successors.get(dep)?.push(item.id);
    }

    const rank = new Map<string, number>();
    const visiting = new Set<string>();
    const computeRank = (id: string): number => {
        const known = rank.get(id);
        if (known !== undefined) return known;
        if (visiting.has(id)) return 0;
        visiting.add(id);
        let best = 0;
        for (const next of successors.get(id) ?? []) best = Math.max(best, computeRank(next));
        visiting.delete(id);
        const value = (byId.get(id)?.latency ?? 1) + best;
        rank.set(id, value);
        return value;
    };

    const remaining = new Set(instructions.map((item) => item.id));
    const starts = new Map<string, number>();
    const finishes = new Map<string, number>();
    const order: string[] = [];
    const horizon = instructions.reduce((sum, item) => sum + item.latency, 0);
    let cursor = 0;
    let makespan = 0;
    let current: string | null = null;
    let ready: string[] = [];
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < n; row += 1) {
            const id = instructions[row]!.id;
            const start = starts.get(id);
            for (let cycle = 0; cycle < horizon; cycle += 1) {
                const occupied = start !== undefined && cycle >= start && cycle < start + instructions[row]!.latency;
                let state: EntityState = "idle";
                if (occupied && cycle === start) state = id === current ? "comparing" : "sorted";
                else if (occupied) state = "active";
                else if (ready.includes(id) && cycle === 0) state = "highlight";
                entities.push({
                    id: `cell-${row}-${cycle}`,
                    type: "cell",
                    label: occupied ? (cycle === start ? id : "#") : "",
                    value: occupied ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: cycle, instruction: id, cycle, occupied },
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
                instructions: instructions.map((item) => item.id),
                latencies: instructions.map((item) => item.latency),
                priorities: Object.fromEntries([...rank].map(([id, value]) => [id, value])),
                starts: Object.fromEntries([...starts]),
                finishes: Object.fromEntries([...finishes]),
                order: [...order],
                remaining: [...remaining],
                ready: [...ready],
                cursor,
                makespan,
                ...extra,
            },
        };
    };

    yield frame(`Read a DAG of ${n} instruction(s) with ${instructions.reduce((sum, item) => sum + item.deps.length, 0)} dependency edge(s).`, 0);

    for (const item of instructions) {
        current = item.id;
        const value = computeRank(item.id);
        yield frame(`Upward rank of ${item.id} is ${item.latency} + best successor rank = ${value}.`, 1, {
            instruction: item.id,
            rank: value,
        });
    }
    current = null;

    let guard = 0;
    while (remaining.size > 0 && guard < 100) {
        guard += 1;
        yield frame(`Iteration ${guard}: ${remaining.size} instruction(s) still unscheduled.`, 2);

        const readyList = instructions.filter(
            (item) => remaining.has(item.id) && item.deps.every((dep) => starts.has(dep)),
        );
        ready = readyList.map((item) => item.id);
        yield frame(
            readyList.length > 0
                ? `Ready: {${ready.join(", ")}} because every dependency has been scheduled.`
                : "No instruction is ready (a dependency cycle); fall back to the remaining set.",
            3,
            { readyCount: readyList.length },
        );

        const pool = readyList.length > 0 ? readyList : instructions.filter((item) => remaining.has(item.id));
        let pick = pool[0] as Instr;
        for (const candidate of pool) {
            const candidateRank = rank.get(candidate.id) ?? 0;
            const pickRank = rank.get(pick.id) ?? 0;
            if (candidateRank > pickRank || (candidateRank === pickRank && candidate.id < pick.id)) pick = candidate;
        }
        current = pick.id;
        yield frame(`Pick ${pick.id} with rank ${rank.get(pick.id) ?? 0} (ties go to the smaller id).`, 4, {
            instruction: pick.id,
        });

        const earliest = pick.deps.reduce((latest, dep) => Math.max(latest, finishes.get(dep) ?? 0), 0);
        yield frame(`All dependencies finish by cycle ${earliest}, so the earliest start is ${earliest}.`, 5, {
            instruction: pick.id,
            earliest,
        });

        const start = Math.max(earliest, cursor);
        yield frame(`The issue cursor is ${cursor}, so start ${pick.id} at cycle ${start} = max(${earliest}, ${cursor}).`, 6, {
            instruction: pick.id,
            start,
        });

        starts.set(pick.id, start);
        finishes.set(pick.id, start + pick.latency);
        cursor = start + 1;
        makespan = Math.max(makespan, start + pick.latency);
        remaining.delete(pick.id);
        order.push(pick.id);
        yield frame(`Schedule ${pick.id} on cycles ${start}..${start + pick.latency - 1}; makespan is now ${makespan}.`, 7, {
            instruction: pick.id,
            finish: start + pick.latency,
        });
    }

    current = null;
    ready = [];
    yield frame(`Done: order [${order.join(", ")}] with makespan ${makespan} cycle(s).`, 8, {
        order: [...order],
        makespan,
    });
}

const module: AlgorithmModule = {
    id: "instruction-list-scheduling",
    name: "Instruction Scheduling (List Scheduling)",
    category: "compilers",
    complexity: { time: "O(n^2 + E)", space: "O(n + E + n·makespan)" },
    defaultInput: { instructions: cloneDefaults() },
    visualType: "grid",
    run,
    pseudocode: [
        "read the instruction DAG with latencies and dependencies",
        "for each instruction i: rank(i) <- latency(i) + max over successors j of rank(j)",
        "while unscheduled instructions remain",
        "  ready <- instructions whose dependencies are all scheduled",
        "  pick the ready instruction with the largest rank, ties by smallest id",
        "  earliest <- the largest finish time among its dependencies",
        "  start <- max(earliest, issue cursor)",
        "  assign start and finish, advance the cursor, update the makespan",
        "done: report the schedule order and the makespan",
    ],
    education: {
        intuition:
            "A block of instructions is a small DAG, and the machine issues one per cycle. The longest chain from an instruction to the end is how much work still depends on it, so starting that chain early keeps the critical path moving. Short side branches can be squeezed into the gaps later. This greedy rule is simple, fast, and usually close to optimal.",
        invariants: [
            "An instruction enters the ready set only after all of its dependencies are scheduled.",
            "The start of every instruction is at least the finish of each dependency.",
            "The issue cursor is one past the last start, so starts are distinct.",
            "The makespan equals the maximum finish time over scheduled instructions.",
        ],
        correctness:
            "The rank recursion is well founded on the DAG and, when a cycle is present, the visiting guard stops it from looping. Each iteration removes exactly one instruction from the remaining set, so the loop terminates. The chosen start is the maximum of the dependency finishes and the cursor, which satisfies both precedence and single-issue constraints, and the makespan update keeps the maximum finish. Hence the produced schedule is feasible and every instruction appears exactly once in the order.",
        complexityRationale:
            "Computing ranks visits each instruction and edge once. Each scheduling iteration scans the remaining instructions, so n iterations cost O(n^2), and the frames add one grid of n·makespan cells per event. Space holds the DAG, the rank and schedule maps, and the precomputed frames.",
        uses: [
            "Filling delay slots in pipelined processors",
            "Ordering instructions before register allocation",
            "Teaching critical-path priority heuristics",
            "Baseline for more expensive schedulers in a compiler backend",
        ],
        references: [
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 17",
            "J. L. Hennessy and D. A. Patterson, Computer Architecture: A Quantitative Approach",
            "T. Yang and C. Wong, 'List scheduling: a survey', 1998",
        ],
        workedExample:
            "With I0(1), I1(2), I2(1), I3(3), I4(1), I5(2) and dependencies I1, I2 after I0; I3 after I1; I4 after I2; I5 after I3 and I4, the ranks are I5 = 2, I3 = 5, I4 = 3, I1 = 7, I2 = 4, and I0 = 8. I0 starts at 0, then I1 at 1, I2 at 2, I3 at 3, I4 at 4, and I5 at 6 once both I3 and I4 are done, for a makespan of 8.",
    },
};

export default module;
