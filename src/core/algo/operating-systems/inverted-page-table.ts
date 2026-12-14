/**
 * inverted-page-table.ts - Inverted Page Table
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A conventional page table spends one entry per virtual page, which grows with
 * the address space of every process. An inverted page table stores exactly one
 * entry per physical frame: entry f records which (pid, virtual page) currently
 * lives in frame f. A hash table over (pid, virtual page) finds the frame, and
 * linear probing resolves collisions. A lookup hashes the pair, compares the
 * stored pid and page number, and either produces the physical address
 * (frame << offset bits | offset) or reports a page fault.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) expected per lookup, O(F) worst case with clustering
 *   Space: O(F) for the frame table and the hash slots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one entry per physical frame, labeled pid:page or "-".
 *   - Row 1 holds the hash slots, labeled with the frame they point to.
 *   - The probed slot is YELLOW (comparing); a match is GREEN (sorted);
 *     an empty slot that causes a fault is RED (error).
 *   - meta carries the frame table, the hash slots, the results, and the faults.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every installed mapping appears in exactly one frame entry.
 *   - Every occupied hash slot points to a frame with a matching key.
 *   - A lookup succeeds exactly when its key is installed.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Mapping {
    pid: number;
    vpn: number;
    frame: number;
}

interface Lookup {
    pid: number;
    vpn: number;
    offset: number;
}

interface Task {
    frames: number;
    offsetBits: number;
    mappings: Mapping[];
    lookups: Lookup[];
}

const DEFAULT_TASK: Task = {
    frames: 8,
    offsetBits: 4,
    mappings: [
        { pid: 1, vpn: 2, frame: 0 },
        { pid: 1, vpn: 5, frame: 1 },
        { pid: 2, vpn: 2, frame: 2 },
        { pid: 1, vpn: 7, frame: 3 },
        { pid: 3, vpn: 1, frame: 4 },
    ],
    lookups: [
        { pid: 1, vpn: 5, offset: 3 },
        { pid: 2, vpn: 2, offset: 10 },
        { pid: 1, vpn: 9, offset: 1 },
        { pid: 3, vpn: 1, offset: 15 },
    ],
};

function cloneDefaults(): Task {
    return {
        frames: DEFAULT_TASK.frames,
        offsetBits: DEFAULT_TASK.offsetBits,
        mappings: DEFAULT_TASK.mappings.map((entry) => ({ ...entry })),
        lookups: DEFAULT_TASK.lookups.map((entry) => ({ ...entry })),
    };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const frames = Number.isFinite(Number(task.frames))
        ? Math.max(2, Math.min(16, Math.trunc(Number(task.frames))))
        : DEFAULT_TASK.frames;
    const offsetBits = Number.isFinite(Number(task.offsetBits))
        ? Math.max(1, Math.min(8, Math.trunc(Number(task.offsetBits))))
        : DEFAULT_TASK.offsetBits;
    const mappings = Array.isArray(task.mappings)
        ? (task.mappings as Array<Partial<Mapping>>)
              .filter((entry) => entry && Number.isInteger(Number(entry.pid)) && Number.isInteger(Number(entry.vpn)))
              .map((entry) => ({
                  pid: Math.max(0, Math.trunc(Number(entry.pid))),
                  vpn: Math.max(0, Math.trunc(Number(entry.vpn))),
                  frame: Math.trunc(Number(entry.frame)),
              }))
              .filter((entry) => entry.frame >= 0 && entry.frame < frames)
              .slice(0, frames)
        : [];
    const lookups = Array.isArray(task.lookups)
        ? (task.lookups as Array<Partial<Lookup>>)
              .filter((entry) => entry && Number.isInteger(Number(entry.pid)) && Number.isInteger(Number(entry.vpn)))
              .map((entry) => ({
                  pid: Math.max(0, Math.trunc(Number(entry.pid))),
                  vpn: Math.max(0, Math.trunc(Number(entry.vpn))),
                  offset: Math.max(0, Math.trunc(Number(entry.offset) || 0)),
              }))
              .slice(0, 8)
        : [];
    return {
        frames,
        offsetBits,
        mappings: mappings.length > 0 ? mappings : DEFAULT_TASK.mappings.map((entry) => ({ ...entry })),
        lookups: lookups.length > 0 ? lookups : DEFAULT_TASK.lookups.map((entry) => ({ ...entry })),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { frames, offsetBits, mappings, lookups } = normalize(input);
    const frameTable: Array<Mapping | null> = Array.from({ length: frames }, () => null);
    const slots: number[] = Array.from({ length: frames }, () => -1);
    const results: string[] = [];
    let faults = 0;
    let currentSlot = -1;
    let matchedFrame = -1;
    let currentLookup: Lookup | null = null;
    let step = 0;

    const hash = (pid: number, vpn: number): number => (pid * 31 + vpn) % frames;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        frameTable.forEach((entry, index) => {
            const state: EntityState =
                index === matchedFrame ? "sorted" : index === currentSlot ? "comparing" : entry ? "idle" : "unvisited";
            entities.push({
                id: `frame-${index}`,
                type: "cell",
                label: entry ? `${entry.pid}:${entry.vpn}` : "-",
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, pid: entry?.pid ?? -1, vpn: entry?.vpn ?? -1 },
            });
        });
        slots.forEach((target, index) => {
            const state: EntityState =
                index === currentSlot
                    ? frameTable[target] && currentLookup && frameTable[target]!.pid === currentLookup.pid && frameTable[target]!.vpn === currentLookup.vpn
                        ? "sorted"
                        : "comparing"
                    : target >= 0
                      ? "idle"
                      : "unvisited";
            entities.push({
                id: `slot-${index}`,
                type: "cell",
                label: target >= 0 ? String(target) : "-",
                value: target,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, target },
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
                frames: frames,
                frameTable: frameTable.map((entry) => (entry ? `${entry.pid}:${entry.vpn}` : null)),
                slots: [...slots],
                results: [...results],
                faults,
                ...extra,
            },
        };
    };

    yield frame(`Read ${frames} physical frame(s), ${mappings.length} mapping(s), and ${lookups.length} lookup(s).`, 0);
    yield frame("Allocate one empty table entry per physical frame.", 1);

    for (const mapping of mappings) {
        frameTable[mapping.frame] = { pid: mapping.pid, vpn: mapping.vpn, frame: mapping.frame };
        matchedFrame = mapping.frame;
        yield frame(`Store (pid ${mapping.pid}, page ${mapping.vpn}) in frame ${mapping.frame}.`, 2);
    }
    matchedFrame = -1;

    for (const mapping of mappings) {
        let slot = hash(mapping.pid, mapping.vpn);
        while (slots[slot] !== -1) slot = (slot + 1) % frames;
        slots[slot] = mapping.frame;
        currentSlot = slot;
        yield frame(`Hash (${mapping.pid}, ${mapping.vpn}) to slot ${slot} and point it at frame ${mapping.frame}.`, 3);
    }
    currentSlot = -1;

    for (const lookup of lookups) {
        currentLookup = lookup;
        const offsetMask = (1 << offsetBits) - 1;
        const offset = lookup.offset & offsetMask;
        let slot = hash(lookup.pid, lookup.vpn);
        yield frame(`Lookup (pid ${lookup.pid}, page ${lookup.vpn}, offset ${offset}): start at slot ${slot}.`, 4);

        let probes = 0;
        let resolved = false;
        while (probes < frames) {
            currentSlot = slot;
            const target = slots[slot] ?? -1;
            if (target === -1) {
                yield frame(`Slot ${slot} is empty, so the page is not resident.`, 7);
                break;
            }
            const entry = frameTable[target] as Mapping;
            if (entry.pid === lookup.pid && entry.vpn === lookup.vpn) {
                matchedFrame = target;
                const physical = (target << offsetBits) | offset;
                results.push(`${lookup.pid}:${lookup.vpn}@${offset} -> 0x${physical.toString(16)}`);
                yield frame(`Slot ${slot} points to frame ${target}, which matches (${lookup.pid}, ${lookup.vpn}).`, 6, {
                    physical,
                });
                resolved = true;
                break;
            }
            yield frame(
                `Slot ${slot} holds (${entry.pid}, ${entry.vpn}), not (${lookup.pid}, ${lookup.vpn}); probe the next slot.`,
                5,
            );
            slot = (slot + 1) % frames;
            probes += 1;
        }

        if (!resolved) {
            faults += 1;
            results.push(`${lookup.pid}:${lookup.vpn}@${offset} -> fault`);
            yield frame(`No frame holds (${lookup.pid}, ${lookup.vpn}); report a page fault.`, 7);
        }
        matchedFrame = -1;
        currentSlot = -1;
    }
    currentLookup = null;

    yield frame(`Done: ${results.length - faults} translation(s) and ${faults} fault(s).`, 8, {
        translated: results.length - faults,
    });
}

const module: AlgorithmModule = {
    id: "inverted-page-table",
    name: "Inverted Page Table",
    category: "operating-systems",
    complexity: { time: "O(1) expected", space: "O(F)" },
    defaultInput: cloneDefaults(),
    visualType: "grid",
    run,
    pseudocode: [
        "read the frame count, the mappings, and the lookups",
        "allocate one table entry per physical frame, all empty",
        "for each mapping (pid, vpn, frame): store it in entry frame",
        "hash (pid, vpn) to a slot and insert the frame with linear probing",
        "for each lookup (pid, vpn, offset): compute its hash slot",
        "probe: compare the stored pid and vpn with the lookup",
        "if they match, translate: frame shifted by offset bits, OR the offset",
        "if the slot is empty, report a page fault; if it holds another page, probe the next slot",
        "done: report each translation or fault",
    ],
    education: {
        intuition:
            "Instead of one page-table entry per virtual page, keep one entry per physical frame and ask the reverse question: which process page is in this frame? A hash table over (pid, page) answers that quickly. Collisions are handled by walking to the next slot, exactly like an open-addressing hash table.",
        invariants: [
            "Frame entry f describes the page currently resident in frame f.",
            "Every occupied hash slot points to a frame whose key matches that slot's key.",
            "A lookup succeeds exactly when its (pid, vpn) is installed.",
            "A failed probe ends at an empty slot or after F probes.",
        ],
        correctness:
            "Insertion places each key in a frame entry and links it from the first free slot on its probe sequence, so the key is reachable. On lookup, the probe sequence visits the same slots in the same order; if the key is present, the probe stops at its slot before any empty slot, because the table never leaves a hole in a probe sequence. If an empty slot is reached first, linear probing guarantees the key was never inserted, so the fault is correct. A match identifies the frame, and shifting by the offset bits followed by OR-ing the offset reconstructs the physical address.",
        complexityRationale:
            "With a load factor at most one and a hash that spreads keys, the expected probe count is constant. In the worst case all F slots are occupied and a lookup scans F entries. The frame table and the slot array each hold F entries, so space is O(F).",
        uses: [
            "Memory translation on architectures with one table per physical frame",
            "Reducing page-table memory for large sparse address spaces",
            "Teaching hashing and the difference between virtual and physical indexing",
            "Modeling reverse mapping for page migration and memory reclamation",
        ],
        references: [
            "A. Silberschatz, P. B. Galvin, G. Gagne, Operating Systems Concepts, Chapter 9",
            "R. H. Arpaci-Dusseau and A. C. Arpaci-Dusseau, Operating Systems: Three Easy Pieces, Chapter 20",
            "J. L. Hennessy and D. A. Patterson, Computer Architecture: A Quantitative Approach, Chapter 2",
        ],
        workedExample:
            "With 8 frames, key (1, 5) hashes to slot 4 and is installed in frame 1. Key (1, 7) hashes to slot 6 and key (3, 1) also hashes to 6, so the second one probes to slot 7. A lookup of (3, 1) starts at slot 6, sees frame 3 holding (1, 7), probes to slot 7, finds frame 4, and with offset 15 produces 4 * 16 + 15 = 79 = 0x4f.",
    },
};

export default module;
