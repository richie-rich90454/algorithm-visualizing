/**
 * buffer-pool-manager.ts - Buffer Pool with Pinning, Dirty Pages, and WAL Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A database keeps a fixed set of frames in memory and maps page numbers to
 * frames with a page table. A request pins the frame it uses so the replacement
 * policy cannot evict it while an operator is reading or writing. Writes set a
 * dirty bit and stamp the page with a log sequence number (LSN). When the pool
 * is full, a clock hand looks for an unpinned frame; a dirty victim must have
 * its log records flushed up to its LSN before the page itself is written, or
 * crash recovery would see a page newer than the log that explains it. This is
 * the write-ahead logging rule that makes a buffer pool crash safe.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(frames) worst case per eviction scan, O(1) amortized by the clock
 *   Space: O(frames) for the pool and O(pages) for the page table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per frame showing its page, pin count, and dirty flag.
 *   - The clock hand is marked in the frame metadata.
 *   - Evictions, disk reads, disk writes, and log flushes are counted in meta.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BufferRequest {
    op?: string;
    page?: number;
    mode?: string;
}

interface BufferInput {
    frameCount?: number;
    requests?: BufferRequest[];
}

interface FrameSlot {
    page: number | null;
    pin: number;
    dirty: boolean;
    ref: boolean;
    lsn: number;
}

const DEFAULT_REQUESTS: BufferRequest[] = [
    { op: "get", page: 1, mode: "read" },
    { op: "get", page: 2, mode: "write" },
    { op: "get", page: 3, mode: "read" },
    { op: "unpin", page: 1 },
    { op: "get", page: 1, mode: "read" },
    { op: "get", page: 2, mode: "write" },
    { op: "unpin", page: 2 },
    { op: "unpin", page: 2 },
    { op: "get", page: 4, mode: "read" },
    { op: "unpin", page: 1 },
    { op: "unpin", page: 4 },
    { op: "get", page: 5, mode: "write" },
    { op: "flush" },
    { op: "unpin", page: 5 },
];

interface Counters {
    hits: number;
    misses: number;
    evictions: number;
    diskReads: number;
    diskWrites: number;
    logFlushes: number;
    blocked: number;
}

/** Build the frame cells for one frame of the animation. */
function makeCells(frames: FrameSlot[], hand: number): VisualEntity[] {
    return frames.map((frame, index) => {
        let state: EntityState = "idle";
        if (frame.page !== null) {
            state = frame.pin > 0 ? "active" : frame.dirty ? "comparing" : "visited";
        }
        return {
            id: `frame-${index}`,
            type: "cell",
            label:
                frame.page === null
                    ? "free"
                    : `p${frame.page} pin${frame.pin}${frame.dirty ? " D" : ""}`,
            value: frame.page ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: index,
                frame: index,
                page: frame.page ?? -1,
                pin: frame.pin,
                dirty: frame.dirty,
                ref: frame.ref,
                lsn: frame.lsn,
                clock: index === hand,
            },
        };
    });
}

