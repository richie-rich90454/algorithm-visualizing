/**
 * fat-file-allocation.ts - File Allocation Table
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The File Allocation Table (FAT) file system keeps one entry per disk
 * cluster. An entry is either free, end-of-chain, or a pointer to the next
 * cluster of the same file, so a file is a linked list threaded through the
 * table and the directory only stores its first cluster. Reading a file means
 * following pointers; deleting it means walking the chain and marking every
 * cluster free. Because the table is small enough to stay cached, following a
 * chain is fast, and freed clusters are immediately reusable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P · N) for P operations over N clusters
 *   Space: O(N) for the table plus one entry per file
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the FAT: "." free, "E" end-of-chain, or the next cluster index.
 *   - Row 1 is the data area: the owning file's letter, or "." when free.
 *   - Row 2 is the directory: name and first cluster, or "-" when empty.
 *   - The cluster being linked or freed is YELLOW (comparing) or RED (error).
 *   - meta carries the FAT, the directory, the owners, and the free count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const FREE = -1;
const END = -2;

interface Operation {
    kind: "create" | "delete";
    name: string;
    size: number;
}

interface DirEntry {
    name: string;
    start: number;
}

const DEFAULT_OPERATIONS = ["create:A:3", "create:B:2", "delete:A", "create:C:4"];

function parseOperations(value: unknown): Operation[] {
    if (!Array.isArray(value)) return [];
    const operations: Operation[] = [];
    for (const entry of value) {
        if (typeof entry !== "string") continue;
        const [head = "", name = "", sizeText = ""] = entry.split(":");
        if (head === "create" && name.length > 0) {
            const size = Math.max(1, Math.min(8, Math.floor(Number(sizeText))));
            if (Number.isFinite(size))
                operations.push({ kind: "create", name: name.slice(0, 1).toUpperCase(), size });
        } else if (head === "delete" && name.length > 0) {
            operations.push({ kind: "delete", name: name.slice(0, 1).toUpperCase(), size: 0 });
        }
    }
    return operations;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { blocks?: unknown; operations?: unknown } | null) ?? {};
    const blocks = Number.isFinite(task.blocks)
        ? Math.max(6, Math.min(32, Math.floor(Number(task.blocks))))
        : 12;
    const parsed = parseOperations(task.operations);
    const operations = parsed.length > 0 ? parsed : parseOperations(DEFAULT_OPERATIONS);

    const fat = new Array<number>(blocks).fill(FREE);
    const directory: Array<DirEntry | null> = new Array<DirEntry | null>(operations.length).fill(
        null,
    );
    let currentCluster = -1;
    let currentName = "";
    let freeing = false;
    let step = 0;

    const chains = (): Map<string, number[]> => {
        const result = new Map<string, number[]>();
        for (const entry of directory) {
            if (!entry) continue;
            const chain: number[] = [];
            const seen = new Set<number>();
            let cursor = entry.start;
            while (cursor >= 0 && cursor < blocks && !seen.has(cursor)) {
                seen.add(cursor);
                chain.push(cursor);
                const next = fat[cursor] ?? FREE;
                if (next === END || next === FREE) break;
                cursor = next;
            }
            result.set(entry.name, chain);
        }
        return result;
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const owners = new Map<number, string>();
        for (const [name, chain] of chains())
            for (const cluster of chain) owners.set(cluster, name);
        const entities: VisualEntity[] = [];
        fat.forEach((value, index) => {
            const label = value === FREE ? "." : value === END ? "E" : String(value);
            const state: EntityState =
                index === currentCluster
                    ? freeing
                        ? "error"
                        : "comparing"
                    : value !== FREE
                      ? "sorted"
                      : "idle";
            entities.push({
                id: `fat-${index}`,
                type: "cell" as const,
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, fat: value },
            });
        });
        fat.forEach((value, index) => {
            const owner = owners.get(index) ?? "";
            const state: EntityState =
                index === currentCluster
                    ? freeing
                        ? "error"
                        : "comparing"
                    : owner
                      ? "sorted"
                      : "idle";
            entities.push({
                id: `data-${index}`,
                type: "cell" as const,
                label: owner || ".",
                value: owner,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, owner },
            });
        });
        directory.forEach((entry, index) => {
            const state: EntityState =
                entry?.name === currentName ? "comparing" : entry ? "sorted" : "idle";
            entities.push({
                id: `dir-${index}`,
                type: "cell" as const,
                label: entry ? `${entry.name}->${entry.start}` : "-",
                value: entry ? entry.start : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 2,
                    col: index,
                    name: entry?.name ?? "",
                    start: entry?.start ?? -1,
                },
            });
        });
        const live = [...directory].filter((entry): entry is DirEntry => entry !== null);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                blocks,
                fat: [...fat],
                directory: Object.fromEntries(live.map((entry) => [entry.name, entry.start])),
                chains: Object.fromEntries([...chains()].map(([name, chain]) => [name, chain])),
                owners: [...owners.entries()].map(([cluster, name]) => `${cluster}:${name}`),
                free: fat.filter((value) => value === FREE).length,
                ...extra,
            },
        };
    };

    yield frame(`Read ${blocks} cluster(s) and ${operations.length} operation(s).`, 0);
    yield frame("Initialize every FAT entry to free and the directory to empty.", 1);

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const operation = operations[opIndex] as Operation;
        currentName = operation.name;
        currentCluster = -1;
        freeing = false;
        yield frame(
            operation.kind === "create"
                ? `Operation ${opIndex}: create file ${operation.name} with ${operation.size} cluster(s).`
                : `Operation ${opIndex}: delete file ${operation.name}.`,
            2,
            { operation: opIndex },
        );

        if (operation.kind === "create") {
            const freeCount = fat.filter((value) => value === FREE).length;
            if (freeCount < operation.size) {
                yield frame(
                    `Not enough free clusters for ${operation.name}; the file is not created.`,
                    3,
                    {
                        failed: true,
                    },
                );
                continue;
            }
            let previous = -1;
            let start = -1;
            for (let count = 0; count < operation.size; count += 1) {
                const cluster = fat.findIndex((value) => value === FREE);
                fat[cluster] = END;
                if (previous >= 0) fat[previous] = cluster;
                else start = cluster;
                currentCluster = cluster;
                yield frame(`Append cluster ${cluster} to ${operation.name}.`, 3, {
                    file: operation.name,
                    cluster,
                });
                yield frame(
                    previous >= 0
                        ? `Link cluster ${previous} to ${cluster}.`
                        : `Directory entry for ${operation.name} starts at ${cluster}.`,
                    4,
                    { file: operation.name, cluster, previous },
                );
                previous = cluster;
            }
            const slot = directory.findIndex((entry) => entry === null);
            if (slot >= 0) directory[slot] = { name: operation.name, start };
            yield frame(
                `Set the last cluster to end-of-chain and record ${operation.name} -> ${start}.`,
                5,
                { file: operation.name, start },
            );
        } else {
            const slot = directory.findIndex((entry) => entry?.name === operation.name);
            if (slot < 0) {
                yield frame(
                    `File ${operation.name} is not in the directory; nothing to delete.`,
                    6,
                );
                continue;
            }
            const entry = directory[slot] as DirEntry;
            const chain: number[] = [];
            const seen = new Set<number>();
            let cursor = entry.start;
            while (cursor >= 0 && cursor < blocks && !seen.has(cursor)) {
                seen.add(cursor);
                chain.push(cursor);
                const next = fat[cursor] ?? FREE;
                if (next === END || next === FREE) break;
                cursor = next;
            }
            freeing = true;
            yield frame(`Walk ${operation.name}'s chain: ${chain.join(" -> ")}.`, 6, { chain });
            for (const cluster of chain) {
                fat[cluster] = FREE;
                currentCluster = cluster;
                yield frame(`Free cluster ${cluster} of ${operation.name}.`, 7, {
                    file: operation.name,
                    cluster,
                });
            }
            directory[slot] = null;
            yield frame(`Remove the directory entry for ${operation.name}.`, 8, {
                file: operation.name,
            });
        }
    }

    currentCluster = -1;
    currentName = "";
    freeing = false;
    const live = [...directory].filter((entry): entry is DirEntry => entry !== null);
    yield frame(
        `Done: ${live.length} file(s) using ${blocks - fat.filter((value) => value === FREE).length} cluster(s).`,
        9,
        { files: live.length, used: blocks - fat.filter((value) => value === FREE).length },
    );
}

const module: AlgorithmModule = {
    id: "fat-file-allocation",
    name: "File Allocation Table",
    category: "operating-systems",
    complexity: { time: "O(P·N)", space: "O(N)" },
    defaultInput: { blocks: 12, operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the disk size and the operation list",
        "initialize every FAT entry to free and the directory to empty",
        "for each operation",
        "  create: find the next free cluster and append it to the file chain",
        "  set the previous cluster to point here, or the directory to this start",
        "  set the last cluster to end-of-chain and record the directory entry",
        "  delete: walk the file chain from its directory entry",
        "  mark each cluster free and clear its FAT entry",
        "  remove the directory entry",
        "done: report the FAT, the directory, and the cluster owners",
    ],
    education: {
        intuition:
            "A file does not need to be contiguous. The FAT is a single array indexed by cluster, and each entry says where the file continues, which turns a file into a linked list. The directory only needs the first link. Allocation is finding a free entry, and deletion is chasing pointers to the end and clearing them, so space returns to the pool immediately even when it is fragmented.",
        invariants: [
            "Every non-free FAT entry is either end-of-chain or a valid cluster index.",
            "A cluster belongs to at most one file chain.",
            "Following a chain from any directory entry reaches end-of-chain without repeating a cluster.",
            "The number of clusters used by files plus the number of free entries equals the disk size.",
        ],
        correctness:
            "During creation each new cluster is taken from the free set and the previous one is pointed at it, so the directory start heads a chain that contains exactly the allocated clusters and ends at END. Because a cluster is marked END as soon as it is taken, the next search cannot hand it out twice, so chains stay disjoint. Deletion walks the same chain under a visited set and marks exactly those clusters free, after which no entry points into them and the space is reusable. By induction over the operations the FAT always represents the directory's files.",
        complexityRationale:
            "Each allocation scans the FAT for a free entry and each deletion walks one chain, so a single operation costs O(N), and P operations cost O(P·N). The FAT and data arrays each hold N entries, and the directory holds one entry per file.",
        uses: [
            "SD cards and USB sticks with FAT32 or exFAT",
            "Embedded firmware with a tiny file system",
            "Teaching linked allocation and fragmentation",
            "Recovering deleted files, since data survives until overwritten",
        ],
        references: [
            "Microsoft, FAT: General Overview of On-Disk Format, 2000",
            "A. Silberschatz, P. Galvin, G. Gagne, Operating System Concepts, Chapter on file-system implementation",
            "R. Arpaci-Dusseau and A. Arpaci-Dusseau, Operating Systems: Three Easy Pieces, file-system chapters",
        ],
        workedExample:
            "On 12 clusters, A takes 0, 1, 2 and B takes 3, 4. Deleting A frees 0, 1, 2, and the next four-cluster file C takes 0, 1, 2, then skips the occupied 3 and 4 to take 5. Its chain 0 -> 1 -> 2 -> 5 shows why the FAT handles fragmentation without moving data.",
    },
};

export default module;
