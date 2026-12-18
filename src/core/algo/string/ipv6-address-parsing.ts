/**
 * ipv6-address-parsing.ts – IPv6 Address Parsing and Canonical Compression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An IPv6 address is eight 16-bit groups written in hexadecimal and separated
 * by colons. The text form is loose: groups may have leading zeros, letters may
 * be either case, one run of zero groups may be shortened to `::`, a trailing
 * zone identifier may follow `%`, and the last two groups may be written as an
 * embedded dotted IPv4 address. Parsing expands all of that back to eight
 * integers; formatting then applies RFC 5952 to produce one canonical string.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for an address of n characters
 *   Space: O(1) – at most eight groups are stored
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character being processed is YELLOW (comparing).
 *   - Groups that have been expanded are PINK (highlight).
 *   - The final canonical address is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text to display.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

interface ParsedAddress {
    ok: boolean;
    hextets: number[];
    zone: string;
    error: string;
}

/**
 * Parse an IPv6 address into eight 16-bit groups.
 *
 * @param raw The address text, optionally with a zone identifier.
 * @returns The parsed groups plus a status message.
 */
function parseAddress(raw: string): ParsedAddress {
    const fail = (error: string, zone = ""): ParsedAddress => ({
        ok: false,
        hextets: [],
        zone,
        error,
    });

    let address = raw.trim();
    let zone = "";
    const percent = address.indexOf("%");
    if (percent >= 0) {
        zone = address.slice(percent + 1);
        address = address.slice(0, percent);
    }
    if (address.length === 0) {
        return fail("empty address", zone);
    }

    // Convert a trailing dotted IPv4 part into two hextets.
    const lastColon = address.lastIndexOf(":");
    if (address.includes(".") && lastColon >= 0) {
        const tail = address.slice(lastColon + 1);
        const octets = tail.split(".");
        if (octets.length !== 4) {
            return fail("embedded IPv4 tail needs four octets", zone);
        }
        const numbers = octets.map((octet) =>
            /^\d{1,3}$/.test(octet) ? Number(octet) : Number.NaN,
        );
        if (numbers.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
            return fail("embedded IPv4 octet out of range", zone);
        }
        const high = ((numbers[0] ?? 0) << 8) | (numbers[1] ?? 0);
        const low = ((numbers[2] ?? 0) << 8) | (numbers[3] ?? 0);
        address = `${address.slice(0, lastColon)}:${high.toString(16)}:${low.toString(16)}`;
    }

    // Split around the single allowed `::`.
    const firstDouble = address.indexOf("::");
    if (firstDouble >= 0 && address.indexOf("::", firstDouble + 1) >= 0) {
        return fail("more than one :: run", zone);
    }
    let groups: string[];
    if (firstDouble >= 0) {
        const left = address.slice(0, firstDouble);
        const right = address.slice(firstDouble + 2);
        const leftGroups = left.length > 0 ? left.split(":") : [];
        const rightGroups = right.length > 0 ? right.split(":") : [];
        const missing = 8 - leftGroups.length - rightGroups.length;
        if (missing < 1) {
            return fail(":: must stand for at least one zero group", zone);
        }
        groups = [...leftGroups, ...new Array<string>(missing).fill("0"), ...rightGroups];
    } else {
        groups = address.split(":");
        if (groups.length !== 8) {
            return fail(`expected 8 groups, found ${groups.length}`, zone);
        }
    }

    const hextets: number[] = [];
    for (const group of groups) {
        if (!/^[0-9a-fA-F]{1,4}$/.test(group)) {
            return fail(`invalid hextet "${group}"`, zone);
        }
        hextets.push(Number.parseInt(group, 16));
    }
    return { ok: true, hextets, zone, error: "" };
}

/**
 * Format eight groups as the RFC 5952 canonical text.
 *
 * @param hextets The eight 16-bit groups.
 * @returns The shortest canonical representation.
 */
function compress(hextets: number[]): string {
    const hex = hextets.map((value) => value.toString(16));

    // The longest run of at least two zero groups, leftmost on a tie.
    let bestStart = -1;
    let bestLength = 0;
    for (let i = 0; i < hex.length;) {
        if (hextets[i] !== 0) {
            i += 1;
            continue;
        }
        let j = i;
        while (j < hex.length && hextets[j] === 0) {
            j += 1;
        }
        const length = j - i;
        if (length >= 2 && length > bestLength) {
            bestStart = i;
            bestLength = length;
        }
        i = j;
    }

    if (bestStart < 0) {
        return hex.join(":");
    }
    const left = hex.slice(0, bestStart).join(":");
    const right = hex.slice(bestStart + bestLength).join(":");
    return `${left}::${right}`;
}

