/**
 * zns-zone-append.ts - Zoned Namespace Zone Append
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Zoned Namespace (ZNS) SSD exposes sequential zones instead of a flat block
 * device. Each zone has a write pointer, and a zone-append command writes at
 * that pointer and returns the starting address, so the host never manages
 * the pointer itself. A zone must be reset before it can be rewritten. This
 * module simulates round-robin zone selection, capacity checks, resets, and
 * appends over a small device.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(w * s) for w writes over s blocks per zone
 *   Space: O(z * s) for the displayed device plus O(w) for the log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per zone and one cell per block in the zone.
 *   - Written blocks are green, the blocks of the current append are yellow,
 *     and a freshly reset zone is gray.
 *   - Metadata carries the write pointers, live counts, and append log.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Device {
    pointers: number[];
    live: number[];
    resets: number;
    log: number[];
}

/** Cells for the whole device; the appended range is highlighted. */
function makeCells(
    pointers: number[],
    zoneSize: number,
    activeZone: number,
    activeStart: number,
    activeSize: number,
    resetZone: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let zone = 0; zone < pointers.length; zone += 1) {
        for (let block = 0; block < zoneSize; block += 1) {
            const pointer = pointers[zone] ?? 0;
            const inAppend =
                zone === activeZone && block >= activeStart && block < activeStart + activeSize;
            let state: EntityState = block < pointer ? "sorted" : "idle";
            if (inAppend) state = "active";
            if (zone === resetZone && block >= pointer) state = "unvisited";
            cells.push({
                id: `block-${zone}-${block}`,
                type: "cell" as const,
                label: block < pointer ? (inAppend ? "A" : "L") : "",
                value: block,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: zone, col: block, zone, block, live: block < pointer },
            });
        }
    }
    return cells;
}

