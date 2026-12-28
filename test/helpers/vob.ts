// Edits the packs of `dvd.vob`

const PACK_SIZE = 2048;
const PRIVATE_STREAM_START_CODE = Buffer.from([0x00, 0x00, 0x01, 0xbd]);
const FIRST_AC3_SUBSTREAM = 0x80;
const MAX_AC3_TRACKS = 8;

// Every pack is repeated `repeats` times to enlarge the added tracks
export const addAudioTracks = (vob: Buffer<ArrayBuffer>, repeats: number) => {
  const packs: Buffer<ArrayBuffer>[] = [];
  for (let offset = 0; offset + PACK_SIZE <= vob.length; offset += PACK_SIZE) {
    const pack = vob.subarray(offset, offset + PACK_SIZE);
    packs.push(pack);

    const packetOffset = pack.indexOf(PRIVATE_STREAM_START_CODE);
    if (packetOffset === -1) continue;
    const substreamOffset = packetOffset + 9 + pack[packetOffset + 8]!;
    if (pack[substreamOffset] !== FIRST_AC3_SUBSTREAM) continue;

    for (let track = 1; track < MAX_AC3_TRACKS; track++) {
      const copy = Buffer.from(pack);
      copy[substreamOffset] = FIRST_AC3_SUBSTREAM + track;
      packs.push(...Array<Buffer<ArrayBuffer>>(repeats).fill(copy));
    }
  }
  return Buffer.concat(packs);
};
