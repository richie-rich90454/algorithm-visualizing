/**
 * microservices-todo-app.ts - Microservices for a Todo App
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Appending one item to a todo list is a single function call. This module
 * decomposes it into a chain of services, routes the request through every
 * hop, and adds up the latency while multiplying the availability. The todo
 * still gets stored, but the end-to-end time is the sum of every hop and the
 * chance that all of them are up is the product of their uptimes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k services in the chain
 *   Space: O(k) for the chain and the running totals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each service is a graph node; edges follow the request path.
 *   - The service handling the request is YELLOW (active).
 *   - Completed hops are BLUE (visited); the final todo store is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            services?: string[];
            latencies?: number[];
            availability?: number;
        } | null) ?? {};
    const services =
        Array.isArray(task.services) && task.services.length > 0
            ? task.services.slice(0, 12)
            : [
                  "gateway",
                  "auth",
                  "todos",
                  "validation",
                  "events",
                  "notifications",
                  "search",
                  "database",
              ];
    const latencies = services.map((_, i) =>
        Number.isFinite(task.latencies?.[i])
            ? Number(task.latencies?.[i])
            : ([3, 5, 2, 4, 6, 3, 8, 5][i % 8] as number),
    );
    const availability = Number.isFinite(task.availability)
        ? Math.max(0.5, Math.min(0.999999, Number(task.availability)))
        : 0.99;

    const labels = ["client", ...services];
    const adjacency: Record<string, string[]> = {};
    for (let i = 0; i < labels.length; i += 1) {
        adjacency[labels[i] as string] = i + 1 < labels.length ? [labels[i + 1] as string] : [];
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const setNode = (label: string, state: EntityState): void => {
        const node = byId.get(`node-${label}`);
        if (node) node.state = state;
    };
    const setEdge = (from: string, to: string, state: EntityState): void => {
        const edge = edges.find(
            (e) => e.sourceId === `node-${from}` && e.targetId === `node-${to}`,
        );
        if (edge) edge.state = state;
    };
    const reset = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };

    let step = 0;
    const snap = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph" as const,
        meta: {
            services: services.length,
            latency: 0,
            availability: 1,
            monolithLatency: 0.1,
            monolithAvailability: 0.9999,
            ...meta,
        },
    });

    reset();
    setNode("client", "comparing");
    yield snap(0, "The todo app needs to append one item to a list.", { hops: 0 });
    step += 1;

    yield snap(1, "Do it in one function call: 0.1 ms and one failure domain (99.99% up).", {
        hops: 0,
        latency: 0.1,
        availability: 0.9999,
        monolith: true,
    });
    step += 1;

    reset();
    setNode("client", "active");
    for (let i = 0; i + 1 < labels.length; i += 1)
        setEdge(labels[i] as string, labels[i + 1] as string, "idle");
    yield snap(
        2,
        `Split it into ${services.length} services with their own latencies and uptimes.`,
        {
            hops: services.length,
            latencies: latencies.join(","),
        },
    );
    step += 1;

    let latency = 0;
    let uptime = 1;
    for (let i = 0; i < services.length; i += 1) {
        const service = services[i] as string;
        latency += latencies[i] ?? 0;
        uptime *= availability;
        reset();
        setNode("client", "visited");
        for (let j = 0; j < i; j += 1) setNode(services[j] as string, "visited");
        setNode(service, "comparing");
        for (let j = 0; j < i; j += 1)
            setEdge(labels[j] as string, labels[j + 1] as string, "path");
        setEdge(labels[i] as string, service, "active");
        yield snap(
            3,
            `Hop ${i + 1}: ${service} takes ${latencies[i]} ms; running total ${latency} ms, uptime ${(uptime * 100).toFixed(2)}%.`,
            {
                hop: i + 1,
                service,
                latency,
                availability: uptime,
            },
        );
        step += 1;
    }

    reset();
    for (const node of nodes) node.state = "visited";
    for (const edge of edges) edge.state = "path";
    yield snap(
        4,
        `The request visited all ${services.length} services: latency is the sum, uptime is the product.`,
        {
            latency,
            availability: uptime,
            hops: services.length,
        },
    );
    step += 1;

    yield snap(
        5,
        `Chain: ${latency.toFixed(1)} ms at ${(uptime * 100).toFixed(2)}% up versus monolith: 0.1 ms at 99.99%.`,
        {
            latency,
            availability: uptime,
            speedup: latency / 0.1,
        },
    );
    step += 1;

    reset();
    setNode("client", "sorted");
    for (const service of services) setNode(service, "sorted");
    for (const edge of edges) edge.state = "path";
    yield snap(
        6,
        "Done: the todo was stored, and the architecture added latency and failure modes without changing the result.",
        {
            latency,
            availability: uptime,
            hops: services.length,
            done: true,
        },
    );
}

const module: AlgorithmModule = {
    id: "microservices-todo-app",
    name: "Microservices for a Todo App",
    category: "production-systems",
    complexity: { time: "O(k) hops", space: "O(k)" },
    defaultInput: {
        services: [
            "gateway",
            "auth",
            "todos",
            "validation",
            "events",
            "notifications",
            "search",
            "database",
        ],
        latencies: [3, 5, 2, 4, 6, 3, 8, 5],
        availability: 0.99,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "the todo app needs to append one item to a list",
        "do it in one function call: one latency and one failure domain",
        "split it into a chain of services with their own latencies",
        "route the request through each service in order",
        "accumulate latency as the sum and availability as the product",
        "compare the chain with the single call",
        "done: same todo, many more milliseconds and failure modes",
    ],
    education: {
        intuition:
            "A todo list is a list and an append. Distributing that append across a gateway, an auth service, a validation service, an event bus, a notifier, a search indexer, and a database turns one local operation into a network conversation. Each hop is another chance to be slow or down, and the totals compound: latencies add, availabilities multiply downward.",
        invariants: [
            "The running latency after hop i equals the sum of the first i latencies.",
            "The running uptime after hop i equals the product of the first i availabilities.",
            "The request visits every service exactly once, in chain order.",
        ],
        correctness:
            "The todo is stored by the final hop, so the functional result matches the single call. Latency is additive because the hops are sequential: the request cannot start hop i+1 before hop i finishes. Availability is multiplicative because every hop must be up, and independent failures all succeeding has probability equal to the product. The comparison frame uses those two exact totals.",
        complexityRationale:
            "There are k hops and each costs constant work to account for, so O(k) time and O(k) space. The constants are the joke: k round trips replace one call, so the wall-clock cost grows with k even though the asymptotic class looks harmless.",
        uses: [
            "Teaching the latency and reliability cost of distribution",
            "A checklist before splitting a small service",
            "Estimating end-to-end availability from per-service uptime",
        ],
        references: [
            "Fowler and Lewis, Microservices, martinfowler.com, 2014",
            "Newman, Building Microservices, O'Reilly",
            "Dean and Barroso, The Tail at Scale, 2013",
        ],
        workedExample:
            "Eight services with latencies 3, 5, 2, 4, 6, 3, 8, 5 sum to 36 ms, versus 0.1 ms for the single call. With each service 99% available, the chain is up 0.99^8, about 92.27%, versus 99.99% for the monolith.",
    },
};

export default module;
