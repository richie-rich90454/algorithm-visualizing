/**
 * pcap-file-parsing.ts - Classic libpcap capture files.
 *
 * A pcap file has a 24-byte global header followed by records. The magic
 * number reveals the byte order (and whether timestamps are microseconds or
 * nanoseconds), the global header fixes the snapshot length and link type,
 * and each record carries a timestamp, captured and original lengths, and the
 * raw frame bytes.
 *
 *   Time:  O(n) for n bytes
 *   Space: O(n) for the byte array and the record summaries
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Packet {
    tsSec: number;
    tsUsec: number;
    inclLen: number;
    origLen: number;
    summary: string;
}

interface Event {
    offset: number;
    length: number;
    codeLine: number;
    description: string;
}

interface Outcome {
    events: Event[];
    byteOrder: string;
    version: string;
    snaplen: number;
    linkType: number;
    packets: Packet[];
    totalCaptured: number;
    errorAt: number;
}

const ETHERNET = 1;
const RAW_IP = 101;

function macAt(data: number[], offset: number): string {
    return data
        .slice(offset, offset + 6)
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join(":");
}

/** Summarize a link-layer frame, dispatching on the pcap link type. */
function summarizeFrame(linkType: number, data: number[]): string {
    if (linkType === ETHERNET && data.length >= 14) {
        const etherType = ((data[12] ?? 0) << 8) | (data[13] ?? 0);
        const name =
            etherType === 0x0800
                ? "IPv4"
                : etherType === 0x86dd
                  ? "IPv6"
                  : etherType === 0x0806
                    ? "ARP"
                    : `ethertype 0x${etherType.toString(16)}`;
        return `Ethernet ${macAt(data, 6)} to ${macAt(data, 0)} carrying ${name}`;
    }
    if (linkType === RAW_IP && data.length >= 1) {
        const version = (data[0] ?? 0) >> 4;
        return `raw IP version ${version} packet of ${data.length} bytes`;
    }
    return `${data.length}-byte frame on link type ${linkType}`;
}

