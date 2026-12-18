/**
 * cristian-clock-sync.ts - Cristian's Clock Synchronization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A client with an unreliable clock asks a time server for the current time.
 * It records the local time t0 before sending and t1 when the reply arrives,
 * so the round-trip time is t1 - t0. If the server timestamp is taken somewhere
 * inside that interval, the server time when the reply arrives lies between the
 * stamp and the stamp plus the round trip, and the midpoint stamp plus half the
 * round trip has error at most half the round trip. Adding that estimate minus
 * t1 to the local clock is Cristian's offset correction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e) for e request-reply exchanges
 *   Space: O(e) for the exchange table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one exchange with columns t0, server stamp, t1, round trip,
 *     midpoint estimate, offset, and error bound.
 *   - The cell being computed is yellow; completed rows are green.
 *   - meta carries the corrected clock and the uncertainty.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Exchange {
    t0: number;
    server: number;
    t1: number;
}

interface ClockInput {
    clock?: number;
    exchanges?: Exchange[];
}

const defaultClock = 1000;
const defaultExchanges: Exchange[] = [
    { t0: 1000, server: 1040, t1: 1010 },
    { t0: 1020, server: 1075, t1: 1050 },
];
const COLUMNS = ["t0", "server", "t1", "rtt", "estimate", "offset", "bound"];

/** Build the exchange table with one row per request and seven columns. */
function makeCells(table: string[][], active: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        for (let col = 0; col < COLUMNS.length; col += 1) {
            const label = table[row]?.[col] ?? "-";
            let state: EntityState = "idle";
            if (label !== "-") {
                state = row === active ? "comparing" : row < active ? "sorted" : "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: Number.parseFloat(label) || 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: COLUMNS[col]! },
            });
        }
    }
    return cells;
}

