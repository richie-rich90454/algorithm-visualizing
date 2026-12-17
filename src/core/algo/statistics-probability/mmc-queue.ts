/**
 * mmc-queue.ts - M/M/c Queueing System
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An M/M/c queue has Poisson arrivals, exponential service, and c identical
 * servers. Its steady-state distribution has a simple product form: below c
 * customers the chain behaves like an M/M/1 with load a = lambda / mu, and at
 * or above c the geometric tail decays at rate rho = a / c. Normalizing the
 * weights gives the empty-system probability, and Little's law turns the mean
 * queue length into waiting times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c + N) for N displayed queue states
 *   Space: O(c) for the normalization terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row 0 holds the normalization terms, one per state below c plus the tail.
 *   - Row 1 holds the metrics: utilization, empty probability, Lq, Wq, W, L.
 *   - Cells fill in as each quantity is computed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface QueueInput {
    arrivals?: number;
    service?: number;
    servers?: number;
}

function factorial(n: number): number {
    let value = 1;
    for (let i = 2; i <= n; i += 1) {
        value *= i;
    }
    return value;
}

interface Stage {
    terms: number[];
    revealed: number;
    rho: number;
    p0: number;
    showRho: boolean;
    final: boolean;
    metrics: { lq: number; wq: number; w: number; l: number } | null;
}

function makeCells(servers: number, cols: number, stage: Stage): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < cols; i += 1) {
        let label = "";
        let value = 0;
        let state: EntityState = "idle";
        if (i <= servers) {
            const known = i < stage.revealed;
            label = known ? (stage.terms[i] ?? 0).toFixed(4) : "?";
            value = known ? (stage.terms[i] ?? 0) : 0;
            state = known ? (stage.final ? "sorted" : "comparing") : "idle";
        }
        entities.push({
            id: `term-${i}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i },
        });
    }

    const metricValues: Array<[string, number | null]> = [
        ["rho", stage.showRho ? stage.rho : null],
        ["p0", stage.revealed > servers ? stage.p0 : null],
        ["Lq", stage.metrics?.lq ?? null],
        ["Wq", stage.metrics?.wq ?? null],
        ["W", stage.metrics?.w ?? null],
        ["L", stage.metrics?.l ?? null],
    ];
    metricValues.slice(0, cols).forEach(([name, metric], col) => {
        const known = metric !== null;
        entities.push({
            id: `metric-${col}`,
            type: "cell",
            label: known ? `${name} ${(metric as number).toFixed(4)}` : name,
            value: known ? (metric as number) : 0,
            state: known ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col, metric: name },
        });
    });
    return entities;
}

function makeFrame(
    step: number,
    servers: number,
    cols: number,
    stage: Stage,
    description: string,
    codeLineNumber: number,
    extra: Record<string, number | string | boolean | number[]>,
): VisualFrame {
    return {
        stepNumber: step,
        entities: makeCells(servers, cols, stage),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            servers,
            rho: stage.rho,
            p0: stage.revealed > servers ? stage.p0 : 0,
            revealed: stage.revealed,
            ...(stage.metrics
                ? {
                      lq: stage.metrics.lq,
                      wq: stage.metrics.wq,
                      w: stage.metrics.w,
                      l: stage.metrics.l,
                  }
                : {}),
            ...extra,
        },
    };
}

/** The M/M/c queue generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QueueInput | null) ?? {};
    const arrivals = typeof task.arrivals === "number" && task.arrivals > 0 ? task.arrivals : 2;
    const service = typeof task.service === "number" && task.service > 0 ? task.service : 1.5;
    const servers =
        typeof task.servers === "number" && task.servers >= 1
            ? Math.min(20, Math.floor(task.servers))
            : 3;

    const offered = arrivals / service;
    const rho = offered / servers;
    const cols = Math.max(servers + 1, 6);

    if (rho >= 1) {
        yield {
            stepNumber: 0,
            entities: makeCells(servers, cols, {
                terms: new Array<number>(servers + 1).fill(0),
                revealed: 0,
                rho,
                p0: 0,
                showRho: true,
                final: false,
                metrics: null,
            }),
            edges: [],
            description: `Utilization ${rho.toFixed(4)} is at least one, so the queue grows without bound and has no steady state.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { rows: 2, cols, servers, rho, offered, unstable: true },
        };
        return;
    }

    const terms: number[] = [];
    for (let k = 0; k < servers; k += 1) {
        terms.push(Math.pow(offered, k) / factorial(k));
    }
    terms.push(Math.pow(offered, servers) / (factorial(servers) * (1 - rho)));
    const p0 = 1 / terms.reduce((sum, value) => sum + value, 0);

    const probabilities: number[] = [];
    for (let n = 0; n < servers + 8; n += 1) {
        if (n < servers) {
            probabilities.push(p0 * (Math.pow(offered, n) / factorial(n)));
        } else {
            probabilities.push(
                p0 * (Math.pow(offered, servers) / factorial(servers)) * Math.pow(rho, n - servers),
            );
        }
    }

    const lq = (p0 * Math.pow(offered, servers) * rho) / (factorial(servers) * (1 - rho) ** 2);
    const wq = lq / arrivals;
    const w = wq + 1 / service;
    const l = arrivals * w;
    const erlangC = (p0 * Math.pow(offered, servers)) / (factorial(servers) * (1 - rho));

    const stage: Stage = {
        terms,
        revealed: 0,
        rho,
        p0,
        showRho: false,
        final: false,
        metrics: null,
    };
    let step = 0;

    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Start with arrival rate ${arrivals}, service rate ${service} per server, and ${servers} servers.`,
        0,
        { offered, probabilities: [], cumulative: 0 },
    );
    step += 1;

    stage.showRho = true;
    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Offered load ${offered.toFixed(4)} over ${servers} servers gives utilization ${rho.toFixed(4)}.`,
        1,
        { offered, probabilities: [], cumulative: 0 },
    );
    step += 1;

    let cumulative = 0;
    for (let k = 0; k < servers; k += 1) {
        cumulative += terms[k] ?? 0;
        stage.revealed = k + 1;
        yield makeFrame(
            step,
            servers,
            cols,
            stage,
            `Add the term for ${k} customer${k === 1 ? "" : "s"}: running sum ${cumulative.toFixed(4)}.`,
            2,
            { offered, probabilities: [], cumulative },
        );
        step += 1;
    }

    cumulative += terms[servers] ?? 0;
    stage.revealed = servers + 1;
    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Add the geometric tail for all states at or above ${servers} servers: total ${cumulative.toFixed(4)}.`,
        3,
        { offered, probabilities: [], cumulative },
    );
    step += 1;

    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Invert the total to get the empty-system probability ${p0.toFixed(5)}.`,
        4,
        { offered, probabilities: [], cumulative },
    );
    step += 1;

    stage.final = true;
    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Queue-length probabilities for states 0 through ${probabilities.length - 1}: ${probabilities
            .slice(0, 5)
            .map((p) => p.toFixed(4))
            .join(", ")} ...`,
        5,
        { offered, probabilities, cumulative, erlangC },
    );
    step += 1;

    stage.metrics = { lq, wq, w, l };
    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Mean queue length ${lq.toFixed(4)} gives waiting time ${wq.toFixed(4)}, sojourn time ${w.toFixed(4)}, and system size ${l.toFixed(4)}.`,
        6,
        { offered, probabilities, cumulative, erlangC },
    );
    step += 1;

    yield makeFrame(
        step,
        servers,
        cols,
        stage,
        `Done: with probability ${erlangC.toFixed(4)} an arrival waits, for ${wq.toFixed(4)} time units on average.`,
        7,
        { offered, probabilities, cumulative, erlangC },
    );
}

/** The M/M/c queue module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of customers flowing into a bank with c tellers. When fewer than c are inside, everyone is served immediately and the crowd behaves like a single-server queue with load a. Once all tellers are busy, departures happen at rate c * mu, so the tail shrinks geometrically at rate rho. If rho reaches one, arrivals outpace service on average and the line has no steady state.",
        invariants: [
            "The steady-state weights satisfy pi(n+1) / pi(n) = lambda / (min(n, c) * mu).",
            "The normalized probabilities sum to one.",
            "The mean number in the system equals the mean number waiting plus the offered load.",
        ],
        correctness:
            "The birth-death chain for the number in system has birth rate lambda and death rate min(n, c) * mu, which is irreducible and positive recurrent exactly when lambda < c * mu. Solving the detailed-balance recursion gives the product-form weights used here, and normalizing them gives pi0. Little's law L = lambda * W then follows from the ergodic theorem applied to the arrival and departure processes, so the reported waiting times are exact for the model.",
        complexityRationale:
            "Computing the c normalization terms costs O(c) multiplications, and filling N displayed state probabilities costs O(N). Only the term list is kept, so space is O(c).",
        uses: [
            "Sizing call centers and support desks",
            "Capacity planning for web servers and connection pools",
            "Modeling emergency departments and checkout lanes",
        ],
        references: [
            "Erlang, Solution of some problems in the theory of probabilities, 1917",
            "Gross, Shortle, Thompson, and Harris, Fundamentals of Queueing Theory, 5th edition",
        ],
        workedExample:
            "With lambda 2, mu 1.5, and 3 servers, the offered load is 4/3 and rho is 4/9. The normalization terms are 1, 4/3, and 8/9, plus the tail (64/27) / (6 * 5/9) = 32/45. Inverting their sum gives pi0, and the queue-length probabilities follow from the recursion.",
    },
    id: "mmc-queue",
    name: "M/M/c Queue",
    category: "statistics-probability",
    complexity: { time: "O(c + N)", space: "O(c)" },
    defaultInput: { arrivals: 2, service: 1.5, servers: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the arrival rate, service rate, and number of servers",
        "compute the offered load and the utilization",
        "for each state below c servers, add its normalized term",
        "add the geometric tail for states at or above c servers",
        "invert the total to obtain the empty-system probability",
        "multiply by each state weight to get the queue-length probabilities",
        "compute the average queue length and apply Little's law",
        "done: report waiting time, sojourn time, and system size",
    ],
};

export default module;
