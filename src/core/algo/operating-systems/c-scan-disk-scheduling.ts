/**
 * c-scan-disk-scheduling.ts - C-SCAN Disk Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SSTF and LOOK reverse direction at the ends of the request range, which is
 * unfair to cylinders that sit just behind the head. C-SCAN treats the disk as
 * a circle: the head always sweeps upward, serving every pending request it
 * passes, and when it reaches the top it jumps back to cylinder 0 and keeps
 * sweeping upward. Each cylinder sees roughly the same worst-case wait.
 *
 * The service order is therefore the requests at or above the head in
 * increasing order, followed by the requests below the head in increasing
 * order. Total seek is the head travel along that tour, and the wrap is
 * charged as the distance from the last served high cylinder down to 0 plus the
 * distance from 0 up to the first served low cylinder.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort plus O(n) to sweep, for n requests
 *   Space: O(n) for the sorted queue and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per request, labeled by cylinder and ordered by cylinder.
 *   - The request being served is YELLOW (comparing).
 *   - Served requests are GREEN (sorted); pending ones stay GRAY (idle).
 *   - meta carries the head position, the accumulated seek, and the order.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    requests?: number[];
    head?: number;
    diskSize?: number;
}

const DEFAULT_REQUESTS = [98, 183, 37, 122, 14, 124, 65, 67];
const DEFAULT_HEAD = 53;
const DEFAULT_DISK = 200;

function normalize(input: unknown): { requests: number[]; head: number; diskSize: number } {
    const task = (input as Task | null) ?? {};
    const requests = Array.isArray(task.requests)
        ? task.requests
              .map((value) => Math.trunc(Number(value)))
              .filter((value) => Number.isFinite(value) && value >= 0)
              .slice(0, 32)
        : [...DEFAULT_REQUESTS];
    const head = Number.isFinite(task.head)
        ? Math.max(0, Math.trunc(Number(task.head)))
        : DEFAULT_HEAD;
    const diskSize =
        Number.isFinite(task.diskSize) && Number(task.diskSize) > 1
            ? Math.trunc(Number(task.diskSize))
            : DEFAULT_DISK;
    return { requests: requests.length > 0 ? requests : [...DEFAULT_REQUESTS], head, diskSize };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { requests, head, diskSize } = normalize(input);
    const sorted = [...requests].sort((a, b) => a - b);
    const higher = sorted.filter((r) => r >= head);
    const lower = sorted.filter((r) => r < head);
    const order = [...higher, ...lower];

    let served = 0;
    const servedIndices = new Set<number>();
    let current = -1;
    let headPosition = head;
    let seek = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = sorted.map((cylinder, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (servedIndices.has(index)) state = "sorted";
            return {
                id: `req-${index}`,
                type: "bar" as const,
                label: String(cylinder),
                value: cylinder,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: cylinder,
                metadata: { index, cylinder, served: index < served },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                head: headPosition,
                initialHead: head,
                diskSize,
                seek: Number(seek.toFixed(6)),
                order: [...order],
                served,
                ...extra,
            },
        };
    };

    yield frame(`Read ${requests.length} request(s) and start the head at cylinder ${head}.`, 0);

    yield frame(`Sort the requests by cylinder: [${sorted.join(", ")}].`, 1);

    yield frame(
        `Split around the head: upper [${higher.join(", ")}] and lower [${lower.join(", ")}].`,
        2,
        { upper: [...higher], lower: [...lower] },
    );

    let wrapped = false;
    for (const cylinder of order) {
        if (!wrapped && cylinder < headPosition) {
            const jump = headPosition + cylinder;
            seek += jump;
            wrapped = true;
            yield frame(
                `Wrap: jump from cylinder ${headPosition} down to 0 and up to ${cylinder} (${jump} cylinders).`,
                4,
                { jump, from: headPosition, to: cylinder },
            );
        } else {
            const move = Math.abs(cylinder - headPosition);
            seek += move;
        }
        headPosition = cylinder;
        served += 1;
        const servedIndex = sorted.findIndex(
            (value, index) => value === cylinder && !servedIndices.has(index),
        );
        if (servedIndex >= 0) servedIndices.add(servedIndex);
        current = servedIndex;
        yield frame(
            `Serve cylinder ${cylinder}: head moved to ${cylinder}, total seek ${seek}.`,
            wrapped ? 5 : 3,
            { served: cylinder },
        );
    }

    current = -1;
    yield frame(`Total seek is ${seek} over ${order.length} request(s).`, 6, { totalSeek: seek });

    yield frame(`Done: service order [${order.join(", ")}] with total seek ${seek}.`, 7, {
        totalSeek: seek,
        averageSeek: order.length > 0 ? Number((seek / order.length).toFixed(6)) : 0,
    });
}

const module: AlgorithmModule = {
    id: "c-scan-disk-scheduling",
    name: "C-SCAN Disk Scheduling",
    category: "operating-systems",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { requests: [...DEFAULT_REQUESTS], head: DEFAULT_HEAD, diskSize: DEFAULT_DISK },
    visualType: "array",
    run,
    pseudocode: [
        "read the requests, the initial head, and the disk size",
        "sort the requests by cylinder",
        "split into requests at or above the head and requests below it",
        "serve the upper group in increasing order, always sweeping upward",
        "when the sweep wraps, jump from the last high cylinder down to 0",
        "serve the lower group in increasing order from 0 upward",
        "seek <- moves between served requests, charging the wrap as lastHigh + firstLow",
        "done: report the service order and the total seek",
    ],
    education: {
        intuition:
            "A disk arm is a physical object that pays for every cylinder it crosses. Greedy nearest-first scheduling saves motion now but can starve the far edge. C-SCAN gives up a little total seek to make the wait predictable: it never reverses, so every cylinder is visited once per revolution and no request waits more than one full sweep.",
        invariants: [
            "The head only ever moves upward within a sweep.",
            "The service order is the sorted upper requests followed by the sorted lower requests.",
            "The accumulated seek equals the head travel along that tour, wrap included.",
            "Every request appears exactly once in the order.",
        ],
        correctness:
            "The sorted split partitions the request set into those the upward sweep meets before the wrap and those it meets after, so concatenating the two sorted groups visits each request exactly once in the order the head physically encounters it. The seek accumulator adds the absolute head displacement for each move and, at the wrap, the downward distance to 0 plus the upward distance to the next request, which is exactly the path length. Summing path lengths over the tour gives the total seek.",
        complexityRationale:
            "Sorting dominates with O(n log n). The sweep visits each request once and does constant work, and the frames store O(n) entries each, so the space is O(n).",
        uses: [
            "Disk and tape libraries that favor uniform latency",
            "Elevator-style request scheduling in block devices",
            "Teaching the trade-off between fairness and total seek",
            "Modeling rotational latency in storage simulators",
        ],
        references: [
            "A. Silberschatz, P. Galvin, G. Gagne, Operating System Concepts, Chapter 11 (Mass-Storage Systems)",
            "P. Denning, Effects of scheduling on file memory operations, AFIPS 1967",
            "W. Stallings, Operating Systems: Internals and Design Principles, I/O scheduling",
        ],
        workedExample:
            "With head 53 and requests 14, 37, 65, 67, 98, 122, 124, 183, the upper group is served first: 65, 67, 98, 122, 124, 183. The wrap is charged as 183 down to 0 plus 0 up to 14, then 37 is served. The moves before the wrap sum to 130, the wrap costs 197, and the last move is 23, for a total seek of 350.",
    },
};

export default module;
