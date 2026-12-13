/**
 * json-pointer.test.ts – Independent resolver, escaping, error paths, frame
 * shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./json-pointer";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

/** Independent unescape: scan characters, consuming two-character escapes. */
function unescape(token: string): string {
    let out = "";
    for (let i = 0; i < token.length; i += 1) {
        const char = token[i];
        if (char === "~") {
            const next = token[i + 1];
            if (next === "0") {
                out += "~";
                i += 1;
                continue;
            }
            if (next === "1") {
                out += "/";
                i += 1;
                continue;
            }
            throw new Error(`invalid escape in ${token}`);
        }
        out += char;
    }
    return out;
}

/** Independent resolver: throws when the pointer does not resolve. */
function resolve(document: unknown, pointer: string): unknown {
    if (pointer === "") return document;
    if (!pointer.startsWith("/")) throw new Error("malformed pointer");
    let current: unknown = document;
    for (const raw of pointer.split("/").slice(1)) {
        const token = unescape(raw);
        if (Array.isArray(current)) {
            if (!/^(0|[1-9][0-9]*)$/.test(token)) throw new Error("bad index");
            const index = Number(token);
            if (index >= current.length) throw new Error("out of range");
            current = current[index];
        } else if (current !== null && typeof current === "object") {
            const record = current as Record<string, unknown>;
            if (!Object.prototype.hasOwnProperty.call(record, token)) throw new Error("missing");
            current = record[token];
        } else {
            throw new Error("not indexable");
        }
    }
    return current;
}

const DOCUMENT = {
    user: { name: "Ada", tags: ["math", "code"] },
    "a/b": [10, 20],
    "m~n": true,
};

describe("JSON Pointer", () => {
    it("resolves the default pointer", () => {
        const frames = collect(mod.defaultInput);
        expect(last(frames).meta["failed"]).toBe(false);
        expect(last(frames).meta["value"]).toBe(JSON.stringify("code"));
        expect(last(frames).meta["path"]).toEqual(["user", "tags", "1"]);
    });

    it("matches the independent resolver on several pointers", () => {
        const pointers = ["", "/user/name", "/a~1b/1", "/m~0n", "/user/tags/0"];
        for (const pointer of pointers) {
            const frames = collect({ document: DOCUMENT, pointer });
            expect(last(frames).meta["failed"]).toBe(false);
            expect(last(frames).meta["value"]).toBe(JSON.stringify(resolve(DOCUMENT, pointer)));
        }
    });

    it("rejects malformed and unresolved pointers", () => {
        const pointers = ["/user/tags/01", "/user/tags/9", "/missing", "/user/name/0", "user"];
        for (const pointer of pointers) {
            const frames = collect({ document: DOCUMENT, pointer });
            expect(last(frames).meta["failed"]).toBe(true);
            expect(() => resolve(DOCUMENT, pointer)).toThrow();
        }
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
