/**
 * inode-allocation.ts - Inode Allocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A file system's inode table is a fixed array of metadata records. Creating a
 * file claims the lowest free inode, deleting one releases it, and a full
 * table rejects further creates. This module replays a create/delete script
 * over a small inode table, showing the bitmap after every operation and
 * tracking how close the table came to exhaustion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n) for k operations over n inodes
 *   Space: O(n) for the inode table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per inode shows its file name, or a dash when it is free.
 *   - The inode touched by the current operation is highlighted.
 *   - Metadata records used and free counts plus the peak usage.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type InodeOperation = { op: "create"; name: string } | { op: "delete"; inode: number };

interface InodeInput {
    inodes?: number;
    operations?: InodeOperation[];
}

const DEFAULT_OPERATIONS: InodeOperation[] = [
    { op: "create", name: "a.txt" },
    { op: "create", name: "b.txt" },
    { op: "delete", inode: 0 },
    { op: "create", name: "c.txt" },
    { op: "create", name: "d.txt" },
    { op: "create", name: "e.txt" },
    { op: "create", name: "f.txt" },
    { op: "create", name: "g.txt" },
    { op: "create", name: "h.txt" },
];

interface InodeSetup {
    inodes: number;
    operations: InodeOperation[];
}

/** Read and clamp the inode count and the operation script. */
function normalize(input: unknown): InodeSetup {
    const task = (input as InodeInput | null) ?? {};
    const inodes = Math.max(1, Math.floor(task.inodes ?? 6));
    const operations = Array.isArray(task.operations) ? task.operations : DEFAULT_OPERATIONS;
    return { inodes, operations };
}

/** Build one cell per inode slot. */
function makeCells(table: Array<string | null>, changed: number | null): VisualEntity[] {
    return table.map((name, index) => {
        const state: EntityState = index === changed ? "comparing" : name ? "active" : "idle";
        return {
            id: `inode-${index}`,
            type: "cell" as const,
            label: name ? `${index}:${name}` : `${index}:-`,
            value: name ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, used: name !== null },
        };
    });
}

/** The inode allocation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { inodes, operations } = normalize(input);
    const table: Array<string | null> = Array.from({ length: inodes }, () => null);
    let used = 0;
    let peak = 0;
    let step = 0;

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
            cols: inodes,
            table: table.map((name) => name ?? "-"),
            used,
            free: inodes - used,
            peak,
        },
    });

    yield frame(0, `Inode table of ${inodes} entries, all free.`, null);

    for (let index = 0; index < operations.length; index += 1) {
        const operation = operations[index] as InodeOperation;
        yield frame(1, `Operation ${index + 1}: ${operation.op}.`, null);
        if (operation.op === "create") {
            yield frame(2, `Search for the first free inode for ${operation.name}.`, null);
            const slot = table.indexOf(null);
            if (slot >= 0) {
                table[slot] = String(operation.name);
                used += 1;
                peak = Math.max(peak, used);
                yield frame(3, `Allocate inode ${slot} to ${operation.name}; ${used} used.`, slot);
            } else {
                yield frame(4, `No free inode for ${operation.name}; create fails.`, null);
            }
        } else {
            const inode = Math.floor(operation.inode);
            if (inode >= 0 && inode < inodes && table[inode] !== null) {
                const name = table[inode];
                table[inode] = null;
                used -= 1;
                yield frame(5, `Free inode ${inode} (${name}); ${used} used.`, inode);
            } else {
                yield frame(5, `Inode ${inode} is not allocated; delete ignored.`, null);
            }
        }
        yield frame(1, `Bitmap holds ${used} used and ${inodes - used} free inode(s).`, null);
    }

    yield frame(6, `Done. ${used} inode(s) used, peak ${peak}.`, null);
}

/** The inode allocation module. */
const module: AlgorithmModule = {
    id: "inode-allocation",
    name: "Inode Allocation",
    category: "operating-systems",
    complexity: { time: "O(k * n)", space: "O(n)" },
    defaultInput: { inodes: 6, operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the inode bitmap with every inode free",
        "for each filesystem operation; record the bitmap and the number of used inodes",
        "on create, search from the first inode for a free slot",
        "if a free inode is found, mark it used and attach the file name",
        "otherwise fail because the inode table is full",
        "on delete, mark the inode free and detach the name",
        "done: report the final allocation and the peak usage",
    ],
    education: {
        intuition:
            "The inode table is a fixed parking lot for file metadata. A new file takes the first empty space, a deleted file gives its space back, and once every space is taken no new file can be created until one is removed. Reusing the lowest free inode keeps allocation dense and predictable.",
        invariants: [
            "Each inode holds at most one file name.",
            "The used count equals the number of non-free inodes.",
            "A create that succeeds takes the lowest free inode.",
        ],
        correctness:
            "The table is an array indexed by inode number. A linear search from index zero returns the first null, which is the lowest free inode, and assigning the name there raises the used count by one. Deleting writes null back at the requested index and lowers the count. Therefore the count always matches the occupied slots, and a create fails exactly when no null remains.",
        complexityRationale:
            "Each create scans up to n slots for a free inode, so k operations cost O(k * n) in the worst case. The table uses n entries and the counters are constant, giving O(n) space.",
        uses: [
            "Inode allocation in ext2, ext3, and ext4 file systems",
            "Fixed-slot resource tables in kernels and databases",
            "Teaching bitmap allocation and exhaustion handling",
        ],
        references: [
            "Card, Ts'o, and Tweedie, Design and Implementation of the Second Extended Filesystem, 1994",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on File System Implementation",
        ],
        workedExample:
            "With six inodes, creating a.txt and b.txt takes inodes 0 and 1. Deleting inode 0 frees it, so creating c.txt reuses inode 0 rather than taking 2. After four more creates every inode is occupied, and the next create is rejected.",
    },
};

export default module;
