/**
 * tlb-shootdown.ts - TLB Shootdown
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each CPU caches recent virtual-to-physical translations in its translation
 * lookaside buffer (TLB). When the kernel unmaps a page it must make every
 * cached copy disappear before the physical frame can be reused, otherwise a
 * remote CPU could keep translating the stale virtual address to memory that
 * now belongs to someone else. The unmap is therefore a small distributed
 * protocol:
 *
 *   1. the initiator removes the page from the page table,
 *   2. it sends an inter-processor interrupt to every CPU that may hold it,
 *   3. each target invalidates the entry and acknowledges,
 *   4. only after every acknowledgment may the frame be reused.
 *
 * A TLB miss walks the page table and refills the buffer (FIFO replacement);
 * an access to an unmapped page faults.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(operations · (CPUs + TLB size))
 *   Space: O(CPUs · TLB size + pages)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per CPU holds its TLB slots; the last row is the page table.
 *   - TLB entries hold "page:frame"; the page table holds one cell per page.
 *   - A stale entry awaiting invalidation is RED (error).
 *   - The CPU or page being touched is YELLOW (comparing).
 *   - meta carries the TLBs, the page table, pending acknowledgments, and the
 *     access log.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Operation = { op: "map" | "unmap" | "access"; page: number; frame?: number; cpu?: number };

interface Task {
    cpus: number;
    tlbSize: number;
    operations: Operation[];
}

const DEFAULT_OPERATIONS: Operation[] = [
    { op: "map", page: 1, frame: 10 },
    { op: "access", page: 1, cpu: 0 },
    { op: "access", page: 1, cpu: 1 },
    { op: "unmap", page: 1 },
    { op: "access", page: 1, cpu: 0 },
    { op: "map", page: 2, frame: 20 },
    { op: "access", page: 2, cpu: 2 },
    { op: "access", page: 2, cpu: 0 },
    { op: "access", page: 2, cpu: 2 },
    { op: "unmap", page: 2 },
    { op: "access", page: 2, cpu: 2 },
];

const DEFAULT_TASK: Task = { cpus: 3, tlbSize: 2, operations: DEFAULT_OPERATIONS };

interface TlbEntry {
    page: number;
    frame: number;
}

interface AccessRecord {
    cpu: number;
    page: number;
    frame: number | null;
    source: "tlb" | "walk" | "fault";
}

function normalizeOperations(value: unknown): Operation[] {
    if (!Array.isArray(value)) return DEFAULT_OPERATIONS.map((operation) => ({ ...operation }));
    const operations: Operation[] = [];
    for (const entry of value as Array<Record<string, unknown>>) {
        const op = entry.op;
        if (op !== "map" && op !== "unmap" && op !== "access") continue;
        const page = Number.isFinite(entry.page)
            ? Math.max(0, Math.min(7, Math.floor(Number(entry.page))))
            : 0;
        const frame = Number.isFinite(entry.frame)
            ? Math.max(0, Math.floor(Number(entry.frame)))
            : page + 10;
        const cpu = Number.isFinite(entry.cpu) ? Math.max(0, Math.floor(Number(entry.cpu))) : 0;
        operations.push({
            op,
            page,
            frame: op === "map" ? frame : undefined,
            cpu: op === "access" ? cpu : undefined,
        });
    }
    return operations.length > 0
        ? operations.slice(0, 24)
        : DEFAULT_OPERATIONS.map((operation) => ({ ...operation }));
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const cpus = Number.isFinite(task.cpus)
        ? Math.max(1, Math.min(4, Math.floor(Number(task.cpus))))
        : DEFAULT_TASK.cpus;
    const tlbSize = Number.isFinite(task.tlbSize)
        ? Math.max(1, Math.min(4, Math.floor(Number(task.tlbSize))))
        : DEFAULT_TASK.tlbSize;
    return { cpus, tlbSize, operations: normalizeOperations(task.operations) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { cpus, tlbSize, operations } = normalize(input);
    for (const operation of operations) {
        if (operation.cpu !== undefined && operation.cpu >= cpus) operation.cpu = cpus - 1;
    }
    const pageTable = new Map<number, number>();
    const tlbs: TlbEntry[][] = Array.from({ length: cpus }, () => []);
    const accessLog: AccessRecord[] = [];
    const pages = new Set<number>();
    for (const operation of operations) pages.add(operation.page);
    const pageList = [...pages].sort((a, b) => a - b);
    const cols = Math.max(tlbSize, pageList.length, 1);

    let stalePage: number | null = null;
    const pending: number[] = [];
    let shootdowns = 0;
    let currentCpu = -1;
    let currentPage = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        tlbs.forEach((tlb, cpu) => {
            for (let slot = 0; slot < tlbSize; slot += 1) {
                const entry = tlb[slot];
                const stale =
                    entry !== undefined && entry.page === stalePage && pending.includes(cpu);
                let state: EntityState = entry ? "visited" : "idle";
                if (stale) state = "error";
                else if (cpu === currentCpu && entry !== undefined && entry.page === currentPage)
                    state = "comparing";
                entities.push({
                    id: `tlb-${cpu}-${slot}`,
                    type: "cell",
                    label: entry ? `${entry.page}:${entry.frame}${stale ? "!" : ""}` : "-",
                    value: entry ? entry.frame : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        kind: "tlb",
                        row: cpu,
                        col: slot,
                        page: entry?.page ?? -1,
                        frame: entry?.frame ?? -1,
                        stale,
                    },
                });
            }
        });
        pageList.forEach((page, col) => {
            const mapped = pageTable.get(page);
            entities.push({
                id: `pt-${page}`,
                type: "cell",
                label: mapped === undefined ? `${page}:x` : `${page}:${mapped}`,
                value: mapped ?? -1,
                state: (mapped === undefined
                    ? "error"
                    : page === currentPage
                      ? "comparing"
                      : "active") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "page-table", row: cpus, col, page, frame: mapped ?? -1 },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: cpus + 1,
                cols,
                cpus,
                tlbSize,
                pageTable: Object.fromEntries(
                    pageList.map((page) => [String(page), pageTable.get(page) ?? -1]),
                ),
                tlbs: tlbs.map((tlb) => tlb.map((entry) => `${entry.page}:${entry.frame}`)),
                stalePage: stalePage ?? -1,
                pendingAcks: [...pending],
                shootdowns,
                accessLog: accessLog.map((record) => ({ ...record })),
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${cpus} CPU(s), ${tlbSize} TLB slot(s) each, and ${operations.length} operation(s).`,
        0,
    );

    for (let index = 0; index < operations.length; index += 1) {
        const operation = operations[index] as Operation;
        const page = operation.page;
        currentPage = page;
        currentCpu = operation.cpu ?? -1;
        yield frame(
            `Operation ${index + 1}: ${operation.op} page ${page}${operation.cpu !== undefined ? ` on CPU ${operation.cpu}` : ""}.`,
            1,
            {
                operation: operation.op,
                page,
            },
        );

        if (operation.op === "map") {
            const frameNumber = operation.frame ?? page + 10;
            pageTable.set(page, frameNumber);
            yield frame(`Install page ${page} -> frame ${frameNumber} in the page table.`, 1, {
                page,
                frame: frameNumber,
            });
            continue;
        }

        if (operation.op === "unmap") {
            const previous = pageTable.get(page);
            pageTable.delete(page);
            yield frame(
                previous === undefined
                    ? `Page ${page} is not mapped; remove nothing from the page table.`
                    : `Remove page ${page} (frame ${previous}) from the page table.`,
                1,
                { page, previous: previous ?? -1 },
            );

            stalePage = page;
            pending.length = 0;
            tlbs.forEach((tlb, cpu) => {
                if (tlb.some((entry) => entry.page === page)) pending.push(cpu);
            });
            yield frame(
                pending.length > 0
                    ? `Mark ${pending.length} cached copy(ies) of page ${page} stale and send invalidation to CPU ${pending.join(", ")}.`
                    : `No CPU caches page ${page}; no invalidation is needed.`,
                1,
                { page, targets: [...pending] },
            );

            if (pending.length === 0) {
                yield frame(`Nothing to invalidate for page ${page}.`, 2, { page });
                yield frame(
                    `No acknowledgments are pending; frame ${previous ?? -1} may be reused.`,
                    3,
                    {
                        page,
                        remainingAcks: 0,
                    },
                );
            }
            while (pending.length > 0) {
                const cpu = pending[0] as number;
                const tlb = tlbs[cpu] as TlbEntry[];
                const at = tlb.findIndex((entry) => entry.page === page);
                if (at >= 0) tlb.splice(at, 1);
                yield frame(`CPU ${cpu} invalidates page ${page} from its TLB.`, 2, { page, cpu });
                pending.shift();
                yield frame(
                    pending.length > 0
                        ? `CPU ${cpu} acknowledges; still waiting for CPU ${pending.join(", ")}.`
                        : `CPU ${cpu} acknowledges; every target has replied, so frame ${previous ?? -1} may be reused.`,
                    3,
                    { page, cpu, remainingAcks: pending.length },
                );
            }
            shootdowns += 1;
            stalePage = null;
            currentCpu = -1;
            continue;
        }

        const cpu = operation.cpu ?? 0;
        const tlb = tlbs[cpu] as TlbEntry[];
        const cached = tlb.find((entry) => entry.page === page);
        if (cached) {
            accessLog.push({ cpu, page, frame: cached.frame, source: "tlb" });
            yield frame(`CPU ${cpu} hits page ${page} in its TLB: frame ${cached.frame}.`, 4, {
                cpu,
                page,
                source: "tlb",
                frame: cached.frame,
            });
        } else if (pageTable.has(page)) {
            const frameNumber = pageTable.get(page) as number;
            if (tlb.length >= tlbSize) tlb.shift();
            tlb.push({ page, frame: frameNumber });
            accessLog.push({ cpu, page, frame: frameNumber, source: "walk" });
            yield frame(
                `CPU ${cpu} misses; walk the page table, load page ${page} -> frame ${frameNumber}.`,
                4,
                {
                    cpu,
                    page,
                    source: "walk",
                    frame: frameNumber,
                },
            );
        } else {
            accessLog.push({ cpu, page, frame: null, source: "fault" });
            yield frame(`CPU ${cpu} accesses unmapped page ${page}: page fault.`, 4, {
                cpu,
                page,
                source: "fault",
            });
        }
    }

    currentCpu = -1;
    currentPage = -1;
    yield frame(
        `Done: ${shootdowns} shootdown(s), ${accessLog.length} access(es); the page table and every TLB are consistent.`,
        5,
        { shootdowns, accesses: accessLog.length },
    );
}

const module: AlgorithmModule = {
    id: "tlb-shootdown",
    name: "TLB Shootdown",
    category: "operating-systems",
    complexity: { time: "O(operations · (CPUs + TLB size))", space: "O(CPUs · TLB size + pages)" },
    defaultInput: {
        cpus: DEFAULT_TASK.cpus,
        tlbSize: DEFAULT_TASK.tlbSize,
        operations: DEFAULT_OPERATIONS.map((operation) => ({ ...operation })),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the CPU count, the TLB size, and the operation script",
        "for each operation in order;   if it is a map, install the page-to-frame entry;   if it is an unmap, remove the page from the page table;   if it is an unmap, mark every cached copy stale and send an invalidation",
        "  each target CPU invalidates the page from its TLB",
        "  when every target acknowledges, the frame may be reused",
        "  if it is an access, serve it from the TLB or walk the page table",
        "done: report the TLB states, the page table, and the access log",
    ],
    education: {
        intuition:
            "A TLB is a per-core cache of address translations, and caches go stale when the page table changes. Unmapping a page is easy on the CPU doing it, but other cores may still hold the old translation and could read or write a frame that has been handed to someone else. The shootdown is the barrier that collects their acknowledgments before the frame is freed.",
        invariants: [
            "A frame is reused only after every CPU that cached its translation has acknowledged the invalidation.",
            "The page table is the source of truth; a TLB entry is valid only for a page still mapped the same way.",
            "An access to an unmapped page always faults, never returning a stale frame.",
            "Each CPU's TLB holds at most tlbSize entries, evicting the oldest on a miss.",
        ],
        correctness:
            "Before the unmap the page table and every TLB agree on the translation. The initiator removes the page-table entry first, so any new walk already faults, and then marks the cached copies stale and waits. A CPU cannot serve a stale entry after acknowledging because invalidation removes it, and the frame is not reused until every target has acknowledged. Therefore no access after the unmap can observe the old frame, which is exactly the safety property a shootdown must provide.",
        complexityRationale:
            "Each operation scans at most CPUs TLB lists of size tlbSize, and each shootdown visits each target once, so the total work is linear in the number of operations times the per-CPU state. The TLBs and the page table need one entry per CPU slot and per distinct page.",
        uses: [
            "Freeing a page after munmap or process exit on multicore machines",
            "Changing permissions with mprotect",
            "Kernel page-table updates during memory hotplug",
            "Teaching the cost of cache coherence protocols",
        ],
        references: [
            "A. Silberschatz, P. Galvin, G. Gagne, Operating System Concepts, virtual memory chapters",
            "P. E. McKenney, Is Parallel Programming Hard, And, If So, What Can You Do About It?, kernel synchronization chapters",
            "D. Bovet and M. Cesati, Understanding the Linux Kernel, memory management chapters",
        ],
        workedExample:
            "With three CPUs and two slots, mapping page 1 to frame 10 and accessing it on CPU 0 and CPU 1 fills both TLBs. Unmapping page 1 removes it from the page table, marks the two cached copies stale, and waits for two acknowledgments. A later access on CPU 0 misses and faults because the page is gone. Mapping page 2 to frame 20 and accessing it on CPU 2 shows a second shootdown with a single target.",
    },
};

export default module;
