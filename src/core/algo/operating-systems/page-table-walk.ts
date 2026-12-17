/**
 * page-table-walk.ts - Two-Level Page Table Walk
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A virtual address is a tuple of fields: an offset into the page, an index
 * into the second-level table, and an index into the first-level table. The
 * memory management unit splits the address, reads the first-level entry to
 * find the second-level table, reads that table to get the physical frame, and
 * then concatenates the frame with the untouched offset. A missing entry at
 * either level raises a page fault instead of producing an address.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) - exactly two dependent table lookups
 *   Space: O(2^l1 + 2^l2) for the two table levels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the first-level entries, row 1 the entries of the selected
 *     second-level table.
 *   - The entry being read is YELLOW (comparing).
 *   - Entries already resolved are GREEN (sorted); unused entries stay GRAY.
 *   - meta carries the split fields, the frame, and the physical address.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    address: number;
    offsetBits: number;
    l1Bits: number;
    l2Bits: number;
    l1Table: number[];
    l2Tables: number[][];
}

const DEFAULT_TASK: Task = {
    address: 0x2a7,
    offsetBits: 4,
    l1Bits: 4,
    l2Bits: 4,
    l1Table: [1, -1, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    l2Tables: [
        [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 5, -1, -1, -1, -1, -1],
        [-1, 2, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    ],
};

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const bits = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(1, Math.min(6, Math.trunc(value)))
            : fallback;
    const offsetBits = bits(task.offsetBits, DEFAULT_TASK.offsetBits);
    const l1Bits = bits(task.l1Bits, DEFAULT_TASK.l1Bits);
    const l2Bits = bits(task.l2Bits, DEFAULT_TASK.l2Bits);
    const totalBits = offsetBits + l1Bits + l2Bits;
    const address =
        typeof task.address === "number" && Number.isFinite(task.address)
            ? Math.trunc(task.address) >>> 0
            : DEFAULT_TASK.address;

    const l1Size = 2 ** l1Bits;
    const l2Size = 2 ** l2Bits;
    const l1Table = Array.from({ length: l1Size }, (_, index) => {
        const value = Array.isArray(task.l1Table) ? Number(task.l1Table[index]) : NaN;
        const fallback = DEFAULT_TASK.l1Table[index] ?? -1;
        const entry = Number.isFinite(value) ? Math.trunc(value) : fallback;
        return entry >= 0 && entry < 16 ? entry : -1;
    });
    const l2Tables = Array.from(
        { length: Math.max(2, Array.isArray(task.l2Tables) ? task.l2Tables.length : 2) },
        (_, t) => {
            const source = Array.isArray(task.l2Tables) ? task.l2Tables[t] : undefined;
            return Array.from({ length: l2Size }, (_, index) => {
                const value = Array.isArray(source) ? Number(source[index]) : NaN;
                const fallback = DEFAULT_TASK.l2Tables[t]?.[index] ?? -1;
                const entry = Number.isFinite(value) ? Math.trunc(value) : fallback;
                return entry >= 0 && entry < 2 ** offsetBits ? entry : -1;
            });
        },
    );
    for (let index = 0; index < l1Table.length; index += 1) {
        if ((l1Table[index] as number) >= l2Tables.length) l1Table[index] = -1;
    }

    return {
        address: address & ((1 << totalBits) - 1),
        offsetBits,
        l1Bits,
        l2Bits,
        l1Table,
        l2Tables,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { address, offsetBits, l1Bits, l2Bits, l1Table, l2Tables } = normalize(input);
    const l2Size = 2 ** l2Bits;
    const offsetMask = (1 << offsetBits) - 1;
    const l2Mask = (1 << l2Bits) - 1;
    const l1Mask = (1 << l1Bits) - 1;

    const offset = address & offsetMask;
    const l2Index = (address >>> offsetBits) & l2Mask;
    const l1Index = (address >>> (offsetBits + l2Bits)) & l1Mask;
    const l2TableId = l1Table[l1Index] ?? -1;
    const frame = l2TableId >= 0 ? (l2Tables[l2TableId]?.[l2Index] ?? -1) : -1;
    const physical = frame >= 0 ? ((frame << offsetBits) | offset) >>> 0 : -1;

    const row0 = l1Table.length;
    const row1 = l2Size;
    let activeRow = -1;
    let activeCol = -1;
    const resolved = new Set<string>();
    let stepNumber = 0;

    const frameOf = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let col = 0; col < row0; col += 1) {
            const entry = l1Table[col] ?? -1;
            let state: EntityState = entry >= 0 ? "unvisited" : "idle";
            if (activeRow === 0 && activeCol === col) state = "comparing";
            else if (resolved.has(`0,${col}`)) state = "sorted";
            entities.push({
                id: `l1-${col}`,
                type: "cell" as const,
                label: `L1[${col}]=${entry >= 0 ? entry : "-"}`,
                value: entry,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col, level: 1, index: col, entry },
            });
        }
        for (let col = 0; col < row1; col += 1) {
            const entry = l2TableId >= 0 ? (l2Tables[l2TableId]?.[col] ?? -1) : -1;
            let state: EntityState = entry >= 0 ? "unvisited" : "idle";
            if (activeRow === 1 && activeCol === col) state = "comparing";
            else if (resolved.has(`1,${col}`)) state = "sorted";
            entities.push({
                id: `l2-${col}`,
                type: "cell" as const,
                label: `L2[${col}]=${entry >= 0 ? entry : "-"}`,
                value: entry,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col, level: 2, index: col, entry, table: l2TableId },
            });
        }
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                address,
                offsetBits,
                l1Bits,
                l2Bits,
                offset,
                l2Index,
                l1Index,
                l2Table: l2TableId,
                frame,
                physical,
                valid: frame >= 0,
                ...extra,
            },
        };
    };

    yield frameOf(
        `Virtual address 0x${address.toString(16)} spans ${offsetBits + l2Bits + l1Bits} bit(s).`,
        0,
    );
    yield frameOf(`Offset = low ${offsetBits} bit(s) = ${offset}.`, 1, {
        field: "offset",
        value: offset,
    });
    yield frameOf(`Second-level index = next ${l2Bits} bit(s) = ${l2Index}.`, 2, {
        field: "l2",
        value: l2Index,
    });
    yield frameOf(`First-level index = top ${l1Bits} bit(s) = ${l1Index}.`, 3, {
        field: "l1",
        value: l1Index,
    });

    activeRow = 0;
    activeCol = l1Index;
    resolved.add(`0,${l1Index}`);
    yield frameOf(
        l2TableId >= 0
            ? `Read L1[${l1Index}] = ${l2TableId}: walk to second-level table ${l2TableId}.`
            : `Read L1[${l1Index}] = -: page fault at the first level.`,
        4,
        { field: "l1-entry", value: l2TableId },
    );

    activeRow = 1;
    activeCol = l2Index;
    if (l2TableId >= 0) resolved.add(`1,${l2Index}`);
    yield frameOf(
        frame >= 0
            ? `Read L2[${l2Index}] = ${frame}: physical frame ${frame}.`
            : `Read L2[${l2Index}] = -: page fault at the second level.`,
        5,
        { field: "l2-entry", value: frame },
    );

    yield frameOf(
        frame >= 0
            ? `Physical address = frame ${frame} << ${offsetBits} | offset ${offset} = 0x${physical.toString(16)}.`
            : "No frame is mapped, so there is no physical address.",
        6,
        { field: "compose", value: physical },
    );

    activeRow = -1;
    activeCol = -1;
    yield frameOf(
        frame >= 0
            ? `Done: 0x${address.toString(16)} translates to 0x${physical.toString(16)}.`
            : `Done: 0x${address.toString(16)} is unmapped and faults.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A virtual address is just a bundle of indices plus an offset. The offset picks a byte inside a page and never changes during translation; the indices select entries in a tree of tables until one entry names a physical frame. Splitting the address keeps each table small enough to fit in a page, at the cost of one extra memory read per level.",
        invariants: [
            "The offset is copied unchanged from the virtual to the physical address.",
            "A first-level entry is read before any second-level entry.",
            "A physical address exists only if both levels hold a valid entry.",
            "Concatenating the three fields reconstructs the virtual address.",
        ],
        correctness:
            "The address is masked into three disjoint bit ranges, so l1 << (offsetBits + l2Bits) | l2 << offsetBits | offset equals the original address. Indexing the first-level table with l1 and the selected second-level table with l2 follows exactly the pointer chain the hardware walks. If either entry is invalid the walk stops with a fault, matching the hardware behavior, and otherwise the frame shifted by the offset width and OR-ed with the offset is the translated address.",
        complexityRationale:
            "Translation performs a fixed two dependent lookups regardless of the address width, so it is constant time. The two table levels hold 2^l1 and 2^l2 entries, which is the dominant space.",
        uses: [
            "Understanding virtual memory in operating systems",
            "Diagnosing page faults from a faulting address",
            "Sizing multi-level page tables for a given address space",
            "Explaining translation lookaside buffer misses",
        ],
        references: [
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on Memory Management",
            "A. Tanenbaum and H. Bos, Modern Operating Systems, Chapter on Memory Management",
            "J. Corbet, A. Rubini, G. Kroah-Hartman, Linux Device Drivers, memory chapters",
        ],
        workedExample:
            "With 4 offset bits, 4 second-level bits, and 4 first-level bits, the address 0x2A7 is 0x2 | 0xA | 0x7. L1[2] = 0 selects table 0, L2[0xA] = 5 gives frame 5, and the physical address is 5 << 4 | 7 = 0x57. Changing the offset bits alone moves the byte inside the same page.",
    },
    id: "page-table-walk",
    name: "Two-Level Page Table Walk",
    category: "operating-systems",
    complexity: { time: "O(1)", space: "O(2^l1 + 2^l2)" },
    defaultInput: {
        address: DEFAULT_TASK.address,
        offsetBits: DEFAULT_TASK.offsetBits,
        l1Bits: DEFAULT_TASK.l1Bits,
        l2Bits: DEFAULT_TASK.l2Bits,
        l1Table: [...DEFAULT_TASK.l1Table],
        l2Tables: DEFAULT_TASK.l2Tables.map((table) => [...table]),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the virtual address and the three field widths",
        "offset <- low offsetBits of the address",
        "l2 <- next l2Bits of the address",
        "l1 <- top l1Bits of the address",
        "table <- first-level table[l1]; fault if absent",
        "frame <- table[l2]; fault if absent",
        "physical <- frame << offsetBits | offset",
        "done: report the physical address or the page fault",
    ],
};

export default module;
