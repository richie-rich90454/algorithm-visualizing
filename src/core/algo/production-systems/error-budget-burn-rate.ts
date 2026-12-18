/**
 * error-budget-burn-rate.ts - Multi-Window Error Budget Burn Rate
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A service level objective (SLO) of 99.9 percent leaves an error budget of
 * 0.1 percent of requests. The burn rate is how fast that budget is spent
 * relative to the SLO: a rate of one spends it in exactly the SLO period, and
 * a rate of fourteen spends two percent of it in an hour. Multi-window
 * alerting pages only when a long window and a short window both exceed a
 * threshold, so a spike pages quickly and the alert clears as soon as the
 * short window recovers instead of waiting for the long window to drain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(minutes * (longWindow + shortWindow)) with a plain rescan
 *   Space: O(minutes) for the event series
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero shows failed requests per minute.
 *   - Rows one and two show the long and short window burn rates.
 *   - Cells over the threshold are red; the current minute is yellow.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_BAD = [
    0, 1, 0, 2, 1, 0, 1, 1, 0, 2, 1, 0, 1, 0, 2, 1, 120, 145, 160, 130, 2, 1, 0, 1, 2, 0, 1, 8, 9,
    0, 1, 0, 2, 1, 0, 1, 1, 0, 2, 0,
];

/** Sum of a slice of a numeric series, clamped to the available range. */
function windowSum(series: number[], end: number, size: number): number {
    let total = 0;
    let count = 0;
    for (let i = Math.max(0, end - size + 1); i <= end; i += 1) {
        total += series[i] ?? 0;
        count += 1;
    }
    return count === 0 ? 0 : total;
}

/** Number of minutes in a window actually covered before index end. */
function windowCount(end: number, size: number): number {
    return Math.min(end + 1, size);
}

/** Burn rate for a window ending at a minute. */
function burnRate(
    bad: number[],
    end: number,
    size: number,
    requestsPerMinute: number,
    budget: number,
): number {
    const covered = windowCount(end, size);
    if (covered === 0) return 0;
    return windowSum(bad, end, size) / (covered * requestsPerMinute * budget);
}

function makeCells(
    bad: number[],
    longBurns: number[],
    shortBurns: number[],
    upto: number,
    threshold: number,
    allowedPerMinute: number,
    finalState: boolean,
): VisualEntity[] {
    const rows = [bad, longBurns, shortBurns];
    const n = bad.length;
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < n; col += 1) {
            const value = rows[row]?.[col] ?? 0;
            const shown = finalState || col <= upto;
            let state: EntityState = "unvisited";
            if (shown) {
                if (row === 0) {
                    state =
                        value > allowedPerMinute
                            ? "error"
                            : col === upto && !finalState
                              ? "comparing"
                              : "visited";
                } else {
                    state =
                        value >= threshold
                            ? "error"
                            : col === upto && !finalState
                              ? "comparing"
                              : "visited";
                }
            }
            const label = row === 0 ? String(value) : value.toFixed(1);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: shown ? label : "-",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, role: row === 0 ? "failures" : row === 1 ? "long" : "short" },
            });
        }
    }
    return cells;
}

