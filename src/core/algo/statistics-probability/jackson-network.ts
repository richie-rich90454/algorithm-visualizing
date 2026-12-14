/**
 * jackson-network.ts - Jackson Queueing Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Jackson network is a set of queues with external Poisson arrivals, where
 * customers finishing at node j travel to node i with routing probability
 * r_ji. The traffic equations lambda_i = gamma_i + sum_j lambda_j r_ji
 * determine the total arrival rate at every node, and if every utilization
 * rho_i = lambda_i / mu_i stays below one the network is stable. Its
 * stationary distribution then factorizes into independent M/M/1 queues, so
 * each node behaves as if it were alone and the mean number of customers is
 * the sum of rho_i / (1 - rho_i).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2) for n nodes in the routing solve
 *   Space: O(n^2) for the routing matrix and O(n) for the rates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per node shows its rate, utilization, or mean queue length
 *     depending on the phase.
 *   - meta carries the full rate vector, utilization vector, and total number
 *     of customers.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    serviceRates?: number[];
    externalArrivals?: number[];
    routing?: number[][];
    tolerance?: number;
    maxIterations?: number;
}

/** Bars for one quantity per node. */
function makeBars(values: number[], labels: string[]): VisualEntity[] {
    let peak = 0;
    for (let i = 1; i < values.length; i += 1) {
        if ((values[i] ?? 0) > (values[peak] ?? 0)) peak = i;
    }
    return values.map((value, index) => ({
        id: `node-${index}`,
        type: "bar" as const,
        label: labels[index] ?? String(index),
        value,
        state: (index === peak ? "active" : "visited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { node: index, value },
    }));
}

/** The Jackson network generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const mu = task.serviceRates ?? [4, 3, 5];
    const gamma = task.externalArrivals ?? [2, 0, 0];
    const routing = task.routing ?? [
        [0, 0.6, 0.2],
        [0, 0, 0.5],
        [0.4, 0.1, 0],
    ];
    const tolerance = typeof task.tolerance === "number" ? task.tolerance : 1e-6;
    const maxIterations =
        typeof task.maxIterations === "number" ? Math.max(1, task.maxIterations) : 50;
    const n = mu.length;

    let lambda = gamma.slice();
    const rho: number[] = Array.from({ length: n }, () => 0);
    const mean: number[] = Array.from({ length: n }, () => 0);
    let total = 0;
    let change = Infinity;
    let step = 0;
    let iteration = 0;

    yield {
        stepNumber: step,
        entities: makeBars(
            lambda,
            lambda.map((value, i) => `lambda${i}=${value.toFixed(3)}`),
        ),
        edges: [],
        description: `Initialize the traffic rates with the external arrivals (${gamma.join(", ")}).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { lambda: [...lambda], gamma: [...gamma], mu: [...mu] },
    };
    step += 1;

    while (change > tolerance && iteration < maxIterations) {
        iteration += 1;
        yield {
            stepNumber: step,
            entities: makeBars(
                lambda,
                lambda.map((value, i) => `lambda${i}=${value.toFixed(3)}`),
            ),
            edges: [],
            description: `Iteration ${iteration}: previous change ${Number.isFinite(change) ? change.toExponential(2) : "infinity"}; repeat the traffic equations.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { iteration, change, lambda: [...lambda] },
        };
        step += 1;

        const next = Array.from({ length: n }, (_, i) => {
            let inflow = gamma[i] ?? 0;
            for (let j = 0; j < n; j += 1) {
                inflow += (lambda[j] ?? 0) * (routing[j]?.[i] ?? 0);
            }
            return inflow;
        });
        change = next.reduce(
            (acc, value, i) => Math.max(acc, Math.abs(value - (lambda[i] ?? 0))),
            0,
        );
        lambda = next;
        yield {
            stepNumber: step,
            entities: makeBars(
                lambda,
                lambda.map((value, i) => `lambda${i}=${value.toFixed(3)}`),
            ),
            edges: [],
            description: `Solve one sweep: lambda = (${lambda.map((value) => value.toFixed(4)).join(", ")}), largest change ${change.toExponential(2)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { iteration, lambda: [...lambda], change },
        };
        step += 1;

        for (let i = 0; i < n; i += 1) {
            rho[i] = (lambda[i] ?? 0) / Math.max(mu[i] ?? 1, 1e-12);
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                rho,
                rho.map((value, i) => `rho${i}=${value.toFixed(3)}`),
            ),
            edges: [],
            description: `Utilizations rho = lambda / mu = (${rho.map((value) => value.toFixed(4)).join(", ")}).`,
            codeLineNumber: 3,
            layout: "array",
            meta: { iteration, rho: [...rho], lambda: [...lambda] },
        };
        step += 1;

        const stable = rho.every((value) => value < 1);
        yield {
            stepNumber: step,
            entities: makeBars(
                rho,
                rho.map((value, i) => `rho${i}=${value.toFixed(3)}`),
            ),
            edges: [],
            description: stable
                ? "Every utilization is below one, so the network is stable."
                : "At least one utilization is at least one; the network would be unstable.",
            codeLineNumber: 4,
            layout: "array",
            meta: { iteration, stable, maxRho: Math.max(...rho) },
        };
        step += 1;

        for (let i = 0; i < n; i += 1) {
            const r = Math.min(rho[i] ?? 0, 1 - 1e-12);
            mean[i] = r / (1 - r);
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                mean,
                mean.map((value, i) => `L${i}=${value.toFixed(3)}`),
            ),
            edges: [],
            description: `Mean customers per node L_i = rho_i / (1 - rho_i) = (${mean.map((value) => value.toFixed(4)).join(", ")}).`,
            codeLineNumber: 5,
            layout: "array",
            meta: { iteration, mean: [...mean], rho: [...rho] },
        };
        step += 1;

        total = mean.reduce((acc, value) => acc + value, 0);
        yield {
            stepNumber: step,
            entities: makeBars(
                mean,
                mean.map((value, i) => `L${i}=${value.toFixed(3)}`),
            ),
            edges: [],
            description: `Total expected customers in the network: ${total.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { iteration, total, mean: [...mean] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            lambda,
            lambda.map((value, i) => `lambda${i}=${value.toFixed(3)}`),
        ),
        edges: [],
        description: `Done after ${iteration} iterations: rates (${lambda.map((value) => value.toFixed(4)).join(", ")}), utilizations (${rho.map((value) => value.toFixed(4)).join(", ")}), total customers ${total.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { lambda: [...lambda], rho: [...rho], mean: [...mean], total, iterations: iteration },
    };
}

/** The Jackson network module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In a network of queues, a customer finishing at one station may join another, so the arrival rate seen by a node is its own external traffic plus everything routed to it. The traffic equations are a linear fixed point for those rates. Once they are known, each node looks like a standalone M/M/1 queue, and the surprising Jackson theorem says the whole network's stationary law is the product of those per-node laws.",
        invariants: [
            "Every traffic rate is nonnegative and at least its external arrival rate.",
            "The utilization is lambda_i / mu_i and the network is stable exactly when every utilization is below one.",
            "The total mean number of customers equals the sum of the per-node means.",
        ],
        correctness:
            "The traffic equations are linear, lambda = gamma + R^T lambda, so the iteration is a fixed-point map whose convergence rate is the spectral radius of R^T. For a stable open network that radius is below one and the unique solution is (I - R^T)^{-1} gamma. Jackson's theorem then factors the stationary distribution as a product of geometric terms (1 - rho_i) rho_i^{n_i}, which is verified by checking that it satisfies the global balance equations. Summing n_i over that product gives rho_i / (1 - rho_i).",
        complexityRationale:
            "Each sweep computes n new rates, and each new rate sums over n routing entries, so one sweep is O(n^2). With I iterations the total is O(I * n^2). The routing matrix is the dominant storage at O(n^2), while the rate, utilization, and mean vectors are O(n).",
        uses: [
            "Capacity planning for service and manufacturing systems",
            "Modeling job shops, call centers, and packet networks",
            "A product-form building block for more general queueing networks",
        ],
        references: [
            "Jackson, Networks of Waiting Lines, Operations Research, 1957",
            "Kelly, Reversibility and Stochastic Networks, 1979",
            "Gross, Shortle, Thompson, and Harris, Fundamentals of Queueing Theory, 5th edition, 2018",
        ],
        workedExample:
            "With service rates (4, 3, 5), external arrivals (2, 0, 0), and routing from node 0 to 1 and 2, from 1 to 2, and from 2 back to 0 and 1, the traffic equations give about (2.533, 1.653, 1.333). The utilizations are (0.633, 0.551, 0.267), all below one, so the mean customers per node are (1.727, 1.227, 0.364) and the network holds about 3.318 customers on average.",
    },
    id: "jackson-network",
    name: "Jackson Network",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: {
        serviceRates: [4, 3, 5],
        externalArrivals: [2, 0, 0],
        routing: [
            [0, 0.6, 0.2],
            [0, 0, 0.5],
            [0.4, 0.1, 0],
        ],
        tolerance: 1e-6,
        maxIterations: 50,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the traffic rates with the external arrivals",
        "repeat until the rates stop changing",
        "for each node i: lambda_i = gamma_i + sum over j of lambda_j r_ji",
        "compute the utilization rho_i = lambda_i / mu_i",
        "check that every rho_i is below one for stability",
        "compute the mean number at node i = rho_i / (1 - rho_i)",
        "sum over nodes to get the total mean number",
        "done: report the rates, utilizations, and expected customers",
    ],
};

export default module;
