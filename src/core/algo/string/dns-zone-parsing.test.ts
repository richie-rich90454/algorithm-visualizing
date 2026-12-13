/**
 * dns-zone-parsing.test.ts – Independent record check, frame shape, coverage,
 * determinism, and termination for DNS zone parsing.
 */
import { describe, expect, it } from "vitest";
import mod from "./dns-zone-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function records(meta: Record<string, unknown>): Array<[string, number, string, string]> {
    const owners = meta["owners"] as string[];
    const ttls = meta["ttls"] as number[];
    const types = meta["types"] as string[];
    const data = meta["data"] as string[];
    return owners.map((owner, index) => [owner, ttls[index]!, types[index]!, data[index]!]);
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("DNS Zone Parsing", () => {
    it("parses the default zone into the expected records", () => {
        const meta = finalMeta(frames(mod.defaultInput));
        expect(meta["origin"]).toBe("example.com.");
        expect(records(meta)).toEqual([
            [
                "example.com.",
                3600,
                "SOA",
                "ns1.example.com. admin.example.com. 2024010101 7200 3600 1209600 300",
            ],
            ["www.example.com.", 3600, "A", "192.0.2.1"],
            ["mail.example.com.", 600, "MX", "10 mail.example.com."],
            ["alias.example.com.", 3600, "CNAME", "www.example.com."],
        ]);
    });

    it("inherits the previous owner for indented records and honors $TTL", () => {
        const zone = ["$ORIGIN test.", "$TTL 60", "@ IN A 1.2.3.4", "   IN A 5.6.7.8"].join("\n");
        const meta = finalMeta(frames({ zone }));
        expect(records(meta)).toEqual([
            ["test.", 60, "A", "1.2.3.4"],
            ["test.", 60, "A", "5.6.7.8"],
        ]);
    });

    it("expands relative owners against the origin", () => {
        const meta = finalMeta(frames({ zone: "$ORIGIN sub.example.\nhost IN NS ns1" }));
        const [record] = records(meta);
        expect(record?.[0]).toBe("host.sub.example.");
        expect(record?.[2]).toBe("NS");
        expect(record?.[3]).toBe("ns1.sub.example.");
    });

    it("every parsed owner is absolute", () => {
        for (const owner of finalMeta(frames(mod.defaultInput))["owners"] as string[]) {
            expect(owner.endsWith(".")).toBe(true);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
