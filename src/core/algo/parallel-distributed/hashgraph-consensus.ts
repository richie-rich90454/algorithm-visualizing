/**
 * hashgraph-consensus.ts - Hashgraph Consensus (Teaching Model)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hashgraph members gossip rumor by rumor. Every message is an event that
 * names two parents: the creator's previous event and the latest event of the
 * peer it synced with. Members never vote with messages; instead they inspect
 * the parent graph and compute the votes themselves, which is called virtual
 * voting. This module builds a small deterministic gossip graph, computes
 * ancestor sets, marks witnesses, and decides witness fame with a single
 * round of strong-see votes.
 *
 * It is a simplified teaching model, not the full multi-round election.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e^2) for e events because ancestors are shared through parents
 *   Space: O(e^2) for the ancestor sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every event is a graph node labeled with its id, round, and creator.
 *   - Parent links are edges from each parent to the child event.
 *   - Witnesses are highlighted and famous witnesses are green.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HashEvent {
    id: number;
    creator: number;
    selfParent: number;
    otherParent: number;
    round: number;
    ancestors: Set<number>;
    witness: boolean;
}

interface BuildResult {
    events: HashEvent[];
    witnessesByRound: Map<number, number[]>;
    order: number[];
    fame: Map<number, { seen: number; total: number; famous: boolean }>;
}

/** Build the gossip graph and the virtual-vote results. */
export function buildHashgraph(members: number, gossipRounds: number): BuildResult {
    const events: HashEvent[] = [];
    const latest = Array.from({ length: members }, () => -1);
    const witnessesByRound = new Map<number, number[]>();
    witnessesByRound.set(1, []);

    for (let member = 0; member < members; member += 1) {
        const event: HashEvent = {
            id: events.length,
            creator: member,
            selfParent: -1,
            otherParent: -1,
            round: 1,
            ancestors: new Set(),
            witness: true,
        };
        events.push(event);
        latest[member] = event.id;
        witnessesByRound.get(1)?.push(event.id);
    }

    for (let t = 0; t < gossipRounds; t += 1) {
        const creator = t % members;
        const peer = (creator + 1 + (t % Math.max(1, members - 1))) % members;
        const selfParent = latest[creator] ?? -1;
        const otherParent = latest[peer] ?? -1;
        const ancestors = new Set<number>();
        for (const parent of [selfParent, otherParent]) {
            if (parent < 0) {
                continue;
            }
            ancestors.add(parent);
            for (const entry of events[parent]?.ancestors ?? []) {
                ancestors.add(entry);
            }
        }
        const parentRound = Math.max(
            selfParent >= 0 ? events[selfParent]?.round ?? 1 : 1,
            otherParent >= 0 ? events[otherParent]?.round ?? 1 : 1,
        );
        const witnesses = witnessesByRound.get(parentRound) ?? [];
        const stronglySeen = witnesses.filter((witness) => ancestors.has(witness)).length;
        const round = witnesses.length > 0 && stronglySeen * 3 > witnesses.length * 2 ? parentRound + 1 : parentRound;
        const witness = !events.some((event) => event.creator === creator && event.round === round);
        const event: HashEvent = {
            id: events.length,
            creator,
            selfParent,
            otherParent,
            round,
            ancestors,
            witness,
        };
        events.push(event);
        latest[creator] = event.id;
        if (witness) {
            const list = witnessesByRound.get(round) ?? [];
            list.push(event.id);
            witnessesByRound.set(round, list);
        }
    }

    const fame = new Map<number, { seen: number; total: number; famous: boolean }>();
    for (const [round, witnesses] of witnessesByRound) {
        const next = witnessesByRound.get(round + 1) ?? [];
        if (next.length === 0) {
            continue;
        }
        for (const witness of witnesses) {
            const seen = next.filter((voter) => events[voter]?.ancestors.has(witness)).length;
            fame.set(witness, { seen, total: next.length, famous: seen * 3 > next.length * 2 });
        }
    }

    const order = [...events].sort((a, b) => a.round - b.round || a.id - b.id).map((event) => event.id);
    return { events, witnessesByRound, order, fame };
}

