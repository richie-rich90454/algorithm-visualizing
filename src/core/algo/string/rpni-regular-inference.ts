/**
 * rpni-regular-inference.ts – RPNI Regular Language Inference
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RPNI learns a deterministic finite automaton from labeled examples. It
 * starts with the prefix tree acceptor (PTA) of the positive samples, which
 * accepts exactly their prefixes. A red-blue frontier then tries to merge each
 * blue state into a red state; a merge is kept only when the quotient
 * automaton still rejects every negative sample. Trying red states in order and
 * promoting a blue state when no merge works yields a compact, consistent DFA.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n² · |Σ| · (|P| + |N|)) for n PTA states
 *   Space: O(n + total sample length)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Red states are BLUE (active) and blue states are YELLOW (comparing).
 *   - The trial state q is YELLOW (pivot) and its merge partner p is BLUE (path).
 *   - Accepting states are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The final automaton accepts every positive sample.
 *   - The final automaton rejects every negative sample.
 *   - Merging states only generalizes the language, never restricts it.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Union-find over the PTA states. */
interface Config {
    parent: number[];
}

/** Find the representative of a state. */
function find(config: Config, state: number): number {
    let s = state;
    while (config.parent[s] !== s) {
        const grand = config.parent[config.parent[s] as number] as number;
        config.parent[s] = grand;
        s = grand;
    }
    return s;
}

/** Members of every equivalence class. */
function classMembers(config: Config, count: number): Map<number, number[]> {
    const classes = new Map<number, number[]>();
    for (let s = 0; s < count; s += 1) {
        const rep = find(config, s);
        const list = classes.get(rep) ?? [];
        list.push(s);
        classes.set(rep, list);
    }
    return classes;
}

/**
 * Close a tentative merge: whenever one class has two different targets on the
 * same character, merge those targets too.
 */
function resolve(config: Config, trans: Array<Map<string, number>>, count: number): void {
    let changed = true;
    while (changed) {
        changed = false;
        for (let s = 0; s < count; s += 1) {
            if (find(config, s) !== s) continue;
            const chars = new Set<string>();
            for (let u = 0; u < count; u += 1) {
                if (find(config, u) !== s) continue;
                for (const ch of trans[u]?.keys() ?? []) chars.add(ch);
            }
            for (const ch of chars) {
                let base = -1;
                for (let u = 0; u < count; u += 1) {
                    if (find(config, u) !== s) continue;
                    const target = trans[u]?.get(ch);
                    if (target === undefined) continue;
                    const rep = find(config, target);
                    if (base === -1) {
                        base = rep;
                    } else if (rep !== base) {
                        config.parent[rep] = base;
                        changed = true;
                    }
                }
            }
        }
    }
}

/** Whether a sample is accepted by the quotient automaton. */
function accepts(config: Config, sample: string, trans: Array<Map<string, number>>, accepting: boolean[], count: number): boolean {
    let current = find(config, 0);
    for (const ch of sample) {
        let next = -1;
        for (let u = 0; u < count; u += 1) {
            if (find(config, u) !== current) continue;
            const target = trans[u]?.get(ch);
            if (target !== undefined) {
                next = find(config, target);
                break;
            }
        }
        if (next === -1) return false;
        current = next;
    }
    for (let u = 0; u < count; u += 1) {
        if (find(config, u) === current && accepting[u]) return true;
    }
    return false;
}

/** Count accepted negatives. */
function acceptedNegatives(config: Config, negatives: string[], trans: Array<Map<string, number>>, accepting: boolean[], count: number): number {
    let total = 0;
    for (const sample of negatives) {
        if (accepts(config, sample, trans, accepting, count)) total += 1;
    }
    return total;
}