/** The Cristian clock synchronization generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ClockInput | null) ?? {};
    const exchanges: Exchange[] =
        Array.isArray(task.exchanges) && task.exchanges.length > 0
            ? task.exchanges
                  .filter(
                      (exchange) =>
                          exchange &&
                          Number.isFinite(Number(exchange.t0)) &&
                          Number.isFinite(Number(exchange.server)) &&
                          Number.isFinite(Number(exchange.t1)) &&
                          Number(exchange.t1) >= Number(exchange.t0),
                  )
                  .map((exchange) => ({
                      t0: Number(exchange.t0),
                      server: Number(exchange.server),
                      t1: Number(exchange.t1),
                  }))
                  .slice(0, 8)
            : defaultExchanges.map((exchange) => ({ ...exchange }));
    const safeExchanges =
        exchanges.length > 0 ? exchanges : defaultExchanges.map((exchange) => ({ ...exchange }));
    let clock =
        typeof task.clock === "number" && Number.isFinite(task.clock) ? task.clock : defaultClock;
    const table: string[][] = safeExchanges.map(() => new Array(COLUMNS.length).fill("-"));
    let step = 0;
    const base = {
        rows: safeExchanges.length,
        cols: COLUMNS.length,
        clock,
        exchange: -1,
        rtt: 0,
        estimate: 0,
        offset: 0,
        bound: 0,
        done: false,
    };

    yield {
        stepNumber: step++,
        entities: makeCells(table, -1),
        edges: [],
        description: `Client clock reads ${clock.toFixed(1)}; ${safeExchanges.length} request-reply exchange(s) will be measured.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };

    for (let index = 0; index < safeExchanges.length; index += 1) {
        const exchange = safeExchanges[index]!;
        const rtt = exchange.t1 - exchange.t0;
        const estimate = exchange.server + rtt / 2;
        const offset = estimate - exchange.t1;
        const bound = rtt / 2;
        table[index]![0] = exchange.t0.toFixed(1);
        table[index]![1] = exchange.server.toFixed(1);
        table[index]![2] = exchange.t1.toFixed(1);
        const meta = {
            ...base,
            exchange: index,
            t0: exchange.t0,
            server: exchange.server,
            t1: exchange.t1,
            rtt,
            estimate,
            offset,
            bound,
            clock,
        };

        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Exchange ${index + 1}: the client records send time t0 = ${exchange.t0}.`,
            codeLineNumber: 0,
            layout: "grid",
            meta,
        };

        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `The server stamps its own clock at ${exchange.server} and replies.`,
            codeLineNumber: 1,
            layout: "grid",
            meta,
        };

        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `The reply arrives at local time t1 = ${exchange.t1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta,
        };

        table[index]![3] = rtt.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Round trip is t1 - t0 = ${rtt.toFixed(1)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta,
        };

        table[index]![4] = estimate.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Midpoint estimate is server + rtt/2 = ${estimate.toFixed(1)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta,
        };

        table[index]![5] = offset.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Offset is estimate - t1 = ${offset.toFixed(1)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta,
        };

        table[index]![6] = bound.toFixed(1);
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Uncertainty is plus or minus rtt/2 = ${bound.toFixed(1)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta,
        };

        clock = exchange.t1 + offset;
        yield {
            stepNumber: step++,
            entities: makeCells(table, index),
            edges: [],
            description: `Adjust the local clock by the offset: it now reads ${clock.toFixed(1)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { ...meta, clock },
        };
    }

    const lastExchange = safeExchanges[safeExchanges.length - 1]!;
    const lastRtt = lastExchange.t1 - lastExchange.t0;
    const lastEstimate = lastExchange.server + lastRtt / 2;
    const lastBound = lastRtt / 2;
    yield {
        stepNumber: step,
        entities: makeCells(table, safeExchanges.length - 1),
        edges: [],
        description: `Done: synchronized clock ${clock.toFixed(1)} with last error bound plus or minus ${lastBound.toFixed(1)}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: {
            ...base,
            clock,
            exchange: safeExchanges.length - 1,
            t0: lastExchange.t0,
            server: lastExchange.server,
            t1: lastExchange.t1,
            rtt: lastRtt,
            estimate: lastEstimate,
            offset: lastEstimate - lastExchange.t1,
            bound: lastBound,
            done: true,
        },
    };
}

/** The Cristian clock synchronization module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "You cannot read a remote clock instantly. Send a request, note when you sent it and when the answer came back, and you know the total round trip. The server's reading was taken somewhere in that window, so half the round trip is the most the true time can differ from the midpoint guess. Add that guess minus your arrival reading to your clock and you are within half a round trip of the server.",
        invariants: [
            "The round trip is never negative because t1 is recorded after t0.",
            "The server stamp lies in the interval from t0 to t1 plus the true one-way delay.",
            "The midpoint estimate never exceeds the server stamp by more than the round trip.",
            "The offset applied to the clock equals the estimate minus t1.",
        ],
        correctness:
            "Let the server's stamp be taken at local instant s with t0 <= s <= t1. When the reply arrives at t1 the true server time is server + (t1 - s), which lies between server and server + rtt. The midpoint estimate server + rtt/2 is the center of that interval, so its distance from the true time is at most rtt/2. Setting the clock to t1 + offset = estimate gives exactly that bounded error. An asymmetric network shifts the true time within the interval but never outside it, which is why the bound is conservative rather than exact.",
        complexityRationale:
            "Each exchange needs a constant number of arithmetic operations and one table row, so e exchanges cost O(e) time and O(e) space.",
        uses: [
            "Synchronizing clocks in distributed systems",
            "Estimating offset and delay in NTP-style protocols",
            "Bounding clock error when only round-trip measurements are available",
        ],
        references: [
            "Cristian, A Probabilistic Clock Synchronization Algorithm, Distributed Computing, 1989",
            "Mills, Network Time Protocol (RFC 5905)",
            "Tanenbaum and van Steen, Distributed Systems, clock synchronization chapter",
        ],
        workedExample:
            "The client sends at t0 = 1000 and receives at t1 = 1010, so the round trip is 10. The server stamped 1040, making the midpoint estimate 1045 and the offset 35. The true server time at arrival is between 1040 and 1050, so 1045 is off by at most 5. A second exchange with a round trip of 30 has a wider error bound of 15, showing why a smaller round trip gives a better correction.",
    },
    id: "cristian-clock-sync",
    name: "Cristian's Clock Synchronization",
    category: "parallel-distributed",
    complexity: { time: "O(e)", space: "O(e)" },
    defaultInput: { clock: defaultClock, exchanges: defaultExchanges },
    visualType: "grid",
    run,
    pseudocode: [
        "record the local time before sending the request",
        "the server stamps its own time and replies",
        "record the local time when the reply arrives",
        "round-trip time is the difference of the two local stamps",
        "assume the server stamp lies midway, so add half the round trip",
        "the offset is the estimate minus the arrival time",
        "the uncertainty is plus or minus half the round trip",
        "adjust the local clock by the offset",
        "done: report the synchronized time and the error bound",
    ],
};

export default module;
