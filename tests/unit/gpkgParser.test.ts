import { describe, it, expect } from "vitest";
import {
  stripLayerUuid,
  classifyLayerName,
  parseWkbGeometry,
  parseGeoPackageBlob,
} from "@/lib/gpkgParser";

function wkbPoint(x: number, y: number): Uint8Array {
  const buf = new ArrayBuffer(21);
  const dv = new DataView(buf);
  dv.setUint8(0, 1);
  dv.setUint32(1, 1, true);
  dv.setFloat64(5, x, true);
  dv.setFloat64(13, y, true);
  return new Uint8Array(buf);
}

function wkbLine(coords: [number, number][]): Uint8Array {
  const size = 1 + 4 + 4 + coords.length * 16;
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  dv.setUint8(0, 1);
  dv.setUint32(1, 2, true);
  dv.setUint32(5, coords.length, true);
  let off = 9;
  for (const [x, y] of coords) {
    dv.setFloat64(off, x, true);
    dv.setFloat64(off + 8, y, true);
    off += 16;
  }
  return new Uint8Array(buf);
}

function wkbPolygon(ring: [number, number][]): Uint8Array {
  const size = 1 + 4 + 4 + 4 + ring.length * 16;
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  dv.setUint8(0, 1);
  dv.setUint32(1, 3, true);
  dv.setUint32(5, 1, true);
  dv.setUint32(9, ring.length, true);
  let off = 13;
  for (const [x, y] of ring) {
    dv.setFloat64(off, x, true);
    dv.setFloat64(off + 8, y, true);
    off += 16;
  }
  return new Uint8Array(buf);
}

function gpkgBlob(wkb: Uint8Array, opts: { envelope?: boolean; srsId?: number } = {}): Uint8Array {
  const headerLen = opts.envelope ? 40 : 8;
  const out = new Uint8Array(headerLen + wkb.length);
  out[0] = 0x47;
  out[1] = 0x50;
  out[2] = 0;
  out[3] = opts.envelope ? 0x03 : 0x01;
  const dv = new DataView(out.buffer);
  dv.setInt32(4, opts.srsId ?? 27700, true);
  out.set(wkb, headerLen);
  return out;
}

describe("gpkgParser", () => {
  it("stripLayerUuid removes the trailing uuid", () => {
    expect(stripLayerUuid("DISTRIBUTION_POINTS_TELECOM_PREMISE_652799b2_ee4a_4e6b_9de9_a45d940c1813"))
      .toBe("DISTRIBUTION_POINTS_TELECOM_PREMISE");
    expect(stripLayerUuid("BLOCKAGES_75dcb8c7_09a9_408a_9073_6daded21e4a3")).toBe("BLOCKAGES");
  });

  it("classifyLayerName maps known layers and falls back to other", () => {
    const a = classifyLayerName("FIBER_CABLE_28526903_65b5_4a0a_9be1_9a1e2d51ac48");
    expect(a.prefix).toBe("FIBER_CABLE");
    expect(a.info.kind).toBe("cable");
    expect(a.info.defaultSelected).toBe(true);
    const b = classifyLayerName("UNKNOWN_LAYER_11111111_2222_3333_4444_555555555555");
    expect(b.info.kind).toBe("other");
    expect(b.info.defaultSelected).toBe(false);
  });

  it("parseWkbGeometry reads Point", () => {
    const res = parseWkbGeometry(wkbPoint(545200, 258300));
    expect(res).not.toBeNull();
    expect(res!.geometry.type).toBe("Point");
    expect(res!.geometry.coordinates).toEqual([545200, 258300]);
  });

  it("parseWkbGeometry reads LineString and Polygon", () => {
    const line = parseWkbGeometry(wkbLine([[0, 0], [10, 10], [20, 5]]));
    expect(line!.geometry.type).toBe("LineString");
    expect((line!.geometry.coordinates as number[][]).length).toBe(3);
    const poly = parseWkbGeometry(wkbPolygon([[0, 0], [10, 0], [10, 10], [0, 0]]));
    expect(poly!.geometry.type).toBe("Polygon");
    const rings = poly!.geometry.coordinates as number[][][];
    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(4);
  });

  it("parseGeoPackageBlob reads header without envelope", () => {
    const blob = gpkgBlob(wkbPoint(545200, 258300), { envelope: false, srsId: 27700 });
    const res = parseGeoPackageBlob(blob);
    expect(res).not.toBeNull();
    expect(res!.srs_id).toBe(27700);
    expect(res!.geometry.type).toBe("Point");
    expect(res!.geometry.coordinates).toEqual([545200, 258300]);
  });

  it("parseGeoPackageBlob skips XY envelope before WKB", () => {
    const blob = gpkgBlob(wkbPoint(123, 456), { envelope: true, srsId: 27700 });
    const res = parseGeoPackageBlob(blob);
    expect(res).not.toBeNull();
    expect(res!.geometry.coordinates).toEqual([123, 456]);
  });
});