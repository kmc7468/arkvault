// Edits the headers of `xvid.avi`

export const ATRAC3_FORMAT_TAG = 0x0270; // Without a decoder

const VIDEO_CODEC = "FMP4";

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
