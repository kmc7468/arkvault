// Reads and edits the AVI fixtures

export const ATRAC3_FORMAT_TAG = 0x0270; // Without a decoder

const VIDEO_CODEC = "FMP4"; // Of `xvid.avi`

export const replaceVideoCodec = (avi: Buffer<ArrayBuffer>, codec: string) => {
  const replaced = Buffer.from(avi);
  let offset = -1;
  while ((offset = replaced.indexOf(VIDEO_CODEC, offset + 1)) !== -1) {
    replaced.write(codec, offset, "latin1");
  }
  return replaced;
};

export const replaceAudioCodec = (avi: Buffer<ArrayBuffer>, formatTag: number) => {
  const replaced = Buffer.from(avi);
  const formatOffset = replaced.indexOf("strf", replaced.indexOf("auds")) + 8;
  replaced.writeUInt16LE(formatTag, formatOffset);
  return replaced;
};

export const readPackets = (avi: Buffer<ArrayBuffer>) => {
  const video: Buffer<ArrayBuffer>[] = [];
  const audio: Buffer<ArrayBuffer>[] = [];
  const listOffset = avi.indexOf("movi");
  const end = listOffset + avi.readUInt32LE(listOffset - 4);

  let offset = listOffset + 4;
  while (offset < end) {
    const id = avi.toString("latin1", offset, offset + 4);
    const size = avi.readUInt32LE(offset + 4);
    const data = avi.subarray(offset + 8, offset + 8 + size);
    if (id === "00dc") video.push(data);
    if (id === "01wb") audio.push(data);
    offset += 8 + size + (size % 2); // Aligned to 2 bytes
  }
  return { video, audio };
};
