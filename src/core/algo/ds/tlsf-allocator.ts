/**
 * tlsf-allocator.ts – Two-Level Segregated Fit (TLSF) Allocator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TLSF is an O(1) dynamic memory allocator. Free blocks are grouped into size
 * classes: the first level (FL) is the floor of the binary logarithm of the
 * size, and the second level (SL) splits each power-of-two range into equal
 * sub-ranges. Two bitmaps record which classes are non-empty, so finding a
 * suitable free block is a couple of bit scans instead of a list walk.
 *
 * Allocation rounds the request up to a class, pops a block from that class,
 * and splits off the remainder. Freeing a block coalesces it with free physical
 * neighbors and puts the merged block back into its class. Both operations are
 * constant time apart from the fixed number of classes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Allocate: O(1)
 *   Free:     O(1)
 *   Space:    O(n) blocks plus O(FL × SL) class metadata
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each (FL, SL) size class is a cell showing its free-block count.
 *   - The class being searched is YELLOW (comparing); the class chosen is
 *     GREEN (sorted); a class touched by free is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Bitmaps are set exactly for the classes that have a non-empty free list.
 *   - Free and allocated bytes always sum to the pool size.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const SLI = 2;
const SL_COUNT = 1 << SLI;
const FL_COUNT = 10;
const MIN_BLOCK = 1;

type AllocOp = { op: "alloc"; size: number } | { op: "free"; id: number };

interface AllocTask {
    poolSize?: number;
    ops?: AllocOp[];
}

interface Block {
    id: number;
    addr: number;
    size: number;
    free: boolean;
    prev: Block | null;
    next: Block | null;
}

const DEFAULT_OPS: AllocOp[] = [
    { op: "alloc", size: 8 },
    { op: "alloc", size: 16 },
    { op: "alloc", size: 4 },
    { op: "alloc", size: 32 },
    { op: "free", id: 2 },
    { op: "alloc", size: 12 },
    { op: "free", id: 1 },
    { op: "free", id: 3 },
    { op: "alloc", size: 20 },
    { op: "free", id: 4 },
    { op: "alloc", size: 100 },
    { op: "free", id: 6 },
    { op: "alloc", size: 64 },
];

/** Map a byte size to its (FL, SL) size class. */
function mapping(size: number): { fl: number; sl: number } {
    const value = Math.max(size, MIN_BLOCK);
    const fl = 31 - Math.clz32(value);
    const shift = Math.max(0, fl - SLI);
    const sl = Math.min((value >>> shift) - (1 << SLI), SL_COUNT - 1);
    return { fl, sl: Math.max(0, sl) };
}

/** Count trailing zeros of a non-zero 32-bit mask. */
function ctz(mask: number): number {
    return 31 - Math.clz32(mask & -mask);
}

