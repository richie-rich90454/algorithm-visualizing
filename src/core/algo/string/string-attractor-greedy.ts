/**
 * string-attractor-greedy.ts - Greedy construction of a string attractor.
 *
 * A string attractor is a set of positions such that every distinct substring
 * has at least one occurrence covering one of those positions. The greedy
 * construction repeatedly takes a shortest substring that is still uncovered,
 * preferring one with a single occurrence, and marks a position inside it.
 * Marking a position covers every substring that appears across it.
 *
 * Time:  O(n^3) for the simple substring enumeration used here.
 * Space: O(n^2) for the distinct substrings.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Pick {
    substring: string;
    position: number;
    unique: boolean;
}

function occurrences(text: string, sub: string): number[] {
    const out: number[] = [];
    if (sub.length === 0) return out;
    let at = text.indexOf(sub);
    while (at !== -1) {
        out.push(at);
        at = text.indexOf(sub, at + 1);
    }
    return out;
}

function distinctSubstrings(text: string): string[] {
    const set = new Set<string>();
    for (let i = 0; i < text.length; i += 1) {
        for (let j = i + 1; j <= text.length; j += 1) set.add(text.slice(i, j));
    }
    return [...set].sort((a, b) => a.length - b.length || a.localeCompare(b));
}

function isCovered(text: string, positions: number[], sub: string): boolean {
    return occurrences(text, sub).some((start) =>
        positions.some((p) => p >= start && p < start + sub.length),
    );
}

function greedy(text: string): Pick[] {
    const subs = distinctSubstrings(text);
    const picks: Pick[] = [];
    const positions: number[] = [];
    for (let guard = 0; guard < 64; guard += 1) {
        const uncovered = subs.filter((s) => !isCovered(text, positions, s));
        if (uncovered.length === 0) break;
        let chosen = uncovered.find((s) => occurrences(text, s).length === 1);
        const unique = chosen !== undefined;
        if (chosen === undefined) chosen = uncovered[0];
        if (chosen === undefined) break;
        const position = occurrences(text, chosen)[0] ?? 0;
        positions.push(position);
        picks.push({ substring: chosen, position, unique });
    }
    return picks;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text.slice(0, 24) : "banana";
    const subs = distinctSubstrings(text);
    const picks = greedy(text);
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        upTo: number,
        active: Pick | null,
    ): VisualFrame => {
        const positions = picks.slice(0, upTo).map((p) => p.position);
        const activeText = active ? active.substring : "";
        const activeOccurrences = active ? occurrences(text, activeText) : [];
        const entities: VisualEntity[] = [...text].map((ch, i) => {
            const inActive = activeOccurrences.some((o) => i >= o && i < o + activeText.length);
            return {
                id: `ch-${i}`,
                type: "character",
                label: ch,
                value: ch,
                state: (positions.includes(i)
                    ? "sorted"
                    : inActive
                      ? "visited"
                      : i === active?.position
                        ? "comparing"
                        : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: i },
            };
        });
        const covered = subs.filter((s) => isCovered(text, positions, s)).length;
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: Math.min(codeLineNumber, 6),
            layout: "text",
            meta: {
                positions,
                pickCount: upTo,
                totalSubstrings: subs.length,
                covered,
                valid: covered === subs.length,
                active: activeText || null,
                picks: picks.map((p) => ({
                    substring: p.substring,
                    position: p.position,
                    unique: p.unique,
                })),
            },
        };
    };

    yield frame(
        `Greedy attractor for "${text}": cover every one of the ${subs.length} distinct substring(s).`,
        0,
        0,
        null,
    );
    step += 1;

    for (let i = 0; i < picks.length; i += 1) {
        const pick = picks[i]!;
        yield frame(
            `Mark position ${pick.position} using '${pick.substring}' (${pick.unique ? "unique" : "repeated"} occurrence).`,
            1 + (i % 3),
            i + 1,
            pick,
        );
        step += 1;
    }

    yield frame(
        `Attractor of ${picks.length} position(s): ${picks.map((p) => p.position).join(", ") || "empty"}; every substring covered.`,
        4,
        picks.length,
        null,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An attractor is a small set of positions that touches every distinct substring somewhere. To build one greedily, look for the shortest substring that no chosen position touches yet. A substring that occurs only once is ideal, because marking any position inside its single occurrence covers it for sure. Mark that position, note which substrings now cross it, and repeat until nothing is left uncovered.",
        invariants: [
            "Every marked position lies inside the occurrence of the substring that selected it.",
            "A substring is covered once some occurrence contains a marked position.",
            "The set of uncovered substrings shrinks after every mark because the chosen substring becomes covered.",
        ],
        correctness:
            "The loop stops only when no uncovered substring remains, which is exactly the attractor condition. Each iteration makes progress: the chosen substring was uncovered, so no existing position lies in its occurrence, and the newly marked position therefore covers it. When a unique substring is available the mark is forced inside its only occurrence; otherwise any occurrence works. Since there are finitely many substrings and each round covers at least one new one, the construction terminates with a valid attractor.",
        complexityRationale:
            "There are O(n^2) distinct substrings and each can have O(n) occurrences, so enumerating and testing coverage costs O(n^3) time in this direct implementation. Storing every distinct substring dominates the O(n^2) space. Suffix trees or arrays reduce both bounds substantially.",
        uses: [
            "Repeat analysis and compressed indexing",
            "Measuring the structural complexity of a text",
            "Teaching the link between attractors and grammar compression",
        ],
        references: [
            "Kempa and Prezza, At the Roots of Dictionary Compression: String Attractors, STOC 2018",
            "Navarro, Compact Data Structures, Chapter 11",
            "Mantaci, Restivo, Romana, Rosone, and Savona, String Attractors and Infinite Words, 2021",
        ],
        workedExample:
            "For 'banana' the shortest substring with a single occurrence is 'b', so position 0 is marked and covers every substring containing it. Next 'an'? The remaining uncovered pieces are those that avoid position 0, such as 'a' occurrences at 1 and 3. A unique substring like 'nan' forces position 3, after which all of 'banana' is covered. The final attractor has a few positions, far fewer than the number of distinct substrings.",
    },
    id: "string-attractor-greedy",
    name: "String Attractor (Greedy)",
    category: "string",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { text: "banana" },
    visualType: "text",
    run,
    pseudocode: [
        "enumerate every distinct substring; start with no marked positions",
        "find the shortest substring not covered by a marked position",
        "prefer one that occurs exactly once, otherwise take any occurrence",
        "mark a position inside that occurrence",
        "repeat until all distinct substrings are covered; report the marked positions",
    ],
};

export default module;
