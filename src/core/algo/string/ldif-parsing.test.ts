/**
 * ldif-parsing.test.ts - Independent record oracle using Buffer for base64,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ldif-parsing";
import type { VisualFrame } from "@/types";

interface OracleAttribute {
    name: string;
    value: string;
    encoding: string;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle: unfold with an array, split records, decode with Buffer. */
function oracle(text: string): OracleAttribute[][] {
    const unfolded: string[] = [];
    for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
        if (line.startsWith(" ") && unfolded.length > 0) {
            unfolded[unfolded.length - 1] =
                `${unfolded[unfolded.length - 1] ?? ""}${line.slice(1)}`;
        } else {
            unfolded.push(line);
        }
    }
    const records: OracleAttribute[][] = [];
    let current: OracleAttribute[] = [];
    for (const line of unfolded) {
        if (line.startsWith("#")) continue;
        if (line.length === 0) {
            if (current.length > 0) {
                records.push(current);
                current = [];
            }
            continue;
        }
        const colon = line.indexOf(":");
        const name = line.slice(0, colon);
        const rest = line.slice(colon + 1);
        if (rest.startsWith(":")) {
            current.push({
                name,
                value: new TextDecoder().decode(
                    Uint8Array.from(atob(rest.slice(1).trim()), (char) => char.charCodeAt(0)),
                ),
                encoding: "base64",
            });
        } else if (rest.startsWith("<")) {
            current.push({ name, value: rest.slice(1).trim(), encoding: "url" });
        } else {
            current.push({
                name,
                value: rest.startsWith(" ") ? rest.slice(1) : rest,
                encoding: "text",
            });
        }
    }
    if (current.length > 0) records.push(current);
    return records;
}

describe("LDIF Parsing", () => {
    it("matches an independent record oracle", () => {
        const input = mod.defaultInput as { text: string };
        const frames = collect(input);
        checkShape(frames);
        const records = frames[frames.length - 1]?.meta["records"] as unknown as Array<{
            attributes: OracleAttribute[];
        }>;
        expect(records.map((record) => record.attributes)).toEqual(oracle(input.text));
    });

    it("handles URL values and comments", () => {
        const text = [
            "dn: cn=Photo,dc=example,dc=com",
            "jpegPhoto:< file:///tmp/photo.jpg",
            `cn:: ${btoa("caf\u00c3\u00a9")}`,
            "# a comment",
            "",
        ].join("\n");
        const frames = collect({ text });
        checkShape(frames);
        const records = frames[frames.length - 1]?.meta["records"] as unknown as Array<{
            attributes: OracleAttribute[];
        }>;
        expect(records.map((record) => record.attributes)).toEqual(oracle(text));
        expect(records[0]?.attributes[1]?.encoding).toBe("url");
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
