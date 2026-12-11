/** Independent string-based subnet oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./ipv4-cidr-subnetting";
import type { VisualFrame } from "@/types";

function toNumber(address: string): number {
    return address
        .split(".")
        .map(Number)
        .reduce((acc, octet) => acc * 256 + octet, 0) >>> 0;
}

function toDotted(value: number): string {
    return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join(".");
}

function oracle(address: string, prefix: number) {
    const ip = toNumber(address);
    const mask = parseInt("1".repeat(prefix) + "0".repeat(32 - prefix), 2) >>> 0;
    const network = (ip & mask) >>> 0;
    const broadcast = (network | (~mask >>> 0)) >>> 0;
    const size = 2 ** (32 - prefix);
    const hosts = prefix === 32 ? 1 : prefix === 31 ? 2 : size - 2;
    return { ip, network, broadcast, size, hosts };
}

function finalMeta(address: string, prefix: number): VisualFrame["meta"] {
    const frames = [...mod.run({ address, prefix })];
    return frames[frames.length - 1]?.meta ?? {};
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("IPv4 CIDR Subnetting", () => {
    const address = "192.168.1.130";
    for (const prefix of [0, 1, 8, 16, 23, 24, 25, 26, 30, 31, 32]) {
        it(`matches the oracle for ${address}/${prefix}`, () => {
            const expected = oracle(address, prefix);
            const meta = finalMeta(address, prefix);
            expect(meta["network"]).toBe(toDotted(expected.network));
            expect(meta["broadcast"]).toBe(toDotted(expected.broadcast));
            expect(meta["size"]).toBe(expected.size);
            expect(meta["hosts"]).toBe(expected.hosts);
        });
    }

    it("keeps the address between the network and the broadcast", () => {
        for (const prefix of [8, 16, 24, 28]) {
            const expected = oracle(address, prefix);
            expect(expected.network).toBeLessThanOrEqual(expected.ip);
            expect(expected.ip).toBeLessThanOrEqual(expected.broadcast);
        }
    });

    it("handles a full /32 host route", () => {
        const meta = finalMeta("10.20.30.40", 32);
        expect(meta["network"]).toBe("10.20.30.40");
        expect(meta["broadcast"]).toBe("10.20.30.40");
        expect(meta["hosts"]).toBe(1);
    });

    it("falls back to the default address when the input is invalid", () => {
        const bad = finalMeta("999.1.1.1", 20);
        const good = finalMeta("192.168.1.130", 20);
        expect(bad["network"]).toBe(good["network"]);
        expect(bad["broadcast"]).toBe(good["broadcast"]);
    });

    it("clamps the prefix into 0 through 32", () => {
        expect(finalMeta(address, 40)["broadcast"]).toBe(address);
        expect(finalMeta(address, -3)["network"]).toBe("0.0.0.0");
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
