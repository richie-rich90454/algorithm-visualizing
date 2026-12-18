/**
 * svg-path-parsing.ts – Normalize an SVG path `d` attribute.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An SVG path is a compact command language: a command letter such as `M`,
 * `L`, or `C`, followed by the numbers it needs. Commands may be omitted
 * (the previous command repeats), coordinates may be relative (lowercase),
 * and the `Z` command closes the current subpath. This module tokenizes the
 * string and rewrites every command into absolute endpoint coordinates,
 * reflecting control points for the smooth `S` and `T` commands.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t) for t tokens in the path string
 *   Space: O(c) for c normalized commands
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The path characters are drawn as boxes.
 *   - The token currently being read is YELLOW (comparing).
 *   - Characters already consumed are GREEN (visited).
 *   - The pen position and the normalized command list live in `meta`.
 *
 * ---------------------------------------------------------------------------
 * Notes
 * ---------------------------------------------------------------------------
 *   - Arc flags are read as ordinary numbers; the endpoint is normalized but
 *     the arc is not converted to center parameterization.
 *   - Malformed input stops at the last complete command instead of throwing.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Token = {
    kind: "command" | "number";
    text: string;
    value: number;
    start: number;
    end: number;
};

type Command = {
    command: string;
    params: number[];
    startX: number;
    startY: number;
    endX: number;
    endY: number;
};

const DEFAULT_PATH = "M 10 10 L 90 10 h -20 v 30 C 50 70 40 80 30 90 A 20 20 0 0 1 10 60 Z";

const PARAM_COUNT: Record<string, number> = {
    M: 2,
    L: 2,
    H: 1,
    V: 1,
    C: 6,
    S: 4,
    Q: 4,
    T: 2,
    A: 7,
    Z: 0,
};

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

/** Split the path into command letters and numbers, keeping source offsets. */
function tokenize(path: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    while (i < path.length) {
        const ch = path[i]!;
        if (/[A-Za-z]/.test(ch)) {
            tokens.push({ kind: "command", text: ch, value: 0, start: i, end: i + 1 });
            i += 1;
        } else if (/[\s,]/.test(ch)) {
            i += 1;
        } else {
            NUMBER.lastIndex = i;
            const match = NUMBER.exec(path);
            if (!match) {
                i += 1;
                continue;
            }
            tokens.push({
                kind: "number",
                text: match[0],
                value: Number(match[0]),
                start: i,
                end: i + match[0].length,
            });
            i += match[0].length;
        }
    }
    return tokens;
}

