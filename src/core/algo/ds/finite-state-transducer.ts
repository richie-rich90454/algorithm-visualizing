/**
 * finite-state-transducer.ts – Finite-State Transducer
 *
 * A finite-state transducer (FST) maps input strings to output strings while
 * sharing prefixes, like a trie whose edges also emit output. After building
 * the trie, output pushing moves the longest common prefix of each subtree's
 * outputs onto the incoming edge, which is the step that turns a plain trie
 * with final outputs into a compact subsequential transducer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:  O(total input length)
 *   Run:    O(input length)
 *   Space:  O(states + transitions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - States are nodes, transitions are labeled symbol/output.
 *   - The state under inspection is COMPARING, accepting states are SORTED.
 *   - Running an input highlights one transition per symbol.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Concatenating edge outputs on a path plus the final output reproduces
 *     the original mapping for every key.
 *   - Output pushing never changes the total output of any path.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface State {
    id: number;
    edges: Map<string, number>;
    edgeOutput: Map<string, string>;
    finalOutput: string;
    parent: number | null;
    incoming: string | null;
}

/** Longest common prefix of a list of strings. */
function commonPrefix(values: string[]): string {
    if (values.length === 0) {
        return "";
    }
    let prefix = values[0] ?? "";
    for (const value of values.slice(1)) {
        while (!value.startsWith(prefix)) {
            prefix = prefix.slice(0, -1);
        }
    }
    return prefix;
}

