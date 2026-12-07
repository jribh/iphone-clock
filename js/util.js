export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Linear mix of two [r,g,b] colours. */
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Scale an [r,g,b] colour's intensity. */
export const scale = (c, k) => c.map((v) => v * k);

export const rgb = (c) => `rgb(${c.map((v) => Math.round(clamp(v, 0, 255))).join(',')})`;
export const triplet = (c) => c.map((v) => Math.round(clamp(v, 0, 255))).join(',');

/** Colour for a palette entry at night factor n (0 = day, 1 = night) and night brightness level. */
export const shade = (day, night, n, level) => mix(day, scale(night, level), n);

export const svg = (tag, attrs = {}) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
};

export const div = (cls, style) => {
  const el = document.createElement('div');
  if (cls) el.className = cls;
  if (style) el.style.cssText = style;
  return el;
};

/** Hours as displayed: 12h clock gives 1..12. */
export const displayHours = (h24, hour24) => (hour24 ? h24 : ((h24 + 11) % 12) + 1);