/** The buffer pool generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BufferInput | null) ?? {};
    const frameCount =
        typeof task.frameCount === "number"
            ? Math.max(1, Math.min(8, Math.floor(task.frameCount)))
            : 3;
    const requests =
        Array.isArray(task.requests) && task.requests.length > 0 ? task.requests : DEFAULT_REQUESTS;

    const frames: FrameSlot[] = Array.from({ length: frameCount }, () => ({
        page: null,
        pin: 0,
        dirty: false,
        ref: false,
        lsn: 0,
    }));
    const pageTable = new Map<number, number>();
    const counters: Counters = {
        hits: 0,
        misses: 0,
        evictions: 0,
        diskReads: 0,
        diskWrites: 0,
        logFlushes: 0,
        blocked: 0,
    };
    let hand = 0;
    let logLsn = 0;
    let flushedLsn = 0;
    let step = 0;

    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        frameCount,
        clockHand: hand,
        hits: counters.hits,
        misses: counters.misses,
        evictions: counters.evictions,
        diskReads: counters.diskReads,
        diskWrites: counters.diskWrites,
        logFlushes: counters.logFlushes,
        blocked: counters.blocked,
        logLsn,
        flushedLsn,
        pages: frames.map((f) => f.page ?? -1),
        pins: frames.map((f) => f.pin),
        dirty: frames.map((f) => (f.dirty ? 1 : 0)),
        lsns: frames.map((f) => f.lsn),
        ...extra,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(frames, hand),
        edges: [],
        description: `Buffer pool of ${frameCount} frame(s) starting empty; ${requests.length} request(s) queued.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "setup" }),
    };

    for (let index = 0; index < requests.length; index += 1) {
        const request = requests[index] ?? {};
        const op = request.op === "unpin" || request.op === "flush" ? request.op : "get";
        const page = typeof request.page === "number" ? Math.floor(request.page) : 1;
        const write = request.mode === "write";

        if (op === "get") {
            const resident = pageTable.get(page);
            if (resident !== undefined) {
                counters.hits += 1;
                const frame = frames[resident]!;
                frame.pin += 1;
                frame.ref = true;
                if (write) {
                    frame.dirty = true;
                    logLsn += 1;
                    frame.lsn = logLsn;
                }
                yield {
                    stepNumber: step++,
                    entities: makeCells(frames, hand),
                    edges: [],
                    description: `Request ${index + 1}: page ${page} is a hit in frame ${resident}${write ? ", marked dirty with LSN " + logLsn : ""}; pinned to ${frame.pin}.`,
                    codeLineNumber: write ? 1 : 1,
                    layout: "grid",
                    meta: meta({ phase: "hit", request: index, page, frame: resident, write }),
                };
                continue;
            }

            counters.misses += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(frames, hand),
                edges: [],
                description: `Request ${index + 1}: page ${page} is not in the page table, so the pool must load it.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: meta({ phase: "lookup", request: index, page }),
            };

            let victim = -1;
            let free = -1;
            for (let i = 0; i < frameCount; i += 1) {
                if (frames[i]!.page === null) {
                    free = i;
                    break;
                }
            }
            if (free >= 0) {
                victim = free;
            } else {
                for (let guard = 0; guard < frameCount * 4 + 8; guard += 1) {
                    const candidate = hand;
                    hand = (hand + 1) % frameCount;
                    const frame = frames[candidate]!;
                    if (frame.pin > 0) continue;
                    if (frame.ref) {
                        frame.ref = false;
                        continue;
                    }
                    victim = candidate;
                    break;
                }
            }

            if (victim < 0) {
                counters.blocked += 1;
                yield {
                    stepNumber: step++,
                    entities: makeCells(frames, hand),
                    edges: [],
                    description: `Request ${index + 1}: every frame is pinned, so page ${page} cannot be loaded yet.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: meta({ phase: "blocked", request: index, page }),
                };
                continue;
            }

            const victimFrame = frames[victim]!;
            const evictedPage = victimFrame.page;
            yield {
                stepNumber: step++,
                entities: makeCells(frames, hand),
                edges: [],
                description:
                    evictedPage === null
                        ? `Frame ${victim} is free, so page ${page} can use it directly.`
                        : `Clock hand chooses frame ${victim} holding page ${evictedPage} (unpinned, reference bit clear).`,
                codeLineNumber: 1,
                layout: "grid",
                meta: meta({
                    phase: "victim",
                    request: index,
                    page,
                    frame: victim,
                    evicted: evictedPage ?? -1,
                }),
            };
            if (evictedPage !== null) {
                counters.evictions += 1;
                if (victimFrame.dirty) {
                    if (flushedLsn < victimFrame.lsn) {
                        flushedLsn = victimFrame.lsn;
                        counters.logFlushes += 1;
                    }
                    counters.diskWrites += 1;
                    yield {
                        stepNumber: step++,
                        entities: makeCells(frames, hand),
                        edges: [],
                        description: `Frame ${victim} held dirty page ${evictedPage} at LSN ${victimFrame.lsn}: log flushed to ${flushedLsn}, then the page is written to disk.`,
                        codeLineNumber: 2,
                        layout: "grid",
                        meta: meta({
                            phase: "evict-dirty",
                            request: index,
                            page,
                            evicted: evictedPage,
                            frame: victim,
                        }),
                    };
                }
                pageTable.delete(evictedPage);
            }

            victimFrame.page = page;
            victimFrame.pin = 1;
            victimFrame.ref = true;
            victimFrame.dirty = write;
            victimFrame.lsn = write ? ++logLsn : 0;
            pageTable.set(page, victim);
            counters.diskReads += 1;
            yield {
                stepNumber: step++,
                entities: makeCells(frames, hand),
                edges: [],
                description: `Read page ${page} from disk into frame ${victim}, pinned it once${write ? ", marked dirty at LSN " + logLsn : ""}, and updated the page table.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta({ phase: "load", request: index, page, frame: victim, write }),
            };
            continue;
        }

        if (op === "unpin") {
            const resident = pageTable.get(page);
            if (resident !== undefined && frames[resident]!.pin > 0) {
                frames[resident]!.pin -= 1;
            }
            yield {
                stepNumber: step++,
                entities: makeCells(frames, hand),
                edges: [],
                description: `Unpinned page ${page}; frame ${resident ?? -1} now has pin count ${resident !== undefined ? frames[resident]!.pin : 0}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta({ phase: "unpin", request: index, page, frame: resident ?? -1 }),
            };
            continue;
        }

        for (const frame of frames) {
            if (!frame.dirty || frame.page === null) continue;
            if (flushedLsn < frame.lsn) {
                flushedLsn = frame.lsn;
                counters.logFlushes += 1;
            }
            counters.diskWrites += 1;
            frame.dirty = false;
        }
        yield {
            stepNumber: step++,
            entities: makeCells(frames, hand),
            edges: [],
            description: `Flush wrote every dirty frame to disk after advancing the log watermark to ${flushedLsn}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ phase: "flush", request: index }),
        };
    }

    const residentPages = [...pageTable.keys()].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeCells(frames, hand),
        edges: [],
        description: `Done: ${counters.hits} hit(s), ${counters.misses} miss(es), ${counters.evictions} eviction(s), ${counters.diskReads} read(s), ${counters.diskWrites} write(s), ${counters.logFlushes} log flush(es); resident pages ${residentPages.join(", ") || "none"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ phase: "done", residentPages }),
    };
}

/** The buffer pool module. */
const module: AlgorithmModule = {
    id: "buffer-pool-manager",
    name: "Buffer Pool Manager",
    category: "production-systems",
    complexity: { time: "O(frames) per eviction scan", space: "O(frames + pages)" },
    defaultInput: { frameCount: 3, requests: DEFAULT_REQUESTS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the workload of page requests and the number of frames",
        "look up the requested page in the page table; on a hit, pin the frame and mark it recently used; on a write, set the dirty bit and record the log sequence number; on a miss, take a free frame or evict one chosen by the clock hand",
        "if the victim is dirty, flush the log through its LSN first, then write the page",
        "read the page from disk into the frame, pin it, and update the table",
        "on unpin, decrement the pin count so the frame can be evicted",
        "on flush, write every dirty frame and advance the log watermark",
        "done: report hits, misses, evictions, disk reads, and disk writes",
    ],
    education: {
        intuition:
            "Think of the buffer pool as a small parking lot for database pages. A page being used is pinned, like a car with its owner still inside, and cannot be towed. When a new page needs a spot the clock hand looks for an unpinned car, preferring one that has not been used recently. If that page has unsaved changes, the log describing them must reach disk before the page does, otherwise recovery after a crash would find a page it cannot explain.",
        invariants: [
            "A pinned frame is never chosen as a victim.",
            "Every dirty page written to disk has its LSN at or below the flushed log watermark.",
            "The page table contains exactly the pages resident in frames, with no duplicates.",
            "A page's pin count never goes below zero.",
        ],
        correctness:
            "The page table is updated in the same step as the frame content, so it always mirrors the pool. The victim scan only accepts frames with pin count zero, which preserves the pinning invariant. Before a dirty victim is written, the flushed watermark is raised to its LSN, so the write-ahead rule holds for every page write. Together these invariants are exactly the conditions a crash-recovery algorithm such as ARIES relies on to redo committed work and undo uncommitted work safely.",
        complexityRationale:
            "A lookup is O(1) with the page table. The clock scan examines each frame at most a constant number of times between useful evictions because it clears reference bits as it goes, so eviction is O(frames) worst case and O(1) amortized. The pool stores one entry per frame plus one entry per resident page.",
        uses: [
            "Relational and key-value storage engines such as PostgreSQL and InnoDB",
            "Operating system page caches that pin pages during I/O",
            "Any write-ahead-logged system that must order log and data writes",
        ],
        references: [
            "Mohan et al., ARIES: A Transaction Recovery Method, ACM TODS 1992",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter 10",
            "Ramakrishnan and Gehrke, Database Management Systems, Chapter 9",
        ],
        workedExample:
            "With three frames, pages 1, 2, and 3 are loaded and pinned. Page 1 is unpinned and requested again, a hit. Page 2 is written and unpinned. Requesting page 4 forces an eviction: the clock skips pinned pages 1 and 3 and picks dirty page 2, flushes the log through its LSN, writes page 2, then reads page 4 into that frame.",
    },
};

export default module;
