// Sunrise / sunset for a given local date and position.
// "Almanac for Computers" (1990) algorithm, accurate to a minute or two.

const RAD = Math.PI / 180;

function dayOfYear(d) {
  const start = Date.UTC(d.getFullYear(), 0, 0);
  const day = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day - start) / 864e5);
}

function sameLocalDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function event(date, lat, lon, rising) {
  const N = dayOfYear(date);
  const lngHour = lon / 15;
  const t = N + ((rising ? 6 : 18) - lngHour) / 24;
  const M = 0.9856 * t - 3.289;
  let L = M + 1.916 * Math.sin(M * RAD) + 0.020 * Math.sin(2 * M * RAD) + 282.634;
  L = ((L % 360) + 360) % 360;
  let RA = Math.atan(0.91764 * Math.tan(L * RAD)) / RAD;
  RA = ((RA % 360) + 360) % 360;
  RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15;
  const sinDec = 0.39782 * Math.sin(L * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(90.833 * RAD) - sinDec * Math.sin(lat * RAD)) / (cosDec * Math.cos(lat * RAD));
  if (cosH > 1 || cosH < -1) return null; // polar night / midnight sun
  const H = (rising ? 360 - Math.acos(cosH) / RAD : Math.acos(cosH) / RAD) / 15;
  const T = H + RA - 0.06571 * t - 6.622;
  const UT = (((T - lngHour) % 24) + 24) % 24;

  let out = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) + UT * 3600e3);
  // The UTC calendar day can differ from the local one; nudge into the requested local day.
  for (let i = 0; i < 2 && !sameLocalDay(out, date); i++) {
    out = new Date(out.getTime() + (out < date ? 1 : -1) * 864e5);
  }
  return out;
}

export function sunTimes(date, lat, lon) {
  return { sunrise: event(date, lat, lon, true), sunset: event(date, lat, lon, false) };
}
