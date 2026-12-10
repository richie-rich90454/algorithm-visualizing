/**
 * aho-corasick-automaton-dp.ts - Counting Strings That Avoid Every Pattern
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Build an Aho-Corasick automaton for a set of forbidden patterns. Its states
 * are trie prefixes, and failure links jump to the longest proper suffix that
 * is also a prefix. A state is terminal when some pattern ends there or at a
 * state reachable by failure links.
 *
 * Then count length-L strings over the alphabet that never enter a terminal
 * state:
 *
 *   dp[step][state] = number of matched-free strings of length step ending
 *                     in state.
 *
 * Every character extends a string to one automaton state; terminal targets
 * are discarded. The answer is the sum of dp[L] over all states.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * A + L * states * A) for total pattern length P and alphabet A
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Automaton states are nodes labeled with their trie prefix and count.
 *   - Trie edges are labeled with the character; failure links are labeled fail.
 *   - The current state is comparing and the transition target is active.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With no patterns the count is A^L.
 *   - Adding a pattern can only decrease the count.
 *   - Terminal marks propagate along failure links, so a suffix match counts.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";

interface Automaton {
    children: Array<Map<string, number>>;
    fail: number[];
    terminal: boolean[];
    prefix: string[];
}

function buildAutomaton(patterns: string[]): Automaton {
    const children: Array<Map<string, number>> = [new Map()];
    const fail: number[] = [0];
    const terminal: boolean[] = [false];
    const prefix: string[] = [""];

    for (const pattern of patterns) {
        let state = 0;
        for (const character of pattern) {
            let next = children[state]!.get(character);
            if (next === undefined) {
                next = children.length;
                children[state]!.set(character, next);
                children.push(new Map());
                fail.push(0);
                terminal.push(false);
                prefix.push(prefix[state]! + character);
            }
            state = next;
        }
        terminal[state] = true;
    }

    const queue: number[] = [];
    for (const child of children[0]!.values()) {
        fail[child] = 0;
        queue.push(child);
    }
    while (queue.length > 0) {
        const state = queue.shift();
        if (state === undefined) {
            continue;
        }
        for (const [character, child] of children[state]!) {
            let fallback = fail[state]!;
            while (fallback > 0 && !children[fallback]!.has(character)) {
                fallback = fail[fallback]!;
            }
            const target = children[fallback]!.get(character);
            fail[child] = target !== undefined && target !== child ? target : 0;
            terminal[child] = terminal[child]! || terminal[fail[child]!]!;
            queue.push(child);
        }
    }

    return { children, fail, terminal, prefix };
}

function transition(automaton: Automaton, state: number, character: string): number {
    let current = state;
    while (current > 0 && !automaton.children[current]!.has(character)) {
        current = automaton.fail[current]!;
    }
    return automaton.children[current]!.get(character) ?? 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { patterns?: string[]; length?: number; alphabet?: string[] } | null) ?? {};
    const patterns = task.patterns ?? ["AB", "BC"];
    const length = Math.max(0, Math.min(12, Math.floor(task.length ?? 4)));
    const alphabet =
        task.alphabet && task.alphabet.length > 0
            ? [...new Set(task.alphabet.map(String))].sort()
            : ["A", "B", "C"];

    const automaton = buildAutomaton(patterns);
    const states = automaton.children.length;
    let dp = new Array<number>(states).fill(0);
    dp[0] = 1;

    let currentState = -1;
    let nextState = -1;
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = automaton.prefix.map((text, state) => ({
            id: `state-${state}`,
            type: "node" as const,
            label: `${text || "root"} (${dp[state] ?? 0})`,
            value: state,
            state:
                state === currentState
                    ? ("comparing" as const)
                    : state === nextState
                      ? ("active" as const)
                      : automaton.terminal[state]
                        ? ("error" as const)
                        : (dp[state] ?? 0) > 0
                          ? ("visited" as const)
                          : ("unvisited" as const),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { terminal: automaton.terminal[state] ?? false },
        }));
        const edges: VisualEdge[] = [];
        for (let state = 0; state < states; state += 1) {
            for (const [character, child] of automaton.children[state]!) {
                edges.push({
                    id: `trie-${state}-${child}`,
                    sourceId: `state-${state}`,
                    targetId: `state-${child}`,
                    label: character,
                    state:
                        state === currentState && child === nextState ? "active" : "idle",
                    directed: true,
                });
            }
            if (state > 0) {
                edges.push({
                    id: `fail-${state}`,
                    sourceId: `state-${state}`,
                    targetId: `state-${automaton.fail[state]}`,
                    label: "fail",
                    state: "unvisited",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                dp: [...dp],
                total: dp.reduce((acc, value) => acc + value, 0),
                ...meta,
            },
        };
    };

    yield snapshot(0, `Built a trie for ${patterns.length} pattern(s): ${automaton.prefix.length} states.`);
    yield snapshot(1, "Computed failure links and propagated terminal marks.");
    yield snapshot(2, "Initialized dp[root] = 1: the empty string matches nothing.");

    for (let position = 0; position < length; position += 1) {
        yield snapshot(3, `Step ${position + 1} of ${length}: extend every reachable state.`, {
            position,
        });
        const next = new Array<number>(states).fill(0);
        for (let state = 0; state < states; state += 1) {
            if ((dp[state] ?? 0) === 0) {
                continue;
            }
            currentState = state;
            yield snapshot(4, `State ${state} holds ${dp[state]} string(s).`, { state });
            for (const character of alphabet) {
                yield snapshot(5, `Read '${character}' from state ${state}.`, {
                    state,
                    character,
                });
                const target = transition(automaton, state, character);
                nextState = target;
                yield snapshot(6, `Transition lands in state ${target}.`, {
                    state,
                    character,
                    target,
                });
                if (automaton.terminal[target]) {
                    yield snapshot(7, `State ${target} is terminal: discard this branch.`, {
                        state,
                        character,
                        target,
                        kept: false,
                    });
                } else {
                    next[target] = (next[target] ?? 0) + (dp[state] ?? 0);
                    yield snapshot(7, `Add ${dp[state]} to state ${target}.`, {
                        state,
                        character,
                        target,
                        kept: true,
                    });
                }
            }
        }
        currentState = -1;
        nextState = -1;
        dp = next;
    }

    const answer = dp.reduce((acc, value) => acc + value, 0);
    yield snapshot(8, `${answer} string(s) of length ${length} avoid every pattern.`, {
        count: answer,
    });
}

const module: AlgorithmModule = {
    id: "aho-corasick-automaton-dp",
    name: "Aho-Corasick Automaton DP",
    category: "dynamic-programming",
    complexity: { time: "O(P * A + L * states * A)", space: "O(states)" },
    defaultInput: { patterns: ["AB", "BC"], length: 4, alphabet: ["A", "B", "C"] },
    visualType: "graph",
    run,
    pseudocode: [
        "insert every pattern into a trie and mark terminal states",
        "compute failure links in BFS order and propagate terminal marks",
        "dp[root] <- 1: the empty string avoids every pattern",
        "for step <- 0 to length-1",
        "  for each state with a nonzero count",
        "    for each character in the alphabet",
        "      next <- automaton transition from state on the character",
        "      if next is terminal: discard; else add the count to nextDp[next]",
        "after the last step, sum dp over all states",
    ],
    education: {
        intuition:
            "An Aho-Corasick automaton tracks the longest pattern prefix that is a suffix of the text read so far. Walking it one character at a time tells you immediately whether any forbidden pattern has just appeared. Counting avoiding strings is then a layered DP over automaton states.",
        invariants: [
            "dp[state] counts matched-free strings ending exactly in that automaton state.",
            "A state marked terminal means some pattern is a suffix of its prefix.",
            "Failure links always point to a state of smaller depth.",
        ],
        correctness:
            "The automaton recognizes exactly the strings containing a pattern: a string is accepted when its final state is terminal, and terminal marks are propagated along failure links so suffix occurrences are caught. The DP enumerates every string once by its extension path and drops exactly the paths entering terminal states, so the final sum is the number of avoiding strings.",
        complexityRationale:
            "Inserting patterns costs O(P) and the BFS over trie edges is linear in the number of states times the alphabet. The DP has L layers, each visiting every state and trying every character, giving O(L * states * A). Only two dp layers and the automaton are stored.",
        uses: [
            "Counting strings that avoid a set of substrings",
            "Filtering spam or malicious payloads by forbidden signatures",
            "Teaching automaton DP and multi-pattern matching",
        ],
        references: [
            "Aho and Corasick, Efficient string matching: an aid to bibliographic search, CACM 1975",
            "Crochemore and Rytter, Jewels of Stringology, World Scientific 2002",
        ],
        workedExample:
            "With patterns AB and BC over {A,B,C} and length 2, the nine strings are AA, AB, AC, BA, BB, BC, CA, CB, CC. AB and BC are forbidden, leaving seven, which the automaton DP counts by discarding the two terminal transitions.",
    },
};

export default module;