/** The burn-rate alerting generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            bad?: unknown[];
            requestsPerMinute?: number;
            slo?: number;
            longWindow?: number;
            shortWindow?: number;
            threshold?: number;
        } | null) ?? {};
    const bad =
        Array.isArray(task.bad) && task.bad.length > 0
            ? task.bad.map((value) => Math.max(0, Math.round(Number(value) || 0)))
            : [...DEFAULT_BAD];
    const requestsPerMinute = Math.max(
        1,
        Math.floor(Number(task.requestsPerMinute ?? 1000)) || 1000,
    );
    const slo = Math.min(0.999999, Math.max(0.5, Number(task.slo ?? 0.999)));
    const budget = 1 - slo;
    const allowedPerMinute = requestsPerMinute * budget;
    const longWindow = Math.max(
        1,
        Math.min(bad.length, Math.floor(Number(task.longWindow ?? 10)) || 10),
    );
    const shortWindow = Math.max(
        1,
        Math.min(longWindow, Math.floor(Number(task.shortWindow ?? 3)) || 3),
    );
    const threshold = Math.max(0.1, Number(task.threshold ?? 14.4) || 14.4);

    const longBurns: number[] = [];
    const shortBurns: number[] = [];
    const singles: boolean[] = [];
    const multis: boolean[] = [];
    for (let t = 0; t < bad.length; t += 1) {
        const longBurn = burnRate(bad, t, longWindow, requestsPerMinute, budget);
        const shortBurn = burnRate(bad, t, shortWindow, requestsPerMinute, budget);
        longBurns.push(longBurn);
        shortBurns.push(shortBurn);
        singles.push(longBurn >= threshold);
        multis.push(longBurn >= threshold && shortBurn >= threshold);
    }

    const meta = (t: number, phase: string) => ({
        rows: 3,
        cols: bad.length,
        minute: t,
        longBurn: longBurns[t] ?? 0,
        shortBurn: shortBurns[t] ?? 0,
        alertSingle: singles[t] ?? false,
        alertMulti: multis[t] ?? false,
        threshold,
        budget,
        requestsPerMinute,
        phase,
    });

    yield {
        stepNumber: 0,
        entities: makeCells(bad, longBurns, shortBurns, -1, threshold, allowedPerMinute, false),
        edges: [],
        description: `SLO ${(slo * 100).toFixed(3)} percent over ${bad.length} minute(s); error budget ${(budget * 100).toFixed(3)} percent, long window ${longWindow}, short window ${shortWindow}, threshold ${threshold}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(-1, "setup"),
    };

    let step = 1;
    yield {
        stepNumber: step,
        entities: makeCells(bad, longBurns, shortBurns, 0, threshold, allowedPerMinute, false),
        edges: [],
        description: `Ingested ${bad.length} minute(s) with ${bad.reduce((a, b) => a + b, 0)} failed request(s).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, "ingest"),
    };
    step += 1;

    for (let t = 0; t < bad.length; t += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(bad, longBurns, shortBurns, t, threshold, allowedPerMinute, false),
            edges: [],
            description: `Minute ${t}: long-window burn rate ${(longBurns[t] ?? 0).toFixed(1)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(t, "long"),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(bad, longBurns, shortBurns, t, threshold, allowedPerMinute, false),
            edges: [],
            description: `Minute ${t}: short-window burn rate ${(shortBurns[t] ?? 0).toFixed(1)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(t, "short"),
        };
        step += 1;

        const fired = (multis[t] ?? false) && !(multis[t - 1] ?? false);
        const cleared = !(multis[t] ?? false) && t > 0 && (multis[t - 1] ?? false);
        if (fired) {
            yield {
                stepNumber: step,
                entities: makeCells(
                    bad,
                    longBurns,
                    shortBurns,
                    t,
                    threshold,
                    allowedPerMinute,
                    false,
                ),
                edges: [],
                description: `Minute ${t}: both windows exceed ${threshold}, so the page fires.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(t, "fire"),
            };
            step += 1;
        } else if (cleared) {
            yield {
                stepNumber: step,
                entities: makeCells(
                    bad,
                    longBurns,
                    shortBurns,
                    t,
                    threshold,
                    allowedPerMinute,
                    false,
                ),
                edges: [],
                description: `Minute ${t}: short window recovered, so the page clears while the long window is still hot.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta(t, "clear"),
            };
            step += 1;
        }
    }

    const singleAlertMinutes = singles.filter(Boolean).length;
    const multiAlertMinutes = multis.filter(Boolean).length;
    yield {
        stepNumber: step,
        entities: makeCells(
            bad,
            longBurns,
            shortBurns,
            bad.length,
            threshold,
            allowedPerMinute,
            true,
        ),
        edges: [],
        description: `Done: the single-window rule alerts for ${singleAlertMinutes} minute(s), the multi-window rule for ${multiAlertMinutes}, with a peak long burn rate of ${Math.max(...longBurns).toFixed(1)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...meta(bad.length - 1, "done"),
            singleAlertMinutes,
            multiAlertMinutes,
            totalBad: bad.reduce((a, b) => a + b, 0),
            maxLongBurn: Math.max(...longBurns),
            longBurns: [...longBurns],
            shortBurns: [...shortBurns],
        },
    };
}

/** The multi-window burn-rate module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An error budget is an allowance for failure. The burn rate says how many allowances you are spending per unit time. A five-minute spike is loud in a short window but diluted in a one-hour window, so requiring both windows to be hot avoids pages for brief blips while still reacting fast to a real outage.",
        invariants: [
            "The burn rate is the observed failure ratio divided by the budget fraction.",
            "A burn rate of one would exhaust the budget exactly at the end of the SLO period.",
            "The multi-window alert is a conjunction, so it can never be on when the long window is below threshold.",
        ],
        correctness:
            "For a window of m minutes with r requests per minute and budget b, the expected failures at burn rate k are k * m * r * b. Dividing the observed failures by m * r * b therefore recovers k. The conjunction rule is on exactly when both estimates are above the threshold; because the short estimate reacts within its window, the alert clears at most one short window after the incident ends, while the single-window rule remains on until the long window drains.",
        complexityRationale:
            "Each minute rescans the long and short windows, costing O(longWindow + shortWindow) per minute. Keeping the full series and the two burn arrays uses O(minutes) space.",
        uses: [
            "SRE alerting on service level objectives",
            "Balancing page sensitivity against noise",
            "Reporting error budget consumption to product teams",
        ],
        references: [
            "Beyer, Jones, Petoff, and Murphy, Site Reliability Engineering, O'Reilly, Chapter 5",
            "Beyer et al., The Site Reliability Workbook, Chapter 2",
        ],
        workedExample:
            "With 1000 requests per minute and a 99.9 percent SLO the budget is one failure per minute. A minute with 120 failures burns at rate 120. Across the ten-minute long window the default trace peaks near 56, well above the 14.4 threshold, while the three-minute short window falls back within a few minutes of the spike.",
    },
    id: "error-budget-burn-rate",
    name: "Error Budget Burn Rate",
    category: "production-systems",
    complexity: { time: "O(minutes * windows)", space: "O(minutes)" },
    defaultInput: {
        bad: DEFAULT_BAD,
        requestsPerMinute: 1000,
        slo: 0.999,
        longWindow: 10,
        shortWindow: 3,
        threshold: 14.4,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the SLO, the error budget, the request rate, and the two windows",
        "for each minute record requests and failed requests",
        "the long-window burn rate is failures over the budget in that window",
        "the short-window burn rate uses the same formula over a shorter window",
        "page only when both the long and short burn rates exceed the threshold",
        "clear the page as soon as the short window drops below the threshold",
        "done: compare alert minutes for the single and multi-window rules",
    ],
};

export default module;
