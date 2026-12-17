/**
 * epoll-event-loop.ts - Epoll Event Loop, Level vs Edge Triggered
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Epoll watches a set of file descriptors and reports which ones are ready
 * for I/O. In level-triggered mode a descriptor is reported on every wait
 * while it stays ready; in edge-triggered mode it is reported only when its
 * readiness changes from not ready to ready. The event loop polls, marks
 * readiness, collects the ready set up to a limit, and hands it to the
 * application for handling. The two modes explain why edge-triggered code
 * must drain a descriptor completely.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(ticks * descriptors)
 *   Space: O(descriptors) for the watched set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per watched descriptor.
 *   - Ready descriptors are yellow, delivered ones are green.
 *   - The final frame reports how many events each descriptor produced.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    mode?: string;
    ticks?: number;
    fds?: number;
    maxEvents?: number;
    ready?: number[][];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const mode = task.mode === "level" ? "level" : "edge";
    const fds = Math.max(1, Math.min(12, Math.floor(Number(task.fds ?? 5)) || 5));
    const ticks = Math.max(1, Math.min(12, Math.floor(Number(task.ticks ?? 5)) || 5));
    const maxEvents = Math.max(1, Math.min(fds, Math.floor(Number(task.maxEvents ?? 3)) || 3));

    const readyAt = (tick: number): number[] => {
        const scripted = Array.isArray(task.ready) ? task.ready[tick] : undefined;
        if (Array.isArray(scripted)) {
            return scripted.filter((fd) => Number.isInteger(fd) && fd >= 0 && fd < fds);
        }
        return Array.from({ length: fds }, (_, fd) => fd).filter((fd) => (tick * 2 + fd) % 3 === 0);
    };

    let previous = new Set<number>();
    const deliveredAll: number[] = [];
    const perFd = new Array<number>(fds).fill(0);

    const entities = (
        ready: Set<number>,
        delivered: Set<number>,
        handled: Set<number>,
    ): VisualEntity[] =>
        Array.from({ length: fds }, (_, fd) => {
            const state: EntityState = delivered.has(fd)
                ? "path"
                : ready.has(fd)
                  ? "active"
                  : handled.has(fd)
                    ? "visited"
                    : "idle";
            return {
                id: `fd-${fd}`,
                type: "node" as const,
                label: `fd ${fd}`,
                value: fd,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { fd, ready: ready.has(fd), delivered: delivered.has(fd) },
            };
        });

    const meta = (
        tick: number,
        ready: Set<number>,
        delivered: number[],
        extra: Record<string, number | string | number[]> = {},
    ) => ({
        tick,
        mode,
        maxEvents,
        ready: [...ready].sort((a, b) => a - b),
        delivered,
        totalDelivered: deliveredAll.length,
        perFd: [...perFd],
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(new Set(), new Set(), new Set()),
        edges: [],
        description: `Registered ${fds} descriptor(s) with epoll in ${mode}-triggered mode, event limit ${maxEvents}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: meta(-1, new Set(), []),
    };
    step += 1;

    for (let tick = 0; tick < ticks; tick += 1) {
        const ready = new Set(readyAt(tick));

        yield {
            stepNumber: step,
            entities: entities(ready, new Set(), new Set()),
            edges: [],
            description: `Tick ${tick}: entering the event loop wait.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: meta(tick, ready, [], { phase: "loop" }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(ready, new Set(), new Set()),
            edges: [],
            description: `Polled descriptors; ${ready.size} report readiness: ${[...ready].sort((a, b) => a - b).join(", ") || "none"}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: meta(tick, ready, [], { phase: "poll" }),
        };
        step += 1;

        const candidates =
            mode === "level"
                ? new Set(ready)
                : new Set([...ready].filter((fd) => !previous.has(fd)));

        yield {
            stepNumber: step,
            entities: entities(ready, new Set(), new Set()),
            edges: [],
            description:
                mode === "level"
                    ? `Level-triggered: every ready descriptor stays a candidate.`
                    : `Edge-triggered: only descriptors that just became ready are candidates.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: meta(tick, candidates, [], { phase: "mark" }),
        };
        step += 1;

        const delivered = [...candidates].sort((a, b) => a - b).slice(0, maxEvents);
        for (const fd of delivered) {
            perFd[fd]! += 1;
            deliveredAll.push(fd);
        }

        yield {
            stepNumber: step,
            entities: entities(ready, new Set(delivered), new Set()),
            edges: [],
            description: `Collected ${delivered.length} event(s) up to the limit: ${delivered.join(", ") || "none"}.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: meta(tick, ready, delivered, { phase: "collect" }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(ready, new Set(), new Set(delivered)),
            edges: [],
            description: `Application handled descriptor(s) ${delivered.join(", ") || "none"}.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: meta(tick, ready, delivered, { phase: "handle" }),
        };
        step += 1;

        if (mode === "edge") {
            yield {
                stepNumber: step,
                entities: entities(ready, new Set(), new Set(delivered)),
                edges: [],
                description: `Edge state latched; descriptor(s) ${[...ready].sort((a, b) => a - b).join(", ") || "none"} will not fire again until readiness drops and returns.`,
                codeLineNumber: 6,
                layout: "graph",
                meta: meta(tick, ready, [], { phase: "latch" }),
            };
            step += 1;
        }

        previous = ready;
    }

    yield {
        stepNumber: step,
        entities: entities(
            new Set(),
            new Set(),
            new Set(Array.from({ length: fds }, (_, fd) => fd)),
        ),
        edges: [],
        description: `Done after ${ticks} tick(s): ${deliveredAll.length} event(s) delivered in ${mode}-triggered mode.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: meta(ticks, new Set(), [], { phase: "done", deliveredAll: [...deliveredAll] }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Epoll keeps a watched set of descriptors and answers one question: which of these are ready right now? Level-triggered mode answers it the same way every time, so a descriptor that is still ready is reported again. Edge-triggered mode only speaks up when readiness changes, so the application must read or write until the descriptor would block, otherwise it may never hear about the remaining data.",
        invariants: [
            "Only registered descriptors are ever reported.",
            "A descriptor is delivered at most once per tick.",
            "The number delivered never exceeds the event limit.",
            "In edge mode a descriptor is delivered only after a not-ready to ready transition.",
        ],
        correctness:
            "At each tick the ready set comes from the polled descriptors. Level mode copies it into the candidate set, so repeated readiness yields repeated events. Edge mode keeps the previous tick's set and keeps only newly ready descriptors, so each transition yields one event. Sorting and truncating to the limit preserves the registration order contract and never invents an event, so the delivered list is exactly a prefix of the candidates.",
        complexityRationale:
            "Each tick scans the watched descriptors once to form the ready set and once to collect events, so the cost is proportional to ticks times descriptors. The watched set and the previous readiness set each hold one flag per descriptor.",
        uses: [
            "High-performance network servers on Linux",
            "Event-driven I/O in databases and proxies",
            "Teaching the difference between level and edge triggering",
        ],
        references: [
            "Linux Programmer's Manual, epoll(7)",
            "Stevens and Rago, Advanced Programming in the UNIX Environment",
        ],
        workedExample:
            "Suppose fd 3 is ready for two ticks. Level-triggered mode delivers it both ticks. Edge-triggered mode delivers it on the first tick only, because the second tick has no new transition; if the application did not drain it, the remaining data waits until readiness drops and returns.",
    },
    id: "epoll-event-loop",
    name: "Epoll Event Loop",
    category: "production-systems",
    complexity: { time: "O(ticks * descriptors)", space: "O(descriptors)" },
    defaultInput: { mode: "edge", fds: 5, ticks: 5, maxEvents: 3 },
    visualType: "graph",
    run,
    pseudocode: [
        "create the epoll instance and register each descriptor with its interest mask",
        "for each tick of the event loop",
        "poll the registered descriptors for readiness",
        "record descriptors whose readiness changed or remains set",
        "collect ready descriptors up to the event limit in registration order",
        "hand the ready list to the application for handling",
        "in edge-triggered mode latch readiness until the next transition",
        "done: report the descriptors and events delivered",
    ],
};

export default module;