/** The ZNS zone-append generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { zones?: number; zoneSize?: number; writes?: number[] } | null) ?? {};
    const zones = Math.max(1, Math.min(6, Math.floor(Number(task.zones ?? 3)) || 3));
    const zoneSize = Math.max(2, Math.min(12, Math.floor(Number(task.zoneSize ?? 8)) || 8));
    const writes = Array.isArray(task.writes)
        ? task.writes.map((value) => Math.floor(Number(value))).filter((value) => value > 0)
        : [2, 3, 1, 4, 2, 3, 2, 4, 1, 3];

    const device: Device = {
        pointers: new Array<number>(zones).fill(0),
        live: new Array<number>(zones).fill(0),
        resets: 0,
        log: [],
    };

    const meta = (phase: string, extra: Record<string, unknown> = {}) => ({
        rows: zones,
        cols: zoneSize,
        zoneSize,
        writePointers: [...device.pointers],
        liveBlocks: [...device.live],
        resets: device.resets,
        appendLog: [...device.log],
        phase,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(device.pointers, zoneSize, -1, 0, 0, -1),
        edges: [],
        description: `${zones} zone(s) of ${zoneSize} blocks each; every write pointer starts at zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init"),
    };
    step += 1;

    for (let index = 0; index < writes.length; index += 1) {
        const size = writes[index]!;
        const zone = index % zones;
        if (size > zoneSize) {
            yield {
                stepNumber: step,
                entities: makeCells(device.pointers, zoneSize, zone, 0, 0, -1),
                edges: [],
                description: `Write ${index} of ${size} blocks exceeds the ${zoneSize}-block zone and is rejected.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: meta("reject", { writeIndex: index, size, zone }),
            };
            step += 1;
            continue;
        }

        yield {
            stepNumber: step,
            entities: makeCells(device.pointers, zoneSize, zone, device.pointers[zone]!, 0, -1),
            edges: [],
            description: `Write ${index} targets zone ${zone} with ${size} block(s); the pointer is at ${device.pointers[zone]}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta("choose", { writeIndex: index, size, zone }),
        };
        step += 1;

        if (device.pointers[zone]! + size > zoneSize) {
            device.pointers[zone] = 0;
            device.live[zone] = 0;
            device.resets += 1;
            yield {
                stepNumber: step,
                entities: makeCells(device.pointers, zoneSize, zone, 0, 0, zone),
                edges: [],
                description: `The write does not fit in zone ${zone}, so the zone is reset to the start.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta("reset", { writeIndex: index, size, zone }),
            };
            step += 1;
        }

        const start = device.pointers[zone]!;
        const address = zone * zoneSize + start;
        device.log.push(address);
        yield {
            stepNumber: step,
            entities: makeCells(device.pointers, zoneSize, zone, start, size, -1),
            edges: [],
            description: `Append ${size} block(s) at zone ${zone}, block ${start}; the returned address is ${address}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("append", { writeIndex: index, size, zone, address }),
        };
        step += 1;

        device.pointers[zone] = start + size;
        device.live[zone] = device.live[zone]! + size;
        yield {
            stepNumber: step,
            entities: makeCells(device.pointers, zoneSize, zone, start, size, -1),
            edges: [],
            description: `The write pointer of zone ${zone} advances to ${device.pointers[zone]}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta("advance", { writeIndex: index, size, zone, address }),
        };
        step += 1;

        const liveTotal = device.live.reduce((total, value) => total + value, 0);
        yield {
            stepNumber: step,
            entities: makeCells(device.pointers, zoneSize, -1, 0, 0, -1),
            edges: [],
            description: `After write ${index}: ${liveTotal} live block(s) and ${device.resets} zone reset(s).`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta("count", { writeIndex: index, liveTotal }),
        };
        step += 1;
    }

    const capacity = zones * zoneSize;
    const liveTotal = device.live.reduce((total, value) => total + value, 0);
    yield {
        stepNumber: step,
        entities: makeCells(device.pointers, zoneSize, -1, 0, 0, -1),
        edges: [],
        description: `Done: ${liveTotal} of ${capacity} blocks are live (${((liveTotal / capacity) * 100).toFixed(1)}%) after ${device.resets} reset(s).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("done", { liveTotal, capacity, utilization: liveTotal / capacity }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A ZNS drive removes the hidden flash translation layer and gives the host sequential zones with explicit write pointers. Writing is always an append at the pointer, and the drive returns the address instead of the host choosing it. Rewriting a zone means resetting it first, which is why the host decides placement.",
        invariants: [
            "A zone append never writes past the end of its zone.",
            "The write pointer only moves forward until an explicit zone reset.",
            "Resetting a zone invalidates every block it held.",
        ],
        correctness:
            "Each append writes exactly at the current pointer and then advances it by the request size, so the returned address is the first block of the request and no live block is overwritten. A reset is performed only when the request would cross the zone end, and it clears the pointer and the live count before the append. Induction over the write sequence shows the recorded pointers and live counts match the device state after every write.",
        complexityRationale:
            "Each write touches at most the blocks it appends, and a reset touches one zone, so the simulated work is proportional to the blocks written. Displaying z zones of s blocks costs O(z * s) space, while the append log grows with the number of writes.",
        uses: [
            "Host-managed flash storage with explicit data placement",
            "Reducing write amplification by matching application logs to zones",
            "Teaching the difference between a block device and a zoned device",
        ],
        references: [
            "Bjørling et al., ZNS: Avoiding the Flash Translation Layer with Zoned Block Devices, 2021",
            "NVM Express, Zoned Namespace Command Set Specification",
        ],
        workedExample:
            "With three zones of eight blocks, a sequence of writes cycles through zones 0, 1, and 2. Once a zone has fewer than the requested blocks left, it is reset and the append restarts at block 0, which shows up as a new reset count and a lower live total.",
    },
    id: "zns-zone-append",
    name: "ZNS Zone Append",
    category: "production-systems",
    complexity: { time: "O(w * s)", space: "O(z * s + w)" },
    defaultInput: { zones: 3, zoneSize: 8, writes: [2, 3, 1, 4, 2, 3, 2, 4, 1, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize one write pointer per zone to the start",
        "for each write choose the next zone in round-robin order",
        "if the write does not fit before the zone end, reset the zone",
        "append the blocks at the write pointer and return that address",
        "advance the write pointer by the write size",
        "update the live-block and reset counters",
        "done: report utilization and the append log",
    ],
};

export default module;
