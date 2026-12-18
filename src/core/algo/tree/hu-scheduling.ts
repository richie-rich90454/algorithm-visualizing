/**
 * hu-scheduling.ts - Hu's Algorithm for Tree Precedence Scheduling
 *
 * Given unit-time tasks whose precedence graph is a forest, Hu's algorithm is
 * optimal for m identical processors: at every time slot run the ready tasks
 * with the largest level, where level is the longest chain of descendants.
 * The module computes levels bottom-up and then simulates the schedule.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface HuInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    processors?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HuInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
            },
        ),
    );
    breakParentCycles(parentMap);
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F"];
    const processors = Math.max(1, Math.floor(task.processors ?? 2));

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids).map((edge) => ({ ...edge, directed: true }));
    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent && children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }

    const level = new Map<string, number>();
    const computeLevel = (id: string): number => {
        if (level.has(id)) {
            return level.get(id) ?? 1;
        }
        const kids = children.get(id) ?? [];
        const value = 1 + (kids.length === 0 ? 0 : Math.max(...kids.map(computeLevel)));
        level.set(id, value);
        return value;
    };
    for (const id of ids) {
        computeLevel(id);
    }

    let step = 0;
    const emit = (
        states: Record<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                return {
                    ...node,
                    label: level.has(id) ? `${id}:L${level.get(id)}` : id,
                    state: states[id] ?? "idle",
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    if (ids.length === 0) {
        yield emit({}, "Empty precedence forest - nothing to schedule.", 0, { makespan: 0 });
        return;
    }

    yield emit(
        {},
        `Root the precedence forest and list ${ids.length} unit tasks on ${processors} processor(s).`,
        0,
        {
            processors,
        },
    );

    const levelStates: Record<string, EntityState> = {};
    for (const id of ids) {
        levelStates[id] = "highlight";
    }
    yield emit(
        levelStates,
        `Level is the longest descendant chain: ${ids.map((id) => `${id}=${level.get(id)}`).join(", ")}.`,
        1,
        {
            levels: Object.fromEntries(level),
        },
    );

    const done = new Set<string>();
    const readyStates: Record<string, EntityState> = {};
    const roots = ids.filter((id) => !parentMap.get(id));
    for (const id of roots) {
        readyStates[id] = "comparing";
    }
    yield emit(readyStates, `Tasks without a predecessor are ready: ${roots.join(", ")}.`, 2, {
        ready: roots,
    });

    const schedule: string[][] = [];
    let time = 0;
    while (done.size < ids.length) {
        const ready = ids
            .filter(
                (id) =>
                    !done.has(id) &&
                    (() => {
                        const parent = parentMap.get(id);
                        return !parent || done.has(parent);
                    })(),
            )
            .sort((a, b) => (level.get(b) ?? 0) - (level.get(a) ?? 0) || (a < b ? -1 : 1));

        const startStates: Record<string, EntityState> = {};
        for (const id of ids) {
            startStates[id] = done.has(id) ? "sorted" : ready.includes(id) ? "comparing" : "idle";
        }
        yield emit(
            startStates,
            `Time ${time}: ready tasks ${ready.join(", ") || "none"}; choose the highest levels.`,
            3,
            {
                time,
                ready,
            },
        );

        const chosen = ready.slice(0, processors);
        if (chosen.length === 0) {
            break;
        }

        const runningStates: Record<string, EntityState> = {};
        for (const id of ids) {
            runningStates[id] = done.has(id)
                ? "sorted"
                : chosen.includes(id)
                  ? "active"
                  : ready.includes(id)
                    ? "comparing"
                    : "idle";
        }
        yield emit(
            runningStates,
            `Run ${chosen.join(", ")} on the ${processors} processor(s).`,
            4,
            {
                time,
                running: chosen,
                levels: chosen.map((id) => level.get(id) ?? -1),
            },
        );

        for (const id of chosen) {
            done.add(id);
        }
        schedule.push(chosen);
        time += 1;

        const released = ids.filter((id) => {
            const parent = parentMap.get(id);
            return !done.has(id) && parent !== null && parent !== undefined && done.has(parent);
        });
        const releasedStates: Record<string, EntityState> = {};
        for (const id of ids) {
            releasedStates[id] = done.has(id)
                ? "sorted"
                : released.includes(id)
                  ? "comparing"
                  : "idle";
        }
        yield emit(
            releasedStates,
            `Finished slot ${time - 1}; newly ready: ${released.join(", ") || "none"}.`,
            5,
            {
                time,
                released,
            },
        );
    }

    const makespan = schedule.length;
    const finalStates: Record<string, EntityState> = {};
    for (const id of ids) {
        finalStates[id] = "sorted";
    }
    yield emit(
        finalStates,
        `Schedule complete with makespan ${makespan}: ${schedule.map((slot) => `[${slot.join(" ")}]`).join(" ")}.`,
        6,
        {
            makespan,
            schedule,
        },
    );
}

const module: AlgorithmModule = {
    id: "hu-scheduling",
    name: "Hu's Tree Scheduling",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" },
        ids: ["A", "B", "C", "D", "E", "F"],
        processors: 2,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root each precedence tree and list every task",
        "compute level[v] = 1 + max level of children",
        "mark every task without a predecessor as ready",
        "while some task is unfinished",
        "   run the m highest-level ready tasks for one slot",
        "   release a child when all its predecessors finish",
        "return the schedule and its makespan",
    ],
    education: {
        intuition:
            "On a tree of unit tasks, the longest chain below a task is the best measure of how urgent it is. Hu's algorithm always runs the ready tasks with the largest level, because delaying a long chain would postpone everything beneath it. With m processors this greedy rule produces a minimum-length schedule.",
        invariants: [
            "A task is ready exactly when all of its predecessors have finished.",
            "At most m tasks run in one time slot.",
            "The level of a task is one plus the maximum level of its children.",
        ],
        correctness:
            "Hu proved that for unit-time tasks with in-tree precedence, any schedule that at each step runs up to m ready tasks of maximum level has minimum makespan. An exchange argument shows that swapping a lower-level ready task for a higher-level one never delays the completion of any chain, so the greedy choice is safe. Induction over time slots then gives optimality of the whole schedule.",
        complexityRationale:
            "Levels are computed once in O(n) by a postorder walk. There are at most n time slots and each slot scans at most n tasks, so the simulation is O(n^2); sorting the ready set would reduce the selection cost, and for the small visual inputs the simple scan is O(n^2) worst case with O(n) storage.",
        uses: [
            "Compiler instruction scheduling on expression trees",
            "Assembly-line balancing with precedence constraints",
            "Parallel task graphs that are forests",
        ],
        references: [
            "Hu, Parallel Sequencing and Assembly Line Problems, Operations Research, 1961",
            "Graham, Bounds on Multiprocessing Timing Anomalies, SIAM Journal on Applied Mathematics, 1969",
        ],
        workedExample:
            "With A before B and C, B before D and E, C before F, and two processors: A runs alone, then B and C run together, then two of D, E, F run, and the last one runs in the fourth slot. The makespan is 4, which matches the lower bound of six tasks over two processors plus the depth-three chain.",
    },
};

export default module;
