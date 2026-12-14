/**
 * redis-resp-protocol.test.ts - Independent split-based oracle, null and
 * integer replies, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./redis-resp-protocol";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[], length: number, coverPseudocode = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    if (coverPseudocode) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Independent oracle: read CRLF lines and recurse over the declared sizes. */
function oracle(text: string): unknown {
    let cursor = 0;
    const readLine = (): string => {
        const end = text.indexOf("\r\n", cursor);
        const line = text.slice(cursor, end);
        cursor = end + 2;
        return line;
    };
    const value = (): unknown => {
        const type = text[cursor];
        cursor += 1;
        const header = readLine();
        if (type === "$") {
            const length = Number(header);
            if (length < 0) return null;
            const payload = text.slice(cursor, cursor + length);
            cursor += length + 2;
            return payload;
        }
        if (type === "*") {
            const count = Number(header);
            if (count < 0) return null;
            const items: unknown[] = [];
            for (let i = 0; i < count; i += 1) items.push(value());
            return items;
        }
        if (type === ":") return Number(header);
        if (type === "-") return `(error) ${header}`;
        return header;
    };
    return value();
}

function treeOf(frames: VisualFrame[]): unknown {
    return frames[frames.length - 1]?.meta["tree"];
}

describe("Redis RESP Protocol", () => {
    it("matches an independent recursive oracle", () => {
        const input = mod.defaultInput as { text: string };
        const frames = collect(input);
        checkShape(frames, input.text.length);
        expect(treeOf(frames)).toEqual(oracle(input.text));
        expect(treeOf(frames)).toEqual(["SET", "key", "value"]);
        expect(frames[frames.length - 1]?.meta["cursor"]).toBe(input.text.length);
    });

    it("decodes null bulk strings and integer replies", () => {
        const nullFrames = collect({ text: "$-1\r\n" });
        checkShape(nullFrames, 5, false);
        expect(treeOf(nullFrames)).toBe(null);

        const integerFrames = collect({ text: ":42\r\n" });
        checkShape(integerFrames, 5, false);
        expect(treeOf(integerFrames)).toBe(42);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
