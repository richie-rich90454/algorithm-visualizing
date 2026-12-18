/**
 * asp-stable-model-search.ts – Answer Set Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A normal logic program is a set of rules "head :- positive body, not
 * negative body". The stable models (answer sets) of the program are the
 * sets M that equal the least model of the Gelfond-Lifschitz reduct of the
 * program with respect to M. The reduct keeps a rule only when every negative
 * body atom is absent from M, and then removes the negative literals. This
 * module enumerates candidate sets, builds their reducts, and keeps every
 * candidate that is exactly the least model of its own reduct.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^a · r · a) – 2^a guesses, r rules, a atoms per closure
 *   Space: O(2^a) if all stable models are kept, otherwise O(a + r)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Atoms in the current guess are PINK (highlight).
 *   - Atoms derived in the reduct's least model turn BLUE (visited).
 *   - Unfounded guessed atoms are RED (error).
 *   - A stable model turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable models are exactly the answer sets of the program.
 *   - A guess that is not supported by the reduct is rejected, which rules
 *     out self-supporting sets such as {a} for "a :- not b."
 *   - Enumeration is complete because every subset is tried.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Rule {
    head: string;
    positive: string[];
    negative: string[];
}

function makeCells(atoms: string[], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return atoms.map((atom) => ({
        id: `atom-${atom}`,
        type: "cell" as const,
        label:
            states.get(atom) === "sorted"
                ? `${atom} ✓`
                : states.get(atom) === "error"
                  ? `${atom} ✗`
                  : atom,
        value: atom,
        state: states.get(atom) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { atom },
    }));
}

function formatRule(rule: Rule): string {
    const body = [...rule.positive, ...rule.negative.map((atom) => `not ${atom}`)];
    return body.length === 0 ? rule.head : `${rule.head} :- ${body.join(", ")}`;
}

function leastModel(rules: Rule[]): Set<string> {
    const model = new Set<string>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const rule of rules) {
            if (model.has(rule.head)) continue;
            if (rule.positive.every((atom) => model.has(atom))) {
                model.add(rule.head);
                changed = true;
            }
        }
    }
    return model;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rules?: Rule[]; atoms?: string[] } | null) ?? {};
    const rules: Rule[] =
        Array.isArray(task.rules) && task.rules.length > 0
            ? task.rules.map((rule) => ({
                  head: String(rule.head),
                  positive: Array.isArray(rule.positive) ? rule.positive.map(String) : [],
                  negative: Array.isArray(rule.negative) ? rule.negative.map(String) : [],
              }))
            : [
                  { head: "a", positive: [], negative: ["b"] },
                  { head: "b", positive: [], negative: ["a"] },
                  { head: "c", positive: ["a"], negative: [] },
              ];

    const atomSet = new Set<string>(Array.isArray(task.atoms) ? task.atoms.map(String) : []);
    for (const rule of rules) {
        atomSet.add(rule.head);
        for (const atom of [...rule.positive, ...rule.negative]) atomSet.add(atom);
    }
    const atoms = [...atomSet].sort();
    const a = atoms.length;
    const totalGuesses = Math.min(2 ** a, Number.MAX_SAFE_INTEGER);
    const guessCount = Math.min(totalGuesses, 256);
    const complete = guessCount >= totalGuesses;

    let step = 0;
    const stableModels: string[] = [];

    const emit = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(atoms, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    const guessStates = (
        guess: Set<string>,
        least: Set<string>,
        unfounded: Set<string>,
        stable: boolean,
    ): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        for (const atom of atoms) {
            if (stable) states.set(atom, "sorted");
            else if (unfounded.has(atom)) states.set(atom, "error");
            else if (least.has(atom)) states.set(atom, "visited");
            else if (guess.has(atom)) states.set(atom, "highlight");
        }
        return states;
    };

    yield emit(
        new Map(),
        `Normal logic program with ${rules.length} rules over atoms { ${atoms.join(", ")} }: ${rules.map(formatRule).join("; ")}.`,
        0,
        { atoms, rules: rules.map(formatRule) },
    );

    for (let mask = 0; mask < guessCount; mask += 1) {
        const guess = new Set<string>(atoms.filter((_, index) => ((mask >> index) & 1) === 1));
        const guessLabel = `{${[...guess].join(",")}}`;

        yield emit(
            guessStates(guess, new Set(), new Set(), false),
            `Guess ${mask}: M = ${guessLabel}.`,
            1,
            { guess: [...guess], mask },
        );

        const kept = rules.filter((rule) => rule.negative.every((atom) => !guess.has(atom)));
        yield emit(
            guessStates(guess, new Set(), new Set(), false),
            `Reduct: keep rules whose negative atoms are outside M (${kept.length} of ${rules.length} kept).`,
            2,
            { guesses: mask, keptRules: kept.map(formatRule) },
        );

        const horn: Rule[] = kept.map((rule) => ({
            head: rule.head,
            positive: rule.positive,
            negative: [],
        }));
        yield emit(
            guessStates(guess, new Set(), new Set(), false),
            `Remove the negative literals, leaving ${horn.length} Horn rules.`,
            2,
            { hornRules: horn.map(formatRule) },
        );

        const least = leastModel(horn);
        const unfounded = new Set([...guess].filter((atom) => !least.has(atom)));
        yield emit(
            guessStates(guess, least, unfounded, false),
            `Least model of the reduct: {${[...least].join(",")}}.`,
            3,
            { leastModel: [...least] },
        );

        if (unfounded.size > 0) {
            yield emit(
                guessStates(guess, least, unfounded, false),
                `Unfounded atoms ${`{${[...unfounded].join(",")}}`}: the guess assumes them but the reduct cannot derive them.`,
                3,
                { unfounded: [...unfounded] },
            );
        }

        const stable = least.size === guess.size && [...least].every((atom) => guess.has(atom));
        if (stable) stableModels.push(guessLabel);
        yield emit(
            guessStates(guess, least, unfounded, stable),
            stable
                ? `M equals the least model, so ${guessLabel} is a stable model.`
                : `M differs from the least model, so ${guessLabel} is not stable.`,
            4,
            { stable, stableModels: [...stableModels] },
        );
    }

    yield emit(
        new Map(
            stableModels
                .map((model) => {
                    const atomsInModel = model.slice(1, -1).split(",").filter(Boolean);
                    return atomsInModel.map((atom) => [atom, "sorted"] as [string, EntityState]);
                })
                .flat(),
        ),
        stableModels.length > 0
            ? complete
                ? `Done: stable models are ${stableModels.join(" and ")}.`
                : `Undecided: ${stableModels.join(" and ")} are stable, but only ${guessCount} of ${totalGuesses} guesses were checked.`
            : complete
              ? "Done: the program has no stable models."
              : `Undecided: no stable model among the first ${guessCount} of ${totalGuesses} guesses.`,
        5,
        { stableModels: [...stableModels], complete },
    );
}

const module: AlgorithmModule = {
    id: "asp-stable-model-search",
    name: "Answer Set Search",
    category: "searching",
    complexity: { time: "O(2^a · r · a)", space: "O(2^a)" },
    defaultInput: {
        rules: [
            { head: "a", positive: [], negative: ["b"] },
            { head: "b", positive: [], negative: ["a"] },
            { head: "c", positive: ["a"], negative: [] },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the normal logic program and its atoms",
        "enumerate a candidate set M of atoms (a guess)",
        "build the reduct: keep rules whose negative literals are false in M, then drop those literals",
        "compute the least model of the reduct by closure; atoms of M missing from it are unfounded",
        "if the least model equals M: M is a stable model",
        "done: report every stable model found",
    ],
    education: {
        intuition:
            "Answer set semantics treats a set of atoms as a possible world and asks whether it justifies itself. Remove the rules blocked by the world, forget the remaining negations, and derive everything the resulting Horn program forces. The world is an answer set exactly when derivation reproduces it and nothing more.",
        invariants: [
            "The reduct is always a Horn program, so it has a unique least model.",
            "A stable model contains exactly the atoms its own reduct derives.",
            "Every atom in a stable model is supported by a rule whose body holds in that model.",
        ],
        correctness:
            "The Gelfond-Lifschitz definition says M is stable exactly when M is the least model of its reduct. The enumeration tries every subset M, so it cannot miss an answer set, and the equality test accepts exactly the sets satisfying the definition. Unfounded atoms are precisely the members of M that the reduct fails to derive, which explains each rejection.",
        complexityRationale:
            "There are 2^a candidate sets. For each one, filtering the rules costs O(r), and the closure loop adds at most a atoms and rescans the rules each time it changes, giving O(r·a). The total is O(2^a·r·a). Storing all answer sets can take O(2^a) in the worst case, while a single guess, reduct, and model need only O(a + r).",
        uses: [
            "Knowledge representation and non-monotonic reasoning",
            "Configuration and combinatorial problem solving with ASP solvers",
            "Explaining default reasoning such as negation as failure",
        ],
        references: [
            "Gelfond and Lifschitz, The Stable Model Semantics for Logic Programming, ICLP, 1988",
            "Baral, Knowledge Representation, Reasoning and Declarative Problem Solving, Cambridge University Press, 2003",
        ],
        workedExample:
            "For a :- not b, b :- not a, c :- a, the guess {b} has reduct b :- and c :- a, whose least model is {b}, so {b} is stable. The guess {a} has reduct a :- and c :- a, whose least model {a,c} differs from {a}, so {a} is rejected as not closed.",
    },
};

export default module;
