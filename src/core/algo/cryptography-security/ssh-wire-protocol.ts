/**
 * ssh-wire-protocol.ts - SSH Binary Packet Framing (RFC 4253)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * After the SSH transport has negotiated keys, every message travels in a
 * binary packet:
 *
 *     uint32 packet_length
 *     byte   padding_length
 *     byte[n1] payload
 *     byte[n2] random padding
 *
 * The total of the length field, the padding-length byte, the payload, and the
 * padding must be a multiple of the cipher block size (eight bytes before
 * encryption), and the padding must be at least four bytes. The payload starts
 * with a message-type byte, often followed by length-prefixed strings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each byte is read at most once
 *   Space: O(n) - the byte display and the decoded fields
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte is a bar labeled with its hexadecimal value.
 *   - The length field is YELLOW (comparing), the payload BLUE (active), and
 *     the padding GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MESSAGE_NAMES: Record<number, string> = {
    1: "SSH_MSG_DISCONNECT",
    20: "SSH_MSG_KEXINIT",
    21: "SSH_MSG_NEWKEYS",
    30: "SSH_MSG_KEXDH_INIT",
    31: "SSH_MSG_KEXDH_REPLY",
    50: "SSH_MSG_USERAUTH_REQUEST",
    52: "SSH_MSG_USERAUTH_SUCCESS",
    80: "SSH_MSG_GLOBAL_REQUEST",
    90: "SSH_MSG_CHANNEL_OPEN",
    94: "SSH_MSG_CHANNEL_DATA",
    98: "SSH_MSG_CHANNEL_REQUEST",
};

const DEFAULT_BYTES: number[] = [
    0, 0, 0, 20,
    10,
    20, 0, 0, 0, 4, 115, 110, 116, 112,
    0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa,
];

function readUint32(bytes: number[], start: number): number {
    return (
        ((bytes[start] ?? 0) << 24) |
        ((bytes[start + 1] ?? 0) << 16) |
        ((bytes[start + 2] ?? 0) << 8) |
        (bytes[start + 3] ?? 0)
    ) >>> 0;
}

function decodeUtf8(bytes: number[]): string {
    return new TextDecoder().decode(new Uint8Array(bytes));
}

function makeBars(bytes: number[], states: Map<number, EntityState>): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "bar" as const,
        label: value.toString(16).padStart(2, "0"),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes) && task.bytes.length > 0
        ? task.bytes.map((value) => Number(value) & 0xff)
        : DEFAULT_BYTES;

    let step = 0;
    let currentLine = 0;
    const state = () => {
        const states = new Map<number, EntityState>();
        const packetLength = readUint32(bytes, 0);
        const total = Math.min(bytes.length, 4 + packetLength);
        for (let i = 0; i < bytes.length; i += 1) states.set(i, i < total ? "active" : "idle");
        for (let i = 0; i < Math.min(4, bytes.length); i += 1) states.set(i, "comparing");
        const paddingLength = bytes[4] ?? 0;
        const payloadLength = Math.max(0, packetLength - paddingLength - 1);
        for (let i = 5 + payloadLength; i < total; i += 1) states.set(i, "sorted");
        return states;
    };

    const frame = (description: string, codeLineNumber: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        currentLine = codeLineNumber;
        return {
            stepNumber: step,
            entities: makeBars(bytes, state()),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { line: currentLine, ...extra },
        };
    };

    const packetLength = readUint32(bytes, 0);
    yield frame(`Read the four-byte packet length: ${packetLength}.`, 0, { packetLength });
    step += 1;

    const paddingLength = bytes[4] ?? 0;
    yield frame(`Read the one-byte padding length: ${paddingLength}.`, 1, { packetLength, paddingLength });
    step += 1;

    const payloadLength = Math.max(0, packetLength - paddingLength - 1);
    yield frame(`Derive payload length = ${packetLength} - ${paddingLength} - 1 = ${payloadLength}.`, 2, {
        packetLength,
        paddingLength,
        payloadLength,
    });
    step += 1;

    const payload = bytes.slice(5, 5 + payloadLength);
    const padding = bytes.slice(5 + payloadLength, 4 + packetLength);
    yield frame(`Slice ${payload.length} payload byte(s) and ${padding.length} padding byte(s).`, 3, {
        packetLength,
        paddingLength,
        payloadLength,
    });
    step += 1;

    const messageType = payload[0] ?? 0;
    const messageName = MESSAGE_NAMES[messageType] ?? `Message ${messageType}`;
    let firstString = "";
    if (payload.length >= 5) {
        const length = readUint32(payload, 1);
        firstString = decodeUtf8(payload.slice(5, 5 + length));
    }
    yield frame(`Read message type ${messageType} (${messageName}) and the first string "${firstString}".`, 4, {
        messageType,
        messageName,
        firstString,
    });
    step += 1;

    const totalLength = 4 + packetLength;
    const blockAligned = totalLength % 8 === 0;
    const paddingValid = paddingLength >= 4;
    yield frame(
        `Check framing: total ${totalLength} is ${blockAligned ? "" : "not "}block aligned and padding is ${paddingValid ? "valid" : "too short"}.`,
        5,
        { totalLength, blockAligned, paddingValid },
    );
    step += 1;

    yield frame(
        `Done: ${messageName} carries ${payloadLength} payload byte(s) in a ${totalLength}-byte packet.`,
        6,
        {
            packetLength,
            paddingLength,
            payloadLength,
            messageType,
            messageName,
            firstString,
            totalLength,
            blockAligned,
            paddingValid,
        },
    );
}

const module: AlgorithmModule = {
    id: "ssh-wire-protocol",
    name: "SSH Binary Packet Framing",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: DEFAULT_BYTES },
    visualType: "array",
    run,
    pseudocode: [
        "read the four-byte packet length",
        "read the one-byte padding length",
        "derive payload length = packet length - padding - 1",
        "slice the payload and the padding",
        "read the message type and the first length-prefixed string",
        "check that padding is at least four bytes and the total is block aligned",
        "report the packet fields",
    ],
    education: {
        intuition:
            "SSH wraps every message in a length-prefixed envelope so the receiver knows exactly how many bytes to read before it can decrypt and dispatch them. The length field counts everything after itself, including the padding, so the payload size is recovered by subtracting the padding length byte and the padding.",
        invariants: [
            "packet_length counts the padding-length byte, the payload, and the padding.",
            "The payload length is never negative.",
            "The total packet length is a multiple of the cipher block size.",
            "The padding is at least four bytes.",
        ],
        correctness:
            "The first four bytes are a big-endian length, so reading them with shifts reconstructs the exact packet size. Subtracting the one padding-length byte and the padding from that size leaves precisely the payload, which the slice boundaries enforce. The first payload byte is the message type and the following four bytes are the length of the first string, so the decoded fields match the wire format defined in RFC 4253.",
        complexityRationale:
            "The packet is scanned a constant number of times to read the length, payload, and padding, so the work is linear in the packet size. The byte display and the sliced payload use O(n) space.",
        uses: [
            "Debugging SSH handshakes and channel messages",
            "Teaching length-prefixed binary framing",
            "Writing test fixtures for SSH server implementations",
        ],
        references: [
            "Ylonen and Lonvick, RFC 4253: The Secure Shell (SSH) Transport Layer Protocol, 2006",
            "Ylonen and Lonvick, RFC 4251: The Secure Shell (SSH) Protocol Architecture, 2006",
        ],
        workedExample:
            "For the bytes 00 00 00 14 0A 14 00 00 00 04 73 6E 74 70 followed by ten padding bytes, the packet length is 20 and the padding length is 10, so the payload is 9 bytes: message type 20 followed by the four-byte string sntp. The total is 24 bytes, a multiple of eight, and the padding is 10 bytes, so both framing checks pass.",
    },
};

export default module;