/**
 * The RPNI generator.
 *
 * @param input `{ positives, negatives }` – labeled samples.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { positives?: string[]; negatives?: string[] } | null) ?? {};
    const positives = Array.isArray(task.positives)
        ? [...new Set(task.positives.filter((word) => typeof word === "string"))].sort()
        : ["aab", "ab", "abb"];
    const negatives = Array.isArray(task.negatives)
        ? [...new Set(task.negatives.filter((word) => typeof word === "string"))].sort()
        : ["", "abbb", "ba"];

    const trans: Array<Map<string, number>> = [new Map()];
    const accepting: boolean[] = [false];
    const prefixOf: string[] = [""];
    {
        const positiveSet = new Set(positives);
        accepting[0] = positiveSet.has("");
        for (const word of positives) {
            let s = 0;
            for (const ch of word) {
                let next = trans[s]?.get(ch);
                if (next === undefined) {
                    next = trans.length;
                    trans.push(new Map());
                    accepting.push(false);
                    prefixOf.push((prefixOf[s] ?? "") + ch);
                    trans[s]?.set(ch, next);
                }
                s = next;
            }
            accepting[s] = true;
        }
    }
    const count = trans.length;

    let config: Config = { parent: Array.from({ length: count }, (_, i) => i) };
    let red = new Set<number>([0]);
    let blue: number[] = [];
    let merges = 0;
    let step = 0;

    const classLabel = (rep: number): string => {
        const base = prefixOf[rep] ?? "";
        const size = (classMembers(config, count).get(rep) ?? []).length;
        return `${base === "" ? "ε" : base}${size > 1 ? `+${size - 1}` : ""}`;
    };

    const recomputeFrontier = (): void => {
        const redReps = new Set([...red].map((s) => find(config, s)));
        red = redReps;
        const blueSet = new Set<number>();
        for (let u = 0; u < count; u += 1) {
            const rep = find(config, u);
            if (!redReps.has(rep)) continue;
            for (const target of trans[u]?.values() ?? []) {
                const targetRep = find(config, target);
                if (!redReps.has(targetRep)) blueSet.add(targetRep);
            }
        }
        blue = [...blueSet].sort((a, b) => a - b);
    };
    recomputeFrontier();

    const frame = (
        description: string,
        line: number,
        pivot: number,
        partner: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const members = classMembers(config, count);
        const entities: VisualEntity[] = [];
        for (const [rep, list] of [...members.entries()].sort((a, b) => a[0] - b[0])) {
            let state: EntityState = "idle";
            const isAccepting = list.some((s) => accepting[s] ?? false);
            if (rep === pivot) state = "pivot";
            else if (rep === partner) state = "path";
            else if (isAccepting) state = "sorted";
            else if (red.has(rep)) state = "active";
            else if (blue.includes(rep)) state = "comparing";
            entities.push({
                id: `state-${rep}`,
                type: "node" as const,
                label: classLabel(rep),
                value: prefixOf[rep] ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: rep, size: list.length, accepting: isAccepting, red: red.has(rep) },
            });
        }

        const edgeMap = new Map<string, VisualEdge>();
        for (let u = 0; u < count; u += 1) {
            const source = find(config, u);
            for (const [ch, target] of trans[u] ?? []) {
                const targetRep = find(config, target);
                const id = `edge-${source}-${ch}`;
                if (edgeMap.has(id)) continue;
                edgeMap.set(id, {
                    id,
                    sourceId: `state-${source}`,
                    targetId: `state-${targetRep}`,
                    label: ch,
                    state: source === pivot || targetRep === pivot ? "active" : "idle",
                    directed: true,
                });
            }
        }

        return {
            stepNumber: step,
            entities,
            edges: [...edgeMap.values()],
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                red: [...red].sort((a, b) => a - b).join(","),
                blue: blue.join(","),
                merges,
                classes: members.size,
                pivot,
                partner,
                ...extra,
            },
        };
    };

    yield frame("Build the prefix tree acceptor from the positive samples.", 0, -1, -1);
    step += 1;
    yield frame("The root is red; its children become blue.", 1, -1, 0);
    step += 1;

    // shortcut: the loop is bounded by the PTA state count, so it always terminates.
    while (blue.length > 0) {
        yield frame(`Blue frontier: ${blue.length} state(s).`, 2, -1, -1);
        step += 1;

        const q = blue[0] as number;
        yield frame(`Take blue state ${classLabel(q)}.`, 3, q, -1);
        step += 1;

        let merged = false;
        const redOrder = [...red].sort((a, b) => a - b);
        for (const p of redOrder) {
            if (find(config, q) === find(config, p)) continue;
            yield frame(`Try merging ${classLabel(q)} into red state ${classLabel(p)}.`, 4, q, p);
            step += 1;

            const trial: Config = { parent: config.parent.slice() };
            trial.parent[find(trial, q)] = find(trial, p);
            yield frame(`Tentatively merge ${classLabel(q)} into ${classLabel(p)} and close the result.`, 5, q, p);
            step += 1;
            resolve(trial, trans, count);
            const bad = acceptedNegatives(trial, negatives, trans, accepting, count);
            yield frame(`Check the merge: ${bad} negative sample(s) accepted.`, 6, q, p, { acceptedNegatives: bad });
            step += 1;

            if (bad === 0) {
                config = trial;
                merges += 1;
                merged = true;
                yield frame(`Merge kept: ${classLabel(q)} now belongs to ${classLabel(find(config, p))}.`, 7, find(config, q), find(config, p), { consistent: true });
                step += 1;
                break;
            }
            yield frame(`Merge rejected: undo it and try the next red state.`, 8, q, p, { consistent: false });
            step += 1;
        }

        if (!merged) {
            red.add(find(config, q));
            yield frame(`No red state accepted ${classLabel(q)}; promote it to red.`, 9, q, -1);
            step += 1;
        }
        recomputeFrontier();
    }

    const dfaTransitions: string[] = [];
    const seenTransitions = new Set<string>();
    for (let u = 0; u < count; u += 1) {
        const source = find(config, u);
        for (const [ch, target] of trans[u] ?? []) {
            const key = `${source}>${ch}`;
            if (seenTransitions.has(key)) continue;
            seenTransitions.add(key);
            dfaTransitions.push(`${key}>${find(config, target)}`);
        }
    }
    const dfaAccepting = [...new Set(accepting.map((_, s) => find(config, s)).filter((rep) => classMembers(config, count).get(rep)?.some((s) => accepting[s] ?? false)))].sort((a, b) => a - b);

    yield frame(
        `Done: ${classMembers(config, count).size} state(s) after ${merges} merge(s), consistent with ${negatives.length} negative sample(s).`,
        10,
        -1,
        -1,
        {
            complete: true,
            consistent: acceptedNegatives(config, negatives, trans, accepting, count) === 0,
            dfaStates: classMembers(config, count).size,
            dfaAccepting: dfaAccepting.join(","),
            dfaTransitions: dfaTransitions.sort().join(";"),
        },
    );
}

/** The RPNI module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The prefix tree remembers every positive example exactly, but it is far too specific. Merging two states generalizes the language; the negative examples act as guardrails that forbid any merge which would accept something known to be wrong. The red-blue frontier makes this systematic instead of a blind search.",
        invariants: [
            "Every red state is a confirmed part of the final automaton.",
            "Every blue state is a child of a red state.",
            "A merge is committed only when no negative sample is accepted.",
        ],
        correctness:
            "The PTA accepts exactly the prefixes of the positives, so it is consistent by construction. A committed merge keeps consistency by the explicit negative test, and promotion adds no merge, so consistency is preserved throughout. The search is exhaustive over red-blue choices, and it terminates because each iteration either merges two classes or promotes a state to red, both of which are finite. The final quotient is therefore a consistent DFA that generalizes the positive data.",
        complexityRationale:
            "There are at most n PTA states. Each frontier step tries O(n) merges, and each trial closes over O(n) classes times the alphabet and then tests every sample, giving O(n² · |Σ| · (|P|+|N|)) overall. The PTA and the samples are the only stored data.",
        uses: [
            "Learning a state machine from logs or protocol traces",
            "Inferring API usage models for testing",
            "Teaching the red-blue framework in grammatical inference",
        ],
        references: [
            "Oncina and García, Inferring Regular Languages in Polynomial Updated Time, 1992",
            "de la Higuera, Grammatical Inference: Learning Automata and Grammars",
        ],
        workedExample:
            'With positives ab, abb, aab and negatives "", ba, abbb, the PTA grows a branch per prefix. Merging the accepting state ab into the root would make the empty string accepted, a negative, so that merge is rejected; the algorithm instead promotes and later merges non-conflicting states.',
    },
    id: "rpni-regular-inference",
    name: "RPNI Regular Inference",
    category: "string",
    complexity: { time: "O(n²·|Σ|·m)", space: "O(n + m)" },
    defaultInput: { positives: ["ab", "abb", "aab"], negatives: ["", "abbb", "ba"] },
    visualType: "graph",
    run,
    pseudocode: [
        "build the prefix tree acceptor from the positive samples",
        "mark the root red and its children blue",
        "while a blue state remains",
        "take the smallest blue state q",
        "try each red state p in order",
        "tentatively merge q into p and close the merge",
        "if the merged automaton accepts no negative sample",
        "keep the merge and fold q into p",
        "otherwise undo it and try the next red state",
        "if no red state worked, promote q to red",
        "done: the merged automaton is the inferred DFA",
    ],
};

export default module;
