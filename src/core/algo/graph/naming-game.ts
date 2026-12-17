/**
 * naming-game.ts - The Naming Game on a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every agent keeps an inventory of words. Two agents interact: the speaker
 * offers one word and the listener checks whether it knows it. On success both
 * discard everything except that word; on failure the listener adds it. Over
 * repeated interactions the population tends to agree on a single word, which
 * is the naming-game model of how a shared vocabulary emerges.
 *
 * The speaker always offers the most recently learned word and the pairs are
 * visited in a fixed round-robin order, so the whole trajectory is
 * deterministic for a given input. This is a different mechanism from the
 * voter model (a listener copies a whole opinion) and from Axelrod's model
 * (features converge one coordinate at a time).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(interactions * (V + E + W)) for bookkeeping word totals
 *   Space: O(V * W) for the inventories
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The speaker is YELLOW (comparing) and the listener is HIGHLIGHTED.
 *   - The interaction edge is drawn as the PATH.
 *   - Agents holding the winning word turn GREEN (sorted) at consensus.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A success shrinks the total number of stored words.
 *   - A failure grows it by exactly one.
 *   - Consensus means every inventory is the same single word.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface NamingInput {
    graph?: Record<string, string[]>;
    words?: Record<string, string[]>;
    maxInteractions?: number;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C"],
};

const DEFAULT_WORDS: Record<string, string[]> = {
    A: ["red"],
    B: ["blue", "red"],
    C: ["blue"],
    D: ["green", "blue"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NamingInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const initial = task.words ?? DEFAULT_WORDS;
    const maxInteractions = Math.max(0, Math.min(120, task.maxInteractions ?? 24));

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const safeLabels = labels.length > 0 ? labels : ["A"];

    const pairKeys = new Set<string>();
    const edgePairs: Array<[string, string]> = [];
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (!safeLabels.includes(u) || !safeLabels.includes(v) || u === v) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!pairKeys.has(key)) {
                pairKeys.add(key);
                edgePairs.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    edgePairs.sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`));

    const inventories = new Map<string, string[]>();
    for (const label of safeLabels) {
        const words = (initial[label] ?? [label]).filter(
            (word) => typeof word === "string" && word.length > 0,
        );
        inventories.set(label, words.length > 0 ? [...new Set(words)] : [label]);
    }

    const nodes = makeGraphNodes(safeLabels);
    const edges: VisualEdge[] = edgePairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const totalWords = (): number =>
        safeLabels.reduce((sum, label) => sum + (inventories.get(label)?.length ?? 0), 0);
    const shared = (): string | null => {
        const first = inventories.get(safeLabels[0] ?? "") ?? [];
        if (first.length !== 1) return null;
        const word = first[0] ?? "";
        for (const label of safeLabels) {
            const words = inventories.get(label) ?? [];
            if (words.length !== 1 || words[0] !== word) return null;
        }
        return word;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: { speaker?: string; listener?: string } = {},
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const consensusWord = shared();
        return {
            stepNumber: step++,
            entities: nodes.map((node) => {
                let state: EntityState;
                if (final && consensusWord !== null) state = "sorted";
                else if (node.label === active.speaker) state = "comparing";
                else if (node.label === active.listener) state = "highlight";
                else if (consensusWord !== null) state = "visited";
                else state = "unvisited";
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const u = edge.sourceId.replace(/^node-/, "");
                const v = edge.targetId.replace(/^node-/, "");
                const chosen =
                    active.speaker !== undefined &&
                    active.listener !== undefined &&
                    ((u === active.speaker && v === active.listener) ||
                        (u === active.listener && v === active.speaker));
                return { ...edge, state: chosen ? ("path" as const) : ("idle" as const) };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                inventories: safeLabels.map(
                    (label) => `${label}:[${(inventories.get(label) ?? []).join(",")}]`,
                ),
                totalWords: totalWords(),
                consensus: consensusWord !== null,
                consensusWord: consensusWord ?? "",
                ...extra,
            },
        };
    };

    yield snap(
        `Read ${safeLabels.length} agents, their words, and ${edgePairs.length} contact edge(s).`,
        0,
        {},
        { maxInteractions },
    );
    yield snap("Give every agent an inventory and start the interaction schedule.", 1);

    const schedule: Array<[string, string]> = [];
    const rounds =
        edgePairs.length === 0 ? 0 : Math.ceil(maxInteractions / (2 * edgePairs.length)) + 1;
    for (let round = 0; round < rounds; round += 1) {
        for (const [u, v] of edgePairs) {
            schedule.push([u, v]);
            schedule.push([v, u]);
        }
    }

    let interactions = 0;
    while (interactions < maxInteractions && shared() === null && schedule.length > 0) {
        yield snap(
            `Interaction ${interactions + 1}: at most ${maxInteractions}, stop at consensus.`,
            2,
        );

        const [speaker, listener] = schedule.shift() as [string, string];
        yield snap(
            `Agent ${speaker} speaks to agent ${listener}.`,
            3,
            { speaker, listener },
            {
                speaker,
                listener,
            },
        );

        const speakerWords = inventories.get(speaker) ?? [];
        const word = speakerWords[speakerWords.length - 1] ?? speaker;
        yield snap(
            `${speaker} offers the most recent word "${word}".`,
            4,
            { speaker, listener },
            {
                speaker,
                listener,
                word,
            },
        );

        const listenerWords = inventories.get(listener) ?? [];
        const success = listenerWords.includes(word);
        if (success) {
            inventories.set(speaker, [word]);
            inventories.set(listener, [word]);
            yield snap(
                `Both agents know "${word}": keep only it.`,
                5,
                { speaker, listener },
                {
                    speaker,
                    listener,
                    word,
                    success,
                },
            );
        } else {
            inventories.set(listener, [...listenerWords, word]);
            yield snap(
                `${listener} learns "${word}" from ${speaker}.`,
                6,
                { speaker, listener },
                {
                    speaker,
                    listener,
                    word,
                    success,
                },
            );
        }

        interactions += 1;
        yield snap(
            `Total stored words ${totalWords()}; consensus ${shared() !== null ? "reached" : "not yet"}.`,
            7,
            { speaker, listener },
            { interaction: interactions },
        );
    }

    const consensusWord = shared();
    yield snap(
        consensusWord !== null
            ? `Consensus on "${consensusWord}" after ${interactions} interaction(s).`
            : `Stopped after ${interactions} interaction(s) without full consensus.`,
        8,
        {},
        { interactions, consensusWord: consensusWord ?? "" },
        true,
    );
}

const module: AlgorithmModule = {
    id: "naming-game",
    name: "Naming Game",
    category: "graph",
    complexity: { time: "O(interactions * (V + E + W))", space: "O(V * W)" },
    defaultInput: {
        graph: DEFAULT_GRAPH,
        words: DEFAULT_WORDS,
        maxInteractions: 24,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the agents, their initial words, and the contact edges",
        "give each agent an inventory",
        "repeat until consensus or the interaction limit:",
        "  take the next speaker-listener pair",
        "  the speaker offers its most recent word",
        "  if the listener knows it, both keep only that word",
        "  otherwise the listener adds the word",
        "  recount stored words and check consensus",
        "return the final inventories",
    ],
    education: {
        intuition:
            "People invent words and negotiate meaning by talking. A listener who already knows the offered word agrees on it and drops competing labels; a listener who does not know it learns it. Agreement spreads because successful pairs become single-word inventories, and the population typically locks onto one shared word.",
        invariants: [
            "Every inventory contains at least one word.",
            "On success both participants end with exactly the offered word.",
            "On failure the listener's inventory grows by exactly one entry.",
        ],
        correctness:
            "Each interaction applies the naming-game update exactly: the speaker's most recent word is offered, a listener who knows it reduces both inventories to it, and a listener who does not adds it. The schedule visits every ordered contact pair in a fixed order, so the trajectory is reproducible. The consensus predicate checks that every inventory is the same singleton, which is precisely the absorbing state of the process.",
        complexityRationale:
            "Each interaction does constant work on the inventories plus a scan over at most W words when forming the frame metadata; checking consensus scans V agents. With I interactions this is O(I * (V + W)) for a connected graph with E = V - 1 edges, and O(V * W) space holds all inventories.",
        uses: [
            "Modeling how a shared vocabulary emerges in a population",
            "Studying convergence times in language dynamics",
            "Teaching the difference between local agreement and global consensus",
        ],
        references: [
            "L. Steels, A Self-Organizing Spatial Vocabulary, Artificial Life, 1995",
            "A. Baronchelli, M. Felici, E. Caglioti, V. Loreto, and L. Steels, Sharp Transition Towards Shared Vocabularies in Multi-Agent Systems, Journal of Statistical Mechanics, 2006",
        ],
        workedExample:
            "With A holding [red], B holding [blue, red], C holding [blue], and D holding [green, blue] on a path, the first talks go A to B (success on red, both become [red]), B to A (success), B to C (failure, C becomes [blue, red]), and C to B (success on red). Red keeps winning until every inventory is [red], which is consensus.",
    },
};

export default module;