/** The Finite-State Transducer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pairs?: Array<[string, string]> } | null) ?? {};
    const pairs: Array<[string, string]> = Array.isArray(task.pairs)
        ? task.pairs
        : [
              ["ab", "XY"],
              ["ac", "XZ"],
              ["b", "W"],
          ];

    const states: State[] = [
        { id: 0, edges: new Map(), edgeOutput: new Map(), finalOutput: "", parent: null, incoming: null },
    ];
    const common: string[] = [""];
    let step = 0;

    const build = (message: string, line: number, hot: Set<number>): VisualFrame => {
        const entities: VisualEntity[] = states.map((state) => ({
            id: `s-${state.id}`,
            type: "node" as const,
            label: state.finalOutput.length > 0 ? `S${state.id}/${state.finalOutput}` : `S${state.id}`,
            value: state.id,
            state: hot.has(state.id) ? "comparing" : state.finalOutput.length > 0 ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { state: state.id, final: state.finalOutput },
        }));
        const edges: VisualEdge[] = [];
        for (const state of states) {
            for (const [symbol, target] of state.edges) {
                const output = state.edgeOutput.get(symbol) ?? "";
                edges.push({
                    id: `t-${state.id}-${symbol}`,
                    sourceId: `s-${state.id}`,
                    targetId: `s-${target}`,
                    label: output.length > 0 ? `${symbol}/${output}` : symbol,
                    state: hot.has(target) ? "active" : "idle",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: { states: states.length, transitions: edges.length },
        };
    };

    yield build("Root state with no transitions.", 0, new Set([0]));
    step += 1;

    for (const [word, output] of pairs) {
        let current = 0;
        for (const symbol of word) {
            const state = states[current] ?? states[0];
            if (state === undefined) {
                continue;
            }
            let next = state.edges.get(symbol);
            if (next === undefined) {
                next = states.length;
                states.push({
                    id: next,
                    edges: new Map(),
                    edgeOutput: new Map(),
                    finalOutput: "",
                    parent: current,
                    incoming: symbol,
                });
                state.edges.set(symbol, next);
            }
            current = next;
        }
        const terminal = states[current];
        if (terminal !== undefined) {
            terminal.finalOutput = output;
        }
        yield build(`Insert "${word}" and store output "${output}" at its final state.`, 1, new Set([current]));
        step += 1;
        yield build(`Final state ${current} now maps "${word}" to "${output}".`, 2, new Set([current]));
        step += 1;
    }

    const order: number[] = [];
    const computeCommon = (id: number): string => {
        const state = states[id];
        if (state === undefined) {
            return "";
        }
        const outputs: string[] = [];
        if (state.finalOutput.length > 0) {
            outputs.push(state.finalOutput);
        }
        for (const child of state.edges.values()) {
            outputs.push(computeCommon(child));
        }
        common[id] = commonPrefix(outputs);
        order.push(id);
        return common[id] ?? "";
    };
    computeCommon(0);

    for (const id of order) {
        const value = common[id] ?? "";
        const frame = build(
            value.length > 0
                ? `State ${id} shares the output prefix "${value}" with everything below it.`
                : `State ${id} has no common output prefix below it.`,
            3,
            new Set([id]),
        );
        frame.meta.common = value;
        yield frame;
        step += 1;
    }

    for (let id = 1; id < states.length; id += 1) {
        const state = states[id];
        if (state === undefined || state.parent === null || state.incoming === null) {
            continue;
        }
        const parent = states[state.parent];
        const inherited = common[state.parent] ?? "";
        const pushed = (common[id] ?? "").slice(inherited.length);
        parent?.edgeOutput.set(state.incoming, pushed);
        yield build(
            `Push "${pushed}" onto transition ${state.parent}->${id} (${state.incoming}).`,
            4,
            new Set([state.parent, id]),
        );
        step += 1;
    }

    for (let id = 0; id < states.length; id += 1) {
        const state = states[id];
        if (state === undefined || state.finalOutput.length === 0) {
            continue;
        }
        const prefix = common[id] ?? "";
        const remaining = prefix.length > 0 && state.finalOutput.startsWith(prefix)
            ? state.finalOutput.slice(prefix.length)
            : state.finalOutput;
        state.finalOutput = remaining;
        yield build(`Remove the pushed prefix from state ${id}, leaving "${remaining}".`, 5, new Set([id]));
        step += 1;
    }

    for (const [word, expected] of pairs) {
        let current = 0;
        let produced = "";
        for (const symbol of word) {
            const state = states[current];
            const next = state?.edges.get(symbol);
            if (state === undefined || next === undefined) {
                break;
            }
            const output = state.edgeOutput.get(symbol) ?? "";
            produced += output;
            current = next;
            yield build(`Read "${symbol}", emit "${output}", move to state ${current}.`, 6, new Set([current]));
            step += 1;
        }
        produced += states[current]?.finalOutput ?? "";
        const frame = build(
            `Run "${word}" produces "${produced}" (expected "${expected}").`,
            6,
            new Set([current]),
        );
        frame.meta.input = word;
        frame.meta.output = produced;
        yield frame;
        step += 1;
    }

    yield build("Done: every key still maps to its intended output.", 7, new Set());
}

/** The Finite-State Transducer module, registered with the engine. */
const module: AlgorithmModule = {
    id: "finite-state-transducer",
    name: "Finite-State Transducer",
    category: "string",
    complexity: { time: "O(input length)", space: "O(states)" },
    defaultInput: {
        pairs: [
            ["ab", "XY"],
            ["ac", "XZ"],
            ["b", "W"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize a root state with no transitions",
        "insert each input string, sharing common prefixes",
        "store the output on the final state of each key",
        "compute the longest common prefix of outputs below each state",
        "push that prefix onto the incoming transition",
        "remove the pushed prefix from the outputs below",
        "run an input by following transitions and appending outputs",
        "done: every key maps to its intended output",
    ],
    education: {
        intuition:
            "A transducer is a trie that also produces output. Storing a whole output at each final state duplicates text along shared prefixes, so output pushing hoists the longest common prefix of a subtree onto the edge entering it. The result is a compact machine where a path's edge outputs concatenated with the final output equal the original mapping.",
        invariants: [
            "Every key has exactly one path from the root.",
            "The concatenation of edge outputs plus the final output equals the key's output.",
            "A state's common prefix is a prefix of every output in its subtree.",
        ],
        correctness:
            "Shared prefixes are identical for all outputs below a state, so moving that prefix to the incoming edge and deleting it from descendants preserves each path's total output. Repeating this bottom-up for every state leaves no duplicated prefix and keeps every key's concatenated output unchanged, which the final run of each key verifies.",
        complexityRationale:
            "Building the trie visits each input symbol once. Output pushing visits each state and transition a constant number of times, so total work is linear in the size of the trie. Running a key follows its path in O(input length).",
        uses: [
            "Dictionary compression with pronunciation or spelling outputs",
            "Text normalization and morphological analysis",
            "Weighted automata in speech and language processing",
        ],
        references: [
            "M. Mohri, \"Finite-State Transducers in Language and Speech Processing\", Computational Linguistics 1997",
            "M. Mohri, F. Pereira, M. Riley, \"Speech Recognition with Weighted Finite-State Transducers\", 2008",
        ],
        workedExample:
            "Insert ab->XY, ac->XZ, b->W. The state under a has outputs XY and XZ, whose common prefix X moves to the edge root->a; Y and Z stay on the next edges. Running ab emits X then Y, and running b emits W directly.",
    },
};

export default module;
