/**
 * oom-killer.ts - Linux Out-of-Memory Victim Selection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When the kernel cannot reclaim enough memory, the out-of-memory killer must
 * choose a process to terminate. Each process gets a badness score: its
 * resident memory as a fraction of physical memory, scaled to 0..1000, plus
 * the administrator's oom_score_adj bias, clamped back to 0..1000. The kernel
 * kills the highest score, reclaims its memory, and repeats until enough memory
 * is free. A negative adjustment therefore protects a process and a positive
 * one makes it an earlier victim.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n) for n processes and k victims
 *   Space: O(n) for the process table and scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per process, columns for name, RSS, adjustment, and score.
 *   - The selected victim turns red, killed rows turn green.
 *   - The metadata reports the freed memory and the remaining need.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

export interface OomProcess {
    pid: number;
    name: string;
    rss: number;
    adj: number;
}

/** Clamp a raw score into the kernel's 0..1000 range. */
export function oomScore(process: OomProcess, totalMemory: number): number {
    const share = Math.round((process.rss / Math.max(1, totalMemory)) * 1000);
    return Math.max(0, Math.min(1000, share + process.adj));
}

const DEFAULT_PROCESSES: OomProcess[] = [
    { pid: 101, name: "web", rss: 2048, adj: 0 },
    { pid: 102, name: "cache", rss: 3072, adj: -500 },
    { pid: 103, name: "batch", rss: 1536, adj: 200 },
    { pid: 104, name: "leaky", rss: 2560, adj: 500 },
];

interface Snapshot {
    processes: OomProcess[];
    dead: Set<string>;
    victim: string;
    scores: Map<string, number>;
}

/** Build the process table: one row per process, four columns. */
function makeCells(snapshot: Snapshot): VisualEntity[] {
    const cells: VisualEntity[] = [];
    snapshot.processes.forEach((process, row) => {
        const score = snapshot.scores.get(process.name) ?? 0;
        const values: Array<string | number> = [process.name, process.rss, process.adj, score];
        values.forEach((value, col) => {
            let state: EntityState = "idle";
            if (snapshot.dead.has(process.name)) state = "sorted";
            else if (process.name === snapshot.victim) state = "error";
            else if (snapshot.victim === "" && snapshot.scores.size > 0) state = "visited";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, process: process.name },
            });
        });
    });
    return cells;
}

