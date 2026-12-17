/**
 * aalen-johansen.ts - Aalen-Johansen Cumulative Incidence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * With competing risks an observation can end in one of several event types,
 * and treating the others as censored would overstate each cause. The
 * Aalen-Johansen estimator multiplies the overall event-free survival by the
 * cause-specific hazard at each event time and accumulates that product into a
 * cumulative incidence for each cause. The two incidences plus the survival
 * estimate always sum to one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort plus O(n) per event time
 *   Space: O(n) for the observations and the reported table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - A table with one row per event time and columns for time, risk set,
 *     events of each type, both cumulative incidences, and survival.
 *   - The row being processed is highlighted and the final frame is green.
 *   - Meta records the risk set, event counts, survival, and incidences.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AalenInput {
    times?: number[];
    types?: number[];
}

const DEFAULT_TIMES = [2, 3, 3, 4, 5, 5, 6, 7, 7, 8, 9, 10];
const DEFAULT_TYPES = [1, 2, 0, 1, 2, 2, 1, 0, 1, 2, 1, 0];
const COLUMNS = ["time", "risk", "d1", "d2", "cif1", "cif2", "survival"] as const;

function makeCells(rows: number[][], activeRow: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === activeRow) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${COLUMNS[c]}=${Number.isInteger(value) ? value : value.toFixed(4)}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: COLUMNS[c] ?? "cell" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AalenInput | null) ?? {};
    const times = Array.isArray(task.times) ? task.times : DEFAULT_TIMES;
    const types = Array.isArray(task.types) ? task.types : DEFAULT_TYPES;
    const observations = times
        .map((time, index) => ({
            time: Number(time) || 0,
            type: Math.max(0, Math.floor(Number(types[index]) || 0)),
        }))
        .sort((a, b) => (a.time !== b.time ? a.time - b.time : a.type - b.type));
    const eventTimes = [
        ...new Set(
            observations
                .filter((observation) => observation.type > 0)
                .map((observation) => observation.time),
        ),
    ].sort((a, b) => a - b);

    const rows: number[][] = eventTimes.map((time) => [time, 0, 0, 0, 0, 0, 1]);
    let survival = 1;
    let cif1 = 0;
    let cif2 = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        activeRow: number,
        done: boolean,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(rows, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: eventTimes.length,
                cols: COLUMNS.length,
                eventTimes: [...eventTimes],
                observations: observations.length,
                survival,
                cif1,
                cif2,
                activeRow,
                done,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Sorted ${observations.length} observations and found ${eventTimes.length} event times.`,
        -1,
        false,
    );

    for (let rowIndex = 0; rowIndex < eventTimes.length; rowIndex += 1) {
        const time = eventTimes[rowIndex]!;
        yield emit(1, `Processing event time ${time}.`, rowIndex, false);
        const atRisk = observations.filter((observation) => observation.time >= time).length;
        rows[rowIndex]![1] = atRisk;
        yield emit(2, `Risk set at time ${time} is ${atRisk}.`, rowIndex, false, { time, atRisk });

        const d1 = observations.filter(
            (observation) => observation.time === time && observation.type === 1,
        ).length;
        const d2 = observations.filter(
            (observation) => observation.time === time && observation.type === 2,
        ).length;
        rows[rowIndex]![2] = d1;
        rows[rowIndex]![3] = d2;
        yield emit(
            2,
            `Events at time ${time}: ${d1} of type 1 and ${d2} of type 2.`,
            rowIndex,
            false,
            { time, d1, d2 },
        );

        const previousSurvival = survival;
        cif1 += previousSurvival * (d1 / Math.max(1, atRisk));
        cif2 += previousSurvival * (d2 / Math.max(1, atRisk));
        rows[rowIndex]![4] = cif1;
        rows[rowIndex]![5] = cif2;
        yield emit(
            3,
            `Cumulative incidence is now ${cif1.toFixed(4)} for type 1 and ${cif2.toFixed(4)} for type 2.`,
            rowIndex,
            false,
        );

        survival *= 1 - (d1 + d2) / Math.max(1, atRisk);
        rows[rowIndex]![6] = survival;
        yield emit(3, `Event-free survival drops to ${survival.toFixed(4)}.`, rowIndex, false);

        yield emit(
            4,
            `Recorded time ${time}: incidences plus survival equal ${(cif1 + cif2 + survival).toFixed(6)}.`,
            rowIndex,
            false,
        );
    }

    yield emit(
        5,
        `Done: type 1 incidence ${cif1.toFixed(4)}, type 2 incidence ${cif2.toFixed(4)}, survival ${survival.toFixed(4)}.`,
        -1,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a study where patients can die of two different causes, removing one cause from the data as if it were censoring makes the other cause look more likely than it is. The Aalen-Johansen estimator keeps the overall chance of being event-free and splits each drop among the causes according to how many events of each type occur at that time. The result is a curve per cause whose values add up with survival to one.",
        invariants: [
            "Cumulative incidences are nondecreasing and lie in the closed unit interval.",
            "Event-free survival is nonincreasing and stays nonnegative.",
            "At every event time the sum of both incidences plus survival is one, up to rounding.",
            "The risk set counts every observation still present, including those censored later.",
        ],
        correctness:
            "The overall survival is the Kaplan-Meier product over all event types, which is unbiased for the probability of no event. Multiplying the survival just before a time by the cause-specific fraction d_j / n gives the probability of the first event being of cause j at that time, and summing over times gives the cumulative incidence. Since the increments of the two causes and of survival partition each multiplicative drop, the three quantities always sum to one.",
        complexityRationale:
            "Sorting the observations costs O(n log n). For each of at most n event times the risk set and event counts scan the observations, so the worst case is O(n^2); the table stored for display is O(n) rows. With a precomputed sorted risk index the scan would reduce to O(n), which is the usual implementation.",
        uses: [
            "Competing-risks survival analysis in clinical trials",
            "Reliability where a component can fail in several distinct modes",
            "Modeling first-event type in queueing or epidemic processes",
        ],
        references: [
            "Aalen, Nonparametric Estimation of Partial Transition Probabilities in Multiple Decrement Models, Annals of Statistics 1978",
            "Johansen, An Extension of Greenwoods Theorem to the Multi-State Set-Up, Scandinavian Journal of Statistics 1978",
        ],
        workedExample:
            "Suppose four subjects are at risk and one has an event of type 1. Survival was one, so the type 1 incidence rises by one quarter. Survival drops to three quarters. If later one subject has a type 2 event while two remain at risk, the type 2 incidence rises by three quarters times one half, and survival becomes three eighths. The incidences are one quarter and three eighths, which with survival three eighths sum to one.",
    },
    id: "aalen-johansen",
    name: "Aalen-Johansen Estimator",
    category: "statistics-probability",
    complexity: { time: "O(n^2) with a scan per event time", space: "O(n)" },
    defaultInput: { times: DEFAULT_TIMES, types: DEFAULT_TYPES },
    visualType: "grid",
    run,
    pseudocode: [
        "sort the observations by time and collect the distinct event times",
        "for each distinct event time t",
        "n = number still at risk; d1 and d2 = events of each type at t",
        "cif1 += S * d1 / n, cif2 += S * d2 / n, then S = S * (1 - (d1 + d2) / n)",
        "record the cumulative incidence and survival at t",
        "done: report the final cumulative incidences",
    ],
};

export default module;