/** Nodes for every event, with the current one emphasized. */
function makeNodes(
    events: HashEvent[],
    active: number | null,
    famous: Set<number>,
): VisualEntity[] {
    return events.map((event) => {
        let state: EntityState = "idle";
        if (famous.has(event.id)) {
            state = "sorted";
        } else if (event.witness) {
            state = "highlight";
        }
        if (event.id === active) {
            state = "comparing";
        }
        return {
            id: `event-${event.id}`,
            type: "node" as const,
            label: `E${event.id} r${event.round} m${event.creator}`,
            value: event.id,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                creator: event.creator,
                round: event.round,
                selfParent: event.selfParent,
                otherParent: event.otherParent,
                witness: event.witness,
                ancestors: event.ancestors.size,
            },
        };
    });
}

/** Parent edges for every event. */
function makeEdges(events: HashEvent[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const event of events) {
        for (const parent of [event.selfParent, event.otherParent]) {
            if (parent >= 0) {
                edges.push({
                    id: `edge-${parent}-${event.id}`,
                    sourceId: `event-${parent}`,
                    targetId: `event-${event.id}`,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
        }
    }
    return edges;
}

/** The hashgraph generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { members?: number; gossipRounds?: number } | null) ?? {};
    const members = typeof task.members === "number" ? Math.max(3, Math.min(5, Math.floor(task.members))) : 4;
    const gossipRounds = typeof task.gossipRounds === "number" ? Math.max(4, Math.min(16, Math.floor(task.gossipRounds))) : 10;
    const result = buildHashgraph(members, gossipRounds);
    const famous = new Set([...result.fame.entries()].filter(([, value]) => value.famous).map(([id]) => id));
    const visible: HashEvent[] = [];
    let step = 0;
    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        members,
        events: visible.length,
        rounds: [...result.witnessesByRound.keys()].length,
        famous: [...famous],
        ...extra,
    });

    const roots = result.events.filter((event) => event.round === 1 && event.selfParent < 0);
    visible.push(...roots);
    yield {
        stepNumber: step,
        entities: makeNodes(visible, null, famous),
        edges: makeEdges(visible),
        description: `${members} members each create a root event; round 1 witnesses are ready.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: meta(),
    };
    step += 1;

    for (const event of result.events.slice(members)) {
        visible.push(event);
        yield {
            stepNumber: step,
            entities: makeNodes(visible, event.id, famous),
            edges: makeEdges(visible),
            description: `Member ${event.creator} syncs with its peer and creates E${event.id} with two parents.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: meta({ creator: event.creator, round: event.round }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(visible, event.id, famous),
            edges: makeEdges(visible),
            description: `Walking parent links gives ${event.ancestors.size} ancestor(s) for E${event.id}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: meta({ creator: event.creator, round: event.round, ancestors: event.ancestors.size }),
        };
        step += 1;

        const target = [...visible]
            .filter((other) => other.witness && other.id !== event.id && other.round <= event.round)
            .sort((a, b) => b.round - a.round || b.id - a.id)[0];
        if (target) {
            const sees = event.ancestors.has(target.id);
            yield {
                stepNumber: step,
                entities: makeNodes(visible, event.id, famous),
                edges: makeEdges(visible),
                description: `E${event.id} ${sees ? "sees" : "does not see"} witness E${target.id} in round ${target.round}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: meta({ creator: event.creator, round: event.round, target: target.id, sees }),
            };
            step += 1;
        }

        if (event.witness) {
            yield {
                stepNumber: step,
                entities: makeNodes(visible, event.id, famous),
                edges: makeEdges(visible),
                description: `E${event.id} is the first event of member ${event.creator} in round ${event.round}, so it is a witness.`,
                codeLineNumber: 4,
                layout: "graph",
                meta: meta({ creator: event.creator, round: event.round }),
            };
            step += 1;
        }
    }

    for (const [witness, vote] of result.fame) {
        yield {
            stepNumber: step,
            entities: makeNodes(result.events, witness, famous),
            edges: makeEdges(result.events),
            description: `Witness E${witness} is strongly seen by ${vote.seen} of ${vote.total} next-round witnesses: ${vote.famous ? "famous" : "not famous"}.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: meta({ witness, stronglySeen: vote.seen, voters: vote.total, famous: vote.famous }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(result.events, null, famous),
        edges: makeEdges(result.events),
        description: `Consensus order by round then creation: ${result.order.map((id) => `E${id}`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: meta({ order: result.order }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(result.events, null, famous),
        edges: makeEdges(result.events),
        description: `Done: ${result.events.length} event(s), ${result.witnessesByRound.size} round(s), ${famous.size} famous witness(es).`,
        codeLineNumber: 7,
        layout: "graph",
        meta: meta({ order: result.order }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a rumor spreading through a team, where each retelling records both the last thing the teller said and the last thing they heard. That double parentage builds a dense history graph. Because every member eventually knows the same graph, nobody needs to send votes: each member can look at the graph and work out how everyone else would vote. This is virtual voting, and it converges without a leader or a ballot.",
        invariants: [
            "Every event has at most two parents, its creator's previous event and a peer's latest event.",
            "An event's ancestor set contains its parents and their ancestors.",
            "An event sees another exactly when the other is in its ancestor set.",
            "A witness is the first event of a member in a round.",
            "Rounds never decrease along a parent edge.",
        ],
        correctness:
            "The ancestor set is built inductively: a parent is an ancestor, and so is every ancestor of a parent. Therefore sees is exactly reachability in the parent DAG. A member creates at most one witness per round, so witnesses partition the first events by creator and round. Strong seeing counts how many witnesses of a round lie in the ancestor set, which is the fraction of the community that has received a witness by then. If more than two thirds strongly see it, the single-round election marks it famous. The order sorts by round and then creation, and a parent always has an earlier round or an earlier creation index, so the order respects causality. The companion test rebuilds reachability independently and checks these properties.",
        complexityRationale:
            "Each event copies the ancestor sets of its two parents, so the total work is quadratic in the number of events, and the stored sets are quadratic as well. The final sort is O(e log e), which is dominated by the reachability cost.",
        uses: [
            "Leaderless Byzantine fault-tolerant consensus",
            "Distributed ledgers with fair transaction ordering",
            "Teaching virtual voting and gossip-about-gossip protocols",
        ],
        references: [
            "Baird, Hashgraph Consensus: Fair, Fast, Byzantine Fault Tolerance, 2016",
            "Hedera Hashgraph whitepaper, gossip about gossip and virtual voting",
        ],
        workedExample:
            "Four members start with roots E0 to E3 in round 1. Member 0 syncs with member 1 and creates E4 with parents E0 and E1. E4 sees only two round-1 witnesses, not more than two thirds, so it stays in round 1. After several more syncs an event has most of round 1 in its ancestry; it then advances to round 2 and becomes a round-2 witness. A round-2 witness that more than two thirds of round-3 witnesses strongly see is declared famous.",
    },
    id: "hashgraph-consensus",
    name: "Hashgraph Consensus (Teaching Model)",
    category: "parallel-distributed",
    complexity: { time: "O(e^2)", space: "O(e^2)" },
    defaultInput: { members: 4, gossipRounds: 10 },
    visualType: "graph",
    run,
    pseudocode: [
        "create one root event per member in round one",
        "each gossip round, a member creates an event with its own last event and a peer's last event as parents",
        "walk parent links to collect the ancestor set of the new event",
        "an event sees another event exactly when the other is in its ancestor set",
        "mark the first event of each member in a round as a witness",
        "a witness is famous when more than two thirds of the next round strongly sees it",
        "order events by round, then by creation index",
        "done: report the consensus order and the famous witnesses",
    ],
};

export default module;