/** Parse a pcap byte array into packets plus a list of visual events. */
function parsePcap(bytes: number[]): Outcome {
    const events: Event[] = [];
    const packets: Packet[] = [];
    let byteOrder = "unknown";
    let version = "";
    let snaplen = 0;
    let linkType = 0;
    let totalCaptured = 0;
    let errorAt = -1;

    const record = (offset: number, length: number, codeLine: number, description: string): void => {
        if (events.length < 240) {
            events.push({ offset, length, codeLine, description });
        }
    };
    const magic = bytes.slice(0, 4);
    const asLittle = ((magic[0] ?? 0) | ((magic[1] ?? 0) << 8) | ((magic[2] ?? 0) << 16) | ((magic[3] ?? 0) << 24)) >>> 0;
    const asBig = (((magic[0] ?? 0) << 24) | ((magic[1] ?? 0) << 16) | ((magic[2] ?? 0) << 8) | (magic[3] ?? 0)) >>> 0;
    const known = (value: number): boolean => value === 0xa1b2c3d4 || value === 0xa1b23c4d;
    let little = false;
    if (known(asLittle)) {
        little = true;
    } else if (known(asBig)) {
        little = false;
    } else {
        errorAt = 0;
        record(0, 4, 0, "The magic number does not match a classic pcap file.");
        return { events, byteOrder, version, snaplen, linkType, packets, totalCaptured, errorAt };
    }
    byteOrder = little ? "little-endian" : "big-endian";
    const nanos = (little ? asLittle : asBig) === 0xa1b23c4d;
    record(0, 4, 0, `Magic ${magic.map((b) => b.toString(16).padStart(2, "0")).join("")} means ${byteOrder}, ${nanos ? "nanosecond" : "microsecond"} timestamps.`);

    const readU16 = (offset: number): number | undefined => {
        if (offset + 1 >= bytes.length) return undefined;
        const b0 = bytes[offset] ?? 0;
        const b1 = bytes[offset + 1] ?? 0;
        return little ? b0 | (b1 << 8) : (b0 << 8) | b1;
    };
    const readU32 = (offset: number): number | undefined => {
        if (offset + 3 >= bytes.length) return undefined;
        const b0 = bytes[offset] ?? 0;
        const b1 = bytes[offset + 1] ?? 0;
        const b2 = bytes[offset + 2] ?? 0;
        const b3 = bytes[offset + 3] ?? 0;
        return little
            ? (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0
            : ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
    };

    const major = readU16(4);
    const minor = readU16(6);
    snaplen = readU32(16) ?? 0;
    linkType = readU32(20) ?? 0;
    if (major === undefined || minor === undefined) {
        errorAt = 4;
        record(4, 2, 1, "The version field is truncated.");
        return { events, byteOrder, version, snaplen, linkType, packets, totalCaptured, errorAt };
    }
    version = `${major}.${minor}`;
    record(4, 20, 1, `pcap version ${version}, snapshot length ${snaplen}, link type ${linkType}.`);

    let pos = 24;
    while (pos + 16 <= bytes.length) {
        record(pos, 16, 2, `Record header at byte ${pos}.`);
        const tsSec = readU32(pos);
        const tsUsec = readU32(pos + 4);
        const inclLen = readU32(pos + 8);
        const origLen = readU32(pos + 12);
        if (tsSec === undefined || tsUsec === undefined || inclLen === undefined || origLen === undefined) {
            errorAt = pos;
            break;
        }
        record(
            pos,
            16,
            3,
            `Timestamp ${tsSec}.${String(tsUsec).padStart(6, "0")}, captured ${inclLen} of ${origLen} bytes.`,
        );

        if (pos + 16 + inclLen > bytes.length) {
            errorAt = pos + 16;
            record(pos + 16, bytes.length - pos - 16, 4, `The record claims ${inclLen} bytes but the file ends early.`);
            break;
        }
        const data = bytes.slice(pos + 16, pos + 16 + inclLen);
        record(pos + 16, inclLen, 4, `Read ${inclLen} captured bytes.`);

        const summary = summarizeFrame(linkType, data);
        record(pos + 16, inclLen, 5, summary);

        packets.push({ tsSec, tsUsec, inclLen, origLen, summary });
        totalCaptured += inclLen;
        pos += 16 + inclLen;
        record(pos, 0, 6, `Advanced to byte ${pos} after ${packets.length} packet(s).`);
    }

    return { events, byteOrder, version, snaplen, linkType, packets, totalCaptured, errorAt };
}

/** Render the hex text, coloring the byte span of the active event. */
function makeText(hex: string, spanStart: number, spanLength: number, errorAt: number): VisualEntity[] {
    return makeCharacters(hex, "pcap").map((entity) => {
        const index = Number(entity.metadata["index"]);
        const byte = Math.floor(index / 2);
        let state: EntityState = "idle";
        if (errorAt >= 0 && byte === errorAt) {
            state = "error";
        } else if (byte >= spanStart && byte < spanStart + spanLength) {
            state = "highlight";
        } else if (byte < spanStart) {
            state = "sorted";
        }
        return { ...entity, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hex?: string } | null) ?? {};
    const raw =
        typeof task.hex === "string"
            ? task.hex
            : "d4c3b2a1020004000000000000000000ffff000001000000" +
              "01000000000000000e0000000e000000ffffffffffff0011223344550800" +
              "0200000020a107000e0000000e000000aabbccddeeff11223344556686dd";
    const cleaned = raw.replace(/[^0-9a-fA-F]/g, "");
    const hex = cleaned.slice(0, cleaned.length % 2 === 0 ? cleaned.length : cleaned.length - 1);
    const bytes: number[] = [];
    for (let i = 0; i + 1 < hex.length; i += 2) {
        bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
    }
    const outcome = parsePcap(bytes);

    let step = 0;
    const frame = (
        spanStart: number,
        spanLength: number,
        codeLineNumber: number,
        description: string,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(hex, spanStart, spanLength, outcome.errorAt),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            byteOrder: outcome.byteOrder,
            linkType: outcome.linkType,
            packetCount: outcome.packets.length,
            errorAt: outcome.errorAt,
            ...meta,
        },
    });

    for (const event of outcome.events) {
        yield frame(event.offset, event.length, event.codeLine, event.description);
        step += 1;
    }

    yield frame(
        hex.length / 2,
        0,
        7,
        outcome.errorAt >= 0
            ? `Stopped at byte ${outcome.errorAt} after ${outcome.packets.length} packet(s).`
            : `Done: ${outcome.packets.length} packet(s), ${outcome.totalCaptured} captured bytes.`,
        {
            snaplen: outcome.snaplen,
            version: outcome.version,
            totalCaptured: outcome.totalCaptured,
            summaries: outcome.packets.map((packet) => packet.summary) as MetaValue,
            timestamps: outcome.packets.map((packet) => packet.tsSec * 1e6 + packet.tsUsec) as MetaValue,
            result: outcome.errorAt >= 0 ? "rejected" : "accepted",
        },
    );
}