/** Character row with the active token highlighted and consumed text settled. */
function textEntities(path: string, active: Token | null, consumed: number): VisualEntity[] {
    return makeCharacters(path).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (active && index >= active.start && index < active.end) state = "comparing";
        else if (index < consumed) state = "visited";
        return { ...char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { path?: string } | null) ?? {};
    const path =
        typeof task.path === "string" && task.path.trim().length > 0 ? task.path : DEFAULT_PATH;
    const tokens = tokenize(path);

    const commands: Command[] = [];
    let x = 0;
    let y = 0;
    let subpathX = 0;
    let subpathY = 0;
    let lastCommand = "";
    let previousUpper = "";
    let controlX = 0;
    let controlY = 0;
    let quadX = 0;
    let quadY = 0;
    let consumed = 0;
    let index = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: Token | null,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: textEntities(path, active, consumed),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            x,
            y,
            commands: commands.map((command) => command.command).join(""),
            ends: commands.flatMap((command) => [command.endX, command.endY]),
            token: active?.text ?? "",
            ...extra,
        },
    });

    yield frame(`Read ${tokens.length} tokens from the SVG path.`, 0, null, {
        tokens: tokens.length,
    });
    step += 1;

    let guard = 0;
    while (index < tokens.length && guard < 500) {
        guard += 1;
        const first = tokens[index]!;
        let command: string;

        if (first.kind === "command") {
            command = first.text;
            lastCommand = command;
            consumed = first.end;
            index += 1;
            yield frame(`Read command ${command}.`, 5, first);
            step += 1;
        } else {
            if (!lastCommand) break;
            // A zero-parameter command (Z) cannot consume a number; stop rather than repeat forever.
            if ((PARAM_COUNT[lastCommand.toUpperCase()] ?? 0) === 0) break;
            command = lastCommand;
            yield frame(`No letter, so repeat ${command}.`, 5, first);
            step += 1;
        }

        const upper = command.toUpperCase();
        const relative = command !== upper;
        const count = PARAM_COUNT[upper] ?? 0;
        const params: number[] = [];
        let lastNumber: Token | null = null;
        for (let k = 0; k < count; k += 1) {
            const token = tokens[index];
            if (!token || token.kind !== "number") break;
            params.push(token.value);
            lastNumber = token;
            consumed = token.end;
            index += 1;
        }
        if (params.length < count) break;

        yield frame(
            `${upper} needs ${count} number${count === 1 ? "" : "s"}: ${params.join(" ")}.`,
            6,
            lastNumber,
        );
        step += 1;

        const absolute = params.slice();
        if (relative) {
            for (let k = 0; k < count; k += 1) {
                if (upper === "H") absolute[k] = absolute[k]! + x;
                else if (upper === "V") absolute[k] = absolute[k]! + y;
                else if (upper === "A") {
                    if (k === 5) absolute[k] = absolute[k]! + x;
                    if (k === 6) absolute[k] = absolute[k]! + y;
                } else if (k % 2 === 0) absolute[k] = absolute[k]! + x;
                else absolute[k] = absolute[k]! + y;
            }
            yield frame(
                `Relative ${command}, so add the current point (${x}, ${y}).`,
                8,
                lastNumber,
            );
            step += 1;
        }

        const startX = x;
        const startY = y;
        let endX = x;
        let endY = y;

        if (upper === "M" || upper === "L") {
            endX = absolute[0]!;
            endY = absolute[1]!;
            if (upper === "M") {
                subpathX = endX;
                subpathY = endY;
            }
            yield frame(`${upper} moves the pen to (${endX}, ${endY}).`, 7, lastNumber);
            step += 1;
        } else if (upper === "H") {
            endX = absolute[0]!;
            yield frame(`H sets x to ${endX} and keeps y = ${y}.`, 7, lastNumber);
            step += 1;
        } else if (upper === "V") {
            endY = absolute[0]!;
            yield frame(`V sets y to ${endY} and keeps x = ${x}.`, 7, lastNumber);
            step += 1;
        } else if (upper === "C" || upper === "S" || upper === "Q" || upper === "T") {
            if (upper === "C") {
                controlX = absolute[2]!;
                controlY = absolute[3]!;
                endX = absolute[4]!;
                endY = absolute[5]!;
            } else if (upper === "S") {
                const reflect = previousUpper === "C" || previousUpper === "S";
                controlX = reflect ? 2 * x - controlX : x;
                controlY = reflect ? 2 * y - controlY : y;
                endX = absolute[2]!;
                endY = absolute[3]!;
            } else if (upper === "Q") {
                quadX = absolute[0]!;
                quadY = absolute[1]!;
                endX = absolute[2]!;
                endY = absolute[3]!;
            } else {
                const reflect = previousUpper === "Q" || previousUpper === "T";
                quadX = reflect ? 2 * x - quadX : x;
                quadY = reflect ? 2 * y - quadY : y;
                endX = absolute[0]!;
                endY = absolute[1]!;
            }
            yield frame(`${upper} draws a curve ending at (${endX}, ${endY}).`, 2, lastNumber);
            step += 1;
        } else if (upper === "A") {
            endX = absolute[5]!;
            endY = absolute[6]!;
            yield frame(
                `A draws an arc with radii ${absolute[0]} ${absolute[1]} to (${endX}, ${endY}).`,
                1,
                lastNumber,
            );
            step += 1;
        } else if (upper === "Z") {
            endX = subpathX;
            endY = subpathY;
            yield frame(`Z closes the subpath at (${endX}, ${endY}).`, 3, first);
            step += 1;
        }

        commands.push({ command, params, startX, startY, endX, endY });
        x = endX;
        y = endY;
        previousUpper = upper;
        yield frame(`Append ${command}; the pen is now at (${x}, ${y}).`, 4, lastNumber);
        step += 1;
        yield frame(`Continue scanning at token ${index}.`, 4, null);
        step += 1;

        if (upper === "M") lastCommand = relative ? "l" : "L";
        if (upper === "Z") {
            x = subpathX;
            y = subpathY;
        }
    }

    yield {
        stepNumber: step,
        entities: textEntities(path, null, consumed),
        edges: [],
        description: `Done: ${commands.length} normalized command${commands.length === 1 ? "" : "s"}.`,
        codeLineNumber: 9,
        layout: "text",
        meta: {
            x,
            y,
            commands: commands.map((command) => command.command).join(""),
            ends: commands.flatMap((command) => [command.endX, command.endY]),
            count: commands.length,
        },
    };
}