/** The OOM killer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            totalMemory?: number;
            neededMemory?: number;
            processes?: OomProcess[];
        } | null) ?? {};
    const totalMemory =
        typeof task.totalMemory === "number" && task.totalMemory > 0 ? task.totalMemory : 8192;
    const neededMemory =
        typeof task.neededMemory === "number" && task.neededMemory > 0 ? task.neededMemory : 3000;
    const processes: OomProcess[] =
        Array.isArray(task.processes) && task.processes.length > 0
            ? task.processes.map((process, index) => ({
                  pid: Number(process?.pid ?? index + 1),
                  name: String(process?.name ?? `p${index}`),
                  rss: Math.max(0, Number(process?.rss ?? 0)),
                  adj: Number(process?.adj ?? 0),
              }))
            : DEFAULT_PROCESSES;

    const dead = new Set<string>();
    const scores = new Map<string, number>();
    const killed: string[] = [];
    let freed = 0;
    let victim = "";
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells({ processes, dead, victim, scores }),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: processes.length,
            cols: 4,
            totalMemory,
            neededMemory,
            freedMemory: freed,
            remainingNeed: Math.max(0, neededMemory - freed),
            victim,
            scores: Object.fromEntries([...scores.entries()]),
            killed: [...killed],
            ...extra,
        },
    });

    yield frame(
        `Physical memory ${totalMemory} MB, ${neededMemory} MB must be freed, ${processes.length} processes are running.`,
        0,
    );

    const fractions: Record<string, number> = {};
    for (const process of processes) fractions[process.name] = process.rss / totalMemory;
    yield frame("Compute each process memory share of physical memory.", 1, { fractions });

    const raw: Record<string, number> = {};
    for (const process of processes)
        raw[process.name] = Math.round((process.rss / totalMemory) * 1000) + process.adj;
    yield frame("Scale each share to 0..1000 and add oom_score_adj.", 2, { rawScores: raw });

    for (const process of processes) scores.set(process.name, oomScore(process, totalMemory));
    yield frame("Clamp every score into the 0..1000 range.", 3, {
        clamped: [...scores.values()].every((score) => score >= 0 && score <= 1000),
    });

    while (freed < neededMemory) {
        const alive = processes.filter((process) => !dead.has(process.name));
        if (alive.length === 0) break;
        let chosen = alive[0]!;
        for (const process of alive) {
            if ((scores.get(process.name) ?? 0) > (scores.get(chosen.name) ?? 0)) chosen = process;
        }
        victim = chosen.name;
        yield frame(
            `Highest score is ${chosen.name} (pid ${chosen.pid}) at ${scores.get(chosen.name)}, so it is the next victim.`,
            4,
        );

        dead.add(chosen.name);
        killed.push(chosen.name);
        freed += chosen.rss;
        yield frame(
            `Kill ${chosen.name} and reclaim its ${chosen.rss} MB; ${Math.max(0, neededMemory - freed)} MB still needed.`,
            5,
        );

        victim = "";
        yield frame(
            freed < neededMemory
                ? `Not enough memory yet, repeat the selection over ${alive.length - 1} remaining process(es).`
                : "Enough memory has been freed; stop killing.",
            6,
        );
    }

    yield frame(
        `Done: killed ${killed.join(", ") || "nothing"} and recovered ${freed} MB of the ${neededMemory} MB needed.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "oom-killer",
    name: "OOM Killer Victim Selection",
    category: "production-systems",
    complexity: { time: "O(k * n)", space: "O(n)" },
    defaultInput: { totalMemory: 8192, neededMemory: 3000, processes: DEFAULT_PROCESSES },
    visualType: "grid",
    run,
    pseudocode: [
        "read total memory, the process list, and the memory needed",
        "compute each process memory share as rss divided by total",
        "scale the share to 0..1000 and add oom_score_adj",
        "clamp each score to the 0..1000 range",
        "choose the process with the highest score",
        "kill that process when memory is exhausted",
        "free its memory and repeat while more memory is needed",
        "done: report the killed processes and the recovered memory",
    ],
    education: {
        intuition:
            "The kernel cannot satisfy an allocation, so something must die. The question is what: killing the biggest consumer frees the most memory, but an administrator may want a database protected and a batch job expendable. The badness score combines both signals, the memory fraction and the adjustment, into one number so the choice is a simple maximum.",
        invariants: [
            "Every score stays in 0..1000 after clamping.",
            "A killed process is never selected again.",
            "The freed total is the sum of the resident memory of the killed processes.",
            "The loop stops as soon as the freed total reaches the needed amount.",
        ],
        correctness:
            "Each iteration removes the alive process with the maximum score, which is exactly the kernel's greedy choice, and adds its resident memory to the freed total. Greedy is optimal for the number of bytes freed per kill, since the largest available block always gives the most memory for one victim. Because each iteration removes one process, the loop terminates after at most n kills or earlier when the need is met.",
        complexityRationale:
            "Scanning n processes for the maximum costs O(n) per victim and there can be at most n victims, so O(k * n) time with k ≤ n. The table and score map hold one entry per process, O(n) space.",
        uses: [
            "Understanding Linux memory pressure and oom_score_adj tuning",
            "Designing container memory limits and kill policies",
            "Teaching greedy resource reclamation under a hard constraint",
        ],
        references: [
            "Linux kernel documentation, Out of Memory Handling and oom_score_adj",
            "Bovet and Cesati, Understanding the Linux Kernel, memory management chapters",
        ],
        workedExample:
            "With 8192 MB total, web at 2048 MB scores 250, cache at 3072 MB with adjustment -500 scores 0 after clamping, batch at 1536 MB scores 388, and leaky at 2560 MB scores 813. To free 3000 MB the killer picks leaky first (2560 MB), still needs 440 MB, then picks batch and stops with 4096 MB freed.",
    },
};

export default module;
