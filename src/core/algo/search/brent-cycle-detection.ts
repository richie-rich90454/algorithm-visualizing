/**
 * brent-cycle-detection.ts - Brent Cycle Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a functional graph (each vertex points to exactly one successor),
 * Brent's algorithm finds the cycle reachable from a start vertex with only
 * one moving pointer. A hare advances one step at a time while the tortoise
 * stays put; whenever the step count reaches a power of two, the tortoise
 * teleports to the hare and the power doubles. Once they coincide, lambda is
 * known, and a second pass from the start locates the cycle entry mu.
 *
 * Compared with Floyd's two-pointer method, Brent performs fewer successor
 * evaluations because the tortoise does not move on every step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(mu + lambda) successor steps
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each vertex is a node; its pointer is a directed edge.
 *   - The tortoise is GREEN (active), the hare is YELLOW (comparing).
 *   - The cycle entry found at the end is BLUE (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    next?: number[];
    start?: number;
}

function snapshot(
    next: number[],
    tortoise: number | null,
    hare: number | null,
    entry: number | null,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = next.map((to, index) => {
        let state: EntityState = "unvisited";
        if (index === tortoise) state = "active";
        else if (index === hare) state = "comparing";
        else if (index === entry) state = "path";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: String(index),
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, next: to },
        };
    });
    const edges: VisualEdge[] = next.map((to, index) => ({
        id: `edge-${index}-${to}`,
        sourceId: `node-${index}`,
        targetId: `node-${to}`,
        label: "",
        state: index === tortoise ? "active" : index === hare ? "comparing" : "idle",
        directed: true,
    }));
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.next) && task.next.length > 0 ? task.next : [1, 2, 3, 4, 5, 2];
    const next = raw.map((value, index) =>
        Number.isInteger(value) && value >= 0 && value < raw.length ? value : index,
    );
    const n = next.length;
    const startRaw = task.start;
    const start =
        typeof startRaw === "number" && Number.isInteger(startRaw) && startRaw >= 0 && startRaw < n
            ? startRaw
            : 0;

    let step = 0;
    const frame = (
        tortoise: number,
        hare: number,
        entry: number | null,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const visual = snapshot(next, tortoise, hare, entry);
        return {
            stepNumber: step,
            entities: visual.entities,
            edges: visual.edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { tortoise, hare, entry: entry ?? -1, ...extra },
        };
    };

    let power = 1;
    let lambda = 1;
    let tortoise = start;
    let hare = next[start] as number;

    yield frame(tortoise, hare, null, `Start at vertex ${start}; hare moves to ${hare}.`, 0);
    step += 1;
    yield frame(tortoise, hare, null, "Power is 1 and the cycle length so far is 1.", 1, {
        power,
        lambda,
    });
    step += 1;

    let guard = 0;
    while (tortoise !== hare && guard < n * 4 + 8) {
        if (power === lambda) {
            tortoise = hare;
            power *= 2;
            lambda = 0;
            yield frame(
                tortoise,
                hare,
                null,
                `Step count reached the power: teleport tortoise and double power to ${power}.`,
                2,
                { power, lambda },
            );
            step += 1;
        }
        hare = next[hare] as number;
        lambda += 1;
        yield frame(
            tortoise,
            hare,
            null,
            `Hare advances one step; lambda=${lambda}, power=${power}.`,
            3,
            { power, lambda },
        );
        step += 1;
        guard += 1;
    }

    yield frame(
        tortoise,
        hare,
        null,
        `Tortoise and hare met at vertex ${hare} after ${guard} hare steps.`,
        4,
        { power, lambda },
    );
    step += 1;

    // Locate the cycle entry: put the hare lambda steps ahead of the start.
    tortoise = start;
    hare = start;
    for (let i = 0; i < lambda; i += 1) {
        hare = next[hare] as number;
    }
    yield frame(
        tortoise,
        hare,
        null,
        `Align hare by advancing it lambda=${lambda} steps from the start.`,
        5,
        {
            power,
            lambda,
        },
    );
    step += 1;

    let mu = 0;
    while (tortoise !== hare && guard < n * 8 + 16) {
        tortoise = next[tortoise] as number;
        hare = next[hare] as number;
        mu += 1;
        yield frame(tortoise, hare, null, `Both advance in lockstep; mu=${mu}.`, 6, {
            power,
            lambda,
            mu,
        });
        step += 1;
        guard += 1;
    }

    yield frame(
        tortoise,
        hare,
        tortoise,
        `Done: the cycle starts at vertex ${mu} and has length ${lambda}.`,
        7,
        { mu, lambda },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "One pointer runs around the functional graph while another stays behind as an anchor. Every time the runner has taken as many steps as the anchor's budget, the anchor jumps to the runner and the budget doubles. Because the budget grows geometrically, the runner is guaranteed to be lapped by the anchor inside the cycle, which reveals the cycle length without ever moving two pointers at different speeds.",
        invariants: [
            "The hare is always some whole number of steps ahead of its anchor position.",
            "The power is always a power of two and the step counter never exceeds it by more than one cycle.",
            "After the first phase the stored lambda is exactly the cycle length.",
        ],
        correctness:
            "Let mu be the tail length and lambda the cycle length. Brent's first phase keeps the tortoise at a position 2^j - 1 blocks behind while the hare advances, so a coincidence must happen within mu + lambda steps, and the distance counted between teleports is a multiple of lambda at that moment. Once lambda is known, advancing the hare lambda steps from the start and walking both pointers together makes them meet exactly at the first cycle vertex, which is mu.",
        complexityRationale:
            "The hare advances at most 2(mu + lambda) steps in the first phase because the power doubles up to the cycle size. The alignment takes lambda steps and the second phase takes mu steps. Only the two pointers, power, lambda, and mu are stored, so the space is O(1).",
        uses: [
            "Cycle detection in linked lists, functional graphs, and PRNGs",
            "Finding the pre-period and period of pseudo-random sequences",
            "Detecting repeated states in simulations with bounded memory",
        ],
        references: [
            "Brent, An improved Monte Carlo factorization algorithm, BIT Numerical Mathematics, 1980",
            "Knuth, The Art of Computer Programming, Volume 2, cycle finding exercises",
        ],
        workedExample:
            "For pointers 0->1->2->3->4->5->2 starting at 0, the hare walks 1,2,3,4,5,2,... while the power doubles from 1 to 4. The first coincidence reports lambda=4. Advancing a hare four steps from 0 puts it at 4, and walking both pointers gives the meeting at vertex 2, so mu=2.",
    },
    id: "brent-cycle-detection",
    name: "Brent Cycle Detection",
    category: "searching",
    complexity: { time: "O(mu + lambda)", space: "O(1)" },
    defaultInput: { next: [1, 2, 3, 4, 5, 2], start: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "set tortoise to the start and hare to its successor",
        "track the power of two and the cycle length so far",
        "when the step count reaches the power, move tortoise to hare and double the power",
        "advance hare one step and count it",
        "repeat until tortoise and hare meet inside the cycle",
        "align hare by advancing it lambda steps from the start",
        "advance both in lockstep until they meet; that vertex is the cycle entry",
        "done: report the entry mu and the cycle length lambda",
    ],
};

export default module;
