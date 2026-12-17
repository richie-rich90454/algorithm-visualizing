/**
 * doublewrite-buffer.ts - Crash-Safe Page Writes with a Doublewrite Buffer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single in-place page write can be torn if the machine loses power halfway
 * through, leaving a page that is neither the old value nor the new one. The
 * doublewrite buffer avoids that: each new page is first written to a
 * contiguous buffer and flushed to stable storage, and only then written to its
 * final location. After a crash, recovery scans the buffer and rewrites any
 * final page that is missing or torn, because the buffered copy is complete.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(w) writes plus O(p) recovery for p buffered pages
 *   Space: O(p) for the buffer slots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per data page with columns for page id, buffered value, data value.
 *   - The page being written or recovered is highlighted.
 *   - A torn final value differs from the intact buffered value.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface WriteOp {
    page: number;
    value: number;
}

interface DoublewriteInput {
    pages?: number[];
    writes?: WriteOp[];
    crashAfter?: number;
}

function makeCells(
    data: number[],
    buffer: Map<number, number>,
    focus: number,
    torn: Set<number>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < data.length; r += 1) {
        const buffered = buffer.get(r);
        const cells = [
            `p${r}`,
            buffered === undefined ? "-" : buffered.toString(16).toUpperCase(),
            (data[r] ?? 0).toString(16).toUpperCase(),
        ];
        for (let c = 0; c < 3; c += 1) {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: cells[c] ?? "",
                value: c === 0 ? r : c === 1 ? (buffered ?? -1) : (data[r] ?? 0),
                state:
                    r === focus
                        ? torn.has(r)
                            ? "error"
                            : "active"
                        : torn.has(r)
                          ? "error"
                          : buffered !== undefined && c === 1
                            ? "sorted"
                            : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, buffered: buffered !== undefined, torn: torn.has(r) },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DoublewriteInput | null) ?? {};
    const data =
        Array.isArray(task.pages) && task.pages.length > 0
            ? task.pages.map((v) => v & 0xff)
            : [0x10, 0x20, 0x30, 0x40];
    const pages = data.length;
    const writes: WriteOp[] =
        Array.isArray(task.writes) && task.writes.length > 0
            ? task.writes.map((w) => ({
                  page: Math.max(0, Math.min(pages - 1, Math.floor(Number(w.page) || 0))),
                  value: Number(w.value) & 0xff,
              }))
            : [
                  { page: 0, value: 0x2a },
                  { page: 1, value: 0x3b },
                  { page: 2, value: 0x4c },
                  { page: 3, value: 0x5d },
              ];
    const crashAfter = Number.isFinite(task.crashAfter) ? Math.floor(Number(task.crashAfter)) : 3;

    const buffer = new Map<number, number>();
    const torn = new Set<number>();
    let step = 0;
    let crashed = false;

    const frame = (
        focus: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(data, buffer, focus, torn),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: pages,
            cols: 3,
            writes: writes.length,
            buffered: buffer.size,
            torn: torn.size,
            recovered: 0,
            data: [...data],
            consistent: torn.size === 0,
            ...extra,
        },
    });

    yield frame(
        -1,
        `Data pages [${data.map((v) => v.toString(16).toUpperCase()).join(", ")}] with an empty doublewrite buffer.`,
        0,
    );

    for (let w = 0; w < writes.length; w += 1) {
        const { page, value } = writes[w]!;
        yield frame(
            page,
            `Begin update ${w}: write ${value.toString(16).toUpperCase()} to page ${page}.`,
            1,
        );
        buffer.set(page, value);
        yield frame(page, `Copy the new value into buffer slot ${w % pages} for page ${page}.`, 2);
        yield frame(page, "Flush the buffer to stable storage so the copy survives a crash.", 3);

        if (w === crashAfter) {
            data[page] = ((data[page] ?? 0) & 0xf0) | (value & 0x0f);
            torn.add(page);
            crashed = true;
            yield frame(
                page,
                `Crash during the final write: page ${page} is torn to ${(data[page] ?? 0).toString(16).toUpperCase()}.`,
                5,
            );
            break;
        }
        data[page] = value;
        yield frame(page, `Write the complete value to the final location of page ${page}.`, 4);
    }

    yield frame(-1, "Restart: scan the doublewrite buffer for complete pages.", 6);
    let recovered = 0;
    for (let p = 0; p < pages; p += 1) {
        const buffered = buffer.get(p);
        if (buffered === undefined) continue;
        const matches = data[p] === buffered;
        yield frame(
            p,
            `Compare buffered ${buffered.toString(16).toUpperCase()} with final ${(data[p] ?? 0).toString(16).toUpperCase()} for page ${p}.`,
            7,
        );
        if (!matches) {
            data[p] = buffered;
            torn.delete(p);
            recovered += 1;
            yield frame(p, `Rewrite page ${p} from the buffer, repairing the torn value.`, 8);
        }
    }

    yield frame(
        -1,
        `Done: ${recovered} page(s) repaired${crashed ? " after the crash" : ""}; every page is consistent.`,
        9,
        { recovered, consistent: torn.size === 0 },
    );
}

const module: AlgorithmModule = {
    id: "doublewrite-buffer",
    name: "Doublewrite Buffer",
    category: "production-systems",
    complexity: { time: "O(w + p)", space: "O(p)" },
    defaultInput: {
        pages: [0x10, 0x20, 0x30, 0x40],
        writes: [
            { page: 0, value: 0x2a },
            { page: 1, value: 0x3b },
            { page: 2, value: 0x4c },
            { page: 3, value: 0x5d },
        ],
        crashAfter: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "keep a contiguous doublewrite buffer beside the data pages",
        "for each page update",
        "copy the new page into the next buffer slot",
        "flush the buffer to stable storage",
        "write the page to its final location",
        "if the system crashes during the final write",
        "on restart scan the buffer for valid pages",
        "compare each buffered page with its final copy",
        "rewrite any missing or torn final page from the buffer",
        "done: every page holds its complete new value",
    ],
    education: {
        intuition:
            "A disk guarantees an atomic write only for its own sector, not for a whole page. So write the page somewhere safe and sequential first, force it to disk, then copy it into place. If power fails during the copy, the safe copy is still there to repair the damage on reboot.",
        invariants: [
            "A buffer slot holds a complete value before the final write begins.",
            "The buffered value is flushed to stable storage before it is trusted.",
            "After recovery every final page equals its buffered value when one exists.",
        ],
        correctness:
            "The buffered copy is written and flushed before the final write, so it is durable whenever the final write could be torn. A torn final page differs from the buffered value, and recovery overwrites it with the complete buffered value. Pages without a buffer entry were never in flight, and pages whose final value already matches are left alone, so recovery restores exactly the writes that were interrupted.",
        complexityRationale:
            "Each update performs a constant amount of buffer and final-write work, so w writes are O(w). Recovery scans at most one buffered page per data page, O(p), and the buffer itself uses O(p) space.",
        uses: [
            "Crash-safe page updates in storage engines such as InnoDB",
            "Filesystems that guard against torn metadata writes",
            "Teaching write-ahead and shadow-copy durability techniques",
        ],
        references: [
            "Bayer, Heller, and Reiser, Parallelism and Recovery in Database Systems, 1980",
            "MySQL InnoDB doublewrite buffer documentation",
        ],
        workedExample:
            "Page 3 starts at 0x40 and is being updated to 0x5D. The buffer holds 0x5D, but the crash leaves the final page at 0x4D because only the low nibble was written. Recovery compares 0x5D against 0x4D, sees the mismatch, and rewrites 0x5D.",
    },
};

export default module;
