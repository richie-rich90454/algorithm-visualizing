/**
 * cheney-copying-collector.ts - Cheney's Copying Garbage Collector
 *
 * A semispace collector keeps two equal halves of the heap. Allocation fills
 * the from-space until it is full; collection then copies every object
 * reachable from the roots into the empty to-space and abandons the rest.
 * Cheney's trick is to do the copying with two pointers: `free` allocates the
 * next copy and `scan` walks the copied objects, updating their fields. The
 * copied objects end up in breadth-first order, and no recursion or explicit
 * work list is needed.
 *
 * Time:  O(reachable objects)
 * Space: O(reachable objects) in the to-space
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HeapObject {
    id: string;
    fields: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { objects?: HeapObject[]; roots?: string[]; capacity?: number } | null) ?? {};
    const objects: HeapObject[] = task.objects ?? [
        { id: "A", fields: ["B", "C"] },
        { id: "B", fields: ["D"] },
        { id: "C", fields: ["D", "E"] },
        { id: "D", fields: [] },
        { id: "E", fields: ["A"] },
        { id: "F", fields: ["E"] },
    ];
    const roots: string[] = task.roots ?? ["A"];
    const capacity =
        typeof task.capacity === "number" && Number.isInteger(task.capacity) && task.capacity > 0
            ? task.capacity
            : 8;

    const byId = new Map(objects.map((object) => [object.id, object]));
    const fromIds = objects.map((object) => object.id);
    const forward = new Map<string, number>();
    const toSpace: Array<string | null> = new Array(capacity).fill(null);
    const toFields: string[][] = Array.from({ length: capacity }, () => []);
    const rootAddress = new Map<string, number>();
    let scan = 0;
    let free = 0;
    let overflow = false;

    let step = 0;
    const makeEntities = (currentFrom: string | null, currentTo: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        fromIds.forEach((id, index) => {
            let state: EntityState = "idle";
            if (id === currentFrom) state = "comparing";
            else if (forward.has(id)) state = "highlight";
            entities.push({
                id: `from-${index}`,
                type: "cell" as const,
                label: id,
                value: id,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: index,
                    role: "from",
                    objectId: id,
                    fields: (byId.get(id)?.fields ?? []).join(","),
                    forwardedTo: forward.has(id) ? (forward.get(id) ?? -1) : -1,
                    root: roots.includes(id),
                },
            });
        });
        for (let slot = 0; slot < capacity; slot += 1) {
            const occupant = toSpace[slot];
            let state: EntityState = "unvisited";
            if (occupant !== null) state = slot < scan ? "visited" : "sorted";
            if (slot === scan && scan < free) state = "active";
            if (slot === free) state = "highlight";
            if (slot === currentTo) state = "comparing";
            entities.push({
                id: `to-${slot}`,
                type: "cell" as const,
                label: occupant ?? "·",
                value: occupant ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 1,
                    col: slot,
                    role: "to",
                    objectId: occupant ?? "",
                    fields: occupant ? toFields[slot]!.join(",") : "",
                    scan: slot === scan,
                    free: slot === free,
                    root: occupant ? [...rootAddress.values()].includes(slot) : false,
                },
            });
        }
        return entities;
    };

    const makeEdges = (): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let slot = 0; slot < free; slot += 1) {
            toFields[slot]!.forEach((target, fieldIndex) => {
                const parsed = Number(target);
                const address = Number.isNaN(parsed) ? forward.get(target) : parsed;
                if (address !== undefined && address >= 0 && address < free) {
                    edges.push({
                        id: `ref-${slot}-${fieldIndex}`,
                        sourceId: `to-${slot}`,
                        targetId: `to-${address}`,
                        label: `f${fieldIndex}`,
                        state: "path",
                        directed: true,
                    });
                }
            });
        }
        return edges;
    };

    const push = (
        description: string,
        line: number,
        currentFrom: string | null = null,
        currentTo = -1,
    ): VisualFrame => {
        const garbage = fromIds.filter((id) => !forward.has(id));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(currentFrom, currentTo),
            edges: makeEdges(),
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                fromSpace: [...fromIds],
                toSpace: toSpace.map((entry) => entry ?? ""),
                forwarded: Object.fromEntries(forward),
                roots: Object.fromEntries(rootAddress),
                scan,
                free,
                garbage: garbage.join(","),
                overflow,
            },
        };
        step += 1;
        return frame;
    };

    yield push(`Heap of ${objects.length} objects; roots are ${roots.join(", ")}.`, 0);

    const relocate = (id: string): number => {
        const existing = forward.get(id);
        if (existing !== undefined) {
            return existing;
        }
        if (free >= capacity) {
            overflow = true;
            return -1;
        }
        const address = free;
        toSpace[address] = id;
        toFields[address] = [...(byId.get(id)?.fields ?? [])];
        forward.set(id, address);
        free += 1;
        return address;
    };

    for (const root of roots) {
        yield push(`Root ${root} must be relocated first.`, 1);
        const address = relocate(root);
        rootAddress.set(root, address);
        yield push(`Root ${root} now lives at to-space slot ${address}.`, 2, root, address);
    }

    while (scan < free) {
        const objectId = toSpace[scan] ?? "";
        yield push(`Scanning slot ${scan} (${objectId}); free is ${free}.`, 3, null, scan);
        const fields = toFields[scan]!;
        for (let fieldIndex = 0; fieldIndex < fields.length; fieldIndex += 1) {
            const target = fields[fieldIndex]!;
            const address = relocate(target);
            fields[fieldIndex] = String(address);
            yield push(
                `Field ${fieldIndex} of ${objectId} points to ${target}, now at slot ${address}.`,
                4,
                target,
                address,
            );
        }
        scan += 1;
    }

    const garbage = fromIds.filter((id) => !forward.has(id));
    yield push(
        overflow
            ? "To-space overflowed before every reachable object was copied."
            : `Collection complete: ${free} object(s) copied; garbage: ${garbage.join(", ") || "none"}.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "cheney-copying-collector",
    name: "Cheney Copying Collector",
    category: "data-structures",
    complexity: { time: "O(reachable objects)", space: "O(reachable objects)" },
    defaultInput: {
        objects: [
            { id: "A", fields: ["B", "C"] },
            { id: "B", fields: ["D"] },
            { id: "C", fields: ["D", "E"] },
            { id: "D", fields: [] },
            { id: "E", fields: ["A"] },
            { id: "F", fields: ["E"] },
        ],
        roots: ["A"],
        capacity: 8,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "to-space is empty; scan and free both start at 0",
        "for each root r: relocate r into to-space",
        "relocate(o): if o has no forwarding address, copy it to free and advance free",
        "while scan < free: follow every field of the object at scan",
        "relocate each field target and rewrite the field with its new address",
        "done: to-space holds exactly the reachable objects; the rest is garbage",
    ],
    education: {
        intuition:
            "Copying collection turns liveness into reachability. Starting from the roots, every live object is copied into a fresh semispace and the old copy is stamped with its new address. The scan pointer then chases the copies, so the work list is the to-space itself: everything between scan and free still needs its fields fixed.",
        invariants: [
            "Every object below scan has all of its fields pointing at to-space addresses.",
            "Every object between scan and free has been copied but not yet scanned.",
            "A from-space object is live exactly when it has a forwarding address.",
        ],
        correctness:
            "The forwarding address is installed before any field can refer to the copy, so shared targets are copied once. Scanning rewrites every outgoing reference of every copied object, and the process stops only when scan reaches free, meaning all copied objects have been processed. Hence the to-space contains exactly the objects reachable from the roots, in breadth-first order, with all references redirected.",
        complexityRationale:
            "Each reachable object is copied once and scanned once, and each of its fields is visited once, so the cost is proportional to the size of the live graph. The to-space must hold the live graph, giving the same bound in space; unreachable objects cost nothing beyond being skipped.",
        uses: [
            "Semispace collectors in managed language runtimes",
            "Real-time and embedded heaps that value simple bounded pauses",
            "Teaching the forwarding-pointer technique behind many compacting collectors",
        ],
        references: [
            "Cheney, A Non-Recursive List Compacting Algorithm, Communications of the ACM, 1970",
            "Jones, Hosking, and Moss, The Garbage Collection Handbook, 2011",
        ],
        workedExample:
            "With root A and objects A→{B,C}, B→{D}, C→{D,E}, E→{A}, F→{E}, A is copied first, then B and C, then D and E. F is never reached, so it is garbage. The final to-space order A, B, C, D, E is exactly BFS from the root.",
    },
};

export default module;
