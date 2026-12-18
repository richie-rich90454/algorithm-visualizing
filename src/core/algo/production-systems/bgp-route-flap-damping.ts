/**
 * bgp-route-flap-damping.ts - BGP Route Flap Damping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A route that keeps going up and down wastes CPU and churns the routing
 * table, so BGP damping assigns it a penalty. Every update adds a fixed
 * penalty, and the penalty decays exponentially with a configured half-life.
 * Once the penalty crosses the suppress limit the route is withdrawn from use
 * even if it is currently reachable. It becomes usable again only after enough
 * quiet time brings the penalty below the reuse limit. The gap between the two
 * limits prevents a route from flapping on and off at a single threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events) for one prefix
 *   Space: O(events) for the recorded history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid column per update, rows for the update type, penalty, and state.
 *   - Suppressed columns are red, usable columns green, the current one yellow.
 *   - The metadata reports the exact penalty and the action taken.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export const FLAP_PENALTY = 1000;
export const HALF_LIFE_SECONDS = 900;
export const SUPPRESS_LIMIT = 2000;
export const REUSE_LIMIT = 750;
export const MAX_PENALTY = 12000;

export interface FlapEvent {
    time: number;
    type: "up" | "down";
}

export interface DampedRecord {
    time: number;
    type: "up" | "down";
    penalty: number;
    suppressed: boolean;
    action: "suppress" | "stay" | "reuse" | "record";
}

/** Exponential decay over the elapsed seconds. */
export function decayPenalty(
    penalty: number,
    elapsed: number,
    halfLife = HALF_LIFE_SECONDS,
): number {
    if (elapsed <= 0) return penalty;
    return penalty * Math.pow(0.5, elapsed / halfLife);
}

/** Replay a flap history through the damping state machine. */
export function damp(events: FlapEvent[]): DampedRecord[] {
    const records: DampedRecord[] = [];
    let penalty = 0;
    let suppressed = false;
    let lastTime = 0;
    for (const event of events) {
        const time = Math.max(lastTime, Number(event.time) || 0);
        penalty = decayPenalty(penalty, time - lastTime);
        lastTime = time;
        let action: DampedRecord["action"] = "record";
        if (suppressed && penalty < REUSE_LIMIT) {
            suppressed = false;
            action = "reuse";
        }
        penalty = Math.min(MAX_PENALTY, penalty + FLAP_PENALTY);
        if (penalty >= SUPPRESS_LIMIT) {
            suppressed = true;
            action = action === "reuse" ? "reuse" : "suppress";
        } else if (suppressed) {
            action = "stay";
        }
        records.push({ time, type: event.type, penalty, suppressed, action });
    }
    return records;
}

const DEFAULT_EVENTS: FlapEvent[] = [
    { time: 0, type: "up" },
    { time: 100, type: "down" },
    { time: 200, type: "up" },
    { time: 400, type: "down" },
    { time: 1200, type: "up" },
    { time: 1800, type: "down" },
    { time: 3600, type: "up" },
];

