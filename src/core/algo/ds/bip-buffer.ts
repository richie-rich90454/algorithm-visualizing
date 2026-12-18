/**
 * bip-buffer.ts – Bip Buffer
 *
 * A bip buffer is a single-writer, single-reader ring buffer that keeps its
 * live data in at most two contiguous spans. The reader consumes span A at the
 * front; the writer appends to A until the physical end of the array, then
 * wraps and appends to span B at the beginning. When A is exhausted the reader
 * simply relabels B as A, so no element is ever copied during normal use.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Write / read: O(1)
 *   Space:        O(capacity)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each array slot is a cell.
 *   - Span A is GREEN (sorted), span B is CYAN (path).
 *   - Free slots are GRAY and the slot in use is YELLOW.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The reader always sees the oldest element first.
 *   - A write never straddles the wrap point.
 *   - count = |A| + |B| never exceeds the capacity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Operation = ["write", number] | ["read"];

interface BipInput {
    capacity?: number;
    operations?: Operation[];
}

const DEFAULT_OPERATIONS: Operation[] = [
    ["write", 10],
    ["write", 20],
    ["write", 30],
    ["write", 40],
    ["read"],
    ["write", 50],
    ["write", 60],
    ["write", 70],
    ["write", 80],
    ["read"],
    ["read"],
    ["read"],
    ["read"],
    ["read"],
    ["write", 90],
    ["read"],
    ["read"],
    ["read"],
];

/** The Bip Buffer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BipInput | null) ?? {};
    const capacity = Math.max(1, Math.trunc(task.capacity ?? 6));
    const operations = task.operations ?? DEFAULT_OPERATIONS;

    const slots: Array<number | null> = new Array<number | null>(capacity).fill(null);
    const readItems: number[] = [];
    let start = 0;
    let end = 0;
    let wrapped = false;
    let count = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        highlight: number | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let position = 0; position < capacity; position += 1) {
            const inA = wrapped ? position >= start : position >= start && position < end;
            const inB = wrapped && position < end;
            const value = slots[position] ?? null;
            let state: EntityState = "unvisited";
            if (inA) state = "sorted";
            if (inB) state = "path";
            if (highlight === position) state = "comparing";
            entities.push({
                id: `cell-${position}`,
                type: "cell",
                label: value === null ? "." : String(value),
                value: value ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    position,
                    region: inA ? "A" : inB ? "B" : "free",
                },
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                start,
                end,
                wrapped,
                count,
                free: capacity - count,
                reads: readItems.length,
                ...extra,
            },
        };
    };

    yield frame(`Empty bip buffer with capacity ${capacity}.`, 0, null);
    step += 1;

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const op = operations[opIndex];
        if (!op) {
            continue;
        }
        const kind = op[0];
        yield frame(
            `Operation ${opIndex + 1}: ${kind}${kind === "write" ? ` ${op[1]}` : ""}.`,
            4,
            null,
        );
        step += 1;

        if (kind === "write") {
            const item = op[1] ?? 0;
            if (count === capacity) {
                yield frame(`Buffer is full – rejecting ${item}.`, 3, null, { rejected: item });
                step += 1;
                continue;
            }
            if (!wrapped) {
                slots[end] = item;
                const writtenAt = end;
                end += 1;
                count += 1;
                if (end === capacity) {
                    wrapped = true;
                    end = 0;
                }
                yield frame(`Appending ${item} to span A at slot ${writtenAt}.`, 1, writtenAt, {
                    written: item,
                });
                step += 1;
            } else {
                slots[end] = item;
                const writtenAt = end;
                end += 1;
                count += 1;
                yield frame(
                    `Span A reached the end, so ${item} goes to span B at slot ${writtenAt}.`,
                    2,
                    writtenAt,
                    {
                        written: item,
                    },
                );
                step += 1;
            }
        } else {
            if (count === 0) {
                yield frame("Nothing to read – the buffer is empty.", 5, null);
                step += 1;
            } else {
                const item = slots[start] ?? 0;
                const readAt = start;
                slots[start] = null;
                start += 1;
                count -= 1;
                readItems.push(item);
                yield frame(`Read ${item} from slot ${readAt}.`, 5, readAt, { read: item });
                step += 1;
                if (start === capacity) {
                    start = 0;
                    wrapped = false;
                    yield frame(
                        "Span A is exhausted, so span B is relabeled as A without moving data.",
                        6,
                        null,
                        { promoted: true },
                    );
                    step += 1;
                }
            }
        }
    }

    yield frame(`Script complete – read sequence [${readItems.join(", ")}].`, 7, null, {
        readSequence: readItems.join(","),
    });
}

/** The Bip Buffer module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bip-buffer",
    name: "Bip Buffer",
    category: "data-structures",
    complexity: { time: "O(1) per operation", space: "O(capacity)" },
    defaultInput: { capacity: 6, operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize a ring of capacity C with spans A and B empty",
        "  on write x: while no wrap has happened, append x to span A",
        "  after a wrap, append x to span B if free space remains",
        "  reject x when the buffer is full",
        "for each operation in the script",
        "  on read: take the oldest item from A, otherwise from B",
        "  when A empties, relabel B as A without copying",
        "done: read items leave in first-in first-out order",
    ],
    education: {
        intuition:
            "A bip buffer turns a ring into two straight runs. The writer fills the run at the front until it hits the physical end of the array, then wraps and fills the run at the beginning. The reader drains the front run first; when it is empty, the second run is renamed as the front run. Because both runs are contiguous, a writer or reader never has to split a single item across the wrap point.",
        invariants: [
            "Span A holds the oldest live items and span B holds newer ones.",
            "count equals the number of live items and never exceeds the capacity.",
            "The reader consumes items in the same order they were written.",
            "A write is placed entirely in one span, never across the wrap point.",
        ],
        correctness:
            "Items enter A while the writer has not wrapped, and enter B after the writer wraps. The reader always takes from A before B, and A never contains an item written after an item in B. Relabeling B as A when A empties preserves that order because every item in the old B was written after every item in the old A. Induction on the operation sequence therefore shows that reads follow first-in first-out order.",
        complexityRationale:
            "Each operation touches a constant number of slots and counters, so a write or read is O(1). The slots array has one entry per unit of capacity, giving O(capacity) space regardless of how many operations are performed.",
        uses: [
            "Audio and video streaming between a producer and a consumer",
            "Serial and network drivers that must hand over contiguous blocks",
            "Embedded systems where copying buffers is too expensive",
        ],
        references: [
            "Simon Cooke, The Bip Buffer – Concatenating Circular Buffers, 2003",
            "Michael Kerrisk, The Linux Programming Interface, chapter on pipes and FIFOs",
        ],
        workedExample:
            "With capacity 6, write 10, 20, 30, 40, then read once. The reader frees slot 0, so the writer can use slots 4 and 5 and then wraps to slot 0. Writing 50, 60, 70 fills the buffer; the next write is rejected. After five reads span A is exhausted and the wrapped items in span B become the new span A.",
    },
};

export default module;
