/**
 * hazard-pointers.ts - Hazard Pointer Reclamation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hazard pointers protect lock-free readers without blocking writers. Before a
 * thread dereferences a shared object it publishes that object's address in a
 * per-thread hazard slot. A thread that unlinks an object puts it on a retired
 * list instead of freeing it. Whenever a scan runs, it frees only those retired
 * objects that appear in no hazard slot, because any object still published
 * may be in use. This simulation replays hazard, clear, retire, and scan events.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e * t * o) for e events, t threads, and o retired objects per scan
 *   Space: O(t + o) for hazard slots and retired records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per object, height = number of hazard slots pointing at it + 1.
 *   - Blue bars are protected, red bars are retired, green bars are reclaimed.
 *   - meta carries the slots, the retired list, and the per-object hazard count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HazardEvent {
    thread?: number;
    op?: string;
    object?: number;
}

interface HazardObject {
    id: number;
    reclaimed: boolean;
}

interface HazardInput {
    threads?: number;
    objects?: number;
    events?: HazardEvent[];
}

function makeBars(count: number, slots: number[], retired: HazardObject[]): VisualEntity[] {
    return Array.from({ length: count }, (_, index) => {
        const hazards = slots.filter((slot) => slot === index).length;
        const record = retired.find((item) => item.id === index);
        const reclaimed = record?.reclaimed ?? false;
        const state: EntityState = reclaimed
            ? "sorted"
            : hazards > 0
              ? "active"
              : record
                ? "error"
                : "idle";
        return {
            id: `obj-${index}`,
            type: "bar",
            label: `obj ${index} hz:${hazards}${reclaimed ? " freed" : record ? " retired" : ""}`,
            value: hazards + 1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, hazards, reclaimed, retired: Boolean(record) },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HazardInput | null) ?? {};
    const threadCount = Math.max(1, Math.min(8, Math.floor(Number(task.threads) || 2)));
    const objectCount = Math.max(1, Math.min(24, Math.floor(Number(task.objects) || 4)));
    const events: HazardEvent[] =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events.slice(0, 200)
            : [
                  { thread: 0, op: "hazard", object: 0 },
                  { thread: 1, op: "hazard", object: 1 },
                  { thread: 0, op: "retire", object: 0 },
                  { thread: 1, op: "retire", object: 1 },
                  { thread: 0, op: "scan" },
                  { thread: 0, op: "clear" },
                  { thread: 0, op: "scan" },
                  { thread: 1, op: "clear" },
                  { thread: 1, op: "scan" },
              ];

    const slots = new Array<number>(threadCount).fill(-1);
    const retired: HazardObject[] = [];
    let step = 0;

    const snapshot = (action: string, codeLine: number): VisualFrame => {
        const hazardCounts = Array.from(
            { length: objectCount },
            (_, index) => slots.filter((slot) => slot === index).length,
        );
        return {
            stepNumber: step,
            entities: makeBars(objectCount, slots, retired),
            edges: [],
            description: action,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                slots: [...slots],
                hazardCounts,
                retired: retired.map((item) => ({ id: item.id, reclaimed: item.reclaimed })),
                reclaimed: retired.filter((item) => item.reclaimed).length,
            },
        };
    };

    yield snapshot(
        `Hazard-pointer reclamation with ${threadCount} thread(s) protecting ${objectCount} object(s).`,
        0,
    );
    step += 1;

    for (const event of events) {
        const thread = Math.floor(Number(event.thread));
        const object = Math.floor(Number(event.object));
        const op = String(event.op ?? "");
        let action = `Event on thread ${thread}: ${op}.`;
        let codeLine = 1;
        if (thread < 0 || thread >= threadCount) {
            action = `Ignored ${op} from out-of-range thread ${event.thread}.`;
            codeLine = 0;
        } else if (op === "hazard") {
            if (object >= 0 && object < objectCount) {
                slots[thread] = object;
                action = `Thread ${thread} published a hazard on object ${object}.`;
            } else {
                action = `Thread ${thread} cannot hazard out-of-range object ${event.object}.`;
            }
            codeLine = 1;
        } else if (op === "clear") {
            slots[thread] = -1;
            action = `Thread ${thread} cleared its hazard slot.`;
            codeLine = 2;
        } else if (op === "retire") {
            if (object >= 0 && object < objectCount) {
                retired.push({ id: object, reclaimed: false });
                action = `Thread ${thread} retired object ${object}.`;
            } else {
                action = `Thread ${thread} cannot retire out-of-range object ${event.object}.`;
            }
            codeLine = 3;
        } else if (op === "scan") {
            const freed: number[] = [];
            for (const item of retired) {
                if (!item.reclaimed && !slots.includes(item.id)) {
                    item.reclaimed = true;
                    freed.push(item.id);
                }
            }
            action =
                freed.length > 0
                    ? `Thread ${thread} scanned and reclaimed object(s) ${freed.join(", ")}.`
                    : `Thread ${thread} scanned; every retired object is still hazarded.`;
            codeLine = 5;
        } else {
            action = `Ignored unknown operation ${op}.`;
            codeLine = 0;
        }

        const frame = snapshot(action, codeLine);
        yield frame;
        step += 1;
    }

    yield snapshot(
        `Done: ${retired.filter((item) => item.reclaimed).length} of ${retired.length} retired object(s) reclaimed.`,
        4,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A hazard pointer is a public note that says 'I am using this object right now'. Before following a pointer, a reader writes the address into its own slot. A writer that wants to free an object first unlinks it, then waits until no slot mentions it. Because each thread has few slots, a scan is cheap and readers never block writers.",
        invariants: [
            "A thread holds a hazard on an object for the whole time it may dereference it.",
            "A retired object is freed only when no hazard slot equals its id.",
            "Reclaimed objects never become retired or hazarded again in the trace.",
        ],
        correctness:
            "If an object is freed during a scan, no slot contained it at that instant. Any thread that could still access it must have published it before the scan and kept it published until it finished, which contradicts the empty slot. Hence no live reader can touch freed memory. A retired object stays on the list until such a scan, so nothing is lost or freed twice.",
        complexityRationale:
            "Each event updates one slot or one list entry, while a scan compares every retired object against every slot, giving O(e * t * o) across the trace. Slots and retired records need O(t + o) space.",
        uses: [
            "Memory reclamation in lock-free hash maps and queues",
            "Safe deletion in concurrent indexes without stop-the-world pauses",
            "The basis of libraries such as libcds and folly's synchronized pools",
        ],
        references: [
            "Michael, Hazard Pointers: Safe Memory Reclamation for Lock-Free Objects, IEEE TPDS, 2004",
            "Herlihy, Shavit, The Art of Multiprocessor Programming, chapter on memory reclamation",
        ],
        workedExample:
            "Thread 0 hazards object 0 and thread 1 hazards object 1. Both objects are retired. The first scan frees nothing because each object is still published. After thread 0 clears its slot, a second scan frees object 0 but not object 1. Once thread 1 clears as well, the final scan frees object 1.",
    },
    id: "hazard-pointers",
    name: "Hazard Pointer Reclamation",
    category: "production-systems",
    complexity: { time: "O(e * t * o)", space: "O(t + o)" },
    defaultInput: {
        threads: 2,
        objects: 4,
        events: [
            { thread: 0, op: "hazard", object: 0 },
            { thread: 1, op: "hazard", object: 1 },
            { thread: 0, op: "retire", object: 0 },
            { thread: 1, op: "retire", object: 1 },
            { thread: 0, op: "scan" },
            { thread: 0, op: "clear" },
            { thread: 0, op: "scan" },
            { thread: 1, op: "clear" },
            { thread: 1, op: "scan" },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize one hazard slot per thread to empty",
        "before reading an object, publish it in the thread's slot",
        "clear the slot when the thread is done with the object",
        "unlink a removed object onto the retired list; on scan, compare each retired object with every slot",
        "free retired objects that appear in no slot",
        "done: report the reclaimed objects",
    ],
};

export default module;
