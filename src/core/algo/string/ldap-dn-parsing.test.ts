/** Structure, escaping, round-trip, malformed input, frame shape, coverage, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./ldap-dn-parsing";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function lastMeta(text: string): Record<string, unknown> {
    const frames = collect(mod.run({ text }));
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function pairsOf(text: string): Array<{ attr: string; value: string }> {
    const rdns = (lastMeta(text)["rdns"] ?? []) as Array<Array<{ attr: string; value: string }>>;
    return rdns.flat();
}

function escapeValue(value: string): string {
    return value.replace(/([,+"\\<>;=])/g, "\\$1").replace(/^#/, "\\#");
}

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("LDAP DN Parsing", () => {
    it("splits a simple DN into RDNs and pairs", () => {
        const meta = lastMeta("CN=John Doe,OU=People,DC=example,DC=com");
        expect(meta["valid"]).toBe(true);
        expect(meta["rdnCount"]).toBe(4);
        expect(meta["pairCount"]).toBe(4);
        expect(pairsOf("CN=John Doe,OU=People,DC=example,DC=com")[0]).toEqual({
            attr: "CN",
            value: "John Doe",
        });
    });

    it("handles multi-valued RDNs joined by '+'", () => {
        const meta = lastMeta("CN=John+UID=123,DC=x");
        expect(meta["rdnCount"]).toBe(2);
        expect(meta["pairCount"]).toBe(3);
        const rdns = meta["rdns"] as Array<Array<{ attr: string; value: string }>>;
        expect(rdns[0]).toEqual([
            { attr: "CN", value: "John" },
            { attr: "UID", value: "123" },
        ]);
    });

    it("decodes literal and hex escapes", () => {
        expect(pairsOf("CN=Doe\\, John,DC=x")[0]).toEqual({ attr: "CN", value: "Doe, John" });
        expect(pairsOf("CN=J\\6Fhn,DC=x")[0]).toEqual({ attr: "CN", value: "John" });
        expect(pairsOf("CN=a\\+b,DC=x")[0]).toEqual({ attr: "CN", value: "a+b" });
        expect(pairsOf("CN=a\\\\b,DC=x")[0]).toEqual({ attr: "CN", value: "a\\b" });
    });

    it("round-trips values through an independent escaper", () => {
        for (const value of ["Doe, John", "a+b", "x=y", "plain", "semi;colon", 'quote"here']) {
            const text = `CN=${escapeValue(value)},DC=example`;
            const meta = lastMeta(text);
            expect(meta["valid"]).toBe(true);
            expect(pairsOf(text)[0]).toEqual({ attr: "CN", value });
        }
    });

    it("rejects a missing '=' and a dangling escape", () => {
        for (const text of ["CN", "CN=abc\\", "=value", "CN=ok,,DC=x"]) {
            const meta = lastMeta(text);
            expect(meta["valid"]).toBe(false);
            expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        checkFrames(collect(mod.run(mod.defaultInput)), true);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.run(mod.defaultInput));
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
