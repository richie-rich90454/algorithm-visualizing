/**
 * angluin-lstar-learning.ts - Learn a DFA with Angluin's L* algorithm.
 *
 * L* keeps an observation table whose rows are strings S and whose columns are
 * suffixes E, with entry T(s, e) = 1 when s·e belongs to the target language.
 * It grows the table until it is closed (every row of S·A matches a row of S)
 * and consistent (equal rows stay equal after appending a symbol), then reads
 * off a hypothesis DFA and asks an equivalence oracle for a counterexample.
 * The target here is the language of strings over {a, b} with a multiple of m
 * occurrences of a.
 *
 *   Time:  O(k * n^2 * |A|) membership queries for n states
 *   Space: O(k * n * |A|)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Hypothesis {
    states: string[];
    start: string;
    accepting: string[];
    transitions: Record<string, Record<string, string>>;
}

function cell(row: number, col: number, label: string, value: string | number, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { modulus?: number; maxRounds?: number } | null) ?? {};
    const modulus = Math.max(2, Math.min(5, typeof task.modulus === "number" ? Math.trunc(task.modulus) : 3));
    const maxRounds = Math.max(1, Math.min(60, typeof task.maxRounds === "number" ? Math.trunc(task.maxRounds) : 40));
    const alphabet = ["a", "b"];

    const countA = (word: string): number => word.split("").filter((ch) => ch === "a").length;
    const accepts = (word: string): boolean => countA(word) % modulus === 0;

    const S: string[] = [""];
    const E: string[] = [""];
    const cache = new Map<string, number>();

    const membership = (word: string): number => {
        const key = word;
        const cached = cache.get(key);
        if (cached !== undefined) return cached;
        const answer = accepts(word) ? 1 : 0;
        cache.set(key, answer);
        return answer;
    };
    const T = (word: string, suffix: string): number => membership(word + suffix);
    const rowOf = (word: string): number[] => E.map((suffix) => T(word, suffix));
    const rowKey = (word: string): string => rowOf(word).join("");

    let step = 0;
    let hypothesis: Hypothesis | null = null;
    let counterexample: string | null = null;
    let equivalent = false;
    let rounds = 0;

    const label = (word: string): string => (word.length === 0 ? "ε" : word);
    const extraRows = (): string[] => {
        const extras: string[] = [];
        for (const word of S) {
            for (const symbol of alphabet) {
                const extended = word + symbol;
                if (!S.includes(extended) && !extras.includes(extended)) extras.push(extended);
            }
        }
        return extras;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        options: { activeRow?: string | null; activeCol?: number; meta?: VisualFrame["meta"] } = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        entities.push(cell(0, 0, "S \\ E", "", "highlight"));
        E.forEach((suffix, index) =>
            entities.push(
                cell(0, index + 1, label(suffix), suffix, index === options.activeCol ? "active" : "sorted"),
            ),
        );
        S.forEach((word, rowIndex) => {
            entities.push(cell(rowIndex + 1, 0, label(word), word, word === options.activeRow ? "active" : "sorted"));
            rowOf(word).forEach((bit, colIndex) =>
                entities.push(
                    cell(
                        rowIndex + 1,
                        colIndex + 1,
                        `${bit}`,
                        String(bit),
                        colIndex === options.activeCol ? "comparing" : bit === 1 ? "sorted" : "idle",
                    ),
                ),
            );
        });
        const extras = extraRows();
        extras.forEach((word, index) => {
            const rowIndex = S.length + 1 + index;
            entities.push(cell(rowIndex, 0, label(word), word, word === options.activeRow ? "active" : "idle"));
            rowOf(word).forEach((bit, colIndex) =>
                entities.push(
                    cell(
                        rowIndex,
                        colIndex + 1,
                        `${bit}`,
                        String(bit),
                        colIndex === options.activeCol ? "comparing" : bit === 1 ? "sorted" : "idle",
                    ),
                ),
            );
        });
        const base = S.length + extras.length + 2;
        const current = hypothesis;
        if (current) {
            entities.push(cell(base, 0, `start ${current.start}`, current.start, "highlight"));
            current.states.forEach((state, index) => {
                const transition = current.transitions[state] ?? {};
                const text = `${state}${current.accepting.includes(state) ? "*" : ""}: ${alphabet
                    .map((symbol) => `${symbol}->${transition[symbol] ?? "?"}`)
                    .join(" ")}`;
                entities.push(cell(base + 1 + index, 0, text, state, "comparing"));
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                S: S.slice(),
                E: E.slice(),
                alphabet,
                hypothesis: hypothesis ? { ...hypothesis } : null,
                counterexample,
                equivalent,
                rounds,
                queries: cache.size,
                ...options.meta,
            },
        };
    };

    yield frame(`Learn the language of words with a multiple of ${modulus} occurrences of a.`, 0);
    step += 1;

    while (rounds < maxRounds) {
        rounds += 1;

        yield frame("Fill every table entry with a membership query.", 1);
        step += 1;

        let grew = true;
        while (grew && S.length < 200) {
            grew = false;
            outer: for (const word of S) {
                for (const symbol of alphabet) {
                    const extended = word + symbol;
                    if (S.includes(extended)) continue;
                    const key = rowKey(extended);
                    if (S.some((known) => rowKey(known) === key)) continue;
                    S.push(extended);
                    yield frame(`The row of ${label(extended)} matches no row of S, so move it into S.`, 2, {
                        activeRow: extended,
                    });
                    step += 1;
                    grew = true;
                    break outer;
                }
            }
        }

        let split = true;
        while (split && E.length < 200) {
            split = false;
            search: for (let i = 0; i < S.length; i += 1) {
                for (let j = i + 1; j < S.length; j += 1) {
                    const first = S[i] as string;
                    const second = S[j] as string;
                    if (rowKey(first) !== rowKey(second)) continue;
                    for (const symbol of alphabet) {
                        const left = rowOf(first + symbol);
                        const right = rowOf(second + symbol);
                        for (let index = 0; index < E.length; index += 1) {
                            if (left[index] === right[index]) continue;
                            const suffix = symbol + (E[index] as string);
                            if (E.includes(suffix)) continue;
                            E.push(suffix);
                            yield frame(
                                `Rows ${label(first)} and ${label(second)} agree but split after ${symbol}, so add ${label(suffix)} to E.`,
                                3,
                                { activeRow: first, activeCol: E.length - 1 },
                            );
                            step += 1;
                            split = true;
                            break search;
                        }
                    }
                }
            }
        }

        const keys: string[] = [];
        for (const word of S) {
            const key = rowKey(word);
            if (!keys.includes(key)) keys.push(key);
        }
        const states = keys.map((_, index) => `q${index}`);
        const representative = new Map<string, string>();
        for (const word of S) {
            const key = rowKey(word);
            if (!representative.has(key)) representative.set(key, word);
        }
        const transitions: Record<string, Record<string, string>> = {};
        keys.forEach((key, index) => {
            const state = states[index] as string;
            const word = representative.get(key) as string;
            transitions[state] = {};
            for (const symbol of alphabet) {
                const targetKey = rowKey(word + symbol);
                const target = keys.indexOf(targetKey);
                (transitions[state] as Record<string, string>)[symbol] = states[target >= 0 ? target : 0] as string;
            }
        });
        const accepting = keys
            .map((key, index) => (T(representative.get(key) as string, "") === 1 ? (states[index] as string) : null))
            .filter((state): state is string => state !== null);
        hypothesis = {
            states,
            start: states[keys.indexOf(rowKey(""))] ?? "q0",
            accepting,
            transitions,
        };

        yield frame(`Build the hypothesis from the ${states.length} distinct row(s).`, 4);
        step += 1;

        yield frame("Ask the equivalence oracle whether the hypothesis is correct.", 5);
        step += 1;

        const learned = hypothesis as Hypothesis;
        const queue: Array<[string, number, string]> = [[learned.start, 0, ""]];
        const seen = new Set<string>([`${learned.start}|0`]);
        let found: string | null = null;
        while (queue.length > 0) {
            const [state, target, path] = queue.shift() as [string, number, string];
            if (learned.accepting.includes(state) !== (target === 0)) {
                found = path;
                break;
            }
            for (const symbol of alphabet) {
                const nextState = learned.transitions[state]?.[symbol] ?? learned.start;
                const nextTarget = symbol === "a" ? (target + 1) % modulus : target;
                const key = `${nextState}|${nextTarget}`;
                if (seen.has(key)) continue;
                seen.add(key);
                queue.push([nextState, nextTarget, path + symbol]);
            }
        }

        if (found === null) {
            equivalent = true;
            counterexample = null;
            break;
        }

        counterexample = found;
        for (let length = 0; length <= found.length; length += 1) {
            const prefix = found.slice(0, length);
            if (!S.includes(prefix)) S.push(prefix);
        }
        yield frame(`The oracle returns ${label(found)}: add every prefix of it to S.`, 6);
        step += 1;
    }

    yield frame(
        equivalent
            ? `Done: the hypothesis accepts exactly the target language.`
            : `Done: the round limit was reached; the last hypothesis may still be wrong.`,
        7,
        { meta: { equivalent, rounds, queries: cache.size } },
    );
}

const module: AlgorithmModule = {
    id: "angluin-lstar-learning",
    name: "Angluin L* Learning",
    category: "string",
    complexity: { time: "O(k · n² · |A|)", space: "O(k · n · |A|)" },
    defaultInput: { modulus: 3, maxRounds: 40 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with S = {ε} and E = {ε}",
        "fill the table: T(s, e) = 1 if s·e is in the language",
        "while some row of S·A differs from every row of S, move it into S",
        "while two equal rows of S split on some a, add a·e to E",
        "build the hypothesis DFA from the distinct rows",
        "ask the equivalence oracle whether the hypothesis is correct",
        "if not, it returns a counterexample c: add every prefix of c to S",
        "else the hypothesis equals the target DFA: done",
    ],
    education: {
        intuition:
            "L* treats the unknown language as a black box and learns it by asking two kinds of questions. Membership queries tell it whether a particular word is accepted, and equivalence queries tell it whether a guessed automaton is already right, with a counterexample if not. The observation table records the answers in a way that exposes when the guess is still missing a state or still confusing two states.",
        invariants: [
            "Every entry T(s, e) equals membership of s·e, so equal rows mean the states behave identically on all recorded suffixes.",
            "Closure guarantees every transition of the hypothesis lands on a state that the table already represents.",
            "Consistency guarantees that two strings with equal rows cannot be distinguished by appending one symbol.",
            "S and E are prefix-closed and suffix-closed respectively, so the table is always well formed.",
        ],
        correctness:
            "When the table is closed and consistent, the hypothesis is a well-defined DFA whose states are the distinct rows. It agrees with the language on every word of the form s·e with s in S and e in E. If the oracle returns a counterexample c, some prefix of c has a row not yet represented, so adding the prefixes strictly increases the table's information. Because the target has finitely many states and each round adds at least one new distinct row or column, the process terminates with a correct hypothesis.",
        complexityRationale:
            "With n target states, at most n distinct rows and at most n suffixes appear, and the longest counterexample has length k. Filling the table costs |S ∪ S·A| · |E| queries per round, which is O(k n |A|) per round and O(k n^2 |A|) overall, plus the cost of the equivalence queries themselves.",
        uses: [
            "Model-based testing and specification inference",
            "Learning network protocols and stateful APIs",
            "Teaching automata theory and active learning",
        ],
        references: [
            "Angluin, Learning Regular Sets from Queries and Counterexamples, Information and Computation 75 (1987)",
            "Kearns and Vazirani, An Introduction to Computational Learning Theory, MIT Press",
            "de la Higuera, Grammatical Inference: Learning Automata and Grammars, Cambridge University Press",
        ],
        workedExample:
            "For the language of words with a multiple of 3 occurrences of a, the table starts with S = E = {ε}. The row of a differs from the row of ε, so closure adds a. The hypothesis then has two states, but it rejects aaa, which the language accepts, so the oracle returns aaa and its prefixes are added. A consistency check notices that a and aa currently agree yet split on a, adding aa to E. The table now separates three rows and the next hypothesis has three states, which the oracle cannot distinguish.",
    },
};

export default module;
