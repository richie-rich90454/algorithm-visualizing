/**
 * bracelet-generation.ts – Bracelet Generation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A necklace is a length-n word over a k-letter alphabet, taken up to
 * rotation; a bracelet is the same word taken up to rotation *and* reversal.
 * The generator walks the classic Fredricksen-Kessler-Maiorana recursion,
 * which emits exactly one representative per necklace, and keeps a necklace
 * as a bracelet whenever it is no larger than its own reversal. That filter
 * selects one representative per dihedral class without a second search.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N · n) for N necklaces of length n
 *   Space: O(n) recursion depth plus the output list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The growing prefix is shown as characters; the newest letter is YELLOW.
 *   - A necklace under consideration is PINK (highlight).
 *   - A kept bracelet is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Event =
    | { kind: "recurse" | "branch"; display: string }
    | { kind: "necklace"; display: string }
    | { kind: "bracelet"; display: string };

const MAX_FRAMES = 600;

/** Lexicographically smallest rotation, so a reversal can be compared fairly. */
function canonical(word: string): string {
    let best = word;
    for (let i = 1; i < word.length; i += 1) {
        const rotated = word.slice(i) + word.slice(0, i);
        if (rotated < best) best = rotated;
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; alphabet?: string } | null) ?? {};
    const n = Math.min(9, Math.max(1, Math.trunc(Number(task.n) || 6)));
    const alphabet =
        typeof task.alphabet === "string" && task.alphabet.length > 0 ? task.alphabet : "ab";
    const k = alphabet.length;

    const a = new Array<number>(n + 1).fill(0);
    const events: Event[] = [];
    const bracelets: string[] = [];
    let necklaceCount = 0;
    // The search grows like k^n, so it has a fixed work budget.
    let budget = 20000;

    const wordAt = (): string =>
        a
            .slice(1, n + 1)
            .map((index) => alphabet[index] ?? "?")
            .join("");
    const prefixAt = (t: number): string => {
        const prefix = a
            .slice(1, t + 1)
            .map((index) => alphabet[index] ?? "?")
            .join("");
        return prefix.padEnd(n, "·");
    };

    const generate = (t: number, p: number): void => {
        if (budget <= 0) return;
        budget -= 1;
        if (t > n) {
            if (n % p === 0) {
                necklaceCount += 1;
                const word = wordAt();
                events.push({ kind: "necklace", display: word });
                if (word <= canonical([...word].reverse().join(""))) {
                    bracelets.push(word);
                    events.push({ kind: "bracelet", display: word });
                }
            }
            return;
        }
        a[t] = a[t - p] ?? 0;
        events.push({ kind: "recurse", display: prefixAt(t) });
        generate(t + 1, p);
        for (let j = (a[t - p] ?? 0) + 1; j < k; j += 1) {
            a[t] = j;
            events.push({ kind: "branch", display: prefixAt(t) });
            generate(t + 1, t);
        }
    };
    generate(1, 1);

    const lines: Record<Event["kind"], number> = {
        recurse: 2,
        branch: 3,
        necklace: 4,
        bracelet: 5,
    };

    let step = 0;
    const frame = (
        display: string,
        kind: Event["kind"] | "idle",
        description: string,
        line: number,
    ): VisualFrame => {
        const lastIndex = display.replace(/·+$/, "").length - 1;
        const entities: VisualEntity[] = makeCharacters(display).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (kind === "bracelet") state = "sorted";
            else if (kind === "necklace") state = index === lastIndex ? "comparing" : "highlight";
            else if (kind === "branch" || kind === "recurse")
                state = index === lastIndex ? "comparing" : "idle";
            return { ...char, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { n, k, necklaces: necklaceCount, bracelets: [...bracelets] },
        };
    };

    yield frame(
        "·".repeat(n),
        "idle",
        `Bracelets of length ${n} over "${alphabet}" (${k} letters).`,
        0,
    );
    yield frame("·".repeat(n), "idle", "Initialize the word a[1..n] to the first letter.", 1);

    for (const event of events.slice(0, MAX_FRAMES)) {
        if (event.kind === "necklace") {
            yield frame(event.display, event.kind, `Necklace ${event.display}.`, lines[event.kind]);
        } else if (event.kind === "bracelet") {
            yield frame(
                event.display,
                event.kind,
                `${event.display} ≤ canonical reverse – keep it as a bracelet.`,
                lines[event.kind],
            );
        } else if (event.kind === "branch") {
            yield frame(
                event.display,
                event.kind,
                `Try a larger letter at the open position: ${event.display}.`,
                lines[event.kind],
            );
        } else {
            yield frame(
                event.display,
                event.kind,
                `Continue the necklace prefix: ${event.display}.`,
                lines[event.kind],
            );
        }
    }

    yield frame(
        "·".repeat(n),
        "bracelet",
        budget > 0
            ? `Done: ${necklaceCount} necklaces produce ${bracelets.length} bracelets.`
            : `Stopped after the work budget: ${necklaceCount} necklaces produce ${bracelets.length} bracelets.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "bracelet-generation",
    name: "Bracelet Generation",
    category: "string",
    complexity: { time: "O(N · n)", space: "O(n)" },
    defaultInput: { n: 6, alphabet: "ab" },
    visualType: "text",
    run,
    pseudocode: [
        "read the word length n and the k-letter alphabet",
        "initialize the word a[1..n] and recurse from position t = 1, period p = 1",
        "copy a[t] ← a[t−p] and recurse with the same period",
        "for each larger letter j > a[t−p]: set a[t] ← j and recurse with period t",
        "when t > n and n mod p = 0, a is a necklace",
        "keep it as a bracelet when a ≤ the smallest rotation of reverse(a)",
        "done: the list contains one word per bracelet",
    ],
    education: {
        intuition:
            "Necklaces are words up to rotation; bracelets also identify a word with its mirror image. The FKM recursion generates necklaces by forcing each position to be at least the letter one period earlier, which removes every rotation duplicate without a set. Checking a generated necklace against its reversal then removes the remaining reflection duplicates.",
        invariants: [
            "Every prefix produced by the recursion is a Lyndon-like prefix: a[t] ≥ a[t−p].",
            "A word is emitted exactly when t > n and n is divisible by its period p.",
            "The emitted necklaces are pairwise distinct up to rotation.",
        ],
        correctness:
            "The FKM recursion is a classic proof by minimal-period decomposition: every necklace has a unique shortest period p dividing n, and the recursion emits exactly that representative when it reaches t = n + 1. The reversal test keeps the lexicographically smaller member of each mirror pair, and since necklaces already cover all rotations, the surviving words are exactly one representative per dihedral class.",
        complexityRationale:
            "There are N necklaces, each emitted after O(n) recursion steps and compared with its reversal in O(n), so the total time is O(N · n). The recursion stack is O(n) deep and the output of bracelets is stored separately.",
        uses: [
            "Counting distinct circular arrangements in combinatorics",
            "Generating test cases for symmetric systems",
            "Constructing de Bruijn-like sequences and error-correcting codes",
        ],
        references: [
            "Fredricksen and Maiorana, Necklaces of beads in k colors and k-ary de Bruijn sequences, Discrete Mathematics (1978)",
            "Fredricksen and Kessler, An algorithm for generating necklaces of beads in two colors, Discrete Mathematics (1986)",
            "Ruskey and Sawada, An efficient algorithm for generating necklaces with fixed density, SIAM Journal on Computing (1999)",
            "Knuth, The Art of Computer Programming, Vol. 4A, Section 7.2.1.1",
        ],
        workedExample:
            'For n = 6 and alphabet "ab" the recursion emits 14 necklaces. Comparing each with the smallest rotation of its reversal keeps 13: aaaaaa, aaaaab, aaaabb, aaabab, aaabbb, aabaab, aababb, aabbbb, ababab, ababbb, abbabb, abbbbb, bbbbbb. The necklace aabbab is dropped because the canonical rotation of its reversal is aababb, which is smaller.',
    },
};

export default module;
