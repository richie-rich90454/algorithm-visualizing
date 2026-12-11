/**
 * anderson-array-lock.ts - Anderson Array Lock
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Anderson lock gives every thread its own slot in an array of flags.
 * Thread i spins only on flag i, which fits in one cache line, so waiting
 * threads do not fight over a shared variable. The thread holding the lock
 * clears its flag and sets the next thread's flag on release, passing the lock
 * down the line. A final wrap sets flag zero again for the next round. The
 * price is a fixed slot per thread and FIFO handoff.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(threads) acquisitions per round, bounded spinning
 *   Space: O(threads) for the flag array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per thread slot showing its flag.
 *   - The holder is green, the spinning thread is yellow.
 *   - The final frame reports the completed round and the wrapped flag.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    threads?: number;
    spins?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const threads = Math.max(2, Math.min(8, Math.floor(Number(task.threads ?? 4)) || 4));
    const spins = Math.max(0, Math.min(6, Math.floor(Number(task.spins ?? 2)) || 0));

    const flags = new Array<boolean>(threads).fill(false);
    flags[0] = true;
    const done = new Set<number>();
    let holder = -1;
    let spinCount = 0;

    const entities = (spinner = -1): VisualEntity[] =>
        flags.map((flag, index) => {
            const state: EntityState =
                index === spinner
                    ? "comparing"
                    : index === holder
                      ? "active"
                      : done.has(index)
                        ? "sorted"
                        : "idle";
            return {
                id: `thread-${index}`,
                type: "bar" as const,
                label: `T${index}:${flag ? 1 : 0}`,
                value: flag ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { thread: index, flag, holder: index === holder, done: done.has(index) },
            };
        });

    const meta = (extra: Record<string, number | number[] | boolean[]> = {}) => ({
        flags: [...flags],
        holder,
        done: [...done],
        spins: spinCount,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Array of ${threads} flag slots initialized with flag 0 set; thread 0 may enter.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta({ round: 0 }),
    };
    step += 1;

    holder = 0;
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Thread 0 sees flag 0 set and enters the critical section.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta({ round: 0 }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Thread 0 works inside the critical section.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta({ round: 0 }),
    };
    step += 1;

    for (let i = 1; i < threads; i += 1) {
        yield {
            stepNumber: step,
            entities: entities(i),
            edges: [],
            description: `Thread ${i} wants the lock and watches slot ${i}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ round: 1 }),
        };
        step += 1;

        for (let s = 0; s < spins; s += 1) {
            spinCount += 1;
            yield {
                stepNumber: step,
                entities: entities(i),
                edges: [],
                description: `Thread ${i} spins: flag ${i} is still ${flags[i] ? 1 : 0}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: meta({ round: 1 }),
            };
            step += 1;
        }

        flags[holder] = false;
        flags[i] = true;
        const previous = holder;
        holder = i;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Thread ${previous} releases: it clears flag ${previous} and sets flag ${i}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta({ round: 1 }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Thread ${i} sees flag ${i} set and enters the critical section.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({ round: 1 }),
        };
        step += 1;

        done.add(i - 1);
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Thread ${i} works inside the critical section.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta({ round: 1 }),
        };
        step += 1;
    }

    flags[holder] = false;
    flags[0] = true;
    const last = holder;
    holder = -1;
    done.add(threads - 1);

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Thread ${last} releases: it clears flag ${last} and sets flag 0.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta({ round: 1 }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `The handoff wraps back to flag 0, ready for the next round.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta({ round: 2 }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Done: all ${threads} threads entered once using ${spinCount} spin check(s).`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta({ round: 2 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If every waiting thread spins on the same word, the cache line bounces between cores and the lock gets slower as more threads wait. The Anderson lock gives each thread a private slot. A waiter reads only its own slot, which usually stays in its local cache, and the release writes exactly one other slot. Passing the flag down a fixed order also makes the lock fair.",
        invariants: [
            "Exactly one thread holds the lock at a time.",
            "Exactly one flag is set while a thread holds or is next in line.",
            "Threads enter in slot order, so the lock is FIFO.",
            "Each thread spins only on its own slot.",
        ],
        correctness:
            "Initially flag zero is set and every other flag is clear, so only thread zero can enter. On release the holder clears its own flag and sets the next thread's flag, moving the single set flag one slot forward. A thread enters only after its flag is set, which happens only when the previous holder releases. Induction over the round shows at most one holder and the exact order zero through n minus one, after which flag zero is restored.",
        complexityRationale:
            "Acquiring does a bounded number of local reads while waiting, and releasing writes two slots, so a round costs O(threads) slot operations. The flag array holds one entry per thread, giving O(threads) space.",
        uses: [
            "Fair locks with bounded spinning",
            "Teaching cache-line contention in multiprocessors",
            "Building blocks for scalable synchronization",
        ],
        references: [
            "Anderson, The Performance of Spin Lock Alternatives for Shared-Memory Multiprocessors, 1990",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 7",
        ],
        workedExample:
            "With four threads, flag zero starts set. Thread 0 enters and works. Thread 1 spins on slot 1, sees zero, then thread 0 clears slot 0 and sets slot 1. Thread 1 enters, and the pattern repeats until thread 3 releases and restores flag zero.",
    },
    id: "anderson-array-lock",
    name: "Anderson Array Lock",
    category: "parallel-distributed",
    complexity: { time: "O(threads) per round", space: "O(threads)" },
    defaultInput: { threads: 4, spins: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the flag array with flag zero set",
        "each thread i waits for its turn",
        "spin while flag i is false",
        "enter the critical section when flag i becomes true",
        "work inside the critical section",
        "on exit clear flag i and set flag i plus one",
        "wrap around to flag zero after the last thread",
        "done: every thread has entered once",
    ],
};

export default module;
