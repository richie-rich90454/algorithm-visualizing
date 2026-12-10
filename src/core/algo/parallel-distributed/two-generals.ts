/**
 * two-generals.ts - Two Generals Problem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two generals must agree on an attack, but every messenger can be captured.
 * An acknowledgment confirms a message, but the acknowledgment itself needs
 * an acknowledgment, forever. This module runs a bounded exchange over a
 * lossy channel and tracks how much of the chain each side can certify. After
 * every delivered message the two certified prefixes differ by exactly one,
 * and the sender of the last message can never know it arrived.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(maxMessages) messages on the wire
 *   Space: O(maxMessages) for the transcript and O(1) for the levels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are the two generals, labeled with their certified prefix.
 *   - Delivered messages are BLUE (path); a lost message is RED (error).
 *   - The sender and receiver of the current message are YELLOW (active).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxMessages?: number; delivered?: number[] } | null) ?? {};
    const maxMessages = Math.max(1, Math.min(16, Math.trunc(task.maxMessages ?? 8)));
    const delivered = new Set<number>(
        Array.isArray(task.delivered)
            ? task.delivered
                  .map(Number)
                  .filter((k) => Number.isFinite(k) && k >= 1 && k <= maxMessages)
            : [1, 2, 3, 4, 5, 6, 7],
    );

    const nodes = makeGraphNodes(["A", "B"]);
    const nodeA = nodes[0] as VisualEntity;
    const nodeB = nodes[1] as VisualEntity;
    const edges: VisualEdge[] = [];
    let knowledgeA = 0;
    let knowledgeB = 0;
    let lostAt = 0;

    let step = 0;
    const snap = (
        line: number,
        description: string,
        sender: "A" | "B" | null,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const entity of nodes) {
            entity.label = `${entity.id === "node-A" ? "A" : "B"}:${entity.id === "node-A" ? knowledgeA : knowledgeB}`;
            entity.metadata = {
                ...entity.metadata,
                knowledge: entity.id === "node-A" ? knowledgeA : knowledgeB,
            };
        }
        return {
            stepNumber: step,
            entities: nodes.map((entity) => ({
                ...entity,
                state: (sender === null
                    ? "visited"
                    : entity.id === `node-${sender}`
                      ? "comparing"
                      : "active") as EntityState,
            })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph" as const,
            meta: {
                knowledgeA,
                knowledgeB,
                gap: Math.abs(knowledgeA - knowledgeB),
                delivered: edges.filter((edge) => edge.state === "path").length,
                lostAt,
                ...meta,
            },
        };
    };

    yield snap(0, "Two generals must both attack; messengers may be captured.", null);
    step += 1;

    edges.push({
        id: "msg-1",
        sourceId: "node-A",
        targetId: "node-B",
        label: "m1 attack",
        state: "active",
        directed: true,
    });
    yield snap(1, "A sends the attack order as message one.", "A");
    step += 1;

    for (let k = 1; k <= maxMessages; k += 1) {
        const sender: "A" | "B" = k % 2 === 1 ? "A" : "B";
        const receiver: "A" | "B" = k % 2 === 1 ? "B" : "A";
        const edge = edges.find((e) => e.id === `msg-${k}`);
        if (!delivered.has(k)) {
            if (edge) edge.state = "error";
            lostAt = k;
            yield snap(
                4,
                `Message ${k} is lost, so ${receiver} never learns more and the chain stops.`,
                sender,
            );
            step += 1;
            break;
        }
        if (edge) edge.state = "path";
        if (receiver === "A") knowledgeA = k;
        else knowledgeB = k;
        yield snap(2, `Message ${k} arrives: ${receiver} now certifies prefix ${k}.`, receiver, {
            message: k,
        });
        step += 1;

        if (k < maxMessages) {
            edges.push({
                id: `msg-${k + 1}`,
                sourceId: `node-${receiver}`,
                targetId: `node-${sender}`,
                label: `m${k + 1} ack`,
                state: "active",
                directed: true,
            });
            yield snap(
                3,
                `${receiver} replies with message ${k + 1} to acknowledge receipt.`,
                receiver,
            );
            step += 1;
        }
    }

    yield snap(
        5,
        `A certifies ${knowledgeA} message(s), B certifies ${knowledgeB}; the gap is ${Math.abs(knowledgeA - knowledgeB)}.`,
        null,
    );
    step += 1;

    yield snap(
        6,
        `Done: no finite exchange makes the prefixes equal. The sender of the last message always lags one behind, so neither side can ever be sure.`,
        null,
        { done: true, agreement: knowledgeA === knowledgeB },
    );
}

const module: AlgorithmModule = {
    id: "two-generals",
    name: "Two Generals Problem",
    category: "parallel-distributed",
    complexity: { time: "O(messages)", space: "O(messages)" },
    defaultInput: { maxMessages: 8, delivered: [1, 2, 3, 4, 5, 6, 7] },
    visualType: "graph",
    run,
    pseudocode: [
        "each general holds a certified prefix: how many messages it is sure about",
        "A sends the attack order as message one",
        "when message k arrives, the receiver certifies prefix k",
        "the receiver replies with message k+1, an acknowledgment",
        "if a message is lost, the chain stops and neither side can advance",
        "compare the two certified prefixes",
        "done: they differ by one, so agreement is impossible in finitely many messages",
    ],
    education: {
        intuition:
            "A general who sends an order cannot tell whether it arrived. Adding an acknowledgment helps the sender, but now the receiver cannot tell whether the acknowledgment arrived, so it needs one too. Each new message removes one layer of doubt and creates a new one, and the process never closes.",
        invariants: [
            "After message k is delivered, the receiver certifies k and the sender still certifies k-1.",
            "The two certified prefixes always differ by exactly one once any message has been delivered.",
            "A lost message freezes both prefixes forever, because no later message is sent.",
        ],
        correctness:
            "Induction on k: the sender of message k can only have sent it because it certified k-1, and the receiver certifies k exactly when the message arrives. The sender never learns of the arrival except through message k+1, which repeats the problem one level up. Hence equality of prefixes is impossible after any finite exchange, which is the standard impossibility proof.",
        complexityRationale:
            "A bounded protocol exchanges at most maxMessages messages, each drawn as one edge, so both time and space are O(maxMessages). The impossibility is independent of the bound: increasing it only adds another level of mutual uncertainty.",
        uses: [
            "Explaining why reliable agreement needs stronger assumptions",
            "Motivating timeouts and probabilistic guarantees in distributed systems",
            "A first step toward Byzantine fault tolerance",
        ],
        references: [
            "Gray, Notes on Data Base Operating Systems, 1978",
            "Halpern and Moses, Knowledge and Common Knowledge in a Distributed Environment, 1990",
            "Lamport, Shostak, and Pease, The Byzantine Generals Problem, 1982",
        ],
        workedExample:
            "A sends the attack (1). B receives it and acks (2). A receives the ack and acks the ack (3). After three delivered messages B certifies 3 and A certifies 2. A still does not know whether B received the third message, so no number of further acks closes the gap to zero.",
    },
};

export default module;
