/**
 * caverphone.ts - Caverphone 2.0 phonetic encoding.
 *
 * Caverphone reduces a name to a ten-character code that groups names which
 * sound alike. It was designed for New Zealand English, so it runs a fixed
 * pipeline of literal rewrites: consonant classes collapse, vowels become
 * marker digits, and letter runs merge before the markers are deleted. Because every rule is applied in order, the pipeline is fully
 * deterministic and reversible only in the sense that equal codes mean
 * similar sounds.
 *
 *   Time:  O(n) for a name of n letters
 *   Space: O(n) for the working string
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Stage {
    text: string;
    note: string;
    line: number;
}

const PADDING = "1111111111";

function encode(raw: string): Stage[] {
    const stages: Stage[] = [];
    let txt = raw.toLowerCase().replace(/[^a-z]/g, "");
    stages.push({ text: txt, note: "keep only lowercase letters", line: 0 });

    txt = txt.replace(/e$/, "");
    stages.push({ text: txt, note: "drop a final e", line: 0 });

    txt = txt
        .replace(/^cough/, "cou2f")
        .replace(/^rough/, "rou2f")
        .replace(/^tough/, "tou2f")
        .replace(/^enough/, "enou2f")
        .replace(/^trough/, "trou2f")
        .replace(/^gn/, "2n")
        .replace(/mb$/, "m2");
    stages.push({ text: txt, note: "rewrite a leading cluster and a final mb", line: 1 });

    const swap = (pattern: string | RegExp, replacement: string, note: string, line: number): void => {
        const before = txt;
        txt = typeof pattern === "string" ? txt.replaceAll(pattern, replacement) : txt.replace(pattern, replacement);
        if (txt !== before) stages.push({ text: txt, note, line });
    };

    swap("cq", "2q", "cq becomes 2q", 2);
    swap("ci", "si", "ci becomes si", 2);
    swap("ce", "se", "ce becomes se", 2);
    swap("cy", "sy", "cy becomes sy", 2);
    swap("tch", "2ch", "tch becomes 2ch", 2);
    swap("c", "k", "c becomes k", 2);
    swap("q", "k", "q becomes k", 2);
    swap("x", "k", "x becomes k", 2);
    swap("v", "f", "v becomes f", 2);
    swap("dg", "2g", "dg becomes 2g", 2);
    swap("tio", "sio", "tio becomes sio", 2);
    swap("tia", "sia", "tia becomes sia", 2);
    swap("d", "t", "d becomes t", 2);
    swap("ph", "fh", "ph becomes fh", 2);
    swap("b", "p", "b becomes p", 2);
    swap("sh", "s2", "sh becomes s2", 2);
    swap("z", "s", "z becomes s", 2);

    const beforeVowels = txt;
    txt = txt.replace(/^[aeiou]/, "A").replace(/[aeiou]/g, "3");
    if (txt !== beforeVowels) stages.push({ text: txt, note: "an initial vowel becomes A, the rest become 3", line: 3 });

    swap("j", "y", "j becomes y", 3);
    swap(/^y3/, "Y3", "an initial y3 becomes Y3", 3);
    swap(/^y/, "A", "an initial y becomes A", 3);
    swap("y", "3", "the remaining y becomes 3", 3);

    swap("3gh3", "3kh3", "3gh3 becomes 3kh3", 4);
    swap("gh", "22", "gh becomes 22", 4);
    swap("g", "k", "g becomes k", 4);
    swap(/s+/g, "S", "a run of s becomes S", 4);
    swap(/t+/g, "T", "a run of t becomes T", 4);
    swap(/p+/g, "P", "a run of p becomes P", 4);
    swap(/k+/g, "K", "a run of k becomes K", 4);
    swap(/f+/g, "F", "a run of f becomes F", 4);
    swap(/m+/g, "M", "a run of m becomes M", 4);
    swap(/n+/g, "N", "a run of n becomes N", 4);

    swap("w3", "W3", "w3 becomes W3", 5);
    swap("wh3", "Wh3", "wh3 becomes Wh3", 5);
    swap(/w$/, "3", "a final w becomes 3", 5);
    swap("w", "2", "w becomes 2", 5);
    swap(/^h/, "A", "an initial h becomes A", 5);
    swap("h", "2", "h becomes 2", 5);
    swap("r3", "R3", "r3 becomes R3", 5);
    swap(/r$/, "3", "a final r becomes 3", 5);
    swap("r", "2", "r becomes 2", 5);
    swap("l3", "L3", "l3 becomes L3", 5);
    swap(/l$/, "3", "a final l becomes 3", 5);
    swap("l", "2", "l becomes 2", 5);

    txt = txt.replaceAll("2", "");
    txt = txt.replace(/3$/, "A");
    txt = txt.replaceAll("3", "");
    stages.push({ text: txt, note: "delete 2s, turn a final 3 into A, delete the rest of the 3s", line: 6 });

    return stages;
}

function codeOf(stages: Stage[]): string {
    const last = stages[stages.length - 1]?.text ?? "";
    return (last + PADDING).slice(0, 10);
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function rowOf(entities: VisualEntity[], row: number, text: string, state: EntityState): void {
    if (text.length === 0) {
        entities.push(cell(row, 0, "empty", "idle"));
        return;
    }
    for (let index = 0; index < text.length; index += 1) {
        entities.push(cell(row, index, text[index] ?? "", state));
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { word?: string } | null) ?? {};
    const raw = typeof task.word === "string" ? task.word : "Phonetic";
    const stages = encode(raw);
    const original = stages[0]?.text ?? "";
    const code = codeOf(stages);
    let step = 0;

    for (const stage of stages) {
        const entities: VisualEntity[] = [];
        rowOf(entities, 0, original, "idle");
        rowOf(entities, 1, stage.text, "active");
        yield {
            stepNumber: step,
            entities,
            edges: [],
            description: `${stage.note}: "${stage.text}".`,
            codeLineNumber: stage.line,
            layout: "grid",
            meta: { rule: stage.note, text: stage.text, length: stage.text.length },
        };
        step += 1;
    }

    const entities: VisualEntity[] = [];
    rowOf(entities, 0, original, "idle");
    rowOf(entities, 1, code, "sorted");
    yield {
        stepNumber: step,
        entities,
        edges: [],
        description: `Done: the Caverphone 2.0 code for "${raw}" is ${code}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { code, stages: stages.length },
    };
}

const module: AlgorithmModule = {
    id: "caverphone",
    name: "Caverphone 2.0",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { word: "Phonetic" },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize to lowercase letters and drop a final e",
        "rewrite a leading cough, rough, tough, enough, trough, or gn and a final mb",
        "rewrite consonant classes (c, q, x, v, dg, tio, tia, d, ph, b, sh, z)",
        "rewrite vowels (an initial vowel becomes A, the rest become 3) and y",
        "merge gh, g, and runs of s, t, p, k, f, m, n",
        "rewrite w, h, r, and l together with a neighboring vowel",
        "delete 2s, turn a final 3 into A, and delete the remaining 3s",
        "pad with 1s and return the first ten characters",
    ],
    education: {
        intuition:
            "Names that sound alike should share a short code even when they are spelled differently. Caverphone attacks this with a fixed sequence of literal rewrites: letters that stand for the same sound collapse into one class, vowels become marker digits that are later deleted, and a final cleanup keeps ten positions. Two names collide exactly when the pipeline maps them to the same ten characters.",
        invariants: [
            "Every rewrite preserves the left-to-right order of the surviving characters.",
            "The code is always exactly ten characters because the result is padded with 1s before truncation.",
            "Only uppercase letters and the digit 1 survive the final cleanup, apart from the A that marks an initial or final vowel.",
        ],
        correctness:
            "The algorithm is a deterministic composition of string rewrites, so the same name always yields the same code. Each rule is motivated by a sound merger in New Zealand English, and applying them in order handles the more specific patterns first: cq, ci, ce, cy, and tch are consumed before the bare c rule, and gh is merged before g. Padding and truncation make the code a fixed-width key, so equality of codes is a well-defined phonetic equivalence.",
        complexityRationale:
            "Every rewrite scans or rebuilds a string whose length never grows beyond the input, and the number of rules is constant, so the total work is linear in the name length. The working string and the recorded stages use linear space; the returned code is constant size.",
        uses: [
            "Record linkage and deduplication of person names",
            "Fuzzy search indexes that need a short phonetic key",
            "Teaching rule ordering and string rewriting pipelines",
        ],
        references: [
            "Hood, D. Caverphone: A phonetic matching algorithm for New Zealand English names, 2004",
            "Apache Commons Codec, Caverphone2 implementation",
            "Christen, P. Data Matching, Springer, 2012",
        ],
        workedExample:
            "For Phonetic the pipeline keeps phonetic, rewrites ph to fh, turns o, e, i into 3, merges runs into F, N, T, K, and deletes the markers, leaving FNTK. Padding gives FNTK111111. The published Caverphone example for Matching is MKNK111111.",
    },
};

export default module;
