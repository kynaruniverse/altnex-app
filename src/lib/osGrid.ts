export function osGridToLatLon(easting: number, northing: number): [number, number] {
  const a = 6377563.396, b = 6356256.909, F0 = 0.9996012717;
  const lat0 = (49.0 * Math.PI) / 180, lon0 = (-2.0 * Math.PI) / 180;
  const N0 = -100000, E0 = 400000;
  const e2 = 1 - (b * b) / (a * a);
  const n = (a - b) / (a + b), n2 = n * n, n3 = n2 * n;

  let lat = lat0, M = 0;
  for (let i = 0; i < 100; i++) {
    lat = (northing - N0 - M) / (a * F0) + lat;
    const Ma = (1 + n + 1.25 * n2 + 1.25 * n3) * (lat - lat0);
    const Mb = (3 * n + 3 * n2 + 2.625 * n3) * Math.sin(lat - lat0) * Math.cos(lat + lat0);
    const Mc = (1.875 * n2 + 1.875 * n3) * Math.sin(2 * (lat - lat0)) * Math.cos(2 * (lat + lat0));
    const Md = (35 / 24) * n3 * Math.sin(3 * (lat - lat0)) * Math.cos(3 * (lat + lat0));
    M = b * F0 * (Ma - Mb + Mc - Md);
    if (Math.abs(northing - N0 - M) < 0.001) break;
  }

  const cL = Math.cos(lat), sL = Math.sin(lat);
  const nu = (a * F0) / Math.sqrt(1 - e2 * sL * sL);
  const rho = (a * F0 * (1 - e2)) / Math.pow(1 - e2 * sL * sL, 1.5);
  const eta2 = nu / rho - 1;
  const tL = Math.tan(lat), t2 = tL * tL, t4 = t2 * t2, t6 = t4 * t2;
  const sec = 1 / cL, nu3 = nu ** 3, nu5 = nu ** 5, nu7 = nu ** 7;
  const VII = tL / (2 * rho * nu);
  const VIII = (tL / (24 * rho * nu3)) * (5 + 3 * t2 + eta2 - 9 * t2 * eta2);
  const IX = (tL / (720 * rho * nu5)) * (61 + 90 * t2 + 45 * t4);
  const X = sec / nu;
  const XI = (sec / (6 * nu3)) * (nu / rho + 2 * t2);
  const XII = (sec / (120 * nu5)) * (5 + 28 * t2 + 24 * t4);
  const XIIA = (sec / (5040 * nu7)) * (61 + 662 * t2 + 1320 * t4 + 720 * t6);

  const dE = easting - E0;
  const latO = lat - VII * dE ** 2 + VIII * dE ** 4 - IX * dE ** 6;
  const lonO = lon0 + X * dE - XI * dE ** 3 + XII * dE ** 5 - XIIA * dE ** 7;

  // Helmert OSGB36 → WGS84 (~5 m accuracy)
  const tx = 446.448, ty = -125.157, tz = 542.060;
  const rx = (0.1502 / 3600) * Math.PI / 180;
  const ry = (0.2470 / 3600) * Math.PI / 180;
  const rz = (0.8421 / 3600) * Math.PI / 180;
  const s = -20.4894e-6;
  const sLO = Math.sin(latO), cLO = Math.cos(latO), sNo = Math.sin(lonO), cNo = Math.cos(lonO);
  const aO = 6377563.396, e2O = 1 - (6356256.909 ** 2) / (6377563.396 ** 2);
  const v = aO / Math.sqrt(1 - e2O * sLO * sLO);
  const x = v * cLO * cNo, y = v * cLO * sNo, z = (1 - e2O) * v * sLO;
  const x2 = tx + x * (1 + s) - y * rz + z * ry;
  const y2 = ty + x * rz + y * (1 + s) - z * rx;
  const z2 = tz - x * ry + y * rx + z * (1 + s);

  const aW = 6378137.0, e2W = 1 - (6356752.314245 ** 2) / (6378137.0 ** 2);
  const p = Math.sqrt(x2 * x2 + y2 * y2);
  let latW = Math.atan2(z2, p * (1 - e2W));
  for (let i = 0; i < 5; i++) {
    const vW = aW / Math.sqrt(1 - e2W * Math.sin(latW) ** 2);
    latW = Math.atan2(z2 + e2W * vW * Math.sin(latW), p);
  }
  const lonW = Math.atan2(y2, x2);
  return [(latW * 180) / Math.PI, (lonW * 180) / Math.PI];
}

export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180, p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function detectAndConvertCoords(x: number, y: number): [number, number] {
  // GeoJSON WGS84 uses [lon, lat] with |lon|<=180 and |lat|<=90.
  // OS Grid uses [easting, northing] with easting 0-700000 and northing 0-1300000.
  const looksLikeWGS84 = Math.abs(x) <= 180 && Math.abs(y) <= 90;
  if (looksLikeWGS84) return [y, x];
  return osGridToLatLon(x, y);
}