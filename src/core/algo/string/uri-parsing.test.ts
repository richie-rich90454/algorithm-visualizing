/**
 * uri-parsing.test.ts
 * Resolution is checked against the RFC 3986 reference examples, plus
 * idempotence, frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./uri-parsing";

const BASE = "http://a/b/c/d;p?q";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function resolve(ref: string, base = BASE): string {
    const all = frames({ base, ref });
    return all[all.length - 1]!.meta["resolved"] as string;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("URI Parsing and Resolution", () => {
    it("matches the RFC 3986 normal examples", () => {
        const cases: Array<[string, string]> = [
            ["g:h", "g:h"],
            ["g", "http://a/b/c/g"],
            ["./g", "http://a/b/c/g"],
            ["g/", "http://a/b/c/g/"],
            ["/g", "http://a/g"],
            ["//g", "http://g"],
            ["?y", "http://a/b/c/d;p?y"],
            ["g?y", "http://a/b/c/g?y"],
            ["#s", "http://a/b/c/d;p?q#s"],
            ["g#s", "http://a/b/c/g#s"],
            ["g?y#s", "http://a/b/c/g?y#s"],
            [";x", "http://a/b/c/;x"],
            ["g;x", "http://a/b/c/g;x"],
            ["g;x?y#s", "http://a/b/c/g;x?y#s"],
            ["", "http://a/b/c/d;p?q"],
            [".", "http://a/b/c/"],
            ["./", "http://a/b/c/"],
            ["..", "http://a/b/"],
            ["../", "http://a/b/"],
            ["../g", "http://a/b/g"],
            ["../..", "http://a/"],
            ["../../", "http://a/"],
            ["../../g", "http://a/g"],
        ];
        for (const [ref, expected] of cases) expect(resolve(ref), ref).toBe(expected);
    });

    it("matches the RFC 3986 abnormal examples", () => {
        const cases: Array<[string, string]> = [
            ["../../../g", "http://a/g"],
            ["../../../../g", "http://a/g"],
            ["/./g", "http://a/g"],
            ["/../g", "http://a/g"],
            ["g.", "http://a/b/c/g."],
            [".g", "http://a/b/c/.g"],
            ["g..", "http://a/b/c/g.."],
            ["..g", "http://a/b/c/..g"],
            ["./../g", "http://a/b/g"],
            ["./g/.", "http://a/b/c/g/"],
            ["g/./h", "http://a/b/c/g/h"],
            ["g/../h", "http://a/b/c/h"],
            ["g;x=1/./y", "http://a/b/c/g;x=1/y"],
            ["g;x=1/../y", "http://a/b/c/y"],
            ["g?y/./x", "http://a/b/c/g?y/./x"],
            ["g?y/../x", "http://a/b/c/g?y/../x"],
            ["g#s/./x", "http://a/b/c/g#s/./x"],
            ["g#s/../x", "http://a/b/c/g#s/../x"],
            ["http:g", "http:g"],
        ];
        for (const [ref, expected] of cases) expect(resolve(ref), ref).toBe(expected);
    });

    it("keeps authority, userinfo, port, and IPv6 literals when resolving", () => {
        expect(resolve("b", "http://example.com")).toBe("http://example.com/b");
        expect(resolve("b", "http://user:pw@host:8080/a/c")).toBe("http://user:pw@host:8080/a/b");
        expect(resolve("b", "http://[::1]:9000/a")).toBe("http://[::1]:9000/b");
        expect(resolve("", "http://example.com?x")).toBe("http://example.com?x");
        expect(resolve("#frag", "http://example.com?x")).toBe("http://example.com?x#frag");
    });

    it("is idempotent on resolved references", () => {
        for (const ref of ["../g", "?y", "#s", "//g", "g/./h", "/../g", "http:g"]) {
            const once = resolve(ref);
            const twice = frames({ base: once, ref: "" }).at(-1)!.meta["resolved"] as string;
            expect(twice, ref).toBe(once.replace(/#.*$/, ""));
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(60);
        }
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { base: 1, ref: 2 }, { base: "", ref: "" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
