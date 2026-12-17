/**
 * futex.ts - Fast Userspace Mutex
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A futex is a kernel-assisted lock built on one atomic integer. In the fast
 * path a thread changes the word entirely in userspace with a compare-and-swap,
 * so no system call is needed. Only when the word is already taken does the
 * thread ask the kernel to put it to sleep on a wait queue. Unlocking stores
 * zero and, if waiters exist, wakes exactly one of them; the woken thread
 * retries the atomic swap.
 *
 * This is a deterministic simulation of a small schedule. It models the
 * atomic word, the kernel wait queue, and the retry of a woken thread, but not
 * priority inheritance, spurious wakeups, or multiple CPUs racing in hardware.
 *
 * Time:  O(schedule length) for the simulated schedule
 * Space: O(threads) for the wait queue and thread slots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar shows the futex word and one bar shows the current owner.
 *   - One bar per thread shows whether it is idle, owner, or waiting.
 *   - Queue bars show the kernel wait queue from front to back.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FutexInput {
    threads?: number;
    schedule?: Array<{ thread: number; action: "lock" | "unlock" }>;
}

function makeEntities(
    word: number,
    owner: number | null,
    waiters: number[],
    threads: number,
    active: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [
        {
            id: "word",
            type: "bar",
            label: `word ${word}`,
            value: word,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { role: "word", value: word },
        },
        {
            id: "owner",
            type: "bar",
            label: owner === null ? "owner -" : `owner T${owner}`,
            value: owner ?? -1,
            state: owner === active ? "comparing" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { role: "owner", thread: owner ?? -1 },
        },
    ];
    for (let thread = 0; thread < threads; thread += 1) {
        const role = owner === thread ? "owner" : waiters.includes(thread) ? "waiting" : "idle";
        const state: EntityState =
            thread === active
                ? "comparing"
                : role === "owner"
                  ? "sorted"
                  : role === "waiting"
                    ? "visited"
                    : "idle";
        entities.push({
            id: `thread-${thread}`,
            type: "bar",
            label: `T${thread} ${role}`,
            value: role === "owner" ? 1 : role === "waiting" ? 2 : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { role: "thread", thread, state: role },
        });
    }
    waiters.forEach((waiter, position) => {
        entities.push({
            id: `wait-${position}`,
            type: "bar",
            label: `queue[${position}] T${waiter}`,
            value: waiter,
            state: position === 0 ? "highlight" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { role: "waiter", position, thread: waiter },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FutexInput | null) ?? {};
    const threads = Math.min(6, Math.max(1, Math.floor(Number(task.threads ?? 3)) || 3));
    const schedule =
        Array.isArray(task.schedule) && task.schedule.length > 0
            ? task.schedule.slice(0, 40).map((item) => ({
                  thread: Math.min(threads - 1, Math.max(0, Math.floor(Number(item?.thread) || 0))),
                  action: item?.action === "unlock" ? ("unlock" as const) : ("lock" as const),
              }))
            : [
                  { thread: 0, action: "lock" as const },
                  { thread: 1, action: "lock" as const },
                  { thread: 2, action: "lock" as const },
                  { thread: 0, action: "unlock" as const },
                  { thread: 1, action: "unlock" as const },
                  { thread: 2, action: "unlock" as const },
                  { thread: 0, action: "lock" as const },
                  { thread: 0, action: "unlock" as const },
              ];

    let word = 0;
    let owner: number | null = null;
    const waiters: number[] = [];
    let acquisitions = 0;
    let releases = 0;
    let sleeps = 0;
    let wakes = 0;
    const events: string[] = [];
    let step = 0;

    const meta = (action: string, thread: number) => ({
        threads,
        word,
        owner: owner ?? -1,
        waiters: [...waiters],
        acquisitions,
        releases,
        sleeps,
        wakes,
        action,
        thread,
        events: [...events],
    });

    yield {
        stepNumber: step++,
        entities: makeEntities(word, owner, waiters, threads, -1),
        edges: [],
        description: `${threads} thread(s) share a futex word that starts at zero with an empty wait queue.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta("init", -1),
    };

    for (const item of schedule) {
        const thread = item.thread;
        if (item.action === "lock") {
            yield {
                stepNumber: step++,
                entities: makeEntities(word, owner, waiters, threads, thread),
                edges: [],
                description: `T${thread} tries an atomic compare-and-swap of the word from ${word} to one.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta("attempt", thread),
            };
            if (owner === null) {
                word = 1;
                owner = thread;
                acquisitions += 1;
                events.push(`lock:${thread}:acquired`);
                yield {
                    stepNumber: step++,
                    entities: makeEntities(word, owner, waiters, threads, thread),
                    edges: [],
                    description: `The swap succeeded, so T${thread} owns the lock and continues without a system call.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: meta("acquired", thread),
                };
            } else {
                if (!waiters.includes(thread)) waiters.push(thread);
                sleeps += 1;
                events.push(`lock:${thread}:slept`);
                yield {
                    stepNumber: step++,
                    entities: makeEntities(word, owner, waiters, threads, thread),
                    edges: [],
                    description: `The word is one, so T${thread} enqueues behind ${waiters.length - 1} waiter(s) and sleeps in the kernel.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: meta("slept", thread),
                };
            }
        } else {
            if (owner === thread) {
                word = 0;
                owner = null;
                releases += 1;
                events.push(`unlock:${thread}:released`);
                yield {
                    stepNumber: step++,
                    entities: makeEntities(word, owner, waiters, threads, thread),
                    edges: [],
                    description: `T${thread} stores zero into the word, releasing the lock.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: meta("released", thread),
                };
                if (waiters.length > 0) {
                    const next = waiters.shift() as number;
                    wakes += 1;
                    events.push(`wake:${next}`);
                    yield {
                        stepNumber: step++,
                        entities: makeEntities(word, owner, waiters, threads, next),
                        edges: [],
                        description: `The wait queue is not empty, so the kernel wakes exactly one waiter, T${next}.`,
                        codeLineNumber: 5,
                        layout: "array",
                        meta: meta("wake", next),
                    };
                    word = 1;
                    owner = next;
                    acquisitions += 1;
                    events.push(`retry:${next}:acquired`);
                    yield {
                        stepNumber: step++,
                        entities: makeEntities(word, owner, waiters, threads, next),
                        edges: [],
                        description: `T${next} retries the swap, finds the word free, and takes the lock.`,
                        codeLineNumber: 6,
                        layout: "array",
                        meta: meta("retry-acquired", next),
                    };
                }
            } else {
                yield {
                    stepNumber: step++,
                    entities: makeEntities(word, owner, waiters, threads, thread),
                    edges: [],
                    description: `T${thread} does not own the lock, so the unlock is ignored.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: meta("ignored", thread),
                };
            }
        }
    }

    yield {
        stepNumber: step++,
        entities: makeEntities(word, owner, waiters, threads, -1),
        edges: [],
        description: `Done: ${acquisitions} acquisition(s), ${releases} release(s), ${wakes} wake(s), and ${waiters.length} waiter(s) left.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...meta("done", -1), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most lock operations never need the operating system. A thread atomically changes a shared integer from zero to one and is done. Only a losing thread asks the kernel to park it on a queue, and an unlock that sees waiters asks the kernel to wake one. The kernel is the slow path, so a futex is fast when uncontended and correct when contended.",
        invariants: [
            "The word is one exactly when some thread owns the lock, and zero otherwise.",
            "A thread is woken only after it has been enqueued, so no wakeup is lost.",
            "At most one thread owns the lock at any time.",
        ],
        correctness:
            "The compare-and-swap is atomic, so exactly one of several racing threads observes zero and writes one; that thread becomes the owner. A loser enqueues itself before sleeping, so any later unlock sees it in the queue and wakes it. Because the unlock stores zero before the wake, the woken thread's retry either succeeds or it re-enqueues, and the word always equals one iff there is an owner. Induction over the schedule shows the number of owners never exceeds one and every queued waiter is eventually served by a wake.",
        complexityRationale:
            "Each scheduled action touches a constant amount of state, so the simulation is linear in the schedule length. The wait queue holds at most one entry per thread, giving O(threads) space.",
        uses: [
            "Implementation of mutexes, condition variables, and semaphores in Linux",
            "Low-overhead synchronization in language runtimes and databases",
            "Teaching the userspace fast path versus the kernel slow path",
        ],
        references: [
            "Drepper, Futexes Are Tricky, Red Hat (2011)",
            "Franke, Russell, and Kirkwood, Fuss, Futexes and Furwocks (2002)",
            "Herlihy and Shavit, The Art of Multiprocessor Programming",
        ],
        workedExample:
            "T0 locks the word from zero to one. T1 and T2 each fail the swap and enqueue. When T0 unlocks, the kernel wakes T1, which retries and takes the word. T1 unlocks next, wakes T2, and T2 finishes the sequence with the queue empty.",
    },
    id: "futex",
    name: "Futex (Fast Userspace Mutex)",
    category: "production-systems",
    complexity: { time: "O(schedule length)", space: "O(threads)" },
    defaultInput: {
        threads: 3,
        schedule: [
            { thread: 0, action: "lock" },
            { thread: 1, action: "lock" },
            { thread: 2, action: "lock" },
            { thread: 0, action: "unlock" },
            { thread: 1, action: "unlock" },
            { thread: 2, action: "unlock" },
            { thread: 0, action: "lock" },
            { thread: 0, action: "unlock" },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "start the futex word at zero with an empty kernel wait queue",
        "to lock, atomically compare the word with zero and try to set it to one",
        "if the swap succeeds, the thread owns the lock and proceeds",
        "otherwise the thread enqueues itself and sleeps in the kernel",
        "to unlock, atomically store zero and read the previous value",
        "if the wait queue is nonempty, wake exactly one waiter",
        "the woken thread retries the atomic swap and takes the lock",
        "done: every waiter has been served and the word is back to zero",
    ],
};

export default module;
