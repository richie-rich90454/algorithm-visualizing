/** Independent BigInt expansion, frame shape, determinism, and termination for IPv6 parsing. */
import { describe, expect, it } from "vitest";
import mod from "./ipv6-address-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Expand an address to a 128-bit integer using a deliberately different route. */
function referenceValue(address: string): bigint {
    let text = address.split("%")[0] ?? "";
    if (text.includes(".")) {
        const cut = text.lastIndexOf(":");
        const octets = text
            .slice(cut + 1)
            .split(".")
            .map(Number);
        const high = ((octets[0] ?? 0) << 8) | (octets[1] ?? 0);
        const low = ((octets[2] ?? 0) << 8) | (octets[3] ?? 0);
        text = `${text.slice(0, cut)}:${high.toString(16)}:${low.toString(16)}`;
    }
    const halves = text.split("::");
    let groups: string[];
    if (halves.length === 2) {
        const left = (halves[0] ?? "").length > 0 ? (halves[0] ?? "").split(":") : [];
        const right = (halves[1] ?? "").length > 0 ? (halves[1] ?? "").split(":") : [];
        groups = [
            ...left,
            ...new Array<string>(8 - left.length - right.length).fill("0"),
            ...right,
        ];
    } else {
        groups = text.split(":");
    }
    return groups.reduce((value, group) => (value << 16n) | BigInt(Number.parseInt(group, 16)), 0n);
}

describe("IPv6 Address Parsing", () => {
    const cases: Array<[string, string]> = [
        ["2001:0db8:0000:0000:0000:ff00:0042:8329", "2001:db8::ff00:42:8329"],
        ["::1", "::1"],
        ["fe80::1%eth0", "fe80::1"],
        ["::ffff:192.0.2.128", "::ffff:c000:280"],
        ["2001:db8:0:0:1:0:0:1", "2001:db8::1:0:0:1"],
        ["0:0:0:0:0:0:0:0", "::"],
        ["1:0:0:0:0:0:0:0", "1::"],
        ["0:0:0:0:0:0:0:1", "::1"],
        ["1:0:2:0:0:0:0:3", "1:0:2::3"],
    ];

    for (const [address, canonical] of cases) {
        it(`expands and compresses ${address}`, () => {
            const frames = [...mod.run({ address })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["canonical"]).toBe(canonical);
            expect(referenceValue(canonical)).toBe(referenceValue(address));
        });
    }

    it("rejects malformed addresses without throwing", () => {
        const bad = [
            "2001:db8::1::2",
            "1:2:3",
            "gggg::1",
            ":::",
            "2001:db8:0:0:0:0:0:0:0",
            "::1.2.3.4e",
            "",
        ];
        for (const address of bad) {
            const frames = [...mod.run({ address })];
            expect(frames.length).toBeGreaterThan(0);
            const final = frames[frames.length - 1];
            expect(final?.meta["valid"]).toBe(false);
            expect(final?.entities.some((entity) => entity.state === "error")).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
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