/** Three rows over the event timeline: update, penalty, state. */
function makeCells(records: DampedRecord[], totalEvents: number, current: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < totalEvents; col += 1) {
            const record = records[col];
            let label = "·";
            let value: number | string = "";
            let state: EntityState = "unvisited";
            if (record) {
                if (row === 0) {
                    label = record.type === "up" ? "+" : "-";
                    value = record.type;
                } else if (row === 1) {
                    label = record.penalty.toFixed(0);
                    value = Math.round(record.penalty);
                } else {
                    label = record.suppressed ? "SUPP" : "UP";
                    value = record.suppressed ? "suppressed" : "available";
                }
                if (col === current) state = "comparing";
                else if (record.suppressed) state = "error";
                else state = "sorted";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The BGP flap damping generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { events?: FlapEvent[] } | null) ?? {};
    const events: FlapEvent[] =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events.map((event) => ({
                  time: Number(event?.time ?? 0),
                  type: event?.type === "down" ? "down" : "up",
              }))
            : DEFAULT_EVENTS;

    const records: DampedRecord[] = [];
    let penalty = 0;
    let suppressed = false;
    let lastTime = 0;
    let step = 0;
    let suppressEvents = 0;
    let reuseEvents = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(records, events.length, records.length - 1),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: 3,
            cols: events.length,
            penalty,
            suppressed,
            halfLife: HALF_LIFE_SECONDS,
            suppressLimit: SUPPRESS_LIMIT,
            reuseLimit: REUSE_LIMIT,
            suppressEvents,
            reuseEvents,
            ...extra,
        },
    });

    yield frame("A fresh route starts available with zero penalty.", 0);

    for (const event of events) {
        const time = Math.max(lastTime, event.time);
        const elapsed = time - lastTime;
        penalty = decayPenalty(penalty, elapsed);
        lastTime = time;
        yield frame(
            `At t=${time}s decay the penalty by ${elapsed}s of elapsed time to ${penalty.toFixed(1)}.`,
            1,
            { elapsed },
        );

        let action: DampedRecord["action"] = "record";
        const preIncrement = penalty;
        let reused = false;
        if (suppressed && preIncrement < REUSE_LIMIT) {
            suppressed = false;
            reused = true;
            reuseEvents += 1;
        }
        penalty = Math.min(MAX_PENALTY, penalty + FLAP_PENALTY);
        yield frame(`Add one flap penalty and cap at the maximum: ${penalty.toFixed(1)}.`, 1, {
            capped: penalty === MAX_PENALTY,
        });

        if (reused) {
            action = "reuse";
            yield frame(
                `Penalty ${preIncrement.toFixed(1)} fell below the reuse limit, so the route becomes usable again.`,
                3,
            );
        }
        if (penalty >= SUPPRESS_LIMIT && !suppressed) {
            suppressEvents += 1;
            suppressed = true;
            action = "suppress";
            yield frame(
                `Penalty ${penalty.toFixed(1)} reaches the suppress limit, so withdraw the route from use.`,
                2,
            );
        } else if (suppressed) {
            action = "stay";
            yield frame(
                `The route is still suppressed while its penalty decays toward the reuse limit.`,
                3,
            );
        }

        records.push({ time, type: event.type, penalty, suppressed, action });
        yield frame(
            `Record update ${records.length}: ${event.type} at t=${time}s, penalty ${penalty.toFixed(1)}, ${suppressed ? "suppressed" : "available"}.`,
            4,
        );
    }

    yield frame(
        `Done: ${suppressEvents} suppression(s), ${reuseEvents} reuse(s), final penalty ${penalty.toFixed(1)}.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "bgp-route-flap-damping",
    name: "BGP Route Flap Damping",
    category: "production-systems",
    complexity: { time: "O(events)", space: "O(events)" },
    defaultInput: { events: DEFAULT_EVENTS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize penalty to zero and the route to available",
        "on each update, decay the penalty by the elapsed time and add one flap penalty capped at the maximum",
        "if the penalty reaches the suppress limit, suppress the route",
        "while suppressed, keep decaying but do not use the route; once the penalty falls below the reuse limit, unsuppress",
        "record the penalty and state for this update",
        "done: report suppressed and reused counts and the final penalty",
    ],
    education: {
        intuition:
            "A flapping route is expensive, so damping treats instability like a debt: every flap adds to it and quiet time pays it down exponentially. A high suppress limit keeps a briefly unstable route from being punished, and a lower reuse limit creates hysteresis so the route does not toggle at a single boundary.",
        invariants: [
            "The penalty is never negative and never exceeds the maximum.",
            "Between events the penalty only decreases.",
            "A suppressed route can only become available after its penalty drops below the reuse limit.",
            "The reuse limit is strictly below the suppress limit.",
        ],
        correctness:
            "The penalty update is a monotone state machine: decay is monotone in elapsed time, the increment is bounded, and the suppression flag changes only through the two threshold tests. Since the reuse limit is below the suppress limit, a route that crossed the suppress threshold cannot immediately unsuppress, which gives the hysteresis. Each event advances the simulation once, so the replay terminates after the event list and reconstructs the same state a live router would.",
        complexityRationale:
            "One event performs a constant number of arithmetic operations and appends one record, so the replay is linear in the number of events. The record list keeps one entry per event, O(events) space.",
        uses: [
            "Protecting BGP speakers and routing tables from unstable prefixes",
            "Tuning RFC 2439 style damping parameters on routers",
            "Teaching hysteresis and exponential decay in network control loops",
        ],
        references: [
            "Villamizar, Chandra and Govindan, BGP Route Flap Damping, RFC 2439, 1998",
            "Mao, Govindan, Varghese and Katz, Route Flap Damping Exacerbates Internet Routing Convergence, SIGCOMM 2002",
        ],
        workedExample:
            "Two updates 100 seconds apart leave the penalty near 1925, still available. A third update at 200 seconds pushes it to about 2785, above the 2000 suppress limit, so the route is withdrawn. After 1800 quiet seconds the penalty has decayed to about 695, below the 750 reuse limit, and the route is restored.",
    },
};

export default module;
