/**
 * file-descriptor-table.ts - Per-Process File Descriptor Table
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every process owns a small table of file descriptors. Opening a file takes
 * the lowest free slot, duplicating an entry copies it into the lowest free
 * slot so both descriptors share one open file, and closing an entry releases
 * its slot for reuse. The simulation replays a script of open, close, and
 * duplicate operations and redraws the table after each one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * s) for k operations over a table of s slots
 *   Space: O(s) for the descriptor table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per descriptor slot shows the file name and object id, or a dash.
 *   - The slot touched by the current operation is highlighted.
 *   - Metadata records open descriptors, the peak, and the next object id.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FdOperation =
    | { op: "open"; file: string }
    | { op: "close"; fd: number }
    | { op: "dup"; fd: number };

interface FdInput {
    slots?: number;
    operations?: FdOperation[];
}

interface FileEntry {
    id: number;
    name: string;
}

interface FdSetup {
    slots: number;
    operations: FdOperation[];
}

const DEFAULT_OPERATIONS: FdOperation[] = [
    { op: "open", file: "log.txt" },
    { op: "open", file: "data.bin" },
    { op: "close", fd: 1 },
    { op: "open", file: "net.sock" },
    { op: "dup", fd: 0 },
    { op: "close", fd: 3 },
    { op: "open", file: "tmp.cache" },
];

/** Read and clamp the table size and the operation script. */
function normalize(input: unknown): FdSetup {
    const task = (input as FdInput | null) ?? {};
    const slots = Math.max(1, Math.floor(task.slots ?? 8));
    const operations = Array.isArray(task.operations) ? task.operations : DEFAULT_OPERATIONS;
    return { slots, operations };
}

/** Serialize the table for frame metadata. */
function tableStrings(table: Array<FileEntry | null>): string[] {
    return table.map((entry) => (entry ? `${entry.name}#${entry.id}` : "-"));
}

/** Build one cell per descriptor slot. */
function makeCells(table: Array<FileEntry | null>, changed: number | null): VisualEntity[] {
    return table.map((entry, index) => {
        const state: EntityState = index === changed ? "comparing" : entry ? "active" : "idle";
        return {
            id: `fd-${index}`,
            type: "cell" as const,
            label: entry ? `${index}:${entry.name}` : `${index}:-`,
            value: entry ? entry.name : -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, open: entry !== null, objectId: entry?.id ?? -1 },
        };
    });
}

/** The file descriptor table generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { slots, operations } = normalize(input);
    const table: Array<FileEntry | null> = Array.from({ length: slots }, () => null);
    let nextId = 1;
    let openCount = 0;
    let peak = 0;
    let step = 0;

    const lowestFree = (): number => table.findIndex((entry) => entry === null);

    const frame = (
        codeLineNumber: number,
        description: string,
        changed: number | null,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(table, changed),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 1,
            cols: slots,
            table: tableStrings(table),
            openCount,
            peak,
            nextId,
        },
    });

    yield frame(0, `Empty descriptor table with ${slots} slot(s).`, null);

    for (let index = 0; index < operations.length; index += 1) {
        const operation = operations[index] as FdOperation;
        yield frame(1, `Operation ${index + 1}: ${describe(operation)}.`, null);
        if (operation.op === "open") {
            const slot = lowestFree();
            yield frame(
                2,
                slot >= 0 ? `Lowest free slot is ${slot}.` : "No free slot for the new file.",
                slot >= 0 ? slot : null,
            );
            if (slot >= 0) {
                const entry: FileEntry = { id: nextId, name: String(operation.file) };
                nextId += 1;
                table[slot] = entry;
                openCount += 1;
                peak = Math.max(peak, openCount);
                yield frame(
                    3,
                    `Opened ${entry.name} as ${entry.name}#${entry.id} in slot ${slot}.`,
                    slot,
                );
            }
        } else if (operation.op === "close") {
            const fd = Math.floor(operation.fd);
            const valid = fd >= 0 && fd < slots && table[fd] !== null;
            if (valid) {
                const entry = table[fd] as FileEntry;
                table[fd] = null;
                openCount -= 1;
                yield frame(
                    4,
                    `Closed descriptor ${fd} (${entry.name}#${entry.id}); slot released.`,
                    fd,
                );
            } else {
                yield frame(4, `Descriptor ${fd} is not open; close ignored.`, null);
            }
        } else {
            const fd = Math.floor(operation.fd);
            const source = fd >= 0 && fd < slots ? table[fd] : null;
            if (source) {
                const slot = lowestFree();
                if (slot >= 0) {
                    table[slot] = source;
                    openCount += 1;
                    peak = Math.max(peak, openCount);
                    yield frame(
                        5,
                        `Duplicated ${source.name}#${source.id} from ${fd} into slot ${slot}; both share the object.`,
                        slot,
                    );
                } else {
                    yield frame(5, `Cannot duplicate into ${fd}: the table is full.`, null);
                }
            } else {
                yield frame(5, `Descriptor ${fd} is not open; duplicate ignored.`, null);
            }
        }
        yield frame(1, `Table now holds ${openCount} open descriptor(s); peak ${peak}.`, null);
    }

    yield frame(6, `Done. ${openCount} descriptor(s) open, peak ${peak}.`, null);
}

/** Human-readable form of one operation for the caption. */
function describe(operation: FdOperation): string {
    if (operation.op === "open") {
        return `open ${operation.file}`;
    }
    if (operation.op === "close") {
        return `close ${operation.fd}`;
    }
    return `dup ${operation.fd}`;
}

/** The file descriptor table module. */
const module: AlgorithmModule = {
    id: "file-descriptor-table",
    name: "File Descriptor Table",
    category: "operating-systems",
    complexity: { time: "O(k * s)", space: "O(s)" },
    defaultInput: { slots: 8, operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty descriptor table with a fixed number of slots",
        "for each operation in order; record the table and the number of open descriptors",
        "on open, find the lowest free slot",
        "store the new file object in that slot",
        "on close, release the slot",
        "on duplicate, copy the entry into the lowest free slot",
        "done: report the final table and the peak descriptor count",
    ],
    education: {
        intuition:
            "A descriptor is just an index into a per-process array of open files. Programs expect the kernel to hand back the smallest unused index, because that is what makes shell redirection such as closing descriptor 1 and reopening it work. Duplication is deliberate aliasing: two indices point at the same open file, so they share its offset and flags.",
        invariants: [
            "Every open entry occupies exactly one slot and no slot holds two entries.",
            "An open or duplicate always chooses the lowest free slot.",
            "Duplicated descriptors reference the same file object id as their source.",
        ],
        correctness:
            "The table is an array of slots. Opening and duplicating assign to the first null slot, which is by definition the lowest free index, and closing writes null back, so the count of non-null slots always equals the number of open descriptors. Because the search is a linear scan from index zero, no lower slot can be free when a new one is chosen.",
        complexityRationale:
            "Each operation scans at most s slots to find a free one, so k operations cost O(k * s). The table itself needs s slots and the counters are constant, giving O(s) space.",
        uses: [
            "Open file bookkeeping in Unix-like kernels",
            "Shell redirection and descriptor duplication",
            "Managing sockets, pipes, and files uniformly in a server",
        ],
        references: [
            "Kerrisk, The Linux Programming Interface, Chapters on File I/O",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on File Systems",
        ],
        workedExample:
            "With eight slots, opening log.txt takes slot 0 and opening data.bin takes slot 1. Closing descriptor 1 frees slot 1, so the next open reuses it. Duplicating descriptor 0 copies its entry into the next free slot, and both descriptors then carry the same object id.",
    },
};

export default module;