const module: AlgorithmModule = {
    id: "svg-path-parsing",
    name: "SVG Path Parsing",
    category: "string",
    complexity: { time: "O(t)", space: "O(c)" },
    defaultInput: { path: DEFAULT_PATH },
    visualType: "text",
    run,
    pseudocode: [
        "start with the path text and an empty command list",
        "for A record an elliptical arc with its flags and endpoint",
        "for C, S, Q, T record a curve with reflected control points",
        "for Z close the subpath back to its start point",
        "append the command, continue from its endpoint, and repeat while tokens remain",
        "read the next command letter, repeating the last command when omitted",
        "read exactly the numbers that command needs",
        "for M, L, H, V move the pen and update the current point",
        "convert relative coordinates to absolute using the current point",
        "done: return the normalized command list",
    ],
    education: {
        intuition:
            "An SVG path is a tiny stack-free language. Each letter selects a shape and a fixed number of coordinates follow it. Lowercase letters mean the coordinates are relative to the pen, a repeated number group reuses the previous letter, and Z snaps the pen back to the start of the subpath. Normalizing to absolute endpoints makes the path easy to draw or transform.",
        invariants: [
            "The pen position after each command equals that command's normalized endpoint.",
            "Every appended command consumed exactly the number of parameters its letter requires.",
            "Relative and absolute forms of the same command produce the same endpoint.",
            "A Z command always returns the pen to the most recent M point.",
        ],
        correctness:
            "The tokenizer preserves order and source offsets, and the parser consumes parameters in that order, so each command is built from its own numbers. For relative commands every coordinate is offset by the pen position before dispatch, which is exactly the SVG definition. Smooth curves reflect the previous control point only when the previous command was of the matching family, as the specification requires. Appending only complete commands means malformed tails are ignored rather than misinterpreted.",
        complexityRationale:
            "Tokenizing scans each character once, and parsing consumes each token once, so time is linear in the number of tokens. The command list and the token list are the only structures that grow with the input, giving linear space.",
        uses: [
            "Vector graphics editors and icon pipelines",
            "Animating or morphing SVG shapes",
            "Sanitizing and validating untrusted SVG uploads",
            "Converting paths between coordinate systems",
        ],
        references: [
            "W3C, Scalable Vector Graphics (SVG) 2, Path Data section",
            "MDN Web Docs, SVG path d attribute",
            "World Wide Web Consortium, SVG 1.1 Implementation Notes on path grammar",
        ],
        workedExample:
            'For "M 10 10 h 20 v 5 Z" the pen starts at (0, 0), M moves it to (10, 10), h 20 makes it (30, 10), v 5 makes it (30, 15), and Z returns it to (10, 10).',
    },
};

export default module;
