/**
 * extent-allocation.ts - Extent-Based File Allocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A file stored as a linked list of single blocks needs one pointer per block.
 * An extent instead records a run of contiguous blocks as (start, length), so
 * one table entry describes many blocks and sequential reads stay sequential
 * on disk. Allocation is first fit: scan the bitmap for the first run of the
 * requested length, record it, and mark it used. Freeing clears the entry and
 * returns its blocks, after which adjacent free runs merge back together.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P · N) for P operations over N disk blocks
 *   Space: O(N) for the block bitmap and the extent table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per disk block, labeled by its owner extent or a dash.
 *   - Blocks being scanned are YELLOW; used blocks are GREEN.
 *   - The extent table and free-run summary live in meta.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Extent {
    start: number;
    length: number;
}

interface Operation {
    kind: "alloc" | "free";
    amount: number;
}

const DEFAULT_OPERATIONS = ["alloc:6", "alloc:5", "free:0", "alloc:8", "free:1", "alloc:7"];

function parseOperations(value: unknown): Operation[] {
    if (!Array.isArray(value)) return [];
    const operations: Operation[] = [];
    for (const entry of value) {
        if (typeof entry !== "string") continue;
        const [head, tail = ""] = entry.split(":");
        const amount = Math.floor(Number(tail));
        if (head === "alloc" && Number.isFinite(amount) && amount > 0)
            operations.push({ kind: "alloc", amount });
        else if (head === "free" && Number.isFinite(amount) && amount >= 0)
            operations.push({ kind: "free", amount });
    }
    return operations;
}

/** Summary of the maximal free runs, as start+length strings. */
function freeRuns(disk: boolean[]): string[] {
    const runs: string[] = [];
    let index = 0;
    while (index < disk.length) {
        if (disk[index]) {
            index += 1;
            continue;
        }
        const start = index;
        while (index < disk.length && !disk[index]) index += 1;
        runs.push(`${start}+${index - start}`);
    }
    return runs;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { blocks?: number; operations?: string[] } | null) ?? {};
    const blockCount = Number.isFinite(task.blocks)
        ? Math.max(8, Math.min(48, Math.floor(Number(task.blocks))))
        : 16;
    const parsed = parseOperations(task.operations);
    const operations: Operation[] =
        parsed.length > 0
            ? parsed
            : DEFAULT_OPERATIONS.map((entry) => parseOperations([entry])[0] as Operation).filter(
                  Boolean,
              );

    const disk = new Array<boolean>(blockCount).fill(false);
    const extents: Array<Extent | null> = [];
    let scanStart = -1;
    let scanLength = 0;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = disk.map((used, index) => {
            const owner = extents.findIndex(
                (extent) => extent && index >= extent.start && index < extent.start + extent.length,
            );
            const scanning = index >= scanStart && index < scanStart + scanLength;
            let state: EntityState = used ? "sorted" : "idle";
            if (scanning) state = "comparing";
            return {
                id: `block-${index}`,
                type: "cell" as const,
                label: used ? `${owner}` : "-",
                value: used ? owner : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, used, owner },
            };
        });
        const live = extents.filter((extent): extent is Extent => extent !== null);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                blocks: blockCount,
                extentTable: live.map((extent) => `${extent.start}+${extent.length}`),
                usedBlocks: live.reduce((sum, extent) => sum + extent.length, 0),
                freeBlocks: disk.filter((used) => !used).length,
                freeRuns: freeRuns(disk),
                ...extra,
            },
        };
    };

    yield snap(`Initialize ${blockCount} free blocks and an empty extent table.`, 0);

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const operation = operations[opIndex] as Operation;
        scanStart = -1;
        scanLength = 0;
        yield snap(
            operation.kind === "alloc"
                ? `Operation ${opIndex}: allocate ${operation.amount} block(s).`
                : `Operation ${opIndex}: free extent ${operation.amount}.`,
            1,
            { operation: opIndex },
        );

        if (operation.kind === "alloc") {
            const wanted = operation.amount;
            let found = -1;
            for (let start = 0; start + wanted <= blockCount && found < 0; start += 1) {
                scanStart = start;
                scanLength = wanted;
                let fits = true;
                for (let offset = 0; offset < wanted; offset += 1) {
                    if (disk[start + offset]) {
                        fits = false;
                        break;
                    }
                }
                if (fits) found = start;
            }
            scanStart = found;
            scanLength = found < 0 ? 0 : wanted;
            yield snap(
                found < 0
                    ? `No contiguous run of ${wanted} free block(s) exists.`
                    : `First fit found a run at blocks ${found}..${found + wanted - 1}.`,
                1,
                { requested: wanted, foundAt: found },
            );
            if (found >= 0) {
                for (let offset = 0; offset < wanted; offset += 1) disk[found + offset] = true;
                extents.push({ start: found, length: wanted });
                yield snap(
                    `Record extent ${extents.length - 1} = (${found}, ${wanted}) and mark its blocks used.`,
                    1,
                    {
                        extent: extents.length - 1,
                    },
                );
            } else {
                yield snap(
                    `The allocation of ${wanted} block(s) cannot be satisfied; the file is unchanged.`,
                    1,
                    {
                        failed: true,
                    },
                );
            }
        } else {
            const target = operation.amount;
            const extent = extents[target];
            if (extent) {
                for (let offset = 0; offset < extent.length; offset += 1)
                    disk[extent.start + offset] = false;
                extents[target] = null;
                yield snap(
                    `Clear extent ${target} = (${extent.start}, ${extent.length}) and release its blocks.`,
                    2,
                    {
                        freed: target,
                    },
                );
            } else {
                yield snap(`Extent ${target} is already empty; nothing to release.`, 2, {
                    freed: target,
                });
            }
        }

        yield snap(`Merge adjacent free blocks: ${freeRuns(disk).join(", ") || "none"}.`, 3);
        const live = extents.filter((extent): extent is Extent => extent !== null);
        yield snap(
            `Extent table now holds ${live.length} run(s) over ${live.reduce((sum, extent) => sum + extent.length, 0)} block(s).`,
            4,
        );
    }

    const live = extents.filter((extent): extent is Extent => extent !== null);
    scanStart = -1;
    scanLength = 0;
    yield snap(
        `Done: ${live.length} extent(s), ${live.reduce((sum, extent) => sum + extent.length, 0)} used block(s), ${freeRuns(disk).length} free run(s).`,
        5,
        { fragmentation: freeRuns(disk).length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Storing a file as a list of single blocks costs one pointer per block and scatters a sequential read across the disk. An extent says 'these many blocks starting here', so one table entry covers a whole run and the read head stays put. Allocation becomes a search for a long enough free run, and freeing becomes returning a run to the pool.",
        invariants: [
            "Every live extent lies inside the disk and its blocks are marked used.",
            "No two live extents overlap.",
            "The number of used blocks equals the sum of the extent lengths.",
            "The free runs plus the used blocks partition the disk.",
        ],
        correctness:
            "First fit only records a run after checking every block in it is free, so the new extent is disjoint from all existing ones and its bitmap matches. Freeing clears exactly the blocks of that extent, and the bitmap stays the union of all live extents. Merging free runs is a bookkeeping step over that same bitmap, so it cannot lose or invent space. By induction the bitmap always equals the union of the live extents.",
        complexityRationale:
            "Finding a run scans up to N blocks for each allocation, and rebuilding the free-run summary scans N blocks per operation, so P operations cost O(P·N). The bitmap and the extent table together hold O(N) entries.",
        uses: [
            "File systems that store files as extents (ext4, XFS, NTFS)",
            "Space allocation in log-structured and copy-on-write storage",
            "Teaching fragmentation and first-fit versus best-fit",
        ],
        references: [
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on file-system implementation",
            "Tanenbaum and Bos, Modern Operating Systems, Chapter on file systems",
            "R. H. Arpaci-Dusseau and A. C. Arpaci-Dusseau, Operating Systems: Three Easy Pieces, file systems section",
        ],
        workedExample:
            "With 16 blocks, allocating 6 then 5 fills 0-5 and 6-10. Freeing extent 0 makes 0-5 free again. A request for 8 blocks then fails because the longest free run is 6, which shows external fragmentation. Freeing extent 1 merges everything into one run, and the next request for 7 blocks succeeds at 0.",
    },
    id: "extent-allocation",
    name: "Extent-Based File Allocation",
    category: "operating-systems",
    complexity: { time: "O(P·N)", space: "O(N)" },
    defaultInput: { blocks: 16, operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the disk bitmap and the empty extent table",
        "for each operation; if the operation allocates n blocks, scan for a run of n free blocks; if a run is found, record the extent and mark its blocks used; otherwise report that the request cannot be satisfied",
        "if the operation frees extent e, clear its entry and release the blocks",
        "merge adjacent free blocks back into the free space",
        "update the extent table and the free-block count",
        "done: report the extent table and the fragmentation",
    ],
};

export default module;
