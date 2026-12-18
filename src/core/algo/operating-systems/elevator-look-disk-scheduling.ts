/**
 * elevator-look-disk-scheduling.ts - Elevator (LOOK) Disk Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The disk head sweeps in one direction like an elevator, servicing every
 * pending request it passes. When nothing remains ahead, it reverses at the
 * last request instead of traveling to the physical end of the disk; this is
 * the LOOK variant of the classic SCAN policy. Requests behind the head are
 * served on the return sweep. Seeking in one direction and then the other
 * keeps the total head movement low while avoiding starvation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r log r) to sort r requests, then O(r) to service them
 *   Space: O(r) for the pending set and the service log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per request cylinder, in arrival order.
 *   - Serviced requests turn green; the request just reached is highlighted.
 *   - A head cell shows the current cylinder and the accumulated seek count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DiskInput {
    requests?: number[];
    head?: number;
    direction?: "up" | "down";
    diskSize?: number;
}

interface DiskSetup {
    requests: number[];
    head: number;
    direction: "up" | "down";
    diskSize: number;
}

/** Read and clamp the input so every cylinder lies on the platter. */
function normalize(input: unknown): DiskSetup {
    const task = (input as DiskInput | null) ?? {};
    const diskSize = Math.max(2, Math.floor(task.diskSize ?? 200));
    const head = Math.min(diskSize - 1, Math.max(0, Math.floor(task.head ?? 53)));
    const requests = Array.isArray(task.requests)
        ? task.requests
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value))
              .map((value) => Math.min(diskSize - 1, Math.max(0, Math.floor(value))))
              .slice(0, 32)
        : [98, 183, 37, 122, 14, 124, 65, 67];
    return {
        requests,
        head,
        direction: task.direction === "down" ? "down" : "up",
        diskSize,
    };
}

/** Build the request cells plus the moving head cell. */
function makeCells(
    requests: number[],
    done: boolean[],
    current: number,
    position: number,
    seek: number,
): VisualEntity[] {
    const entities: VisualEntity[] = requests.map((cylinder, index) => {
        const state: EntityState = done[index]
            ? "sorted"
            : index === current
              ? "comparing"
              : "unvisited";
        return {
            id: `request-${index}`,
            type: "cell" as const,
            label: String(cylinder),
            value: cylinder,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, cylinder, serviced: done[index] ?? false },
        };
    });
    entities.push({
        id: "head",
        type: "cell" as const,
        label: `H:${position}`,
        value: position,
        state: "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0, position, seek },
    });
    return entities;
}

/** The elevator (LOOK) generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { requests, head, direction } = normalize(input);
    const done = requests.map(() => false);
    const order: number[] = [];
    const distances: number[] = [];
    let position = head;
    let seek = 0;
    let step = 0;

    const frame = (codeLineNumber: number, description: string, current = -1): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(requests, done, current, position, seek),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: requests.length,
            head: position,
            seek,
            order: [...order],
            distances: [...distances],
            pending: done.filter((serviced) => !serviced).length,
        },
    });

    yield frame(
        0,
        `Head starts at cylinder ${head}, moving ${direction} over ${requests.length} request(s).`,
    );

    const indices = requests.map((_, index) => index);
    const upper = indices
        .filter((index) => (requests[index] ?? 0) >= position)
        .sort((a, b) => (requests[a] ?? 0) - (requests[b] ?? 0) || a - b);
    const lower = indices
        .filter((index) => (requests[index] ?? 0) < position)
        .sort((a, b) => (requests[b] ?? 0) - (requests[a] ?? 0) || a - b);
    yield frame(
        1,
        `Split: ${upper.length} request(s) at or above the head, ${lower.length} below.`,
    );

    const first = direction === "up" ? upper : lower;
    const second = direction === "up" ? lower : upper;
    yield frame(
        2,
        `Travel order prepared: ${first.length} request(s) on the outbound sweep, ${second.length} on the return.`,
    );

    for (const index of first) {
        const cylinder = requests[index] ?? 0;
        const distance = Math.abs(cylinder - position);
        seek += distance;
        distances.push(distance);
        position = cylinder;
        done[index] = true;
        order.push(cylinder);
        yield frame(3, `Service cylinder ${cylinder}: seek ${distance}, total ${seek}.`, index);
    }

    if (second.length > 0) {
        yield frame(4, `Nothing left ahead; reverse at cylinder ${position}.`);
        for (const index of second) {
            const cylinder = requests[index] ?? 0;
            const distance = Math.abs(cylinder - position);
            seek += distance;
            distances.push(distance);
            position = cylinder;
            done[index] = true;
            order.push(cylinder);
            yield frame(
                5,
                `Service cylinder ${cylinder} on the return: seek ${distance}, total ${seek}.`,
                index,
            );
        }
    }

    yield frame(6, `Service log complete: ${order.length} request(s), total seek ${seek}.`);
    yield frame(7, `Done. Order ${order.join(" -> ") || "empty"}; total seek distance ${seek}.`);
}

/** The elevator (LOOK) disk scheduling module. */
const module: AlgorithmModule = {
    id: "elevator-look-disk-scheduling",
    name: "Elevator (LOOK) Disk Scheduling",
    category: "operating-systems",
    complexity: { time: "O(r log r)", space: "O(r)" },
    defaultInput: {
        requests: [98, 183, 37, 122, 14, 124, 65, 67],
        head: 53,
        direction: "up",
        diskSize: 200,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the requests, the head position, and the direction",
        "split the requests into those ahead of the head and those behind",
        "sort the ahead side in the direction of travel and the other side the opposite way",
        "service every request ahead of the head, in order",
        "when the ahead side is empty, reverse direction at the last request",
        "service the requests behind the head in the new direction",
        "record the service order and the accumulated seek distance",
        "done: report the service order and total seek distance",
    ],
    education: {
        intuition:
            "Think of the disk head as an elevator in a building. It finishes the floors in the direction it is already traveling before turning around, so it never doubles back for every little request. Turning at the last waiting request, rather than at the end of the disk, is what distinguishes LOOK from SCAN.",
        invariants: [
            "The head only changes direction when no pending request lies ahead of it.",
            "Every serviced request is removed from the pending set exactly once.",
            "The accumulated seek equals the sum of absolute head movements between consecutive services.",
        ],
        correctness:
            "Within one sweep the requests are visited in monotone cylinder order, so each is reached by moving straight ahead; no request ahead can be skipped. When the ahead set is empty the head is at the extreme pending cylinder, so reversing cannot miss anything. Repeating the sweep on the other side therefore services every request exactly once, and the recorded distances telescope to the total head travel.",
        complexityRationale:
            "Sorting the two sides costs O(r log r) for r requests. Each request is then serviced once with constant work, so the sweep is O(r) and the total is dominated by the sort. The pending flags, service order, and distance log each use O(r) space.",
        uses: [
            "Disk and solid-state drive request queues in operating systems",
            "Elevator control in buildings",
            "Head scheduling in tape libraries and other sequential media",
        ],
        references: [
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on Mass-Storage Structure",
            "Denning, Effects of Scheduling on File Memory Operations, AFIPS 1967",
        ],
        workedExample:
            "Starting at cylinder 53 and moving up with requests 98, 183, 37, 122, 14, 124, 65, 67, the outbound sweep services 65, 98, 122, 124, 183, then reverses and serves 37, 14. The seek is the sum of the gaps between these cylinders, including the first jump from 53.",
    },
};

export default module;
