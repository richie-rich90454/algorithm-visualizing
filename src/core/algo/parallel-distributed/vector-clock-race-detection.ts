/**
 * vector-clock-race-detection.ts - Happens-Before Data Race Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each thread keeps a vector clock, and each variable remembers the clock of
 * its last write plus the latest read clock of every thread. A read is ordered
 * before a later write only if the reader's clock is dominated by the writer's
 * clock; a write is ordered before a later read or write the same way. Locks
 * add happens-before edges: a release publishes the thread clock and an
 * acquire merges it. Any access whose clock is not dominated by the previous
 * conflicting access is reported as a race.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events * threads) for clock comparisons and merges
 *   Space: O(threads^2 + threads * variables + locks * threads)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Top rows show each thread's vector clock.
 *   - Middle rows show the last write and read clocks per variable.
 *   - Bottom rows show lock clocks; racing variables turn red in meta.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Action = "read" | "write" | "acquire" | "release";

interface Event {
    index: number;
    thread: number;
    action: Action;
    variable: string;
    lock: number;
}

function leq(a: number[], b: number[]): boolean {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        if ((a[i] ?? 0) > (b[i] ?? 0)) return false;
    }
    return true;
}

function maxClock(a: number[], b: number[]): number[] {
    return a.map((value, index) => Math.max(value, b[index] ?? 0));
}

function makeCells(
    clocks: number[][],
    writes: Map<string, number[]>,
    reads: Map<string, number[]>,
    locks: Map<number, number[]>,
    variables: string[],
    lockIds: number[],
    activeThread: number,
    activeVariable: string,
    activeLock: number,
    races: Set<string>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const threads = clocks.length;
    const push = (
        row: number,
        col: number,
        value: number,
        role: string,
        state: EntityState,
    ): void => {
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
            metadata: { row, col, role },
        });
    };
    clocks.forEach((clock, thread) => {
        clock.forEach((value, component) => {
            push(thread, component, value, "thread", thread === activeThread ? "active" : "idle");
        });
    });
    variables.forEach((variable, index) => {
        const write = writes.get(variable) ?? [];
        const read = reads.get(variable) ?? [];
        const racy = [...races].some((entry) => entry.startsWith(`${variable}:`));
        for (let component = 0; component < threads; component += 1) {
            push(
                threads + index,
                component,
                write[component] ?? 0,
                "write",
                racy ? "error" : variable === activeVariable ? "comparing" : "idle",
            );
            push(
                threads + variables.length + index,
                component,
                read[component] ?? 0,
                "read",
                racy ? "error" : variable === activeVariable ? "comparing" : "idle",
            );
        }
    });
    lockIds.forEach((lock, index) => {
        const clock = locks.get(lock) ?? [];
        for (let component = 0; component < threads; component += 1) {
            push(
                threads + 2 * variables.length + index,
                component,
                clock[component] ?? 0,
                "lock",
                lock === activeLock ? "visited" : "idle",
            );
        }
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            threads?: number;
            events?: Array<{ thread?: number; action?: string; variable?: string; lock?: number }>;
        } | null) ?? {};
    const threadCount =
        typeof task.threads === "number" && Number.isFinite(task.threads)
            ? Math.max(1, Math.min(8, Math.floor(task.threads)))
            : 2;
    const rawEvents =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events.slice(0, 60)
            : [
                  { thread: 0, action: "acquire", lock: 0 },
                  { thread: 0, action: "write", variable: "x" },
                  { thread: 0, action: "release", lock: 0 },
                  { thread: 1, action: "acquire", lock: 0 },
                  { thread: 1, action: "read", variable: "x" },
                  { thread: 1, action: "release", lock: 0 },
                  { thread: 0, action: "write", variable: "y" },
                  { thread: 1, action: "read", variable: "y" },
                  { thread: 0, action: "read", variable: "y" },
                  { thread: 1, action: "write", variable: "y" },
              ];
    const events: Event[] = rawEvents.map((item, index) => {
        const action: Action =
            item?.action === "write" || item?.action === "acquire" || item?.action === "release"
                ? item.action
                : "read";
        return {
            index,
            thread:
                typeof item?.thread === "number" && Number.isFinite(item.thread)
                    ? Math.max(0, Math.min(threadCount - 1, Math.floor(item.thread)))
                    : 0,
            action,
            variable:
                typeof item?.variable === "string" && item.variable.length > 0
                    ? item.variable
                    : "x",
            lock:
                typeof item?.lock === "number" && Number.isFinite(item.lock)
                    ? Math.floor(item.lock)
                    : 0,
        };
    });

    const clocks: number[][] = Array.from({ length: threadCount }, () =>
        new Array<number>(threadCount).fill(0),
    );
    const locks = new Map<number, number[]>();
    const writes = new Map<string, number[]>();
    const reads = new Map<string, number[]>();
    const writeEvent = new Map<string, number>();
    const readEvent = new Map<string, number[]>();
    const variables: string[] = [];
    const lockIds: number[] = [];
    const races = new Set<string>();
    const raceList: string[] = [];

    const rememberVariable = (variable: string): void => {
        if (!variables.includes(variable)) {
            variables.push(variable);
            writes.set(variable, new Array<number>(threadCount).fill(0));
            reads.set(variable, new Array<number>(threadCount).fill(0));
            readEvent.set(variable, new Array<number>(threadCount).fill(-1));
        }
    };
    const rememberLock = (lock: number): void => {
        if (!lockIds.includes(lock)) {
            lockIds.push(lock);
            locks.set(lock, new Array<number>(threadCount).fill(0));
        }
    };
    for (const event of events) {
        rememberVariable(event.variable);
        rememberLock(event.lock);
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        event: Event | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(
            clocks,
            writes,
            reads,
            locks,
            variables,
            lockIds,
            event?.thread ?? -1,
            event?.variable ?? "",
            event?.lock ?? -1,
            races,
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: threadCount + 2 * variables.length + lockIds.length,
            cols: threadCount,
            threads: threadCount,
            event: event?.index ?? -1,
            action: event?.action ?? "init",
            thread: event?.thread ?? -1,
            variable: event?.variable ?? "",
            lock: event?.lock ?? -1,
            clock: event ? [...clocks[event.thread]!] : new Array<number>(threadCount).fill(0),
            races: [...raceList],
            raceCount: raceList.length,
            ...extra,
        },
    });

    yield snap(`Start ${threadCount} thread clock(s) and every lock clock at zero.`, 0, null);

    for (const event of events) {
        if (event.index === 0) {
            yield snap(`Begin the trace with event 0.`, 1, event);
        }
        clocks[event.thread]![event.thread] = (clocks[event.thread]![event.thread] ?? 0) + 1;
        yield snap(
            `Event ${event.index}: advance thread ${event.thread}'s own clock to ${clocks[event.thread]![event.thread]}.`,
            1,
            event,
        );

        let line = 3;
        let description = "";
        const racesBefore = raceList.length;
        if (event.action === "acquire") {
            line = 2;
            clocks[event.thread] = maxClock(clocks[event.thread]!, locks.get(event.lock) ?? []);
            description = `Event ${event.index}: thread ${event.thread} acquires lock ${event.lock} and merges its clock.`;
        } else if (event.action === "release") {
            line = 2;
            locks.set(event.lock, [...clocks[event.thread]!]);
            description = `Event ${event.index}: thread ${event.thread} releases lock ${event.lock} and publishes its clock.`;
        } else if (event.action === "read") {
            line = 3;
            const write = writes.get(event.variable) ?? [];
            if (!leq(write, clocks[event.thread]!)) {
                const previous = writeEvent.get(event.variable) ?? -1;
                const key = `${event.variable}:${Math.min(previous, event.index)}:${Math.max(previous, event.index)}`;
                if (!races.has(key)) {
                    races.add(key);
                    raceList.push(key);
                }
            }
            reads.set(event.variable, maxClock(reads.get(event.variable)!, clocks[event.thread]!));
            const perThread = readEvent.get(event.variable)!;
            perThread[event.thread] = event.index;
            description = `Event ${event.index}: thread ${event.thread} reads ${event.variable} and merges its clock into the read clock.`;
        } else {
            line = 3;
            const write = writes.get(event.variable) ?? [];
            if (!leq(write, clocks[event.thread]!)) {
                const previous = writeEvent.get(event.variable) ?? -1;
                const key = `${event.variable}:${Math.min(previous, event.index)}:${Math.max(previous, event.index)}`;
                if (!races.has(key)) {
                    races.add(key);
                    raceList.push(key);
                }
            }
            const read = reads.get(event.variable) ?? [];
            const perThread = readEvent.get(event.variable)!;
            for (let thread = 0; thread < threadCount; thread += 1) {
                if ((read[thread] ?? 0) > (clocks[event.thread]![thread] ?? 0)) {
                    const previous = perThread[thread] ?? -1;
                    const key = `${event.variable}:${Math.min(previous, event.index)}:${Math.max(previous, event.index)}`;
                    if (!races.has(key)) {
                        races.add(key);
                        raceList.push(key);
                    }
                }
            }
            writes.set(event.variable, [...clocks[event.thread]!]);
            writeEvent.set(event.variable, event.index);
            reads.set(event.variable, new Array<number>(threadCount).fill(0));
            readEvent.set(event.variable, new Array<number>(threadCount).fill(-1));
            description = `Event ${event.index}: thread ${event.thread} writes ${event.variable} and replaces its write and read clocks.`;
        }
        const before = racesBefore;
        yield snap(description, line, event);
        if (raceList.length > before) {
            yield snap(`Race recorded: ${raceList.slice(before).join(", ")}.`, 4, event);
        }
    }

    yield snap(`Done: ${raceList.length} racing pair(s) across ${threadCount} thread(s).`, 5, null);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every thread a vector clock that counts its own events and records how much of every other thread it has observed. Locks copy clocks between threads. A variable remembers the clock of its last write and of each thread's last read. If a new access's clock does not dominate the access it conflicts with, the two are unordered and therefore race.",
        invariants: [
            "A thread's own component increases by one at each of its events.",
            "A release stores the releasing thread's clock in the lock; an acquire merges it.",
            "An access is ordered before another only when its vector clock is componentwise at least as large.",
            "Every reported race pairs two accesses that are not ordered by happens-before.",
        ],
        correctness:
            "Vector clocks exactly represent happens-before for the modeled events: program order raises the own component, and lock release to acquire copies the release clock forward. For a write, if the stored write clock or any read clock is not dominated by the current clock, that earlier access is concurrent with the write, so a race is real. For a read, the same argument compares against the last write. Keeping only the maximum read clock per thread is safe because any earlier read by that thread happens before the maximum read, so it cannot race with an access that the maximum read is ordered against.",
        complexityRationale:
            "Each event compares or merges vectors of length t, so the trace costs O(events * threads). The clocks use O(t^2) and the per-variable read and write clocks use O(t * variables), plus O(locks * t) for lock clocks.",
        uses: [
            "Dynamic race detectors for multithreaded programs",
            "Debugging data races in shared-memory runtimes",
            "Teaching happens-before and vector-clock reasoning",
        ],
        references: [
            "Pozniansky and Schuster, Efficient On-the-Fly Data Race Detection in Multithreaded C++ Programs, PPoPP 2003",
            "Flanagan and Freund, FastTrack: Efficient and Precise Dynamic Race Detection, PLDI 2009",
        ],
        workedExample:
            "Thread 0 writes y while holding no lock, then thread 1 reads y after a lock that thread 0 released earlier. The lock only orders the release with the acquire, so the write and the read remain concurrent and are reported. A second read by thread 0 after the write is ordered by program order and is not reported against that write.",
    },
    id: "vector-clock-race-detection",
    name: "Happens-Before Race Detection",
    category: "parallel-distributed",
    complexity: { time: "O(events * threads)", space: "O(threads^2 + threads * variables)" },
    defaultInput: {
        threads: 2,
        events: [
            { thread: 0, action: "acquire", lock: 0 },
            { thread: 0, action: "write", variable: "x" },
            { thread: 0, action: "release", lock: 0 },
            { thread: 1, action: "acquire", lock: 0 },
            { thread: 1, action: "read", variable: "x" },
            { thread: 1, action: "release", lock: 0 },
            { thread: 0, action: "write", variable: "y" },
            { thread: 1, action: "read", variable: "y" },
            { thread: 0, action: "read", variable: "y" },
            { thread: 1, action: "write", variable: "y" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start every thread clock and lock clock at zero",
        "for each event in the trace: advance the thread's own clock component",
        "on acquire merge the lock clock into the thread clock, on release publish the thread clock to the lock",
        "on read check the last write and merge the read clock, on write check the last write and every read clock",
        "record a race when a clock comparison fails, then update the variable",
        "done: report every racing pair of events",
    ],
};

export default module;
