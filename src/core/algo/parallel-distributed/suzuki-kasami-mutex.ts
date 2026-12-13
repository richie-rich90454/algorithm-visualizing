/**
 * suzuki-kasami-mutex.ts - Suzuki-Kasami Token-Based Mutual Exclusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single token circulates among sites. The token carries a first-in
 * first-out queue of requesting sites and an array LN of the last request
 * number granted to each site. A site that wants the critical section
 * increments its request number and broadcasts REQUEST. Receivers keep the
 * maximum request number they have seen per site in RN and, if they hold an
 * idle token, enqueue the requester. On leaving the critical section a site
 * records its granted number in LN and forwards the token to the queue head,
 * so exactly one site can be inside at a time and requests are served fairly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events * sites) for the simulated message deliveries
 *   Space: O(events * sites) for the trace snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each site is a node: green inside the critical section, yellow holding
 *     the token, blue waiting, gray idle.
 *   - A directed edge points from the token holder to the next site in line.
 *   - The metadata carries the token queue, LN, and the request numbers.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface TokenScriptEvent {
    site: number;
    action: "request" | "exit";
}

export interface TokenStep {
    kind: string;
    line: number;
    holder: number;
    queue: number[];
    ln: number[];
    inCS: boolean[];
    waiting: boolean[];
    rn: number[][];
    site: number;
    to: number;
    sn: number;
    entries: number;
    passes: number;
}

export interface TokenRun {
    steps: TokenStep[];
    csOrder: number[];
    passes: number;
    entries: number;
    finalHolder: number;
    finalQueue: number[];
}

/** Simulate the token algorithm over a script of request and exit events. */
export function simulateSuzukiKasami(sites: number, script: TokenScriptEvent[]): TokenRun {
    const n = Math.max(1, sites);
    const RN: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    const token = { holder: 0, Q: [] as number[], LN: Array.from({ length: n }, () => 0) };
    const hasToken = Array.from({ length: n }, (_, index) => index === 0);
    const inCS = Array.from({ length: n }, () => false);
    const waiting = Array.from({ length: n }, () => false);
    const steps: TokenStep[] = [];
    const csOrder: number[] = [];
    let entries = 0;
    let passes = 0;

    const push = (kind: string, line: number, site = -1, to = -1, sn = 0): void => {
        steps.push({
            kind,
            line,
            holder: token.holder,
            queue: [...token.Q],
            ln: [...token.LN],
            inCS: [...inCS],
            waiting: [...waiting],
            rn: RN.map((row) => [...row]),
            site,
            to,
            sn,
            entries,
            passes,
        });
    };

    const onToken = (site: number): void => {
        token.LN[site] = RN[site]?.[site] ?? 0;
        push("token-receive", 6, site);
        if (waiting[site]) {
            waiting[site] = false;
            inCS[site] = true;
            entries += 1;
            csOrder.push(site);
            push("enter", 6, site);
        } else if (token.Q.length > 0) {
            passToken(site);
        }
    };

    const passToken = (site: number): void => {
        if (token.Q.length === 0) return;
        const next = token.Q.shift() as number;
        hasToken[site] = false;
        token.holder = next;
        hasToken[next] = true;
        passes += 1;
        push("token-pass", 5, site, next);
        onToken(next);
    };

    const request = (site: number): void => {
        if (inCS[site] || waiting[site]) return;
        RN[site]![site] = (RN[site]?.[site] ?? 0) + 1;
        waiting[site] = true;
        const sn = RN[site]![site]!;
        push("request", 1, site, -1, sn);
        for (let j = 0; j < n; j += 1) {
            if (j === site) continue;
            RN[j]![site] = Math.max(RN[j]?.[site] ?? 0, sn);
            push("rn-update", 2, j, site, sn);
            if (hasToken[j] && (RN[j]?.[site] ?? 0) > (token.LN[site] ?? 0) && !token.Q.includes(site)) {
                token.Q.push(site);
                push("enqueue", 3, j, site, sn);
            }
        }
        for (let j = 0; j < n; j += 1) {
            if (!hasToken[j] || inCS[j]) continue;
            if (waiting[j] && !token.Q.includes(j) && (RN[j]?.[j] ?? 0) > (token.LN[j] ?? 0)) {
                token.Q.push(j);
                push("enqueue", 3, j, j, RN[j]?.[j] ?? 0);
            }
            passToken(j);
            break;
        }
    };

    const exit = (site: number): void => {
        if (!inCS[site]) return;
        inCS[site] = false;
        token.LN[site] = RN[site]?.[site] ?? 0;
        push("exit", 4, site);
        if (token.Q.length > 0) passToken(site);
    };

    push("init", 0);
    for (const event of script) {
        if (event.site < 0 || event.site >= n) continue;
        if (event.action === "request") request(event.site);
        else exit(event.site);
    }
    push("done", 7);

    return {
        steps,
        csOrder,
        passes,
        entries,
        finalHolder: token.holder,
        finalQueue: [...token.Q],
    };
}

