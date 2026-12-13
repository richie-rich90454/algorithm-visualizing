/**
 * bracha-reliable-broadcast.ts - Bracha's Reliable Broadcast
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reliable broadcast makes a Byzantine sender's message agree: either every
 * honest process delivers the same value or none does. Bracha's algorithm uses
 * three phases. The sender broadcasts INIT. Every process answers with ECHO,
 * and once n - f ECHOs for a value arrive a process sends READY. One READY
 * triggers every process to send READY as well (the amplification step), and
 * 2f + 1 READYs authorize delivery. With n at least 3f + 1 the quorums
 * intersect in enough honest processes to prevent two different values from
 * being delivered.
 *
 * This is a deterministic round-based simulation for a small process group.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) messages per broadcast round, O(1) rounds to deliver
 *   Space: O(n^2) for the message log and O(n) for process state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Processes sit on a circle, colored by phase: echo, ready, delivered.
 *   - Edges show the messages sent in the current round.
 *   - meta carries the round, quorum counts, and delivered values.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type MessageType = "INIT" | "ECHO" | "READY";

interface BroadcastMessage {
    from: number;
    to: number;
    type: MessageType;
    value: string;
    round: number;
}

interface ProcessState {
    echoSent: boolean;
    readySent: boolean;
    delivered: boolean;
    deliveredValue: string | null;
    echoes: Map<string, Set<number>>;
    readys: Map<string, Set<number>>;
}

const TYPE_ORDER: Record<MessageType, number> = { INIT: 0, ECHO: 1, READY: 2 };

function addTo(map: Map<string, Set<number>>, value: string, from: number): number {
    const set = map.get(value) ?? new Set<number>();
    set.add(from);
    map.set(value, set);
    return set.size;
}

function makeNodes(states: ProcessState[], active: number): VisualEntity[] {
    const count = states.length;
    return states.map((state, index) => {
        let visual: EntityState = "unvisited";
        if (state.delivered) {
            visual = "sorted";
        } else if (index === active) {
            visual = "active";
        } else if (state.readySent) {
            visual = "highlight";
        } else if (state.echoSent) {
            visual = "comparing";
        }
        const angle = (2 * Math.PI * index) / count - Math.PI / 2;
        return {
            id: `node-${index}`,
            type: "node",
            label: `P${index}${state.delivered ? `:${state.deliveredValue}` : ""}`,
            value: index,
            state: visual,
            x: 300 + 170 * Math.cos(angle),
            y: 300 + 170 * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index, echoSent: state.echoSent, readySent: state.readySent, delivered: state.delivered },
        };
    });
}

function makeEdges(messages: BroadcastMessage[], trigger: BroadcastMessage | null): VisualEdge[] {
    const seen = new Map<string, VisualEdge>();
    for (const message of messages) {
        const id = `edge-${message.from}-${message.to}-${message.type}`;
        if (seen.has(id)) {
            continue;
        }
        const hot = trigger !== null && trigger.from === message.from && trigger.type === message.type;
        seen.set(id, {
            id,
            sourceId: `node-${message.from}`,
            targetId: `node-${message.to}`,
            label: message.type,
            state: hot ? "active" : "idle",
            directed: true,
        });
    }
    return [...seen.values()];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            processes?: number;
            faulty?: number;
            sender?: number;
            value?: string;
            delayed?: { from?: number; to?: number; rounds?: number };
        } | null) ?? {};
    const n = Math.max(4, Math.min(6, Math.floor(Number(task.processes ?? 4)) || 4));
    const f = Math.max(1, Math.min(Math.floor((n - 1) / 3), Math.floor(Number(task.faulty ?? 1)) || 1));
    const sender = Math.max(0, Math.min(n - 1, Math.floor(Number(task.sender ?? 0)) || 0));
    const value = String(task.value ?? "V").slice(0, 1) || "V";
    const delayed = { from: task.delayed?.from ?? 3, to: task.delayed?.to ?? 1, rounds: task.delayed?.rounds ?? 2 };

    const states: ProcessState[] = Array.from({ length: n }, () => ({
        echoSent: false,
        readySent: false,
        delivered: false,
        deliveredValue: null,
        echoes: new Map<string, Set<number>>(),
        readys: new Map<string, Set<number>>(),
    }));
    const queue: BroadcastMessage[] = [];
    let step = 0;
    let sent = 0;

    const send = (from: number, type: MessageType, messageValue: string, round: number): void => {
        for (let to = 0; to < n; to += 1) {
            if (to === from) {
                continue;
            }
            const delay = type === "ECHO" && from === delayed.from && to === delayed.to ? delayed.rounds : 0;
            queue.push({ from, to, type, value: messageValue, round: round + 1 + delay });
            sent += 1;
        }
    };

    const emit = (
        description: string,
        codeLine: number,
        active: number,
        round: number,
        roundMessages: BroadcastMessage[],
        trigger: BroadcastMessage | null,
    ): VisualFrame => {
        const delivered = states.map((state) => state.deliveredValue);
        const echoCounts = states.map((state) => Math.max(0, ...valuesOf(state.echoes)));
        const readyCounts = states.map((state) => Math.max(0, ...valuesOf(state.readys)));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(states, active),
            edges: makeEdges(roundMessages, trigger),
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                processes: n,
                faulty: f,
                sender,
                value,
                round,
                deliveredValues: delivered,
                deliveredCount: delivered.filter((entry) => entry !== null).length,
                echoCounts,
                readyCounts,
                messagesSent: sent,
                quorumEcho: n - f,
                quorumReady: 2 * f + 1,
            },
        };
        step += 1;
        return frame;
    };

    yield {
        stepNumber: 0,
        entities: makeNodes(states, sender),
        edges: [],
        description: `Reliable broadcast among ${n} processes with at most ${f} Byzantine; sender P${sender} holds value ${value}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { processes: n, faulty: f, sender, value, round: 0, deliveredValues: states.map(() => null), deliveredCount: 0, echoCounts: states.map(() => 0), readyCounts: states.map(() => 0), messagesSent: 0, quorumEcho: n - f, quorumReady: 2 * f + 1 },
    };
    step += 1;

    const initRound = 1;
    send(sender, "INIT", value, initRound - 1);
    states[sender]!.echoSent = true;
    send(sender, "ECHO", value, initRound - 1);
    yield emit(`Sender P${sender} echoes its own value while INIT travels to the others.`, 1, sender, initRound, [], null);
    let round = initRound;
    const maxRound = n * 4 + 6;

    while (round <= maxRound) {
        const roundMessages = queue.filter((message) => message.round === round);
        if (roundMessages.length === 0) {
            if (queue.every((message) => message.round < round)) {
                break;
            }
            round += 1;
            continue;
        }
        roundMessages.sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.from - b.from || a.to - b.to);
        for (const message of roundMessages) {
            const state = states[message.to]!;
            if (message.type === "INIT") {
                if (!state.echoSent) {
                    state.echoSent = true;
                    send(message.to, "ECHO", message.value, round);
                    yield emit(`P${message.to} receives INIT(${message.value}) and broadcasts ECHO.`, 1, message.to, round, roundMessages, message);
                }
            } else if (message.type === "ECHO") {
                const count = addTo(state.echoes, message.value, message.from);
                if (count >= n - f && !state.readySent) {
                    state.readySent = true;
                    send(message.to, "READY", message.value, round);
                    yield emit(`P${message.to} has ${count} ECHO(s) for ${message.value}, reaching n - f = ${n - f}, and broadcasts READY.`, 2, message.to, round, roundMessages, message);
                }
            } else {
                const count = addTo(state.readys, message.value, message.from);
                if (count >= f + 1 && !state.readySent) {
                    state.readySent = true;
                    send(message.to, "READY", message.value, round);
                    yield emit(`P${message.to} has ${count} READY(s) for ${message.value}, reaching f + 1 = ${f + 1}, and amplifies READY.`, 3, message.to, round, roundMessages, message);
                }
                if (count >= 2 * f + 1 && !state.delivered) {
                    state.delivered = true;
                    state.deliveredValue = message.value;
                    yield emit(`P${message.to} has ${count} READY(s) for ${message.value}, reaching 2f + 1 = ${2 * f + 1}, and delivers it.`, 4, message.to, round, roundMessages, message);
                }
            }
        }
        round += 1;
    }

    yield emit(`Exchange complete: ${states.filter((state) => state.delivered).length} of ${n} processes delivered, ${sent} message(s) sent.`, 5, sender, round, [], null);
    yield emit(
        `Done: delivered values are ${states.map((state) => state.deliveredValue ?? "-").join(", ")}; all honest processes agree on ${value}.`,
        6,
        sender,
        round,
        [],
        null,
    );
}

function valuesOf(map: Map<string, Set<number>>): number[] {
    return [...map.values()].map((set) => set.size);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The sender might lie and send different values to different processes, so no one trusts INIT alone. An ECHO is a promise that a process saw a value, and n - f ECHOs mean enough honest processes saw it that it cannot be a private lie. READY is a stronger promise, and 2f + 1 READYs guarantee that at least f + 1 honest processes are ready, so two different values cannot both reach that quorum. The f + 1 amplification step makes a slow process ready even before its own ECHO quorum completes.",
        invariants: [
            "No two honest processes deliver different values.",
            "If the sender is honest, every honest process delivers the sender's value.",
            "A process delivers only after 2f + 1 READY messages for that value.",
            "READY amplification never sends a READY for a value the process has not seen.",
        ],
        correctness:
            "Suppose two honest processes deliver different values v and w. Each saw 2f + 1 READYs, and with n >= 3f + 1 the two quorums intersect in at least f + 1 processes, so at least one honest process sent READY for both v and w. But an honest process sends READY for a value only after n - f ECHOs or f + 1 READYs for it, and those quorums also intersect in an honest process that would have had to ECHO both values. An honest process ECHOs at most one value, a contradiction. Validity holds because an honest sender's INIT is the only value any honest process ECHOs, so all readies and deliveries concern that value. Totality follows because once any honest process delivers, its READYs spread to all, and if none delivers then no process does.",
        complexityRationale:
            "Each process sends at most one INIT-driven ECHO and one READY to every other process, so the total message count is O(n^2) and every round processes O(n^2) messages. Delivery occurs within a constant number of rounds after the first ECHO quorum, so rounds are O(1) in n for this synchronous model. The queue and per-process sender sets use O(n^2) space.",
        uses: [
            "Byzantine fault-tolerant state machine replication",
            "Agreement primitives inside PBFT, HotStuff, and similar protocols",
            "Secure multi-party protocols that need consistent broadcast",
        ],
        references: [
            "Bracha, Asynchronous Byzantine Agreement Protocols, Information and Computation, 1987",
            "Cachin, Kursawe, and Shoup, Random Oracles in Constantinople, 2000",
            "Lynch, Distributed Algorithms, Chapter 18",
        ],
        workedExample:
            "Four processes tolerate one Byzantine fault. The sender broadcasts V. Three ECHOs for V are enough (n - f = 3) to send READY, and a process that sees just two READYs also sends READY (f + 1 = 2). Once three READYs for V arrive (2f + 1 = 3) the process delivers V. If the sender had sent W to someone else, that value would need its own three READYs, and the two quorums would overlap in an honest process that could not have readied both.",
    },
    id: "bracha-reliable-broadcast",
    name: "Bracha's Reliable Broadcast",
    category: "parallel-distributed",
    complexity: { time: "O(n^2) messages", space: "O(n^2)" },
    defaultInput: {
        processes: 4,
        faulty: 1,
        sender: 0,
        value: "V",
        delayed: { from: 3, to: 1, rounds: 2 },
    },
    visualType: "point",
    run,
    pseudocode: [
        "the sender broadcasts INIT with its value to every process",
        "on INIT, send ECHO for that value to every process",
        "on ECHOs for one value from n minus f distinct processes, send READY for it",
        "on READYs for one value from f plus 1 distinct processes, also send READY",
        "on READYs for one value from 2f plus 1 distinct processes, deliver the value",
        "keep exchanging until every honest process delivers or no message remains",
        "done: report the delivered values and the message counts",
    ],
};

export default module;
