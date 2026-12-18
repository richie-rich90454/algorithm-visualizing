/**
 * hyphenation-liang.ts - Liang's pattern-based hyphenation.
 *
 * Liang's algorithm, used by TeX, stores hyphenation patterns in a trie. A
 * pattern is a letter sequence with digits between letters; a digit is a
 * priority for placing a break at that spot. The word is padded with dots and
 * scanned from every position, and each matching pattern raises the priority
 * at the positions it covers. A break is allowed wherever the final priority
 * is odd.
 *
 *   Time:  O(n·p) for a word of length n and pattern depth p
 *   Space: O(total pattern letters) for the trie
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export const PATTERNS = ["hy3ph", "he2n", "hen1a", "2na", "n2at", "1tio", "3tion", "2ion"];

interface TrieNode {
    children: Map<string, TrieNode>;
    weights: number[];
}

function newNode(): TrieNode {
    return { children: new Map(), weights: [] };
}

function insert(root: TrieNode, pattern: string): void {
    const letters = pattern.replace(/[0-9]/g, "");
    const weights = new Array<number>(letters.length + 1).fill(0);
    let letterIndex = 0;
    for (const ch of pattern) {
        if (ch >= "0" && ch <= "9") {
            weights[letterIndex] = Math.max(weights[letterIndex] ?? 0, Number(ch));
        } else {
            letterIndex += 1;
        }
    }
    let node = root;
    for (const ch of letters) {
        let child = node.children.get(ch);
        if (!child) {
            child = newNode();
            node.children.set(ch, child);
        }
        node = child;
    }
    for (let i = 0; i < weights.length; i += 1) {
        node.weights[i] = Math.max(node.weights[i] ?? 0, weights[i] ?? 0);
    }
}

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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
    const task = (input as { word?: string } | null) ?? {};
    const word = (typeof task.word === "string" ? task.word : "hyphenation")
        .toLowerCase()
        .replace(/[^a-z]/g, "")
        .slice(0, 64);
    const padded = `.${word}.`;

    let step = 0;
    const scores = new Array<number>(padded.length + 1).fill(0);
    let start = -1;
    let cursor = -1;
    let matched = "";

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        padded.split("").forEach((ch, index) => {
            const state: EntityState =
                index === cursor
                    ? "comparing"
                    : start >= 0 && index >= start && index <= cursor
                      ? "active"
                      : index < start
                        ? "sorted"
                        : "idle";
            entities.push(cell(0, index, ch === "." ? "·" : ch, state, ch));
        });
        scores.forEach((score, index) => {
            entities.push(
                cell(
                    1,
                    index,
                    score === 0 ? "·" : String(score),
                    score % 2 === 1 ? "highlight" : "idle",
                    String(score),
                ),
            );
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { scores: scores.slice(), matched, start, ...meta },
        };
    };

    yield frame(`Hyphenate "${word}" with ${PATTERNS.length} teaching patterns.`, 0, { word });
    step += 1;

    const root = newNode();
    for (const pattern of PATTERNS) insert(root, pattern);

    for (let s = 0; s < padded.length; s += 1) {
        start = s;
        cursor = s;
        yield frame(`Start at padded position ${s}.`, 1);
        step += 1;

        let node = root;
        matched = "";
        yield frame("Reset to the trie root.", 2);
        step += 1;

        for (let p = s; p < padded.length; p += 1) {
            const ch = padded[p] ?? "";
            const child = node.children.get(ch);
            if (!child) break;
            node = child;
            cursor = p;
            matched += ch;
            yield frame(`Follow '${ch}': "${matched}" is a trie prefix.`, 3);
            step += 1;

            if (node.weights.some((weight) => weight > 0)) {
                yield frame(
                    `A pattern ends at "${matched}" with weights [${node.weights.join(", ")}].`,
                    4,
                );
                step += 1;
                for (let w = 0; w < node.weights.length; w += 1) {
                    const weight = node.weights[w] ?? 0;
                    if (weight > scores[s + w]!) scores[s + w] = weight;
                }
                yield frame(
                    `Raise the priorities under "${matched}" to [${node.weights.join(", ")}].`,
                    4,
                    {
                        weights: node.weights.slice(),
                    },
                );
                step += 1;
            }
        }
    }

    const hyphens: number[] = [];
    for (let k = 0; k + 1 < word.length; k += 1) {
        if ((scores[k + 2] ?? 0) % 2 === 1) hyphens.push(k);
    }

    start = -1;
    cursor = -1;
    yield frame(`Final priorities: [${scores.join(", ")}]. Odd entries mark breaks.`, 5, {
        hyphens,
    });
    step += 1;

    let result = "";
    for (let k = 0; k < word.length; k += 1) {
        result += word[k];
        if (hyphens.includes(k)) result += "-";
    }
    yield frame(`Hyphenated word: ${result.length > 0 ? result : "(empty)"}.`, 6, {
        result,
        hyphens,
    });
}

const module: AlgorithmModule = {
    id: "hyphenation-liang",
    name: "Liang Hyphenation",
    category: "string",
    complexity: { time: "O(n·p)", space: "O(total pattern letters)" },
    defaultInput: { word: "hyphenation" },
    visualType: "grid",
    run,
    pseudocode: [
        "pad the word with '.' on both sides and build a trie of the patterns",
        "for each starting position in the padded word:",
        "reset to the trie root",
        "follow the trie while the next padded letter matches",
        "when a pattern ends, read its digit weights and keep the maximum at each position",
        "mark a hyphen after a letter where the final weight is odd",
        "return the word with the hyphens inserted",
    ],
    education: {
        intuition:
            "Patterns capture local spelling evidence: a digit says how strongly a break belongs between two letters, and an even digit can veto a break suggested by a weaker odd pattern. Scanning every pattern occurrence with a trie collects the strongest evidence, and parity turns the final priority into a yes or no.",
        invariants: [
            "A pattern contributes only at the positions it actually covers.",
            "After every update, each position holds the maximum digit seen so far.",
            "Only positions strictly inside the word can receive a hyphen.",
        ],
        correctness:
            "Every pattern occurrence in the padded word is found by following its letters from the trie root at that start position, so the maximum over all occurrences equals the priority the full pattern set assigns. TeX's rule allows a break exactly where this priority is odd, and the mapping from padded index to the gap after a letter is one-to-one, so the emitted hyphens are exactly the allowed ones.",
        complexityRationale:
            "There are O(n) start positions and each walks at most the trie depth p, so matching is O(n·p). The trie stores one node per distinct pattern prefix, and the score array is O(n).",
        uses: [
            "Typesetting and text justification",
            "Browser and word-processor line breaking",
            "Language-aware text layout",
        ],
        references: [
            "Liang, Word Hy-phen-a-tion by Computer, PhD thesis, Stanford, 1983",
            "Knuth and Plass, Breaking Paragraphs into Lines, 1981",
        ],
        workedExample:
            'For "hyphenation" the pattern hy3ph raises the gap after y to 3, and he2n raises the gap after e to 2. Only odd gaps produce hyphens, giving hy-phena-tion.',
    },
};

export default module;