/** Node entities for the three sites. */
function makeNodes(step: TokenStep, n: number): VisualEntity[] {
    return Array.from({ length: n }, (_, index) => {
        let state: EntityState = "idle";
        if (step.inCS[index]) state = "active";
        else if (step.holder === index) state = "pivot";
        else if (step.waiting[index]) state = "comparing";
        return {
            id: `site-${index}`,
            type: "node" as const,
            label: `S${index}`,
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                inCS: step.inCS[index] ?? false,
                waiting: step.waiting[index] ?? false,
                hasToken: step.holder === index,
                requestNumber: step.rn[index]?.[index] ?? 0,
            },
        };
    });
}

/** The token edge points at the next site in line. */
function makeEdges(step: TokenStep, n: number): VisualEdge[] {
    const next = step.queue[0];
    if (next === undefined || next === step.holder || next < 0 || next >= n) return [];
    return [
        {
            id: `token-${step.holder}-${next}`,
            sourceId: `site-${step.holder}`,
            targetId: `site-${next}`,
            label: "token",
            state: "path",
            directed: true,
        },
    ];
}

/** The Suzuki-Kasami generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { sites?: number; script?: Array<{ site?: number; action?: string }> } | null) ?? {};
    const n = Math.max(1, Math.min(6, Math.floor(Number(task.sites ?? 3)) || 3));
    const defaultScript: TokenScriptEvent[] = [
        { site: 0, action: "request" },
        { site: 1, action: "request" },
        { site: 2, action: "request" },
        { site: 0, action: "exit" },
        { site: 0, action: "request" },
        { site: 1, action: "exit" },
        { site: 2, action: "exit" },
        { site: 1, action: "request" },
        { site: 0, action: "exit" },
        { site: 1, action: "exit" },
    ];
    const script: TokenScriptEvent[] = Array.isArray(task.script) && task.script.length > 0
        ? task.script
              .map((event) => ({
                  site: Math.floor(Number(event.site ?? 0)) || 0,
                  action: event.action === "exit" ? ("exit" as const) : ("request" as const),
              }))
              .filter((event) => event.site >= 0 && event.site < n)
        : defaultScript;
    const result = simulateSuzukiKasami(n, script);

    for (let index = 0; index < result.steps.length; index += 1) {
        const step = result.steps[index]!;
        yield {
            stepNumber: index,
            entities: makeNodes(step, n),
            edges: makeEdges(step, n),
            description:
                step.kind === "token-pass"
                    ? `Token moves from site ${step.site} to site ${step.to}.`
                    : step.kind === "enter"
                      ? `Site ${step.site} enters the critical section.`
                      : step.kind === "rn-update"
                        ? `Site ${step.site} records request ${step.sn} from site ${step.to}.`
                        : step.kind === "enqueue"
                          ? `Site ${step.site} enqueues site ${step.to}.`
                          : step.kind === "exit"
                            ? `Site ${step.site} leaves the critical section.`
                            : step.kind === "request"
                              ? `Site ${step.site} requests the critical section with number ${step.sn}.`
                              : step.kind === "init"
                                ? `Token starts at site 0 with an empty queue.`
                                : `Done: ${result.entries} entry(ies), ${result.passes} token pass(es), token at site ${result.finalHolder}.`,
            codeLineNumber: step.line,
            layout: "graph",
            meta: {
                sites: n,
                kind: step.kind,
                holder: step.holder,
                queue: [...step.queue],
                ln: [...step.ln],
                inCS: [...step.inCS],
                waiting: [...step.waiting],
                site: step.site,
                to: step.to,
                sn: step.sn,
                entries: step.entries,
                passes: step.passes,
                csOrder: [...result.csOrder],
            },
        };
    }
}

/** The Suzuki-Kasami module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "One token is the right to enter. Instead of asking a coordinator, a site appends its request to a queue that travels with the token. When the token reaches you and you are at the front, you enter, finish, and hand the token to the next name in line. Request numbers let the token skip requests that were already granted.",
        invariants: [
            "Exactly one site holds the token at any time.",
            "At most one site is inside the critical section.",
            "The token queue has no duplicate site and is served in order.",
            "LN[i] never exceeds the request number granted to site i.",
        ],
        correctness:
            "A site enters only after receiving the token, and it keeps the token until it exits, so two sites can never be inside together. On exit it grants its request number in LN and passes the token to the queue head. A request is enqueued only when its number exceeds LN, so it stays queued until granted. Because the queue is served in order and every request is enqueued, each requester eventually reaches the head, which gives no starvation.",
        complexityRationale:
            "Each request sends one message per other site and each token move touches constant state, so an event costs O(sites). Saving a snapshot after every trace entry takes O(events * sites) space in this teaching simulation; a real implementation stores only the token and per-site arrays.",
        uses: [
            "Mutual exclusion in message-passing systems without a central server",
            "Teaching token-based synchronization and request numbering",
            "Comparing token algorithms with quorum-based ones",
        ],
        references: [
            "Suzuki and Kasami, A Distributed Mutual Exclusion Algorithm, ACM TOCS 1985",
            "Raynal, Distributed Algorithms and Protocols, mutual exclusion chapters",
            "Singhal and Shivaratri, Advanced Concepts in Operating Systems",
        ],
        workedExample:
            "Three sites request in order 0, 1, 2 while site 0 holds the token. Site 0 enters, then on exit grants the token to site 1, then site 2, and afterwards to site 0 again when it requests a second time. The critical-section order matches the request order.",
    },
    id: "suzuki-kasami-mutex",
    name: "Suzuki-Kasami Mutual Exclusion",
    category: "parallel-distributed",
    complexity: { time: "O(events * sites)", space: "O(events * sites)" },
    defaultInput: {
        sites: 3,
        script: [
            { site: 0, action: "request" },
            { site: 1, action: "request" },
            { site: 2, action: "request" },
            { site: 0, action: "exit" },
            { site: 0, action: "request" },
            { site: 1, action: "exit" },
            { site: 2, action: "exit" },
            { site: 1, action: "request" },
            { site: 0, action: "exit" },
            { site: 1, action: "exit" },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize RN to zero, an empty token queue, and LN to zero",
        "to request, increment the site's request number and broadcast REQUEST",
        "on REQUEST, a receiver updates its RN entry to the maximum",
        "if the receiver holds an idle token, enqueue the requester",
        "on exit, record the granted request number in LN",
        "pop the token queue head and send the token to it",
        "on token arrival, enter the critical section if the site is waiting",
        "done: report critical-section entries, token passes, and the final holder",
    ],
};

export default module;
