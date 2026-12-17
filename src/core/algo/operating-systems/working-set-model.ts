/**
 * working-set-model.ts - The Working-Set Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The working set of a process at time t is the set of pages it has referenced
 * in the last window references. Keeping exactly that set resident captures
 * the pages the process is actively using and lets everything else be
 * reclaimed. This module replays a reference string, counts a fault whenever
 * the requested page is not already resident, and evicts pages that have aged
 * out of the window.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * w) for m references and window w when evicting naively
 *   Space: O(w) for the resident pages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Top row: the reference string, with the current access highlighted.
 *   - Bottom row: one slot per distinct page, lit while it is resident.
 *   - Metadata carries the resident set, hit and fault counts, and the size.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface WorkingSetInput {
    window?: number;
    accesses?: number[];
}

interface WorkingSetSetup {
    window: number;
    accesses: number[];
    pages: number[];
}

/** Read and clamp the reference string and window. */
function normalize(input: unknown): WorkingSetSetup {
    const task = (input as WorkingSetInput | null) ?? {};
    const window = Math.max(1, Math.floor(task.window ?? 4));
    const accesses = Array.isArray(task.accesses)
        ? task.accesses.map((value) => Math.floor(Number(value) || 0)).slice(0, 32)
        : [1, 2, 3, 1, 4, 5, 1, 2, 3, 4, 5, 1];
    const pages = [...new Set(accesses)].sort((a, b) => a - b);
    return { window, accesses, pages };
}

/** Build the reference row and the resident-page row. */
function makeCells(
    accesses: number[],
    pages: number[],
    current: number,
    resident: Set<number>,
): VisualEntity[] {
    const entities: VisualEntity[] = accesses.map((page, index) => {
        const state: EntityState =
            index === current ? "comparing" : index < current ? "visited" : "unvisited";
        return {
            id: `ref-${index}`,
            type: "cell" as const,
            label: String(page),
            value: page,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, page },
        };
    });
    for (const page of pages) {
        entities.push({
            id: `resident-${page}`,
            type: "cell" as const,
            label: String(page),
            value: page,
            state: resident.has(page) ? "active" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: pages.indexOf(page), page, resident: resident.has(page) },
        });
    }
    return entities;
}

/** The working-set generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { window, accesses, pages } = normalize(input);
    const last = new Map<number, number>();
    let hits = 0;
    let faults = 0;
    let step = 0;

    const resident = (): number[] => [...last.keys()].sort((a, b) => a - b);

    const frame = (codeLineNumber: number, description: string, current: number): VisualFrame => {
        const set = new Set(last.keys());
        return {
            stepNumber: step++,
            entities: makeCells(accesses, pages, current, set),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 2,
                cols: Math.max(accesses.length, pages.length),
                time: current,
                window,
                hits,
                faults,
                workingSet: resident(),
                size: set.size,
            },
        };
    };

    yield frame(
        0,
        `Window ${window} over ${accesses.length} reference(s) to ${pages.length} distinct page(s).`,
        -1,
    );

    for (let time = 0; time < accesses.length; time += 1) {
        const page = accesses[time] ?? 0;
        yield frame(1, `Reference ${page} at time ${time}.`, time);
        const hit = last.has(page);
        if (hit) {
            hits += 1;
        } else {
            faults += 1;
        }
        last.set(page, time);
        yield frame(
            2,
            hit ? `Page ${page} is resident: hit.` : `Page ${page} is absent: fault and load.`,
            time,
        );
        for (const [residentPage, usedAt] of [...last]) {
            if (time - usedAt >= window) {
                last.delete(residentPage);
            }
        }
        yield frame(3, `Evict pages last used ${window} or more references ago.`, time);
        yield frame(
            4,
            `Working set {${resident().join(", ")}} has size ${last.size}; ${hits} hit(s), ${faults} fault(s).`,
            time,
        );
    }

    yield frame(
        5,
        `Done. ${hits} hit(s), ${faults} fault(s); final working set {${resident().join(", ")}}.`,
        -1,
    );
}

/** The working-set model module. */
const module: AlgorithmModule = {
    id: "working-set-model",
    name: "Working-Set Model",
    category: "operating-systems",
    complexity: { time: "O(m * w)", space: "O(w)" },
    defaultInput: { window: 4, accesses: [1, 2, 3, 1, 4, 5, 1, 2, 3, 4, 5, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty working set and zero counters",
        "for each reference at time t",
        "classify the page as a hit or a fault and record t as its last use",
        "evict pages not used within the last window references",
        "record the working-set size and the counters",
        "done: report hits, faults, and the final working set",
    ],
    education: {
        intuition:
            "A program touches a small cluster of pages at a time: its loop body, its current data, a few library calls. If memory holds exactly the pages touched in the last window of references, the process runs with few faults. Pages that have not been touched for a full window have probably fallen out of the current phase and can be reclaimed.",
        invariants: [
            "The resident set equals the distinct pages in the last window references.",
            "A page is a hit exactly when it was resident before the access.",
            "After eviction, the resident size never exceeds the window size.",
        ],
        correctness:
            "After processing time t the map holds every page whose most recent use is later than t minus the window, and no other page, because each access refreshes its timestamp and the eviction step removes exactly the entries that have aged out. A page is therefore resident before time t exactly when it appeared in the preceding window, so the hit and fault classification matches the definition of the working set.",
        complexityRationale:
            "Each access scans the resident map, which holds at most w entries, so the total is O(m * w) for m references. The map itself uses O(w) space, and the displayed cells are only a view.",
        uses: [
            "Controlling the resident set size in virtual-memory systems",
            "Detecting thrashing when the sum of working sets exceeds memory",
            "Profiling which pages a phase of a program actually touches",
        ],
        references: [
            "Denning, The Working Set Model for Program Behavior, CACM 1968",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on Virtual Memory",
        ],
        workedExample:
            "With window 4 and references 1, 2, 3, 1, the working set after the fourth access is {1, 2, 3}. The next reference to 4 faults and the set becomes {1, 2, 3, 4}. A following reference to 5 evicts page 2, which was last used four references earlier, leaving {1, 3, 4, 5}.",
    },
};

export default module;
