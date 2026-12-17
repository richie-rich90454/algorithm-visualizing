/**
 * signal-delivery.ts - POSIX-Style Signal Delivery
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signal is an asynchronous notification sent to a process. Delivery is
 * governed by three pieces of state:
 *
 *   pending   signals raised but not yet handled
 *   blocked   a mask of signals the process defers
 *   handling  the signal whose handler is currently running
 *
 * Raising a signal delivers it immediately only when it is not blocked and no
 * handler is running; otherwise it joins the pending set. Unblocking a signal,
 * or returning from a handler, drains the lowest-numbered pending signal that
 * is not blocked. Because one handler runs at a time, this model serializes
 * nested arrivals instead of allowing reentrancy.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · S) for E events and S distinct signals
 *   Space: O(S + E) for the masks and the delivered log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per signal plus one cell for the process.
 *   - The running handler is PURPLE (pivot); pending signals are YELLOW.
 *   - Blocked signals are GRAY (unvisited); handled ones are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    blocked?: string[];
    events?: string[];
}

const SIGNALS: Array<{ name: string; number: number }> = [
    { name: "SIGINT", number: 2 },
    { name: "SIGUSR1", number: 10 },
    { name: "SIGUSR2", number: 12 },
    { name: "SIGTERM", number: 15 },
];
const NUMBER = new Map(SIGNALS.map((signal) => [signal.name, signal.number]));
const NAMES = SIGNALS.map((signal) => signal.name);

const DEFAULT_EVENTS = [
    "raise SIGINT",
    "raise SIGUSR1",
    "block SIGINT",
    "raise SIGINT",
    "return",
    "unblock SIGINT",
    "return",
    "block SIGUSR2",
    "raise SIGUSR2",
];

function normalize(input: unknown): { blocked: Set<string>; events: string[] } {
    const task = (input as Task | null) ?? {};
    const blocked = new Set<string>(
        Array.isArray(task.blocked)
            ? task.blocked.filter((name): name is string => NUMBER.has(name))
            : [],
    );
    const events = Array.isArray(task.events)
        ? task.events.filter((event): event is string => typeof event === "string").slice(0, 40)
        : [];
    return { blocked, events: events.length > 0 ? events : [...DEFAULT_EVENTS] };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { blocked, events } = normalize(input);
    const pending = new Set<string>();
    const delivered: string[] = [];
    let handling: string | null = null;
    let currentEvent = -1;
    let step = 0;

    const lowestPending = (): string | null => {
        let best: string | null = null;
        for (const name of pending) {
            if (blocked.has(name)) continue;
            if (best === null || (NUMBER.get(name) as number) < (NUMBER.get(best) as number))
                best = name;
        }
        return best;
    };

    const deliver = (name: string): void => {
        pending.delete(name);
        handling = name;
        delivered.push(name);
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = NAMES.map((name) => {
            let state: EntityState = "idle";
            if (handling === name) state = "pivot";
            else if (pending.has(name)) state = "comparing";
            else if (blocked.has(name)) state = "unvisited";
            else if (delivered.includes(name)) state = "sorted";
            return {
                id: `signal-${name}`,
                type: "cell" as const,
                label: name,
                value: pending.has(name)
                    ? 1
                    : handling === name
                      ? 2
                      : delivered.includes(name)
                        ? 3
                        : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    signal: name,
                    blocked: blocked.has(name),
                    pending: pending.has(name),
                    handling: handling === name,
                },
            };
        });
        entities.push({
            id: "process",
            type: "cell" as const,
            label: handling ? `handling ${handling}` : "idle",
            value: handling ? 1 : 0,
            state: handling ? "active" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { handling: handling !== null },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                event: currentEvent,
                handling,
                pending: [...pending].sort(
                    (a, b) => (NUMBER.get(a) as number) - (NUMBER.get(b) as number),
                ),
                blocked: [...blocked].sort(
                    (a, b) => (NUMBER.get(a) as number) - (NUMBER.get(b) as number),
                ),
                delivered: [...delivered],
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${events.length} event(s) and the blocked mask [${[...blocked].join(", ")}].`,
        0,
    );

    for (let index = 0; index < events.length; index += 1) {
        currentEvent = index;
        const event = events[index] as string;
        const [verb, name] = event.trim().split(/\s+/);
        yield frame(`Event ${index}: ${event}.`, 1, { verb: verb ?? "", signal: name ?? "" });

        if (verb === "raise" && name !== undefined && NUMBER.has(name)) {
            yield frame(`Raise ${name}.`, 1, { signal: name });
            if (blocked.has(name) || handling !== null) {
                pending.add(name);
                yield frame(
                    `${name} is blocked or a handler is running, so it becomes pending.`,
                    2,
                    {
                        signal: name,
                        outcome: "pending",
                    },
                );
            } else {
                deliver(name);
                yield frame(
                    `${name} is unblocked and the process is idle, so it is delivered now.`,
                    2,
                    {
                        signal: name,
                        outcome: "delivered",
                    },
                );
            }
        } else if (verb === "block" && name !== undefined && NUMBER.has(name)) {
            blocked.add(name);
            yield frame(`Add ${name} to the blocked mask.`, 2, { signal: name });
        } else if (verb === "unblock" && name !== undefined && NUMBER.has(name)) {
            blocked.delete(name);
            const next = handling === null ? lowestPending() : null;
            if (next) deliver(next);
            yield frame(
                next
                    ? `Remove ${name} from the mask; the process is idle, so deliver pending ${next}.`
                    : `Remove ${name} from the mask; nothing can be delivered while ${handling ?? "no handler"} runs.`,
                3,
                { signal: name, started: next },
            );
        } else if (verb === "return") {
            handling = null;
            const next = lowestPending();
            if (next) deliver(next);
            yield frame(
                next
                    ? `Return from the handler; deliver the lowest pending unblocked signal ${next}.`
                    : "Return from the handler; no pending unblocked signal remains.",
                4,
                { started: next },
            );
        } else {
            yield frame(
                `Event ${event} is not a recognized signal operation, so it is ignored.`,
                1,
            );
        }
    }

    yield frame(
        `Done: delivered [${delivered.join(", ")}] and ${pending.size} signal(s) still pending.`,
        5,
        { delivered: [...delivered], pending: [...pending] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A signal can arrive at any instant, including in the middle of other work, so the kernel cannot just jump into a handler whenever one is raised. It records the arrival in a pending set, honors the process's blocked mask, and runs a single handler at a time. When the handler returns or the mask changes, the kernel picks the most urgent waiting signal and starts it. This turns asynchronous chaos into an ordered queue.",
        invariants: [
            "At most one handler runs at any moment.",
            "A blocked signal is never delivered, even if it is pending.",
            "A signal stays pending until it is delivered.",
            "On return or unblock, the delivered signal has the smallest number among pending unblocked signals.",
        ],
        correctness:
            "Track the state after each event. A raise either starts a handler when the mask allows and none is running, or adds to the pending set; both branches preserve the invariant that pending equals raised minus delivered. Unblocking only removes from the mask, and the drain step delivers exactly the minimum pending unblocked signal, so it cannot violate the mask. Returning clears the handler and repeats the same drain. By induction over events the simulated state equals the reference semantics after every step.",
        complexityRationale:
            "Each event performs constant work plus a scan of the pending set, which holds at most S signals, so the time is O(E · S). The masks and the delivered log store O(S) and O(E) entries.",
        uses: [
            "Graceful shutdown on SIGINT and SIGTERM",
            "Reloading configuration on SIGHUP",
            "Waking a blocked worker thread with a condition signal",
            "Understanding the mask and pending set behind sigaction",
        ],
        references: [
            "W. R. Stevens and S. A. Rago, Advanced Programming in the UNIX Environment, Chapter 10",
            "IEEE Std 1003.1 (POSIX.1), Signal Concepts",
            "A. Silberschatz, P. B. Galvin, and G. Gagne, Operating System Concepts, Chapter on interprocess communication",
        ],
        workedExample:
            "With an empty mask, raising SIGINT starts its handler at once. Raising SIGUSR1 while that handler runs leaves SIGUSR1 pending. Blocking SIGINT and returning from the handler delivers SIGUSR1 instead, because SIGINT is masked. Unblocking SIGINT later delivers it once the current handler returns, since it is the lowest-numbered pending unblocked signal.",
    },
    id: "signal-delivery",
    name: "Signal Delivery",
    category: "operating-systems",
    complexity: { time: "O(E · S)", space: "O(S + E)" },
    defaultInput: { blocked: [], events: [...DEFAULT_EVENTS] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the events and the initially blocked signals",
        "for each event;   if it raises a signal s",
        "    if s is blocked or a handler is running, mark s pending; otherwise deliver it;   if it blocks s, add s to the blocked mask",
        "  if it unblocks s, remove it and deliver a pending signal when idle",
        "  if it returns from a handler, clear it and deliver the lowest pending unblocked signal",
        "done: report the delivered signals and the pending set",
    ],
};

export default module;
