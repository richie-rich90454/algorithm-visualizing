/**
 * demand-paging.ts - Demand Paging
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A process touches pages one at a time. When a page is resident the access is
 * a hit; otherwise the CPU traps, the operating system picks a frame, possibly
 * evicting a resident page, loads the requested page from disk, updates the
 * page table, and restarts the instruction. This module replays a reference
 * string against a small physical memory and reports the fault pattern:
 *
 *   if page is resident:            hit, refresh recency
 *   else:                           fault
 *       free frame? take it
 *       else evict victim:          FIFO = oldest loaded, LRU = least recently used
 *       load page, update table and recency
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R · F) for R references and F frames (victim scan)
 *   Space: O(F + P) for the frames and the page table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two grid rows over the frames: contents (row 0) and recency (row 1).
 *   - The accessed frame is YELLOW (comparing); an evicted frame is RED
 *     (error); a freshly loaded frame is PINK (highlight).
 *   - meta carries the page table, the fault count, and the hit count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Policy = "FIFO" | "LRU";

interface Task {
    references: number[];
    frameCount: number;
    policy: Policy;
}

const DEFAULT_REFERENCES = [0, 1, 2, 0, 3, 1, 4, 0];
const DEFAULT_FRAMES = 3;

function normalize(input: unknown): Task {
    const task =
        (input as { references?: unknown; frameCount?: unknown; policy?: unknown } | null) ?? {};
    const references = Array.isArray(task.references)
        ? task.references
              .map((value) => Math.trunc(Number(value)))
              .filter((value) => Number.isFinite(value) && value >= 0)
              .slice(0, 32)
        : [];
    const frameCount = Number.isFinite(task.frameCount)
        ? Math.min(6, Math.max(1, Math.trunc(Number(task.frameCount))))
        : DEFAULT_FRAMES;
    const policy: Policy = task.policy === "LRU" ? "LRU" : "FIFO";
    return {
        references: references.length > 0 ? references : [...DEFAULT_REFERENCES],
        frameCount,
        policy,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { references, frameCount, policy } = normalize(input);
    const frames: number[] = Array.from({ length: frameCount }, () => -1);
    const loaded: number[] = Array.from({ length: frameCount }, () => -1);
    const lastUsed: number[] = Array.from({ length: frameCount }, () => -1);
    const pageTable = new Map<number, number>();
    let faults = 0;
    let hits = 0;
    let activeFrame = -1;
    let evictedFrame = -1;
    let loadedFrame = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 2; row += 1) {
            for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
                let state: EntityState = "idle";
                if (frameIndex === activeFrame) state = "comparing";
                else if (frameIndex === evictedFrame) state = "error";
                else if (frameIndex === loadedFrame) state = "highlight";
                else if (frames[frameIndex]! >= 0) state = "visited";
                const value = row === 0 ? frames[frameIndex]! : lastUsed[frameIndex]!;
                entities.push({
                    id: `${row === 0 ? "page" : "tick"}-${frameIndex}`,
                    type: "cell",
                    label: row === 0 ? (value >= 0 ? `p${value}` : "free") : String(value),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, frame: frameIndex },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 2,
                cols: frameCount,
                policy,
                frames: [...frames],
                pageTable: Object.fromEntries(
                    [...pageTable.entries()].sort((left, right) => left[0] - right[0]),
                ),
                faults,
                hits,
                faultRate: Number((faults / Math.max(1, faults + hits)).toFixed(4)),
                ...extra,
            },
        };
    };

    yield frame(
        `Replay ${references.length} reference(s) over ${frameCount} frame(s) with ${policy} replacement.`,
        0,
    );

    for (let index = 0; index < references.length; index += 1) {
        const page = references[index] as number;
        evictedFrame = -1;
        loadedFrame = -1;
        const resident = pageTable.get(page);
        activeFrame = resident ?? -1;
        yield frame(`Reference ${index}: page ${page}.`, 1, { index, page });

        if (resident !== undefined) {
            hits += 1;
            lastUsed[resident] = index;
            yield frame(`Page ${page} is in frame ${resident}: hit (${hits} so far).`, 2, {
                index,
                page,
                frameIndex: resident,
            });
        } else {
            faults += 1;
            yield frame(`Page ${page} is not resident: page fault (${faults} so far).`, 3, {
                index,
                page,
            });

            let target = frames.indexOf(-1);
            if (target < 0) {
                let best = 0;
                for (let frameIndex = 1; frameIndex < frameCount; frameIndex += 1) {
                    const score = policy === "FIFO" ? loaded[frameIndex]! : lastUsed[frameIndex]!;
                    const bestScore = policy === "FIFO" ? loaded[best]! : lastUsed[best]!;
                    if (score < bestScore) best = frameIndex;
                }
                target = best;
                const victim = frames[target] as number;
                pageTable.delete(victim);
                evictedFrame = target;
                yield frame(
                    `All frames busy: ${policy} evicts page ${victim} from frame ${target}.`,
                    4,
                    {
                        index,
                        page,
                        victim,
                        frameIndex: target,
                    },
                );
            } else {
                yield frame(`Frame ${target} is free, no eviction needed.`, 4, {
                    index,
                    page,
                    frameIndex: target,
                });
            }

            frames[target] = page;
            loaded[target] = index;
            lastUsed[target] = index;
            pageTable.set(page, target);
            activeFrame = target;
            loadedFrame = target;
            yield frame(
                `Load page ${page} into frame ${target}; page table now maps it there.`,
                5,
                {
                    index,
                    page,
                    frameIndex: target,
                },
            );
        }
    }

    activeFrame = -1;
    evictedFrame = -1;
    loadedFrame = -1;
    yield frame(
        `Done: ${faults} fault(s), ${hits} hit(s), fault rate ${(faults / references.length).toFixed(4)}.`,
        6,
        {
            faults,
            hits,
        },
    );
}

const module: AlgorithmModule = {
    id: "demand-paging",
    name: "Demand Paging",
    category: "operating-systems",
    complexity: { time: "O(R · F)", space: "O(F + P)" },
    defaultInput: { references: DEFAULT_REFERENCES, frameCount: DEFAULT_FRAMES, policy: "FIFO" },
    visualType: "grid",
    run,
    pseudocode: [
        "read the reference string, the number of frames, and the replacement policy",
        "for each reference to page p",
        "if p is present in the page table, it is a hit",
        "else it is a page fault",
        "if a frame is free take it, otherwise evict the victim chosen by the policy",
        "load p into the frame and update the page table and its recency",
        "done: report the fault count and the fault rate",
    ],
    education: {
        intuition:
            "Physical memory is small and the address space is large, so pages are moved in only when touched. A reference to a missing page stops the program, and the operating system must find room: a free frame if one exists, otherwise a resident page to evict. Which page to evict is a policy choice, and FIFO versus LRU shows why policy matters: FIFO can throw out a page that is about to be used again, while LRU keeps recently touched pages.",
        invariants: [
            "The page table contains exactly the pages currently in some frame.",
            "Every frame holds at most one page, and every resident page has exactly one frame.",
            "A fault happens exactly when the page is absent from the page table.",
            "The fault count plus the hit count equals the number of references processed.",
        ],
        correctness:
            "The simulation applies the definition of a hit and a fault literally: the page table is consulted before any frame is touched, and a page is inserted only after a frame is chosen. On eviction the victim is removed from the table before the new page is added, so the table and frames stay in bijection, which the test checks after every prefix. FIFO picks the smallest load time and LRU the smallest last-use time, which are exactly those policies' definitions. The test replays the same references with a queue-based FIFO and a timestamp-based LRU written independently and compares the total fault count and final frame contents.",
        complexityRationale:
            "Each reference does a constant-time table lookup, and a fault scans at most F frames to pick a victim, so R references cost O(R * F). The frames, load times, and last-use times each hold F entries, and the page table holds at most F pages.",
        uses: [
            "Virtual memory managers in general-purpose operating systems",
            "Teaching the contrast between FIFO and LRU replacement",
            "Sizing memory for embedded systems with tight frame budgets",
            "Modeling thrashing when the working set exceeds physical memory",
        ],
        references: [
            "A. Silberschatz, P. Galvin, G. Gagne, Operating Systems Concepts, Chapter 10",
            "L. Belady, 'A study of replacement algorithms for a virtual-storage computer', IBM Systems Journal, 1966",
            "W. Stallings, Operating Systems: Internals and Design Principles, Chapter 8",
        ],
        workedExample:
            "With three frames and FIFO on 0, 1, 2, 0, 3, 1, 4, 0: the first three references fault and fill the frames. The second 0 hits. Then 3 faults and evicts the oldest page 0, 1 hits, 4 faults and evicts 1, and the final 0 faults and evicts 2, for six faults in total. With LRU on the same string the second 0 hit refreshes page 0, so 3 evicts page 1, the next 1 faults and evicts page 2, 4 evicts page 0, and the final 0 faults, giving seven faults.",
    },
};

export default module;