const module: AlgorithmModule = {
    id: "pcap-file-parsing",
    name: "PCAP File Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        hex:
            "d4c3b2a1020004000000000000000000ffff000001000000" +
            "01000000000000000e0000000e000000ffffffffffff0011223344550800" +
            "0200000020a107000e0000000e000000aabbccddeeff11223344556686dd",
    },
    visualType: "text",
    run,
    pseudocode: [
        "read the magic number and infer byte order",
        "read the version, snapshot length, and link type",
        "locate the first record header",
        "read the timestamp and captured length",
        "read the captured packet bytes",
        "dispatch on the link type to summarize the frame",
        "advance to the next record",
        "done: report the packet count and totals",
    ],
    education: {
        intuition:
            "A capture file is a tiny database of frames. One global header describes the file: its byte order, its timestamp resolution, the maximum snapshot length, and the link type that says how to read each frame. Every record then repeats the same shape: when the packet arrived, how many bytes were saved, and the saved bytes themselves. Parsing is just a loop over that record shape.",
        invariants: [
            "All integers use the byte order announced by the magic number.",
            "Each record starts exactly one header after the previous record's data.",
            "The captured length never exceeds the snapshot length in a well-formed file.",
        ],
        correctness:
            "The magic number is checked against the two classic values in both byte orders, so the chosen interpretation is the only one that can be right. The record loop reads a fixed 16-byte header and then advances by exactly the captured length, so record boundaries stay aligned; a length that would run past the end is reported instead of read. Link-type dispatch only interprets bytes when the frame is long enough for that header.",
        complexityRationale:
            "Each byte belongs to either the global header, a record header, or one frame, and each is read once. Summaries store a short string per packet, so both time and space are linear in the file size.",
        uses: [
            "Analyzing network captures from tcpdump and Wireshark",
            "Replaying traffic in test harnesses",
            "Extracting flow statistics in intrusion detection",
        ],
        references: [
            "The pcap file format, libpcap documentation, tcpdump.org",
            "Stevens, TCP/IP Illustrated, Volume 1, for link-layer framing",
        ],
        workedExample:
            "The default file is little-endian with link type 1 (Ethernet). Its first record has timestamp 1.000000 and a 14-byte Ethernet frame from 00:11:22:33:44:55 to ff:ff:ff:ff:ff:ff carrying IPv4. The second record is 14 bytes from 11:22:33:44:55:66 to aa:bb:cc:dd:ee:ff carrying IPv6, so the summary reports 28 captured bytes in total.",
    },
};

export default module;