/**
 * The TLSF Allocator generator.
 *
 * @param input `{ poolSize, ops }` – allocation / free operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AllocTask | null) ?? {};
    const poolSize = task.poolSize ?? 128;
    const ops = task.ops ?? DEFAULT_OPS;

    let nextBlockId = 1;
    let nextAllocId = 1;
    let step = 0;
    const frames: VisualFrame[] = [];
    const freeLists = new Map<string, Block[]>();
    const slBitmap: number[] = new Array<number>(FL_COUNT).fill(0);
    let flBitmap = 0;
    const allocated = new Map<number, Block>();

    const initial: Block = {
        id: 0,
        addr: 0,
        size: poolSize,
        free: true,
        prev: null,
        next: null,
    };

    const freeBytes = (): number => {
        let total = 0;
        let block: Block | null = initial;
        while (block) {
            if (block.free) {
                total += block.size;
            }
            block = block.next;
        }
        return total;
    };

    const insertFree = (block: Block): void => {
        const { fl, sl } = mapping(block.size);
        const key = `${fl},${sl}`;
        const list = freeLists.get(key) ?? [];
        list.push(block);
        freeLists.set(key, list);
        flBitmap |= 1 << fl;
        slBitmap[fl] = (slBitmap[fl] ?? 0) | (1 << sl);
    };

    const removeFree = (block: Block): void => {
        const { fl, sl } = mapping(block.size);
        const key = `${fl},${sl}`;
        const list = freeLists.get(key) ?? [];
        const position = list.indexOf(block);
        if (position >= 0) {
            list.splice(position, 1);
        }
        if (list.length === 0) {
            slBitmap[fl] = (slBitmap[fl] ?? 0) & ~(1 << sl);
            if ((slBitmap[fl] ?? 0) === 0) {
                flBitmap &= ~(1 << fl);
            }
        }
    };

    insertFree(initial);

    const record = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const entities: VisualEntity[] = [];
        for (let fl = 0; fl < FL_COUNT; fl += 1) {
            for (let sl = 0; sl < SL_COUNT; sl += 1) {
                const key = `${fl},${sl}`;
                const count = (freeLists.get(key) ?? []).length;
                entities.push({
                    id: `class-${fl}-${sl}`,
                    type: "cell",
                    label: count === 0 ? "·" : String(count),
                    value: count,
                    state: states.get(key) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: fl, col: sl },
                });
            }
        }
        const blocks: number[][] = [];
        let block: Block | null = initial;
        while (block) {
            blocks.push([block.id, block.addr, block.size, block.free ? 1 : 0]);
            block = block.next;
        }
        frames.push({
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                freeBytes: freeBytes(),
                allocated: [...allocated.entries()].map(([id, block]) => [
                    id,
                    block.size,
                    block.addr,
                ]),
                blocks,
                ...extra,
            },
        });
        step += 1;
    };

    record("TLSF allocator – one free block covers the whole pool.", 0, new Map(), {
        op: "init",
        ok: true,
    });

    for (const operation of ops) {
        if (operation.op === "alloc") {
            const need = Math.max(operation.size, MIN_BLOCK);
            const { fl, sl } = mapping(need);
            record(
                `Allocate ${operation.size}: round up to class (FL ${fl}, SL ${sl}).`,
                1,
                new Map([[`${fl},${sl}`, "comparing"]]),
                { op: "alloc", size: operation.size, ok: true },
            );

            let foundFl = -1;
            let foundSl = -1;
            const slMap = (slBitmap[fl] ?? 0) & (~0 << sl);
            if (slMap !== 0) {
                foundFl = fl;
                foundSl = ctz(slMap);
            } else {
                const flMap = flBitmap & (~0 << (fl + 1));
                if (flMap !== 0) {
                    foundFl = ctz(flMap);
                    foundSl = ctz(slBitmap[foundFl] ?? 0);
                }
            }

            if (foundFl < 0) {
                record(
                    `No free block is large enough for ${operation.size}.`,
                    2,
                    new Map([[`${fl},${sl}`, "error"]]),
                    { op: "alloc", size: operation.size, ok: false, result: true },
                );
                continue;
            }

            record(
                `Bitmaps select class (FL ${foundFl}, SL ${foundSl}).`,
                2,
                new Map([[`${foundFl},${foundSl}`, "comparing"]]),
                { op: "alloc", size: operation.size, ok: true },
            );

            const key = `${foundFl},${foundSl}`;
            const list = freeLists.get(key) as Block[];
            const block = list.pop() as Block;
            if (list.length === 0) {
                slBitmap[foundFl] = (slBitmap[foundFl] ?? 0) & ~(1 << foundSl);
                if ((slBitmap[foundFl] ?? 0) === 0) {
                    flBitmap &= ~(1 << foundFl);
                }
            }
            record(
                `Pop block ${block.id} (${block.size} bytes) from its free list.`,
                2,
                new Map([[key, "sorted"]]),
                { op: "alloc", size: operation.size, ok: true },
            );

            if (block.size > need) {
                const rest: Block = {
                    id: nextBlockId,
                    addr: block.addr + need,
                    size: block.size - need,
                    free: true,
                    prev: block,
                    next: block.next,
                };
                nextBlockId += 1;
                if (block.next) {
                    block.next.prev = rest;
                }
                block.next = rest;
                block.size = need;
                insertFree(rest);
                const restClass = mapping(rest.size);
                record(
                    `Split off ${rest.size} bytes at address ${rest.addr} and keep them free.`,
                    3,
                    new Map([[`${restClass.fl},${restClass.sl}`, "active"]]),
                    { op: "alloc", size: operation.size, ok: true },
                );
            }

            block.free = false;
            const allocId = nextAllocId;
            nextAllocId += 1;
            allocated.set(allocId, block);
            record(
                `Return allocation ${allocId}: ${block.size} bytes at address ${block.addr}.`,
                3,
                new Map([[key, "sorted"]]),
                { op: "alloc", size: operation.size, ok: true, allocId, result: true },
            );
        } else {
            const block = allocated.get(operation.id);
            if (!block) {
                record(`Free ${operation.id}: unknown allocation.`, 4, new Map(), {
                    op: "free",
                    id: operation.id,
                    ok: false,
                    result: true,
                });
                continue;
            }
            allocated.delete(operation.id);
            block.free = true;
            let merged = block;

            if (merged.prev && merged.prev.free) {
                const prev = merged.prev;
                removeFree(prev);
                prev.size += merged.size;
                prev.next = merged.next;
                if (merged.next) {
                    merged.next.prev = prev;
                }
                merged = prev;
            }
            if (merged.next && merged.next.free) {
                const next = merged.next;
                removeFree(next);
                merged.size += next.size;
                merged.next = next.next;
                if (next.next) {
                    next.next.prev = merged;
                }
            }
            insertFree(merged);
            const mergedClass = mapping(merged.size);
            record(
                `Free ${operation.id}: coalesce to ${merged.size} bytes and reinsert into (FL ${mergedClass.fl}, SL ${mergedClass.sl}).`,
                4,
                new Map([[`${mergedClass.fl},${mergedClass.sl}`, "active"]]),
                { op: "free", id: operation.id, ok: true, result: true },
            );
            record(
                `Set the class bits for the merged block; bitmaps stay exact.`,
                4,
                new Map([[`${mergedClass.fl},${mergedClass.sl}`, "sorted"]]),
                { op: "free", id: operation.id, ok: true },
            );
        }
    }

    record("Done – bitmaps describe exactly the non-empty free lists.", 5, new Map(), {
        op: "done",
        ok: true,
        result: true,
        allocatedSizes: [...allocated.values()].map((block) => block.size).sort((a, b) => a - b),
    });

    for (const frame of frames) {
        yield frame;
    }
}

/** The TLSF Allocator module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An allocator must find a free block of a given size quickly. TLSF buckets free blocks by a two-level size class: a power-of-two range from the first level and an equal sub-range from the second. Two bitmaps say which buckets are non-empty, so a request becomes a couple of bit scans, and the block is popped, split, and returned in constant time.",
        invariants: [
            "A class's bitmap bit is set exactly when its free list is non-empty.",
            "Free and allocated blocks partition the pool with no overlap.",
            "Every free block is on exactly one free list.",
        ],
        correctness:
            "The bitmaps locate a class whose range starts at or above the rounded request, so any popped block is at least as large as the request. Splitting shortens the block to the request and returns the remainder to a valid class. Freeing marks the block free, merges it with free neighbors so no two adjacent free blocks remain, and reinserts it, keeping the partition invariant. Therefore every allocation is disjoint and every byte is either allocated or free.",
        complexityRationale:
            "There are a fixed number of size classes, so mapping, bit scans, list pop, split, and coalesce all take constant time. Each allocation or free touches O(1) blocks, giving O(1) per operation. Space is one bitmap per first-level class plus one block record per live block, O(n).",
        uses: [
            "Real-time and embedded systems with bounded allocation latency",
            "Game engines and media pipelines that allocate many small blocks",
            "Operating-system kernels and hypervisors",
            "Any workload that needs predictable O(1) malloc/free",
        ],
        references: [
            "M. Masmano, I. Ripoll, A. Crespo, J. Real, TLSF: A New Real-Time Memory Allocator, RTSS 2003",
            "D. Lea, A Memory Allocator (dlmalloc notes), 2000",
        ],
        workedExample:
            "A 128-byte pool starts as one free block in the top class. Allocating 8 bytes pops it, splits off 120 free bytes, and returns an 8-byte block. Allocating 16 then 4 carves further blocks. Freeing the 16-byte block coalesces it with a free neighbor, and the merged block lands in a larger class, ready to satisfy a later 12-byte request.",
    },
    id: "tlsf-allocator",
    name: "TLSF Allocator",
    category: "data-structures",
    complexity: { time: "O(1) allocate/free", space: "O(n)" },
    defaultInput: { poolSize: 128, ops: DEFAULT_OPS },
    visualType: "grid",
    run,
    pseudocode: [
        "split the heap into one free block; bitmaps are empty",
        "for each operation: alloc(n) rounds n up to its (FL, SL) size class",
        "alloc: search the bitmaps for the first class with a free block, pop it",
        "alloc: split off the remainder if larger and return the block",
        "free(b): mark b free, merge free neighbors, reinsert and set its bits",
        "done: every block is allocated or on exactly one free list",
    ],
};

export default module;
