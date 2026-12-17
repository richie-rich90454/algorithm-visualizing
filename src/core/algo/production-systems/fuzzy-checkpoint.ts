/**
 * fuzzy-checkpoint.ts - Fuzzy Checkpointing in a Write-Ahead Log
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fuzzy checkpoint does not stop the world. It records the current log
 * sequence number together with a snapshot of the dirty page table (each page
 * and the first LSN that dirtied it) and the active transactions, then lets
 * work continue while dirty pages are flushed in the background. The end
 * record stores the final table. Recovery can skip everything before the
 * smallest recovery LSN still present, because those changes are already on
 * disk.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d log d) to order the dirty pages, O(1) per new write
 *   Space: O(d) for the dirty page table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the dirty pages as page:recLSN cells.
 *   - Row 1 holds the pages already flushed during the checkpoint.
 *   - Row 2 holds the active transactions.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Event = { type: "write"; page: number; lsn: number } | { type: "flush" };

interface FuzzyInput {
    checkpointLsn?: number;
    activeTransactions?: number[];
    dirty?: Array<{ page: number; recLsn: number }>;
    events?: Event[];
}

const DEFAULT_DIRTY = [
    { page: 0, recLsn: 40 },
    { page: 1, recLsn: 70 },
    { page: 2, recLsn: 90 },
];

const DEFAULT_EVENTS: Event[] = [
    { type: "write", page: 1, lsn: 120 },
    { type: "flush" },
    { type: "write", page: 0, lsn: 130 },
    { type: "flush" },
    { type: "write", page: 2, lsn: 140 },
];

function makeEntities(
    dirty: Map<number, number>,
    flushed: number[],
    active: number[],
    current: number | null,
    reDirtied: Set<number>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const pages = [...dirty.keys()].sort((a, b) => a - b);
    const cols = Math.max(pages.length, flushed.length, active.length, 1);

    pages.forEach((page, index) => {
        const recLsn = dirty.get(page) ?? 0;
        const state: EntityState =
            page === current
                ? reDirtied.has(page)
                    ? "comparing"
                    : "active"
                : reDirtied.has(page)
                  ? "pivot"
                  : "visited";
        entities.push({
            id: `page-${page}`,
            type: "cell",
            label: `P${page}:${recLsn}`,
            value: recLsn,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, page, recLsn },
        });
    });

    flushed.forEach((page, index) => {
        entities.push({
            id: `flushed-${page}`,
            type: "cell",
            label: `P${page} flushed`,
            value: page,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, page },
        });
    });

    active.forEach((transaction, index) => {
        entities.push({
            id: `txn-${transaction}`,
            type: "cell",
            label: `T${transaction}`,
            value: transaction,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: index, transaction },
        });
    });

    return entities;
}

/** The fuzzy checkpoint generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FuzzyInput | null) ?? {};
    const checkpointLsn = typeof task.checkpointLsn === "number" ? task.checkpointLsn : 100;
    const active = Array.isArray(task.activeTransactions)
        ? task.activeTransactions.map((transaction) => Math.floor(Number(transaction)))
        : [7, 9];
    const dirty = new Map<number, number>();
    const initial = Array.isArray(task.dirty) ? task.dirty : DEFAULT_DIRTY;
    for (const entry of initial) {
        dirty.set(Math.floor(Number(entry.page)), Math.floor(Number(entry.recLsn)));
    }
    const events: Event[] = Array.isArray(task.events) ? task.events : DEFAULT_EVENTS;

    const flushed: number[] = [];
    const flushedSet = new Set<number>();
    const reDirtied = new Set<number>();
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        current: number | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const pages = [...dirty.keys()].sort((a, b) => a - b);
        const redoStart =
            pages.length > 0
                ? Math.min(...pages.map((page) => dirty.get(page) ?? 0))
                : checkpointLsn;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(dirty, flushed, active, current, reDirtied),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                rows: 3,
                cols: Math.max(pages.length, flushed.length, active.length, 1),
                checkpointLsn,
                dptPages: pages,
                dptLsn: pages.map((page) => dirty.get(page) ?? 0),
                redoStart,
                activeTransactions: active.length,
                flushed: flushed.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Checkpoint starts at LSN ${checkpointLsn} with ${dirty.size} dirty page(s) and ${active.length} active transaction(s).`,
        0,
        null,
    );
    yield emit("Copy the dirty page table and the active transaction list.", 1, null);
    yield emit(`Write the begin-checkpoint record at LSN ${checkpointLsn}.`, 2, null);

    for (const event of events) {
        if (event.type === "write") {
            const page = event.page;
            const wasFlushed = flushedSet.has(page);
            if (wasFlushed) {
                dirty.set(page, event.lsn);
                reDirtied.add(page);
                flushedSet.delete(page);
            } else if (!dirty.has(page)) {
                dirty.set(page, event.lsn);
            }
            yield emit(
                wasFlushed
                    ? `Page ${page} is dirtied again after its flush, so it reenters at LSN ${event.lsn}.`
                    : `Transaction writes page ${page} at LSN ${event.lsn}; its recovery LSN is unchanged.`,
                wasFlushed ? 5 : 3,
                page,
            );
        } else {
            const ordered = [...dirty.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
            const next = ordered[0];
            if (next) {
                dirty.delete(next[0]);
                flushed.push(next[0]);
                flushedSet.add(next[0]);
                yield emit(
                    `Flush page ${next[0]} with the smallest recovery LSN ${next[1]} while transactions keep running.`,
                    4,
                    next[0],
                    { flushedPage: next[0], flushedLsn: next[1] },
                );
            }
        }
    }

    yield emit("Write the end-checkpoint record with the final dirty page table.", 6, null);
    const pages = [...dirty.keys()].sort((a, b) => a - b);
    const redoStart =
        pages.length > 0 ? Math.min(...pages.map((page) => dirty.get(page) ?? 0)) : checkpointLsn;
    yield emit(
        `Recovery redoes from LSN ${redoStart}, the smallest surviving recovery LSN.`,
        7,
        null,
    );
    yield emit(
        `Done: redo starts at ${redoStart} with ${dirty.size} page(s) still dirty.`,
        8,
        null,
        { done: true },
    );
}

/** The fuzzy checkpoint module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sharp checkpoint stalls the database until every dirty page is on disk. A fuzzy checkpoint instead writes a small begin record, notes which pages are dirty and which transactions are running, and then flushes pages gradually while normal work continues. Because each dirty page remembers the first log sequence number that changed it, recovery knows it can ignore the log before the smallest such number: everything older is already durable.",
        invariants: [
            "A page's recovery LSN is the first LSN that dirtied it since its last flush.",
            "Pages are flushed in nondecreasing recovery LSN order.",
            "A page written again after its flush reenters the table with the newer LSN.",
            "The redo start is the minimum recovery LSN over the final table, or the checkpoint LSN when the table is empty.",
        ],
        correctness:
            "Write-ahead logging guarantees that a page is only written after the log up to its recovery LSN is durable. If recovery starts at the minimum recovery LSN of the checkpoint's table, every page modification older than that has already reached disk, so redoing from there reconstructs all remaining changes. Pages flushed during the checkpoint and not dirtied again are safely excluded, and pages dirtied again carry their new LSN, so none of their changes are skipped.",
        complexityRationale:
            "Each flush scans the dirty page table to pick the smallest recovery LSN, which costs O(d) per flush, or O(d log d) total with an ordered structure. New writes are O(1) table updates. The table holds one entry per dirty page, so space is O(d).",
        uses: [
            "ARIES-style recovery in relational databases",
            "Write-ahead-logged storage engines that checkpoint in the background",
            "Any system that needs a bounded recovery window without a stop-the-world pause",
        ],
        references: [
            "Mohan et al., ARIES: A Transaction Recovery Method, ACM TODS 1992",
            "Ramakrishnan and Gehrke, Database Management Systems, recovery chapter",
            "Haerder and Reuter, Principles of Transaction-Oriented Database Recovery, 1983",
        ],
        workedExample:
            "The table starts as P0:40, P1:70, P2:90. A write to P1 keeps 70, a flush writes P0 at 40, a write to P0 after that reenters it at 130, a flush writes P1 at 70, and a write to P2 keeps 90. The final table is P0:130, P2:90, so recovery redoes from 90 rather than from the checkpoint LSN 100.",
    },
    id: "fuzzy-checkpoint",
    name: "Fuzzy Checkpoint",
    category: "production-systems",
    complexity: { time: "O(d log d)", space: "O(d)" },
    defaultInput: {
        checkpointLsn: 100,
        activeTransactions: [7, 9],
        dirty: DEFAULT_DIRTY.map((entry) => ({ ...entry })),
        events: DEFAULT_EVENTS.map((event) => ({ ...event })),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "note the current log sequence number as the checkpoint start",
        "copy the dirty page table and the active transaction list",
        "write the begin-checkpoint record with that copy",
        "keep serving transactions while pages flush in the background",
        "flush each dirty page in increasing recovery sequence number",
        "a page dirtied again after a flush reenters with a new sequence number",
        "write the end-checkpoint record with the final table",
        "recovery redoes from the smallest recorded sequence number",
        "done: report the redo start and the pages still dirty",
    ],
};

export default module;
