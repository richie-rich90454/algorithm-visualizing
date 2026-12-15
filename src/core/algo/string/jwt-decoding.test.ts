/** JWT decoding: independent base64url oracle, known claims, and frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./jwt-decoding";

const toBase64Url = (text: string): string =>
    btoa(String.fromCharCode(...new TextEncoder().encode(text)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
const fromBase64Url = (text: string): string =>
    new TextDecoder().decode(
        Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0)),
    );


function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

// Independent oracle: Node's own base64url support instead of the module's bit loop.
function reference(token: string): { header: Record<string, unknown>; payload: Record<string, unknown> } {
    const [h = "", p = ""] = token.split(".");
    return {
        header: JSON.parse(fromBase64Url(h)) as Record<string, unknown>,
        payload: JSON.parse(fromBase64Url(p)) as Record<string, unknown>,
    };
}

describe("JWT Decoding", () => {
    it("reads the header and registered claims", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const expected = reference(String((mod.defaultInput as Record<string, unknown>).token));
        expect(last.meta["headerValid"]).toBe(true);
        expect(last.meta["claims"]).toBe("sub,iat");
        const headerFrame = frames.find((f) => f.meta["headerValid"] === true)!;
        expect(headerFrame.description).toContain("HS256");
        const headerText = frames.find((f) => typeof f.meta["headerText"] === "string")!;
        expect(JSON.parse(String(headerText.meta["headerText"]))).toEqual(expected.header);
        const payloadText = frames.find((f) => typeof f.meta["payloadText"] === "string")!;
        expect(JSON.parse(String(payloadText.meta["payloadText"]))).toEqual(expected.payload);
    });

    it("handles a payload with every registered claim", () => {
        const header = toBase64Url(JSON.stringify({ alg: "none", typ: "JWT" }));
        const payload = toBase64Url(JSON.stringify({ iss: "a", sub: "b", aud: "c", exp: 1, nbf: 2, iat: 3 }));
        const frames = [...mod.run({ token: `${header}.${payload}.` })];
        expect(frames[frames.length - 1]?.meta["claims"]).toBe("iss,sub,aud,exp,nbf,iat");
    });

    it("never throws on malformed input", () => {
        for (const token of ["", "abc", "a.b", "!!!.@@@.###", "e30.e30.x"]) {
            expect(() => [...mod.run({ token })]).not.toThrow();
        }
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
