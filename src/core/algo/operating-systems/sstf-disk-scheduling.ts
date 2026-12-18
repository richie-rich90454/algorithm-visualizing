/**
 * sstf-disk-scheduling.ts - Shortest Seek Time First Disk Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A disk head sits on a cylinder and a queue of requests waits for service.
 * Shortest seek time first always serves the request closest to the head,
 * because moving one cylinder costs the same in every direction. The policy is
 * greedy: it minimizes the next seek, not the total. Ties go to the smaller
 * cylinder so the order is deterministic, and the total distance traveled is
 * the sum of the absolute head movements.
 *
 * SSTF is the disk analogue of shortest-job-first: it has good average seek
 * time but can starve far-away requests when a stream of nearby ones arrives.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R^2) for R requests with a linear scan per service
 *   Space: O(R) for the queue, the service order, and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per request, labeled with its cylinder and height equal to it.
 *   - The request being served is YELLOW (comparing); served requests are
 *     GREEN (sorted); waiting requests stay GRAY (idle).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    head: number;
    requests: number[];
}

const DEFAULT_TASK: Task = { head: 53, requests: [98, 183, 37, 122, 14, 124, 65, 67] };

function normalize(input: unknown): Task {
    const task = (input as { head?: unknown; requests?: unknown } | null) ?? {};
    const head = Number.isFinite(task.head)
        ? Math.max(0, Math.min(999, Math.trunc(Number(task.head))))
        : DEFAULT_TASK.head;
    const requests = Array.isArray(task.requests)
        ? [
              ...new Set(
                  task.requests
                      .map((value) => Math.trunc(Number(value)))
                      .filter((value) => Number.isInteger(value) && value >= 0 && value <= 999),
              ),
          ].slice(0, 16)
        : [];
    return {
        head,
        requests: requests.length > 0 ? requests : [...DEFAULT_TASK.requests],
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { head: startHead, requests } = normalize(input);
    let head = startHead;
    const remaining = [...requests];
    const order: number[] = [];
    let totalSeek = 0;
    let chosen = -1;
    let nearestDistance = 0;
    let distances: Record<string, number> = {};
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = requests.map((cylinder, index) => {
            let state: EntityState = "idle";
            if (cylinder === chosen) state = "comparing";
            else if (!remaining.includes(cylinder)) state = "sorted";
            return {
                id: `request-${index}`,
                type: "bar",
                label: String(cylinder),
                value: cylinder,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: cylinder,
                metadata: { index, cylinder, waiting: remaining.includes(cylinder) },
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
                head,
                startHead,
                order: [...order],
                totalSeek,
                remaining: [...remaining],
                chosen,
                nearestDistance,
                distances,
                ...extra,
            },
        };
    };

    yield frame(`Read the head at cylinder ${head} and ${requests.length} request(s).`, 0);

    while (remaining.length > 0) {
        yield frame(`${remaining.length} request(s) remain; continue the loop.`, 1);

        distances = {};
        for (const cylinder of remaining) distances[String(cylinder)] = Math.abs(cylinder - head);
        yield frame(
            `Distances from head ${head}: ${remaining.map((cylinder) => `${cylinder}:${Math.abs(cylinder - head)}`).join(", ")}.`,
            1,
        );

        let best = remaining[0] as number;
        for (const cylinder of remaining) {
            const distance = Math.abs(cylinder - head);
            const bestDistance = Math.abs(best - head);
            if (distance < bestDistance || (distance === bestDistance && cylinder < best))
                best = cylinder;
        }
        chosen = best;
        nearestDistance = Math.abs(best - head);
        yield frame(
            `Choose ${best} at distance ${nearestDistance}; ties go to the smaller cylinder.`,
            2,
        );

        totalSeek += nearestDistance;
        head = best;
        yield frame(
            `Seek ${nearestDistance} cylinder(s); total seek is now ${totalSeek} and the head is at ${head}.`,
            3,
        );

        remaining.splice(remaining.indexOf(best), 1);
        order.push(best);
        yield frame(`Serve ${best}; order is [${order.join(", ")}].`, 4);
    }

    chosen = -1;
    yield frame(`Done: service order [${order.join(", ")}] with total seek ${totalSeek}.`, 5, {
        order: [...order],
        totalSeek,
    });
}

const module: AlgorithmModule = {
    id: "sstf-disk-scheduling",
    name: "SSTF Disk Scheduling",
    category: "operating-systems",
    complexity: { time: "O(R^2)", space: "O(R)" },
    defaultInput: { head: DEFAULT_TASK.head, requests: [...DEFAULT_TASK.requests] },
    visualType: "array",
    run,
    pseudocode: [
        "read the initial head position and the request queue",
        "while requests remain; compute the distance from the head to every waiting request",
        "choose the request with the smallest distance, breaking ties toward the smaller cylinder",
        "total seek <- total seek + distance; head <- chosen cylinder",
        "remove the request and append it to the service order",
        "done: report the service order and the total seek distance",
    ],
    education: {
        intuition:
            "A disk arm should not run across the platter for a far request while a near one waits. SSTF always grabs the closest request, which makes each individual seek as short as possible. The catch is that the greedy choice is local: a steady supply of close requests can keep the arm in one region and starve the rest.",
        invariants: [
            "The head equals the last served cylinder, or the start when nothing has been served.",
            "Every served request was removed from the waiting set exactly once.",
            "The total seek equals the sum of the absolute differences along the service order.",
            "The chosen request has the minimum distance among all waiting requests, with the tie rule applied.",
        ],
        correctness:
            "At each iteration the scan compares every waiting request against the best so far, keeping the one with the strictly smaller distance or the smaller cylinder on a tie, so it returns the true minimum under the stated tie rule. The seek added is exactly the distance from the old head to that request, and the head is updated to it, so the running total is the path length. The request is then removed, so each request contributes exactly once and the loop ends after R iterations with a complete order and the exact total.",
        complexityRationale:
            "There are R services, and each scans the at most R waiting requests once, so the comparisons total O(R^2). Storing the queue, the order, and one frame per event needs O(R) live state, and the emitted frames are O(R) in number.",
        uses: [
            "Teaching greedy disk-arm policies against FCFS and SCAN",
            "Estimating seek time in small storage simulations",
            "Illustrating starvation in scheduling",
            "Comparing online heuristics for request reordering",
        ],
        references: [
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on mass storage",
            "Tanenbaum and Bos, Modern Operating Systems, Chapter on input/output",
            "R. H. Arpaci-Dusseau and A. C. Arpaci-Dusseau, Operating Systems: Three Easy Pieces, Hard Disk Drives",
        ],
        workedExample:
            "Starting at 53 with requests 98, 183, 37, 122, 14, 124, 65, 67, the nearest is 65 (distance 12), then 67 (2), 37 (30), 14 (23), 98 (84), 122 (24), 124 (2), and 183 (59). The total is 236 cylinders. A request at 14 waited through four nearer services, which is the starvation risk in miniature.",
    },
};

export default module;
