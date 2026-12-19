const TINY_JPEG_B64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

// Matches OS Grid 545200, 258300 (P1 in samplePremises) — so the sample photo auto-matches if the THP sample is loaded
export const SAMPLE_PHOTO_LAT = 52.2053;
export const SAMPLE_PHOTO_LON = 0.1218;

function buildExifApp1(lat: number, lon: number): Uint8Array {
  function toDMS(val: number): [number, number, number] {
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = (minFloat - min) * 60;
    return [deg, min, Math.round(sec * 10000) / 10000];
  }
  const latDMS = toDMS(lat);
  const lonDMS = toDMS(lon);

  const buf = new ArrayBuffer(128);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);

  // TIFF header
  u8[0] = 0x49; u8[1] = 0x49; // "II" little-endian
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true); // IFD0 at offset 8

  // IFD0: 1 entry — GPSInfoIFDPointer (0x8825) -> offset 26
  dv.setUint16(8, 1, true);
  dv.setUint16(10, 0x8825, true);
  dv.setUint16(12, 4, true); // LONG
  dv.setUint32(14, 1, true);
  dv.setUint32(18, 26, true);
  dv.setUint32(22, 0, true); // next IFD

  // GPS IFD at 26: 4 entries
  dv.setUint16(26, 4, true);
  // GPSLatitudeRef (1): ASCII "N"/"S"
  dv.setUint16(28, 1, true);
  dv.setUint16(30, 2, true);
  dv.setUint32(32, 2, true);
  u8[36] = lat >= 0 ? 0x4E : 0x53; u8[37] = 0;

  // GPSLatitude (2): 3 RATIONALs at offset 80
  dv.setUint16(40, 2, true);
  dv.setUint16(42, 5, true);
  dv.setUint32(44, 3, true);
  dv.setUint32(48, 80, true);

  // GPSLongitudeRef (3): ASCII "E"/"W"
  dv.setUint16(52, 3, true);
  dv.setUint16(54, 2, true);
  dv.setUint32(56, 2, true);
  u8[60] = lon >= 0 ? 0x45 : 0x57; u8[61] = 0;

  // GPSLongitude (4): 3 RATIONALs at offset 104
  dv.setUint16(64, 4, true);
  dv.setUint16(66, 5, true);
  dv.setUint32(68, 3, true);
  dv.setUint32(72, 104, true);

  dv.setUint32(76, 0, true); // next IFD

  const writeRat = (o: number, num: number, den: number) => {
    dv.setUint32(o, num, true);
    dv.setUint32(o + 4, den, true);
  };
  writeRat(80, latDMS[0], 1);
  writeRat(88, latDMS[1], 1);
  writeRat(96, Math.round(latDMS[2] * 10000), 10000);
  writeRat(104, lonDMS[0], 1);
  writeRat(112, lonDMS[1], 1);
  writeRat(120, Math.round(lonDMS[2] * 10000), 10000);

  const exifHeader = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"
  const app1Len = 2 + exifHeader.length + buf.byteLength;
  const app1 = new Uint8Array(2 + app1Len);
  app1[0] = 0xFF; app1[1] = 0xE1;
  app1[2] = (app1Len >> 8) & 0xFF;
  app1[3] = app1Len & 0xFF;
  app1.set(exifHeader, 4);
  app1.set(u8, 10);
  return app1;
}

export async function createSampleGeotaggedPhoto(
  lat: number = SAMPLE_PHOTO_LAT,
  lon: number = SAMPLE_PHOTO_LON
): Promise<File> {
  const bin = atob(TINY_JPEG_B64);
  const base = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) base[i] = bin.charCodeAt(i);
  const app1 = buildExifApp1(lat, lon);
  const out = new Uint8Array(2 + app1.length + (base.length - 2));
  out.set(base.slice(0, 2), 0);
  out.set(app1, 2);
  out.set(base.slice(2), 2 + app1.length);
  return new File([out], "SAMPLE_GPS_PHOTO.jpg", { type: "image/jpeg" });
}

export function createSampleSorBase64(): string {
  function concat(...arrays: Uint8Array[]): Uint8Array {
    const total = arrays.reduce((s, a) => s + a.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const a of arrays) { out.set(a, off); off += a.length; }
    return out;
  }
  function makeBlock(id: string, payload: Uint8Array): Uint8Array {
    const out = new Uint8Array(6 + payload.length);
    out[0] = id.charCodeAt(0);
    out[1] = id.charCodeAt(1);
    new DataView(out.buffer).setUint32(2, payload.length, false);
    out.set(payload, 6);
    return out;
  }

  const ma = makeBlock("Ma", new Uint8Array([0, 0, 0, 0]));

  const fxBuf = new ArrayBuffer(20);
  const fxView = new DataView(fxBuf);
  fxView.setUint16(0, 13100, false); // 1310 nm
  fxView.setUint16(2, 30, false);    // 30 ns
  fxView.setFloat32(4, 500.0, false);
  fxView.setFloat32(8, 10.0, false);
  fxView.setUint32(12, 25000, false);
  fxView.setFloat32(16, 1.468, false);
  const fx = makeBlock("Fx", new Uint8Array(fxBuf));

  const keBuf = new ArrayBuffer(4 + 3 * 16);
  const keView = new DataView(keBuf);
  keView.setUint32(0, 3, false);
  const setEvent = (idx: number, num: number, type: number, dist: number, loss: number, refl: number) => {
    const o = 4 + idx * 16;
    keView.setUint16(o, num, false);
    keView.setUint16(o + 2, type, false);
    keView.setFloat32(o + 4, dist, false);
    keView.setFloat32(o + 8, loss, false);
    keView.setFloat32(o + 12, refl, false);
  };
  // Event 1: fusion splice PASS (0.04 dB)
  setEvent(0, 1, 1, 120.0, 0.04, -75.0);
  // Event 2: fusion splice FAIL (0.14 dB > 0.10 dB)
  setEvent(1, 2, 1, 240.0, 0.14, -75.0);
  // Event 3: connector PASS (0.22 dB, return loss 55 dB)
  setEvent(2, 3, 0, 420.5, 0.22, -55.0);
  const ke = makeBlock("Ke", new Uint8Array(keBuf));

  const full = concat(ma, fx, ke);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < full.length; i += chunk) {
    binary += String.fromCharCode(...full.subarray(i, i + chunk));
  }
  return btoa(binary);
}