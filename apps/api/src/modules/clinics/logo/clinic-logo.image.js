import { deflateSync, inflateSync } from "node:zlib";
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const signature = Buffer.from([137,80,78,71,13,10,26,10]);
const invalid = () => Object.assign(new Error("El logo debe ser una imagen PNG válida, de hasta 1024 × 1024 píxeles y 2 MB"), { statusCode: 415, code: "INVALID_CLINIC_LOGO" });
export const logoRevision = (value) => /^clinicax-logo:v1:[a-f0-9]{64}$/.test(value ?? "") ? value.slice(17) : null;
export function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) { crc ^= byte; for (let bit=0;bit<8;bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
export function sanitizeLogoPng(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > LOGO_MAX_BYTES || !buffer.subarray(0,8).equals(signature)) throw invalid();
  let offset=8, header=null, ended=false, compressed=[], idatEnded=false;
  const kept=[signature];
  while (offset < buffer.length) {
    if (offset + 12 > buffer.length) throw invalid();
    const length=buffer.readUInt32BE(offset), end=offset + length + 12;
    if (end > buffer.length) throw invalid();
    const type=buffer.toString("ascii",offset+4,offset+8), payload=buffer.subarray(offset+8,end-4);
    if (!/^[A-Za-z]{4}$/.test(type) || buffer.readUInt32BE(end-4) !== crc32(buffer.subarray(offset+4,end-4))) throw invalid();
    if (!header && type !== "IHDR") throw invalid();
    if (type === "IHDR") {
      if (header || length !== 13) throw invalid();
      const width=payload.readUInt32BE(0), height=payload.readUInt32BE(4), channels=payload[9] === 6 ? 4 : payload[9] === 2 ? 3 : 0;
      if (!width || !height || width>1024 || height>1024 || !channels || payload[8]!==8 || payload[10] || payload[11] || payload[12]) throw invalid();
      header={ width,height,channels }; kept.push(buffer.subarray(offset,end));
    } else if (type === "IDAT") {
      if (idatEnded) throw invalid(); compressed.push(payload); kept.push(buffer.subarray(offset,end));
    } else if (type === "IEND") {
      if (length || !compressed.length || end !== buffer.length) throw invalid();
      ended=true; kept.push(buffer.subarray(offset,end)); break;
    } else {
      if (compressed.length) idatEnded=true;
      // Sin animación ni chunks críticos desconocidos. Se eliminan metadatos y perfiles.
      if (type[0] === type[0].toUpperCase() || ["acTL","fcTL","fdAT"].includes(type)) throw invalid();
    }
    offset=end;
  }
  if (!ended) throw invalid();
  const stride=header.width*header.channels+1, expected=stride*header.height;
  let pixels;
  try { pixels=inflateSync(Buffer.concat(compressed), { maxOutputLength: expected }); } catch { throw invalid(); }
  if (pixels.length !== expected) throw invalid();
  for(let row=0;row<header.height;row++) if(pixels[row*stride]>4) throw invalid();
  const compressedPixels=deflateSync(pixels), body=Buffer.concat([Buffer.from("IDAT"),compressedPixels]);
  const chunk=Buffer.alloc(body.length+8);chunk.writeUInt32BE(compressedPixels.length);body.copy(chunk,4);chunk.writeUInt32BE(crc32(body),chunk.length-4);
  return Buffer.concat([signature,kept[1],chunk,kept.at(-1)]);
}
