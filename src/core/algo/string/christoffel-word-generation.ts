/**
 * christoffel-word-generation.ts - Walk the lower Christoffel path.
 *
 * For coprime p and q, the lower Christoffel word of slope p/q is the binary
 * word traced by the lattice path from (0,0) to (q,p) that stays on or below
 * the line y = (p/q)x and hugs it as closely as possible. An east step writes
 * `a`, a north step writes `b`. Taking a north step whenever it stays below
 * the line produces the word, which is a Lyndon word with q copies of `a` and
 * p copies of `b`.
 *
 *   Time:  O(p + q)
 *   Space: O(p + q) for the word
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function gcd(a: number, b: number): number {
    let x = a;
    let y = b;
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number; q?: number } | null) ?? {};
    const rawP = Number.isInteger(task.p) && (task.p as number) > 0 ? (task.p as number) : 3;
    const rawQ = Number.isInteger(task.q) && (task.q as number) > 0 ? (task.q as number) : 5;
    const divisor = gcd(rawP, rawQ);
    const p = rawP / divisor;
    const q = rawQ / divisor;

    let x = 0;
    let y = 0;
    let word = "";
    let step = 0;

    const frame = (description: string, codeLineNumber: number, lastState: EntityState = "idle"): VisualFrame => {
        const entities = makeCharacters(word, "word").map((entity) => {
            const index = Number(entity.metadata["index"]);
            return { ...entity, state: index === word.length - 1 ? lastState : "sorted" as EntityState };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { word, x, y, p, q, slope: p / q, length: word.length },
        };
    };

    yield frame(`Start at the origin with an empty word for slope ${p}/${q}.`, 0);
    step += 1;

    while (x < q || y < p) {
        yield frame(`At (${x}, ${y}) with ${q - x} east and ${p - y} north step(s) left.`, 1);
        step += 1;

        let takeNorth: boolean;
        if (y === p) {
            takeNorth = false;
        } else if (x === q) {
            takeNorth = true;
        } else {
            takeNorth = (y + 1) * q <= p * x;
            yield frame(
                `Check a north step: (${y + 1})·${q} ${takeNorth ? "≤" : ">"} ${p}·${x}.`,
                2,
            );
            step += 1;
        }

        if (takeNorth) {
            y += 1;
            word += "b";
            yield frame(`North step stays below the line: append b and reach (${x}, ${y}).`, 3, "active");
        } else {
            x += 1;
            word += "a";
            yield frame(`East step: append a and reach (${x}, ${y}).`, 4, "active");
        }
        step += 1;
    }

    yield frame(`Done: ${word} has ${q} a's and ${p} b's.`, 5, "sorted");
}

const module: AlgorithmModule = {
    id: "christoffel-word-generation",
    name: "Christoffel Word Generation",
    category: "string",
    complexity: { time: "O(p + q)", space: "O(p + q)" },
    defaultInput: { p: 3, q: 5 },
    visualType: "text",
    run,
    pseudocode: [
        "start at (x, y) ← (0, 0) with an empty word",
        "while x < q or y < p",
        "if (y+1)·q ≤ p·x a north step stays below the line",
        "append b; y ← y+1",
        "else append a; x ← x+1",
        "done: return the word with q a's and p b's",
    ],
    education: {
        intuition:
            "Draw the line y = (p/q)x from the origin to the point (q, p). Any staircase path of east and north steps that never rises above the line spells a binary word. The Christoffel word is the tightest such staircase: it takes a north step whenever that step still stays below the line, so it presses against the line without crossing it.",
        invariants: [
            "Every prefix of the path stays weakly below the line, so y·q ≤ p·x at every point.",
            "The path ends exactly at (q, p), so the word contains q east steps (a) and p north steps (b).",
            "The word is primitive and balanced: equal-length factors contain almost the same number of b's.",
        ],
        correctness:
            "The greedy rule takes north exactly when the next lattice point is still on or below the line, and otherwise takes east. The invariant y·q ≤ p·x is preserved by both choices, and each step increases x or y, so the path reaches (q, p) after p+q steps. The resulting word is the lower Christoffel word, which is characterized as the lexicographically least of its rotations, so the construction yields the standard Lyndon representative.",
        complexityRationale:
            "Each iteration performs one constant-time comparison and appends one character, and exactly p+q iterations run, so time is O(p+q). The word and the emitted frames hold O(p+q) characters.",
        uses: [
            "Studying Sturmian and balanced words",
            "Discrete geometry and digital straight lines",
            "Markoff numbers and continued fractions",
        ],
        references: [
            "Reutenauer, From Christoffel Words to Markoff Numbers, Oxford University Press, 2019",
            "Berstel, Lauve, Reutenauer, and Saliola, Christoffel Words and Repetitions in Words, 2008",
        ],
        workedExample:
            "For p = 3 and q = 5 the path takes east, east, north, east, east, north, east, north, spelling aabaabab. It has five a's and three b's, and every rotation is lexicographically larger.",
    },
};

export default module;
