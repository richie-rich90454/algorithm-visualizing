/**
 * slotted-page.ts - Slotted page record layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A database page stores variable-length records even though they are updated
 * in place. The slotted page layout solves this with two regions that grow
 * toward each other: a slot directory from the front, where each slot holds a
 * record's offset and length, and the record data from the back. Inserting a
 * record appends a slot and copies bytes from the end; deleting clears the slot
 * without moving data; compaction repacks live records and reclaims the holes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) insert/delete, O(page) compaction
 *   Space: O(page size)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one byte of a 16-byte page.
 *   - H is the header, s<i> a live slot, x a deleted slot, letters record data.
 *   - The final frame shows the page after the last operation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PAGE_BYTES = 16;

interface Slot {
    offset: number;
    length: number;
}

interface Operation {
    kind: "insert" | "delete" | "compact";
    text: string;
    index: number;
}

function parseOperations(value: unknown): Operation[] {
    if (!Array.isArray(value)) return [];
    const operations: Operation[] = [];
    for (const entry of value) {
        if (typeof entry !== "string") continue;
        const [head, tail = ""] = entry.split(":");
        if (head === "insert" && tail.length > 0)
            operations.push({ kind: "insert", text: tail, index: -1 });
        else if (head === "delete")
            operations.push({ kind: "delete", text: "", index: Math.floor(Number(tail)) });
        else if (head === "compact") operations.push({ kind: "compact", text: "", index: -1 });
    }
    return operations;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: unknown } | null) ?? {};
    const parsed = parseOperations(task.operations);
    const operations: Operation[] =
        parsed.length > 0
            ? parsed
            : [
                  { kind: "insert", text: "ab", index: -1 },
                  { kind: "insert", text: "cd", index: -1 },
                  { kind: "insert", text: "ef", index: -1 },
                  { kind: "delete", text: "", index: 1 },
                  { kind: "compact", text: "", index: -1 },
                  { kind: "insert", text: "ghij", index: -1 },
              ];

    const bytes: string[] = Array.from({ length: PAGE_BYTES }, () => ".");
    bytes[0] = "H";
    const slots: Array<Slot | null> = [];
    let freeStart = PAGE_BYTES;
    let step = 0;

    const snap = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = bytes.map((byte, index) => {
            let state: EntityState = "idle";
            let label = byte;
            if (index === 0) {
                state = "pivot";
            } else if (index <= slots.length) {
                const slot = slots[index - 1];
                label = slot ? `s${index - 1}` : "x";
                state = slot ? "active" : "error";
            } else if (byte !== ".") {
                state = "sorted";
            }
            return {
                id: `byte-${index}`,
                type: "cell" as const,
                label,
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                slots: slots.map((slot) => (slot ? `${slot.offset}+${slot.length}` : null)),
                freeStart,
                freeBytes: freeStart - (1 + slots.length),
                page: bytes.join(""),
            },
        };
    };

    yield snap("Initialize an empty page with a header, slot directory, and free space.", 0);
    step += 1;

    for (const operation of operations) {
        yield snap(
            `Next operation: ${operation.kind}${operation.text ? ` ${operation.text}` : ""}${operation.index >= 0 ? ` ${operation.index}` : ""}.`,
            1,
        );
        step += 1;

        if (operation.kind === "insert") {
            const length = operation.text.length;
            // The record bytes plus one byte for the new slot entry must fit.
            if (freeStart - (1 + slots.length) < length + 1) {
                yield snap(`No room for "${operation.text}" without compaction.`, 2);
                step += 1;
            } else {
                freeStart -= length;
                for (let offset = 0; offset < length; offset += 1)
                    bytes[freeStart + offset] = operation.text[offset] ?? "?";
                yield snap(
                    `Place "${operation.text}" at bytes ${freeStart}..${freeStart + length - 1}.`,
                    2,
                );
                step += 1;

                slots.push({ offset: freeStart, length });
                yield snap(`Add slot ${slots.length - 1} pointing at ${freeStart}+${length}.`, 3);
                step += 1;
            }
        } else if (operation.kind === "delete") {
            if (operation.index >= 0 && operation.index < slots.length)
                slots[operation.index] = null;
            yield snap(
                `Delete slot ${operation.index}; the record bytes stay until compaction.`,
                4,
            );
            step += 1;
        } else {
            const live = slots.filter((slot): slot is Slot => slot !== null);
            const texts = live.map((slot) =>
                bytes.slice(slot.offset, slot.offset + slot.length).join(""),
            );
            bytes.fill(".");
            bytes[0] = "H";
            freeStart = PAGE_BYTES;
            slots.length = 0;
            live.forEach((_slot, index) => {
                const text = texts[index] ?? "";
                freeStart -= text.length;
                for (let offset = 0; offset < text.length; offset += 1)
                    bytes[freeStart + offset] = text[offset] ?? "?";
                slots.push({ offset: freeStart, length: text.length });
            });
            yield snap(`Compact: repack ${slots.length} live record(s) and reclaim the holes.`, 5);
            step += 1;
        }

        yield snap(
            `Header updated: ${slots.length} slot(s), free space starts at ${freeStart}.`,
            1,
        );
        step += 1;
    }

    yield snap("Done: live records are addressed by slots with no overlap.", 6);
}

const module: AlgorithmModule = {
    id: "slotted-page",
    name: "Slotted Page",
    category: "databases",
    complexity: { time: "O(1) insert, O(page) compact", space: "O(page)" },
    defaultInput: {
        operations: ["insert:ab", "insert:cd", "insert:ef", "delete:1", "compact", "insert:ghij"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty page with a slot directory and free space",
        "for each operation: update the free-space pointer and header",
        "if inserting, place the record at the end of the data area",
        "add a slot entry pointing to the record offset and length",
        "if deleting, clear the slot entry",
        "when space is fragmented, compact live records",
        "done: the page holds live records addressed by slots",
    ],
    education: {
        intuition:
            "Records change size, so moving them on every update would be expensive. The slotted page keeps a small directory of pointers at the front and the actual bytes at the back, leaving free space in the middle. A slot can be redirected or cleared without touching the record, and compaction is deferred until fragmentation matters.",
        invariants: [
            "Every live slot points inside the page and within the data region.",
            "Live records never overlap each other or the slot directory.",
            "The free-space pointer is at most the lowest record offset.",
            "Deleting a slot never changes any other slot's record.",
        ],
        correctness:
            "Each insert records the exact bytes and stores their offset and length in a new slot, so the slot identifies the record uniquely. Deleting clears only that slot, leaving other slots valid. Compaction copies every live record into a freshly packed region and rewrites the slots to match, preserving the set of live records while removing holes.",
        complexityRationale:
            "Insert and delete touch a constant number of bytes and one slot, so they are O(1) apart from the record copy. Compaction reads and writes each live byte once, which is O(page size). The page itself is a fixed-size buffer, so space is O(page size).",
        uses: [
            "Heap files and row storage in relational databases",
            "B-tree and index leaf pages",
            "Write-ahead-logged page buffers",
            "Any storage engine with variable-length tuples",
        ],
        references: [
            "Ramakrishnan and Gehrke, Database Management Systems, Chapter 9",
            "Garcia-Molina, Ullman, and Widom, Database Systems: The Complete Book, Chapter 13",
            "Stonebraker, Hellerstein, and Hamilton, Architecture of a Database System, Foundations and Trends in Databases, 2007",
        ],
        workedExample:
            "Inserting ab, cd, ef fills three slots and six data bytes. Deleting slot 1 leaves a hole. Compaction repacks ab and ef to the end and drops the deleted slot. The final insert of ghij then fits because the reclaimed bytes are contiguous.",
    },
};

export default module;
