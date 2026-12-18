/**
 * lambda-calculus-beta-reduction.ts – Normal-Order Beta Reduction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The untyped lambda calculus has one computation rule, beta reduction:
 * applying an abstraction (λx. M) to an argument N substitutes N for every
 * free occurrence of x in M. Normal order always contracts the leftmost,
 * outermost redex first, which is the strategy guaranteed to reach a normal
 * form whenever one exists. Substitution is capture-avoiding: a binder is
 * renamed when the argument has a free variable with the same name.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · term size²) for naive substitution
 *   Space: O(steps · term size) for the frame history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The redex about to be contracted is YELLOW (comparing).
 *   - The reduced term is BLUE (active).
 *   - The normal form is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Beta reduction preserves the meaning of the term.
 *   - Normal order finds a normal form whenever one exists.
 *   - Some terms have no normal form and reduce forever.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Untyped lambda term. */
type Term =
    | { kind: "var"; name: string }
    | { kind: "lam"; param: string; body: Term }
    | { kind: "app"; fn: Term; arg: Term };

/** Maximum number of contractions before the run stops. */
const STEP_LIMIT = 200;
/** Maximum term size (in nodes) before the run stops growing. */
const TERM_LIMIT = 2000;

/** Tokenize the surface syntax. */
function tokenize(source: string): string[] {
    const tokens: string[] = [];
    let i = 0;
    while (i < source.length) {
        const ch = source[i] as string;
        if (/\s/.test(ch)) {
            i += 1;
        } else if (ch === "\\" || ch === "λ") {
            tokens.push("lambda");
            i += 1;
        } else if (ch === "." || ch === "(" || ch === ")") {
            tokens.push(ch);
            i += 1;
        } else if (/[A-Za-z0-9_']/.test(ch)) {
            let name = "";
            while (i < source.length && /[A-Za-z0-9_']/.test(source[i] as string)) {
                name += source[i] as string;
                i += 1;
            }
            tokens.push(name);
        } else {
            throw new Error(`Unexpected character: ${ch}`);
        }
    }
    return tokens;
}

/** Parse a token stream into a term. */
function parse(source: string): Term {
    const tokens = tokenize(source);
    let position = 0;
    const peek = (): string | undefined => tokens[position];
    const take = (): string => {
        const token = tokens[position];
        if (token === undefined) throw new Error("Unexpected end of input");
        position += 1;
        return token;
    };

    const parseAtom = (): Term => {
        const token = peek();
        if (token === "(") {
            take();
            const inner = parseTerm();
            if (take() !== ")") throw new Error("Missing closing parenthesis");
            return inner;
        }
        if (token === "lambda") return parseLambda();
        if (token !== undefined && /^[A-Za-z0-9_']+$/.test(token)) {
            take();
            return { kind: "var", name: token };
        }
        throw new Error(`Unexpected token: ${String(token)}`);
    };

    const parseLambda = (): Term => {
        take();
        const param = take();
        if (!/^[A-Za-z0-9_']+$/.test(param)) throw new Error("Expected a binder name");
        if (take() !== ".") throw new Error("Expected a dot after the binder");
        return { kind: "lam", param, body: parseTerm() };
    };

    const parseTerm = (): Term => {
        if (peek() === "lambda") return parseLambda();
        let term = parseAtom();
        while (
            peek() === "(" ||
            (peek() !== undefined && /^[A-Za-z0-9_']+$/.test(peek() as string))
        ) {
            term = { kind: "app", fn: term, arg: parseAtom() };
        }
        return term;
    };

    const result = parseTerm();
    if (position !== tokens.length) throw new Error("Trailing tokens");
    return result;
}

/** Render a term with minimal parentheses. */
function pretty(term: Term, context = 0): string {
    if (term.kind === "var") return term.name;
    if (term.kind === "lam") {
        const text = `λ${term.param}. ${pretty(term.body, 0)}`;
        return context > 0 ? `(${text})` : text;
    }
    const text = `${pretty(term.fn, 1)} ${pretty(term.arg, 2)}`;
    return context > 1 ? `(${text})` : text;
}

/** Free variables of a term. */
function freeVars(term: Term, into = new Set<string>()): Set<string> {
    if (term.kind === "var") {
        into.add(term.name);
    } else if (term.kind === "app") {
        freeVars(term.fn, into);
        freeVars(term.arg, into);
    } else {
        const inner = freeVars(term.body, new Set<string>());
        inner.delete(term.param);
        for (const name of inner) into.add(name);
    }
    return into;
}

/** Every variable name occurring in a term, free or bound. */
function allNames(term: Term, into = new Set<string>()): Set<string> {
    if (term.kind === "var") into.add(term.name);
    else if (term.kind === "app") {
        allNames(term.fn, into);
        allNames(term.arg, into);
    } else {
        into.add(term.param);
        allNames(term.body, into);
    }
    return into;
}

/** Number of nodes in a term. */
function size(term: Term): number {
    if (term.kind === "var") return 1;
    if (term.kind === "app") return 1 + size(term.fn) + size(term.arg);
    return 1 + size(term.body);
}

/** Pick a binder name that is not in `used`. */
function freshName(base: string, used: Set<string>): string {
    let candidate = `${base}'`;
    while (used.has(candidate)) candidate += "'";
    return candidate;
}

/** Capture-avoiding substitution, recording whether a rename was needed. */
function substitute(
    term: Term,
    name: string,
    replacement: Term,
    flags: { renamed: boolean },
): Term {
    if (term.kind === "var") {
        return term.name === name ? replacement : term;
    }
    if (term.kind === "app") {
        return {
            kind: "app",
            fn: substitute(term.fn, name, replacement, flags),
            arg: substitute(term.arg, name, replacement, flags),
        };
    }
    if (term.param === name) return term;
    if (freeVars(replacement).has(term.param)) {
        const used = new Set<string>([...allNames(term.body), ...freeVars(replacement), name]);
        const fresh = freshName(term.param, used);
        const renamedBody = substitute(
            term.body,
            term.param,
            { kind: "var", name: fresh },
            { renamed: false },
        );
        flags.renamed = true;
        return {
            kind: "lam",
            param: fresh,
            body: substitute(renamedBody, name, replacement, flags),
        };
    }
    return {
        kind: "lam",
        param: term.param,
        body: substitute(term.body, name, replacement, flags),
    };
}

/** Contract the leftmost-outermost redex, if one exists. */
function contract(term: Term): { term: Term; redex: string; renamed: boolean } | null {
    if (term.kind === "app" && term.fn.kind === "lam") {
        const flags = { renamed: false };
        const reduced = substitute(term.fn.body, term.fn.param, term.arg, flags);
        return { term: reduced, redex: pretty(term), renamed: flags.renamed };
    }
    if (term.kind === "app") {
        const left = contract(term.fn);
        if (left)
            return {
                term: { kind: "app", fn: left.term, arg: term.arg },
                redex: left.redex,
                renamed: left.renamed,
            };
        const right = contract(term.arg);
        if (right)
            return {
                term: { kind: "app", fn: term.fn, arg: right.term },
                redex: right.redex,
                renamed: right.renamed,
            };
        return null;
    }
    if (term.kind === "lam") {
        const inner = contract(term.body);
        if (inner)
            return {
                term: { kind: "lam", param: term.param, body: inner.term },
                redex: inner.redex,
                renamed: inner.renamed,
            };
    }
    return null;
}

/** Character entities for a term, highlighting the redex substring. */
function makeTermEntities(text: string, redex: string | null, final: boolean): VisualEntity[] {
    const start = redex ? text.indexOf(redex) : -1;
    const end = start >= 0 && redex ? start + redex.length : -1;
    return makeCharacters(text, "term").map((entity) => {
        const index = Number(entity.metadata["index"]);
        const inRedex = start >= 0 && index >= start && index < end;
        return { ...entity, state: inRedex ? "comparing" : final ? "sorted" : "idle" };
    });
}

/**
 * The beta-reduction generator.
 *
 * @param input `{ term }` – a lambda term in surface syntax.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { term?: string } | null) ?? {};
    const source = (typeof task.term === "string" ? task.term : "(\\x. \\y. x) y z").slice(0, 400);

    let current: Term;
    try {
        current = parse(source);
    } catch {
        current = parse("(\\x. \\y. x) y z");
    }

    let step = 0;
    let reductions = 0;

    const frame = (
        term: Term,
        line: number,
        redex: string | null,
        final: boolean,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const text = pretty(term);
        return {
            stepNumber: step,
            entities: makeTermEntities(text, redex, final),
            edges: [],
            description: final
                ? `Normal form: ${text}`
                : `Current term: ${text}${redex ? ` – contract ${redex}` : ""}`,
            codeLineNumber: line,
            layout: "text",
            meta: {
                term: text,
                redex: redex ?? "",
                reductions,
                normalForm: final,
                ...extra,
            },
        };
    };

    // shortcut: the step limit stops divergent terms, raise it when longer reductions are wanted.
    yield frame(current, 0, null, false, { stepLimit: STEP_LIMIT });
    step += 1;

    for (let iterations = 0; iterations < STEP_LIMIT; iterations += 1) {
        const next = contract(current);
        if (!next) {
            yield frame(current, 2, null, false);
            step += 1;
            yield frame(current, 7, null, true, { complete: true });
            return;
        }

        if (size(next.term) > TERM_LIMIT) {
            yield frame(next.term, 7, null, false, { complete: false, sizeLimitReached: true });
            return;
        }

        yield frame(current, 1, next.redex, false);
        step += 1;
        yield frame(current, 3, next.redex, false, {
            freeVariables: [...freeVars(current)].join(" "),
        });
        step += 1;
        yield frame(current, 4, next.redex, false, { renamed: next.renamed });
        step += 1;

        current = next.term;
        reductions += 1;
        yield frame(current, 5, null, false);
        step += 1;
        yield frame(current, 6, null, false);
        step += 1;
    }

    const limited = frame(current, 7, null, false, { complete: false, stepLimitReached: true });
    yield {
        ...limited,
        description: `Step limit reached after ${reductions} reduction(s): ${pretty(current)}`,
    };
}

/** The Lambda Calculus module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A lambda term is a recipe: bind a name, then use it. Beta reduction runs the recipe by replacing the bound name with the argument. The only subtlety is names: if the argument carries a free variable that the body also binds, the binder must be renamed first, or the argument's variable would be captured.",
        invariants: [
            "The set of free variables of the whole term is unchanged by a correct beta step.",
            "Alpha-renaming does not change the meaning of a term.",
            "Normal order always contracts the leftmost-outermost redex.",
        ],
        correctness:
            "The substitution lemma states that replacing a free variable by a term and then reducing gives the same result as reducing and substituting afterward, provided no variable is captured. The fresh-name test guarantees that condition. Normal order is complete for normal forms: if a normal form exists, the leftmost-outermost redex is never erased, so reducing it cannot lose the chance to reach that form.",
        complexityRationale:
            "Each contraction copies the argument into every free occurrence of the bound variable, so one step costs up to the product of the two term sizes. The history keeps one rendered string per frame, which is linear in the number of steps times the term size.",
        uses: [
            "The theoretical core of functional programming languages",
            "Teaching substitution and scope",
            "Formalizing proofs in type theory and proof assistants",
        ],
        references: [
            "Church, The Calculi of Lambda-Conversion, 1941",
            "Barendregt, The Lambda Calculus: Its Syntax and Semantics",
            "Pierce, Types and Programming Languages, Chapter 5",
        ],
        workedExample:
            "For ((λx. λy. x) y) z, the outer redex has argument y while the body binds y, so the binder is renamed to y'. The first step gives (λy'. y) z, and the second gives y.",
    },
    id: "lambda-calculus-beta-reduction",
    name: "Lambda Calculus (Beta Reduction)",
    category: "string",
    complexity: { time: "O(steps·n²)", space: "O(steps·n)" },
    defaultInput: { term: "(\\x. \\y. x) y z" },
    visualType: "text",
    run,
    pseudocode: [
        "parse the term into variables, abstractions, and applications",
        "find the leftmost-outermost application whose function is an abstraction",
        "if none exists, the term is in normal form",
        "compute the free variables of the argument",
        "substitute the argument for the bound variable, renaming binders that would capture",
        "replace the redex with the resulting body",
        "repeat from step 1",
        "done: the normal form, or the step limit for a divergent term",
    ],
};

export default module;
