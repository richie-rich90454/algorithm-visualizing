/**
 * epoch-based-reclamation.ts - Epoch-Based Memory Reclamation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Epoch-based reclamation (EBR) lets lock-free readers access shared objects
 * without reference counts. Every thread announces the epoch it is working in
 * when it enters a critical section. A retired object records the epoch at
 * which it was unlinked. Once every thread that could still hold a pointer has
 * moved past that epoch, the object is safe to free. This simulation replays a
 * trace of begin, end, retire, and advance events and shows which retired
 * objects have been reclaimed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e * o) for e events and o retired objects per reclamation scan
 *   Space: O(t + o) for t threads and o retired objects
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per retired object, height = retire epoch + 1.
 *   - Green bars are reclaimed; red bars are still retired.
 *   - meta carries the global epoch, each thread's epoch, and the reclaim limit.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EbrEvent {
    thread?: number;
    op?: string;
}

interface EbrObject {
    id: number;
    epoch: number;
    reclaimed: boolean;
}

interface EbrInput {
    threads?: number;
    events?: EbrEvent[];
}

function makeBars(objects: EbrObject[]): VisualEntity[] {
    return objects.map((object) => ({
        id: `obj-${object.id}`,
        type: "bar",
        label: `obj ${object.id} e${object.epoch}${object.reclaimed ? " freed" : " retired"}`,
        value: object.epoch + 1,
        state: (object.reclaimed ? "sorted" : "error") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: object.id, epoch: object.epoch, reclaimed: object.reclaimed },
    }));
}

function reclaimLimit(threadEpoch: number[], globalEpoch: number): number {
    const active = threadEpoch.filter((epoch) => epoch >= 0);
    return active.length > 0 ? Math.min(...active) : globalEpoch + 1;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EbrInput | null) ?? {};
    const threadCount = Math.max(1, Math.min(8, Math.floor(Number(task.threads) || 2)));
    const events: EbrEvent[] =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events.slice(0, 200)
            : [
                  { thread: 0, op: "begin" },
                  { thread: 1, op: "begin" },
                  { thread: 0, op: "retire" },
                  { thread: 0, op: "end" },
                  { thread: 1, op: "retire" },
                  { thread: 0, op: "begin" },
                  { thread: 1, op: "end" },
                  { thread: 0, op: "advance" },
                  { thread: 0, op: "advance" },
                  { thread: 0, op: "end" },
              ];

    let globalEpoch = 0;
    const threadEpoch = new Array<number>(threadCount).fill(-1);
    const objects: EbrObject[] = [];
    let nextId = 0;
    let step = 0;

    const snapshot = (limit: number, action: string, thread: number): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(objects),
        edges: [],
        description: action,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            globalEpoch,
            threadEpoch: [...threadEpoch],
            retired: objects.map((object) => ({
                id: object.id,
                epoch: object.epoch,
                reclaimed: object.reclaimed,
            })),
            reclaimLimit: limit,
            reclaimedCount: objects.filter((object) => object.reclaimed).length,
            thread,
        },
    });

    yield snapshot(
        reclaimLimit(threadEpoch, globalEpoch),
        `EBR start with ${threadCount} thread(s) and global epoch 0.`,
        -1,
    );
    step += 1;

    for (const event of events) {
        const thread = Math.floor(Number(event.thread));
        const op = String(event.op ?? "");
        let action = `Event on thread ${thread}: ${op}.`;
        let codeLine = 1;
        if (thread < 0 || thread >= threadCount) {
            action = `Ignored ${op} from out-of-range thread ${event.thread}.`;
            codeLine = 0;
        } else if (op === "begin") {
            threadEpoch[thread] = globalEpoch;
            action = `Thread ${thread} entered the critical section at epoch ${globalEpoch}.`;
            codeLine = 1;
        } else if (op === "end") {
            threadEpoch[thread] = -1;
            action = `Thread ${thread} left the critical section.`;
            codeLine = 2;
        } else if (op === "retire") {
            objects.push({ id: nextId, epoch: globalEpoch, reclaimed: false });
            action = `Thread ${thread} retired object ${nextId} in epoch ${globalEpoch}.`;
            nextId += 1;
            codeLine = 3;
        } else if (op === "advance") {
            globalEpoch += 1;
            action = `Global epoch advanced to ${globalEpoch}.`;
            codeLine = 4;
        } else {
            action = `Ignored unknown operation ${op}.`;
            codeLine = 0;
        }

        const limit = reclaimLimit(threadEpoch, globalEpoch);
        let freed = 0;
        for (const object of objects) {
            if (!object.reclaimed && object.epoch < limit) {
                object.reclaimed = true;
                freed += 1;
            }
        }
        const frame = snapshot(
            limit,
            freed > 0 ? `${action} Reclaimed ${freed} object(s) below epoch ${limit}.` : action,
            thread,
        );
        frame.codeLineNumber = freed > 0 ? 5 : codeLine;
        yield frame;
        step += 1;
    }

    yield snapshot(
        reclaimLimit(threadEpoch, globalEpoch),
        `Done: ${objects.filter((object) => object.reclaimed).length} of ${objects.length} retired object(s) reclaimed.`,
        -1,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of tracking every pointer, EBR tracks time. Each reader stamps the current epoch when it enters, and a retired object remembers the epoch in which it was unlinked. If every active thread is in a later epoch, no thread can still hold a pointer to that object, so the memory manager frees it in one sweep.",
        invariants: [
            "A thread's epoch is either inactive (-1) or the global epoch at the moment it entered.",
            "An object is reclaimed only when its retire epoch is strictly below every active thread's epoch.",
            "The global epoch never decreases.",
        ],
        correctness:
            "Suppose a thread could still reach a retired object. It must have read a pointer before the object was unlinked, so it entered at or before the retire epoch and has not left since. That thread's epoch is therefore at most the object's retire epoch, keeping the minimum active epoch at or below it and blocking reclamation. Once that thread leaves or advances, the minimum rises above the retire epoch and the object is freed exactly once.",
        complexityRationale:
            "Each event updates constant state, while a reclamation scan walks all retired objects, so e events over o objects cost O(e * o) in the worst case. Thread epochs and retired records take O(t + o) space.",
        uses: [
            "Reclamation in lock-free queues, stacks, and hash maps",
            "Read-mostly indexes that avoid per-access reference counting",
            "A building block in production concurrency libraries such as crossbeam",
        ],
        references: [
            "Fraser, Practical Lock-Freedom, PhD thesis, University of Cambridge, 2004",
            "McKenney, Slingwine, Read-Copy Update: Using Execution History to Solve Concurrency Problems, 1998",
        ],
        workedExample:
            "Two threads enter at epoch 0 and one retires an object. Even after two advances the object stays retired because the re-entering thread is still pinned at epoch 0. When that thread finally leaves, no thread is active, the reclaim limit jumps past the retire epoch, and the object turns green.",
    },
    id: "epoch-based-reclamation",
    name: "Epoch-Based Reclamation",
    category: "production-systems",
    complexity: { time: "O(e * o)", space: "O(t + o)" },
    defaultInput: {
        threads: 2,
        events: [
            { thread: 0, op: "begin" },
            { thread: 1, op: "begin" },
            { thread: 0, op: "retire" },
            { thread: 0, op: "end" },
            { thread: 1, op: "retire" },
            { thread: 0, op: "begin" },
            { thread: 1, op: "end" },
            { thread: 0, op: "advance" },
            { thread: 0, op: "advance" },
            { thread: 0, op: "end" },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the global epoch to 0 and every thread's epoch to inactive",
        "on begin, a thread records the current global epoch",
        "on end, the thread becomes inactive again",
        "on retire, record the object with the current global epoch",
        "on advance, increment the global epoch",
        "compute the minimum epoch over active threads (or global + 1 if none); free every retired object whose epoch is below that minimum; done: report reclaimed objects",
    ],
};

export default module;
