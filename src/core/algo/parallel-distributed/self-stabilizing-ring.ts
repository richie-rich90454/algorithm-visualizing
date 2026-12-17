/**
 * self-stabilizing-ring.ts - Dijkstra's Self-Stabilizing Token Ring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ring of n processes each holds a state from 0 to k-1. Process 0 may
 * increment its state when it equals its predecessor's; process i may copy
 * its predecessor's state when the two differ. Starting from any
 * configuration, a fair scheduler that keeps applying enabled rules converges
 * to a configuration with exactly one token, after which the token circulates
 * around the ring forever. The algorithm tolerates arbitrary transient faults
 * because it has no correct initial state to assume: self-stabilization means
 * it reaches a legal configuration from any start.
 *
 * The demo uses k = n + 1 and a round-robin scheduler, which is fair. It runs
 * a fixed move budget and then reports, because the legal token ring keeps
 * circulating rather than halting. Limits: n is at most 8.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) moves to stabilize, then one move per token circulation
 *   Space: O(n) for the ring states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Processes sit on a circle labeled P_i with their current state.
 *   - The process holding the token is green.
 *   - meta reports states, token count, enabled processes, and move count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function position(i: number, n: number): [number, number] {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    return [Math.round(200 * Math.cos(angle)), Math.round(200 * Math.sin(angle))];
}

function makeNodes(n: number, states: number[], tokens: number[]): VisualEntity[] {
    return Array.from({ length: n }, (_, i) => {
        const [x, y] = position(i, n);
        const state: EntityState = tokens[i] ? "active" : "unvisited";
        return {
            id: `proc-${i}`,
            type: "node" as const,
            label: `P${i}:${states[i] ?? 0}`,
            value: states[i] ?? 0,
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { process: i, state: states[i] ?? 0, token: tokens[i] === 1 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { processes?: number; initial?: number[]; maxMoves?: number } | null) ?? {};
    const n = Math.max(3, Math.min(8, Math.floor(Number(task.processes ?? 5)) || 5));
    const k = n + 1;
    const source =
        Array.isArray(task.initial) && task.initial.length === n
            ? task.initial.map((value) => ((Math.floor(Number(value)) % k) + k) % k)
            : Array.from({ length: n }, (_, i) => (i * 3 + 1) % k);
    const states = source.slice();
    const maxMoves = Math.max(10, Math.min(200, Math.floor(Number(task.maxMoves ?? 60)) || 60));

    // A token is a disagreement at i > 0, but process 0 owns one when it agrees.
    const tokens = (): number[] =>
        states.map((value, i) =>
            i === 0 ? (value === states[n - 1] ? 1 : 0) : value !== states[i - 1] ? 1 : 0,
        );

    const enabled = (i: number): boolean =>
        i === 0 ? states[0] === states[n - 1] : states[i] !== states[i - 1];

    let moves = 0;
    let step = 0;
    let maxTokens = 0;
    let lastMulti = 0;

    const emit = (description: string, codeLine: number): VisualFrame => {
        const tokenFlags = tokens();
        const tokenCount = tokenFlags.reduce((sum, value) => sum + value, 0);
        maxTokens = Math.max(maxTokens, tokenCount);
        if (tokenCount !== 1) lastMulti = moves;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(n, states, tokenFlags),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                processes: n,
                states: k,
                configuration: [...states],
                tokens: tokenCount,
                tokenFlags,
                tokenIndex: tokenFlags.indexOf(1),
                enabled: Array.from({ length: n }, (_, i) => (enabled(i) ? 1 : 0)),
                moves,
                maxTokens,
                stabilized: tokenCount === 1 && moves > lastMulti,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Ring of ${n} processes over ${k} states; initial configuration [${states.join(", ")}].`,
        0,
    );

    let cursor = 0;
    while (moves < maxMoves) {
        let applied = false;
        for (let scan = 0; scan < n && !applied; scan += 1) {
            const i = (cursor + scan) % n;
            if (!enabled(i)) continue;
            if (moves === 0) {
                yield emit(`The round-robin scheduler picks enabled process ${i}.`, 5);
            }
            if (i === 0) {
                const before = states[0] as number;
                yield emit(
                    `P0 is enabled because its state ${before} equals its predecessor's.`,
                    1,
                );
                states[0] = (before + 1) % k;
                moves += 1;
                yield emit(`P0 increments to ${states[0]} modulo ${k} (move ${moves}).`, 2);
            } else {
                const before = states[i] as number;
                yield emit(
                    `P${i} is enabled because ${before} differs from its predecessor ${states[i - 1]}.`,
                    3,
                );
                states[i] = states[i - 1] as number;
                moves += 1;
                yield emit(`P${i} copies ${states[i]} over ${before} (move ${moves}).`, 4);
            }
            applied = true;
            cursor = (i + 1) % n;
        }
        if (!applied) break;
    }

    const finalTokens = tokens().reduce((sum, value) => sum + value, 0);
    yield emit(
        `Token rule: a token sits at P0 when states agree and at P_i for i above zero when they differ; ${finalTokens} token(s) now.`,
        6,
    );
    yield emit(
        `Repeat the fair schedule; once exactly one token remains it circulates forever (peak ${maxTokens}).`,
        7,
    );
    yield emit(
        `Done: after ${moves} move(s) the ring holds ${finalTokens} token(s) (peak ${maxTokens}); a single token circulates forever: [${states.join(", ")}].`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine every process constantly comparing its value with its left neighbor and fixing the difference. Disagreements behave like tokens that move around the ring and merge when they meet, while process zero acts as a pump that keeps the configuration from collapsing into no token at all. No matter how corrupted the starting values are, the local rules eventually produce a single token, and from then on that token just circulates: the ring has healed itself without any global reset.",
        invariants: [
            "A token sits at process 0 exactly when its state equals its predecessor's, and at i>0 exactly when it differs.",
            "Each move changes exactly one process state and never leaves the range 0..k-1.",
            "The system always has at least one token, and after stabilization exactly one.",
        ],
        correctness:
            "Dijkstra proved that with k at least n, every fair execution reaches a legitimate configuration with one token, which then circulates. The key potential argument bounds the number of tokens and their spread: copying propagates the predecessor value forward, which merges tokens, while process zero can only increase its value and is bounded modulo k. Once one token remains, the enabled rule moves it to the next process, so the token count stays one forever. Because the rules depend only on local states, the system also recovers from any later transient fault.",
        complexityRationale:
            "Each of the n processes stores one state, so O(n) space. The classic proof bounds stabilization by O(n^2) moves; after that a token makes one move per scheduling round. The demo caps the run to stay responsive.",
        uses: [
            "Fault-tolerant token rings and mutual exclusion",
            "Teaching self-stabilization, the basis of autonomous healing systems",
            "Distributed systems that must recover from arbitrary transient faults",
        ],
        references: [
            "Dijkstra, Self-Stabilizing Systems in Spite of Distributed Control, 1974",
            "Dolev, Self-Stabilization, MIT Press, 2000",
        ],
        workedExample:
            "For n = 3 and k = 4 start from [2, 0, 1]. Disagreements make several tokens at first: P1 copies 2, then P2 copies 2, then P0 sees 2 and increments to 3. The tokens merge until one remains, for example [3, 3, 2], and then the token moves from process to process while the values follow it around the ring.",
    },
    id: "self-stabilizing-ring",
    name: "Self-Stabilizing Token Ring",
    category: "parallel-distributed",
    complexity: { time: "O(n^2) moves to stabilize", space: "O(n)" },
    defaultInput: { processes: 5, maxMoves: 60 },
    visualType: "point",
    run,
    pseudocode: [
        "place n processes on a ring, each holding a state from 0 to k-1",
        "process 0 is enabled when its state equals its predecessor's state",
        "when enabled, process 0 increments its state modulo k",
        "process i>0 is enabled when its state differs from its predecessor's",
        "when enabled, process i copies its predecessor's state",
        "the fair scheduler picks one enabled process and applies its rule",
        "a token sits at 0 when states agree and at i>0 when they differ",
        "repeat; once exactly one token remains it circulates forever",
        "done: report the peak token count and the final configuration",
    ],
};

export default module;