/**
 * The IPv6 parsing generator.
 *
 * @param input `{ address }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { address?: string } | null) ?? {};
    const original =
        typeof task.address === "string" ? task.address : "2001:0db8:0000:0000:0000:ff00:0042:8329";

    let step = 0;
    const frame = (
        text: string,
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    yield frame(original, `Read the IPv6 address "${original}".`, 0, new Map(), {
        length: original.length,
    });
    step += 1;

    // Zone identifier.
    const percent = original.indexOf("%");
    const zone = percent >= 0 ? original.slice(percent + 1) : "";
    const withoutZone = percent >= 0 ? original.slice(0, percent) : original;
    const zoneStates = new Map<number, EntityState>();
    if (percent >= 0) {
        for (let i = percent; i < original.length; i += 1) {
            zoneStates.set(i, "highlight");
        }
    }
    yield frame(
        original,
        percent >= 0
            ? `Strip the zone identifier "%${zone}".`
            : "No zone identifier follows %, so the text is unchanged.",
        1,
        zoneStates,
        { zone: zone || "none" },
    );
    step += 1;

    // Embedded IPv4 tail.
    const hasIpv4 = withoutZone.includes(".") && withoutZone.lastIndexOf(":") >= 0;
    const parsed = parseAddress(original);
    const afterIpv4 =
        hasIpv4 && parsed.ok
            ? parsed.hextets.map((value) => value.toString(16)).join(":")
            : withoutZone;
    yield frame(
        afterIpv4,
        hasIpv4
            ? "The trailing dotted IPv4 part is rewritten as two hexadecimal groups."
            : "There is no embedded IPv4 tail, so the groups stay as they are.",
        2,
        new Map(),
        { embeddedIpv4: hasIpv4 },
    );
    step += 1;

    // Split around `::`.
    const firstDouble = withoutZone.indexOf("::");
    const splitText =
        firstDouble >= 0
            ? `left ${withoutZone.slice(0, firstDouble)} | right ${withoutZone.slice(firstDouble + 2)}`
            : `single form ${withoutZone}`;
    yield frame(
        splitText,
        firstDouble >= 0
            ? "Split the text at the :: run."
            : "There is no :: run; all eight groups are explicit.",
        3,
        new Map(),
        { compressedRun: firstDouble >= 0 },
    );
    step += 1;

    // Expanded groups.
    const expanded = parsed.ok
        ? parsed.hextets.map((value) => value.toString(16)).join(":")
        : "invalid";
    const expandedStates = new Map<number, EntityState>();
    if (parsed.ok) {
        for (let i = 0; i < expanded.length; i += 1) {
            expandedStates.set(i, "highlight");
        }
    }
    yield frame(
        expanded,
        parsed.ok
            ? "Pad the :: run with zero groups and parse each hextet."
            : "The groups could not be expanded.",
        4,
        expandedStates,
        { groups: parsed.ok ? parsed.hextets.length : 0 },
    );
    step += 1;

    // Validation.
    yield frame(
        parsed.ok
            ? `valid: ${parsed.hextets.length} hextets, all in 0..ffff`
            : `invalid: ${parsed.error}`,
        parsed.ok
            ? "Every group is a valid 16-bit hexadecimal value."
            : `Parsing stopped: ${parsed.error}.`,
        5,
        parsed.ok
            ? new Map(
                  Array.from({ length: expanded.length }, (_, i) => [i, "sorted" as EntityState]),
              )
            : new Map(
                  Array.from({ length: expanded.length }, (_, i) => [i, "error" as EntityState]),
              ),
        { valid: parsed.ok, error: parsed.error },
    );
    step += 1;

    if (!parsed.ok) {
        return;
    }

    // Canonical compression.
    const canonical = compress(parsed.hextets);
    const canonicalStates = new Map<number, EntityState>();
    for (let i = 0; i < canonical.length; i += 1) {
        canonicalStates.set(i, "highlight");
    }
    yield frame(
        canonical,
        "Lowercase the hextets, drop leading zeros, and shorten the longest zero run.",
        6,
        canonicalStates,
        { compressed: canonical },
    );
    step += 1;

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < canonical.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(
        canonical,
        `Done: ${original} is ${canonical}${zone ? `%${zone}` : ""}.`,
        7,
        finalStates,
        { hextets: parsed.hextets.join(","), canonical },
    );
}

/** The IPv6 parsing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ipv6-address-parsing",
    name: "IPv6 Address Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { address: "2001:0db8:0000:0000:0000:ff00:0042:8329" },
    visualType: "text",
    run,
    pseudocode: [
        "read the address text",
        "strip an optional zone identifier after %",
        "convert an embedded IPv4 tail into two hextets",
        "split at :: into left and right groups",
        "pad with zero groups and parse each hextet",
        "validate: eight hextets, each in 0..ffff",
        "compress: lowercase, drop leading zeros, shorten the longest zero run",
        "done: report the canonical address",
    ],
    education: {
        intuition:
            "IPv6 text is a compact notation for eight 16-bit words. The same address can be written many ways, so a parser first normalizes the shortcuts (:: and an embedded IPv4 tail) into eight numbers, and a formatter then chooses one canonical spelling. The interesting part is that :: is positional: it stands for exactly as many zero groups as are missing.",
        invariants: [
            "After expansion there are exactly eight 16-bit groups.",
            "At most one :: run may appear, and it must stand for at least one group.",
            "Compression never shortens a single zero group, and the leftmost longest run wins.",
        ],
        correctness:
            "Splitting on :: and filling the gap with zeros reconstructs the omitted groups because an IPv6 address always has eight. Each explicit group is validated as one to four hexadecimal digits, so the parsed value is in range. The formatter's choices match RFC 5952: lowercase, no leading zeros, and the longest run of at least two zero groups replaced once.",
        complexityRationale:
            "Every character is scanned a constant number of times and only eight groups are stored, so parsing is linear in the address length with constant extra space. Compression scans the eight groups once.",
        uses: [
            "Network stack address handling and configuration files",
            "Log normalization and deduplication",
            "Firewall and routing table matching",
        ],
        references: [
            "Deering and Hinden, RFC 8200, Internet Protocol, Version 6 (IPv6) Specification, 2017",
            "Kawamura and Kawashima, RFC 5952, A Recommendation for IPv6 Address Text Representation, 2010",
        ],
        workedExample:
            'For "2001:0db8:0000:0000:0000:ff00:0042:8329" the groups are 2001, 0db8, 0, 0, 0, ff00, 42, 8329. The longest zero run covers groups 3 to 5, so the canonical form is "2001:db8::ff00:42:8329".',
    },
};

export default module;
