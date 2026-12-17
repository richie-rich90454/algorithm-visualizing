/**
 * retry-budget.ts - Client Retry Budget
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A retry budget caps how much extra traffic retries may add. Each successful
 * request credits the budget a little, and each retry spends a token. When the
 * budget is empty a failed request is returned immediately instead of being
 * retried. During an outage successes dry up, the budget drains, and the client
 * stops amplifying load on an already failing dependency.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(requests) for a run
 *   Space: O(1) for the budget and counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the budget, retries, rejections, and successes.
 *   - The counter touched by the current request is yellow.
 *   - The budget bar turns red while it is empty.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SLOT_NAMES = ["budget", "retries", "rejected", "successes"];

function makeBars(state: Record<string, number>, active: number): VisualEntity[] {
    const values = [
        state["budget"] ?? 0,
        state["retries"] ?? 0,
        state["rejected"] ?? 0,
        state["successes"] ?? 0,
    ];
    return SLOT_NAMES.map((name, index) => {
        const value = values[index] ?? 0;
        const isBudget = index === 0;
        const visual: EntityState =
            index === active ? "active" : isBudget && value <= 0 ? "error" : "idle";
        return {
            id: `slot-${index}`,
            type: "bar" as const,
            label: `${name}=${isBudget ? value.toFixed(1) : value}`,
            value,
            state: visual,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            outcomes?: boolean[];
            budget?: number;
            retryCost?: number;
            successCredit?: number;
            cap?: number;
        } | null) ?? {};
    const outcomes = Array.isArray(task.outcomes)
        ? task.outcomes.map((value) => value === true)
        : [false, false, false, false, false, true, false, false, true, false];
    const retryCost = Math.max(0.1, task.retryCost ?? 1);
    const successCredit = Math.max(0, task.successCredit ?? 0.5);
    const cap = Math.max(retryCost, task.cap ?? 5);
    const state: Record<string, number> = {
        budget: Math.min(cap, Math.max(0, task.budget ?? 3)),
        retries: 0,
        rejected: 0,
        successes: 0,
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(state, -1),
        edges: [],
        description: `Starting with a retry budget of ${state["budget"].toFixed(1)} and ${outcomes.length} requests.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...state, index: 0, outcome: "" },
    };
    step += 1;

    for (let index = 0; index < outcomes.length; index += 1) {
        const ok = outcomes[index] ?? false;
        let line: number;
        if (ok) {
            state["successes"] = (state["successes"] ?? 0) + 1;
            state["budget"] = Math.min(cap, (state["budget"] ?? 0) + successCredit);
            line = 2;
        } else if ((state["budget"] ?? 0) >= retryCost) {
            state["retries"] = (state["retries"] ?? 0) + 1;
            state["budget"] = (state["budget"] ?? 0) - retryCost;
            line = 3;
        } else {
            state["rejected"] = (state["rejected"] ?? 0) + 1;
            line = 4;
        }

        yield {
            stepNumber: step,
            entities: makeBars(state, ok ? 3 : line === 3 ? 1 : 2),
            edges: [],
            description: ok
                ? `Request ${index} succeeded and credits the budget.`
                : line === 3
                  ? `Request ${index} failed; the budget funds one retry.`
                  : `Request ${index} failed with an empty budget, so it is rejected fast.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { ...state, index, outcome: ok ? "success" : line === 3 ? "retry" : "rejected" },
        };
        step += 1;

        if (index < outcomes.length - 1) {
            yield {
                stepNumber: step,
                entities: makeBars(state, ok ? 3 : line === 3 ? 1 : 2),
                edges: [],
                description: ok
                    ? "A success adds credit to the budget."
                    : line === 3
                      ? "The retry spends one token from the budget."
                      : "No token is available, so no retry is sent.",
                codeLineNumber: line,
                layout: "array",
                meta: {
                    ...state,
                    index,
                    outcome: ok ? "success" : line === 3 ? "retry" : "rejected",
                },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(state, 0),
        edges: [],
        description:
            "Only successful traffic refills the budget, so an outage cannot sustain a retry storm.",
        codeLineNumber: 5,
        layout: "array",
        meta: { ...state },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(state, -1),
        edges: [],
        description: `Done: ${state["retries"]} retries sent and ${state["rejected"]} requests rejected.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...state },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Retries help when failures are rare, but they multiply load when a dependency is down. A retry budget behaves like a small bank account: successful traffic pays in, retries withdraw, and when the account is empty the client stops retrying. The system then fails fast instead of piling more work onto a struggling service.",
        invariants: [
            "The budget never exceeds the configured cap.",
            "A retry is sent only when the budget covers its cost.",
            "Every request produces exactly one success, one retry, or one rejection.",
        ],
        correctness:
            "Each request is classified once, so the counters sum to the number of requests. A retry is possible only when the budget is at least the retry cost, which keeps total retries bounded by the initial budget plus the credit earned from successes. Once an outage stops successes, the budget drains and further failures are rejected.",
        complexityRationale:
            "The client processes each request with a constant number of arithmetic operations and updates four counters, so time is linear in the request count and space is constant.",
        uses: [
            "Preventing retry storms in microservice clients",
            "Protecting a failing dependency during an outage",
            "Capacity-aware retry policies in service meshes",
        ],
        references: [
            "Bronson et al., Facebook's Traffic Load Balancing, 2018",
            "Google SRE Workbook, Handling Overload and Cascading Failures",
            "gRPC, Retry Policy Configuration",
        ],
        workedExample:
            "With a budget of 3 and five failures in a row, the first three failures consume one token each. The fourth failure finds the budget empty and is rejected immediately, so the client sends three retries rather than five.",
    },
    id: "retry-budget",
    name: "Client Retry Budget",
    category: "production-systems",
    complexity: { time: "O(requests)", space: "O(1)" },
    defaultInput: {
        outcomes: [
            false,
            false,
            false,
            false,
            true,
            false,
            false,
            false,
            true,
            false,
            false,
            false,
            true,
            true,
            false,
            false,
            true,
            true,
            true,
            true,
        ],
        budget: 3,
        retryCost: 1,
        successCredit: 0.5,
        cap: 5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the retry budget and counters",
        "for each incoming request attempt the call once",
        "if it succeeds add credit to the budget and return",
        "if it fails and the budget has tokens retry and spend one",
        "if the budget is empty fail fast instead of retrying",
        "the budget refills only from successful traffic",
        "done: report retries spent and requests rejected",
    ],
};

export default module;
