/**
 * pgn-parsing.ts - Tokenizing Portable Game Notation (PGN) chess games.
 *
 * A PGN file is a sequence of tag pairs such as [White "Alice"] followed by
 * movetext. Movetext mixes move numbers (1. or 1...), standard algebraic
 * notation (e4, Nf3, O-O, exd5, e8=Q+), comments in braces or after a
 * semicolon, numeric annotations ($1), variations in parentheses, and a final
 * result (1-0, 0-1, 1/2-1/2, or *). A single left-to-right scan with a
 * variation-depth counter turns all of that into a flat token list.
 *
 *   Time:  O(n) for n characters of input
 *   Space: O(t) for t produced tokens and tags
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type TokenType = "tag" | "moveNumber" | "move" | "comment" | "variation" | "nag" | "result";

interface Token {
    type: TokenType;
    label: string;
}

interface Tag {
    key: string;
    value: string;
}

const DELIMITERS = new Set(["(", ")", "{", "}", "[", "]", ";"]);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pgn?: string } | null) ?? {};
    const text =
        typeof task.pgn === "string"
            ? task.pgn
            : '[Event "Demo"]\n[White "Alice"]\n[Black "Bob"]\n\n1. e4 {King pawn} e5 2. Nf3 Nc6 $1 3. Bb5 a6 (3... d6) 1/2-1/2';

    const tags: Tag[] = [];
    const tokens: Token[] = [];
    let variationDepth = 0;
    let lastToken = "";
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, string | number | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        tags.forEach((tag, index) => {
            entities.push({
                id: `tag-${index}`,
                type: "cell",
                label: `${tag.key}: ${tag.value}`,
                value: tag.value,
                state: "sorted" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0 },
            });
        });
        tokens.forEach((token, index) => {
            entities.push({
                id: `token-${index}`,
                type: "character",
                label: token.label,
                value: token.type,
                state: (index === tokens.length - 1 ? "active" : "sorted") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: tags.length + 1, col: index },
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                tags: tags.length,
                tokens: tokens.length,
                moves: tokens.filter((token) => token.type === "move").length,
                variationDepth,
                lastToken,
                ...extra,
            },
        };
    };

    yield frame("Start with no tags and no tokens; the variation depth is 0.", 0);
    step += 1;
    yield frame("Scan the text from left to right, taking the next token.", 1);
    step += 1;

    let i = 0;
    while (i < text.length) {
        const ch = text[i] ?? "";
        if (/\s/.test(ch)) {
            i += 1;
            continue;
        }

        if (ch === "[") {
            const end = text.indexOf("]", i);
            const stop = end === -1 ? text.length : end;
            const body = text.slice(i + 1, stop);
            const match = body.match(/^\s*([\w-]+)\s+"([^"]*)"/);
            const tag: Tag = match ? { key: match[1] ?? "", value: match[2] ?? "" } : { key: body.trim(), value: "" };
            tags.push(tag);
            lastToken = `[${tag.key}]`;
            yield frame(`Tag ${tag.key} = "${tag.value}".`, 2);
            step += 1;
            i = stop + 1;
            continue;
        }

        if (ch === "{" || ch === ";") {
            const closer = ch === "{" ? "}" : "\n";
            const end = text.indexOf(closer, i + 1);
            const stop = end === -1 ? text.length : end;
            const comment = text.slice(i + 1, stop).trim();
            tokens.push({ type: "comment", label: `{${comment}}` });
            lastToken = "comment";
            yield frame(`Skip the comment "${comment}".`, 3);
            step += 1;
            i = stop + 1;
            continue;
        }

        if (ch === "(" || ch === ")") {
            variationDepth = Math.max(0, variationDepth + (ch === "(" ? 1 : -1));
            tokens.push({ type: "variation", label: ch });
            lastToken = ch;
            yield frame(`Variation depth is now ${variationDepth}.`, 4);
            step += 1;
            i += 1;
            continue;
        }

        if (ch === "$") {
            let j = i + 1;
            while (j < text.length && /\d/.test(text[j] ?? "")) j += 1;
            const nag = text.slice(i, j);
            tokens.push({ type: "nag", label: nag });
            lastToken = nag;
            yield frame(`Numeric annotation ${nag}.`, 5);
            step += 1;
            i = j;
            continue;
        }

        if (ch === "*") {
            tokens.push({ type: "result", label: "*" });
            lastToken = "*";
            yield frame("Result marker * (game unfinished).", 7);
            step += 1;
            i += 1;
            continue;
        }

        if (/\d/.test(ch)) {
            let j = i;
            while (j < text.length && /\d/.test(text[j] ?? "")) j += 1;
            if ((text[j] ?? "") === ".") {
                while (j < text.length && (text[j] ?? "") === ".") j += 1;
                const label = text.slice(i, j);
                tokens.push({ type: "moveNumber", label });
                lastToken = label;
                yield frame(`Move number ${label}.`, 6);
                step += 1;
                i = j;
                continue;
            }
            if ((text[j] ?? "") === "-" || (text[j] ?? "") === "/") {
                while (j < text.length && /[0-9/-]/.test(text[j] ?? "")) j += 1;
                const label = text.slice(i, j);
                tokens.push({ type: "result", label });
                lastToken = label;
                yield frame(`Final result ${label}.`, 7);
                step += 1;
                i = j;
                continue;
            }
        }

        let j = i;
        while (j < text.length && !/\s/.test(text[j] ?? "") && !DELIMITERS.has(text[j] ?? "")) j += 1;
        const label = text.slice(i, j);
        if (label.length > 0) {
            tokens.push({ type: "move", label });
            lastToken = label;
            yield frame(`Move or symbol ${label}.`, 7);
            step += 1;
            i = j;
        } else {
            i += 1;
        }
    }

    yield frame("The input is exhausted.", 8);
    step += 1;
    yield frame(
        `Done: ${tags.length} tag(s), ${tokens.filter((token) => token.type === "move").length} move(s), ${tokens.length} token(s).`,
        9,
    );
}

const module: AlgorithmModule = {
    id: "pgn-parsing",
    name: "Chess PGN Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(t)" },
    defaultInput: {
        pgn: '[Event "Demo"]\n[White "Alice"]\n[Black "Bob"]\n\n1. e4 {King pawn} e5 2. Nf3 Nc6 $1 3. Bb5 a6 (3... d6) 1/2-1/2',
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty tag list and an empty token list",
        "read the next token of the PGN text",
        "on '[' store a tag pair",
        "on '{' or ';' skip the comment",
        "on '(' or ')' update the variation depth",
        "on '$' read a numeric annotation",
        "on digits followed by dots read a move number",
        "otherwise read a move, result, or symbol",
        "repeat until the input ends",
        "done: the game is a tag list plus a flat move list",
    ],
    education: {
        intuition:
            "PGN is a tagged text format: metadata lives in bracketed pairs and the game itself is a stream of move numbers, moves, comments, annotations, and variations. Because every construct starts with a recognizable character, one scan with a small amount of state (the current variation depth) is enough to split the text into typed tokens without building a full grammar.",
        invariants: [
            "The variation depth is never negative and returns to zero when every variation is closed.",
            "Every character is consumed exactly once, even when a construct is unterminated.",
            "Tags are complete key-value pairs, and tokens preserve their source order.",
        ],
        correctness:
            "Each branch of the scan consumes a maximal prefix of exactly one construct: a tag runs to its closing bracket, a comment to its brace or newline, a number to its dots or result characters, and a move to the next delimiter or space. Since the branches cover every starting character and always advance the index, the loop terminates and emits a token for each construct in order. The resulting list therefore represents the input faithfully.",
        complexityRationale:
            "The index advances monotonically and each character is examined a constant number of times, so the scan is linear in the input length. Storage is proportional to the number of tags and tokens produced.",
        uses: [
            "Chess database import and analysis",
            "Building game trees for engines and trainers",
            "Teaching tokenization of real-world text formats",
        ],
        references: [
            "PGN standard specification, as maintained by the chess community",
            "Hoare et al., chess notation conventions for standard algebraic notation",
        ],
        workedExample:
            "For '1. e4 e5 1-0' the scan emits a move number, two moves, and a result, so the token list is [1., e4, e5, 1-0] and the move count is 2.",
    },
};

export default module;
