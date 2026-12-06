// Cloudflare Pages Function: GET /api/weather
// Combines the Open-Meteo forecast (hourly + 16-day) with the latest METAR from
// L.F. Wade International Airport (TXKF) and returns it in the shape the page uses.
// Responses are cached at the edge for 15 minutes.

const LAT = 32.364;
const LON = -64.679;
const CACHE_SECONDS = 600;

const OPEN_METEO =
  'https://api.open-meteo.com/v1/forecast' +
  `?latitude=${LAT}&longitude=${LON}` +
  '&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,uv_index' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant,sunrise,sunset,uv_index_max' +
  '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code' +
  '&wind_speed_unit=kn&timezone=Atlantic%2FBermuda&forecast_days=16&past_days=1';

const METAR = 'https://aviationweather.gov/api/data/metar?ids=TXKF&format=json';
const UA = 'bdaweather.com test site (https://bdaweather.pages.dev)';

export async function onRequestGet(context) {
  const cache = caches.default;
  const key = new Request(new URL('/api/weather?v=3', context.request.url).toString(), { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) return hit;

  let body;
  let status = 200;
  try {
    body = await buildPayload();
  } catch (err) {
    status = 502;
    body = { error: 'Weather data is unavailable right now.', detail: String(err && err.message || err) };
  }
  const res = new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': status === 200 ? `public, max-age=${CACHE_SECONDS}` : 'no-store',
      'access-control-allow-origin': '*'
    }
  });
  if (status === 200) context.waitUntil(cache.put(key, res.clone()));
  return res;
}

// ---------- building the payload ----------

export async function buildPayload(fetcher = fetch, nowMs = Date.now()) {
  const [om, metar] = await Promise.all([
    fetcher(OPEN_METEO, { headers: { 'user-agent': UA } }).then((r) => {
      if (!r.ok) throw new Error('Open-Meteo HTTP ' + r.status);
      return r.json();
    }),
    fetcher(METAR, { headers: { 'user-agent': UA } }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  ]);
  return shape(om, Array.isArray(metar) ? metar[0] : null, nowMs);
}

const SEV = { sunny: 0, sunbreaks: 1, partly: 2, mostly: 3, rain: 4, storm: 5 };
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function condFor(code) {
  if (code == null) return 'partly';
  if (code === 0) return 'sunny';
  if (code === 1) return 'sunbreaks';
  if (code === 2) return 'partly';
  if (code === 3 || code === 45 || code === 48) return 'mostly';
  if (code >= 95) return 'storm';
  return 'rain'; // drizzle, rain, showers (51-86)
}

function textFor(cond, rain, night) {
  const base = {
    sunny: night ? 'Clear' : 'Sunny',
    sunbreaks: night ? 'Mainly clear' : 'Sunny periods',
    partly: night ? 'Partly cloudy' : 'Mix of sun and cloud',
    mostly: 'Mostly cloudy',
    rain: 'Showers',
    storm: 'Thunderstorms'
  }[cond];
  return rain >= 30 && cond !== 'rain' && cond !== 'storm' ? base + ', chance of showers' : base;
}

function shortText(cond, night) {
  return {
    sunny: night ? 'Clear' : 'Sunny',
    sunbreaks: night ? 'Partly cloudy' : 'Sunny periods',
    partly: night ? 'Partly cloudy' : 'Sun and cloud',
    mostly: 'Mostly cloudy',
    rain: 'Showers',
    storm: 'Thunderstorms'
  }[cond];
}

const dir16 = (deg) => (deg == null || isNaN(deg) ? '' : DIRS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16]);
const windStr = (kt, deg) => {
  const k = Math.round(kt || 0);
  if (k < 1) return 'Calm';
  const d = dir16(deg);
  return (d ? d + ' ' : '') + k + ' kt';
};
const mph = (kt) => Math.round((kt || 0) * 1.15078) + ' mph';
const toF = (c) => Math.round(c * 9 / 5 + 32);
const uvTxt = (uv) => (uv < 3 ? 'Low' : uv < 6 ? 'Moderate' : uv < 8 ? 'High' : uv < 11 ? 'Very high' : 'Extreme');
const clock = (h, m) => ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'am' : 'pm');
const isoClock = (iso) => { const t = iso.split('T')[1] || '00:00'; const [h, m] = t.split(':').map(Number); return clock(h, m); };
const parseDate = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const ymdOf = (dt) => dt.toISOString().slice(0, 10);
const label = (dt) => ({
  dow: DOW[dt.getUTCDay()],
  abbr: DOW[dt.getUTCDay()].slice(0, 3),
  num: String(dt.getUTCDate()),
  date: dt.getUTCDate() + ' ' + MON[dt.getUTCMonth()]
});
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

function aggregateCond(conds) {
  const cs = conds.filter(Boolean);
  if (!cs.length) return 'partly';
  if (cs.includes('storm')) return 'storm';
  if (cs.filter((c) => c === 'rain').length >= 2) return 'rain';
  const counts = {};
  cs.forEach((c) => { if (c !== 'rain') counts[c] = (counts[c] || 0) + 1; });
  const keys = Object.keys(counts);
  if (!keys.length) return 'rain';
  keys.sort((a, b) => counts[b] - counts[a] || SEV[b] - SEV[a]);
  return keys[0];
}

// Sky condition from the airport METAR: cloud layers plus present weather.
const COVER = { SKC: 0, CLR: 0, NSC: 0, NCD: 0, CAVOK: 0, FEW: 1, SCT: 2, BKN: 3, OVC: 4, OVX: 4, VV: 4 };
export function metarCond(m) {
  if (!m) return null;
  const wx = String(m.wxString || '');
  const near = /\bVC(SH|TS)/.test(wx);
  const here = wx.replace(/\bVC\w+/g, '');
  if (/TS/.test(here)) return { cond: 'storm', near: false };
  if (/(RA|DZ|SH|GR|GS)/.test(here)) return { cond: 'rain', near: false };
  let top = null;
  const layers = Array.isArray(m.clouds) ? m.clouds : [];
  layers.forEach((l) => { const c = COVER[String(l && l.cover || '').toUpperCase()]; if (c != null) top = Math.max(top == null ? 0 : top, c); });
  if (top == null && m.cover) top = COVER[String(m.cover).toUpperCase()];
  if (top == null) return null;
  return { cond: ['sunny', 'sunbreaks', 'partly', 'mostly', 'mostly'][top], near };
}
const nowText = (cond, night, near) => {
  const base = { sunny: night ? 'Clear' : 'Sunny', sunbreaks: night ? 'Mainly clear' : 'Sunny periods', partly: 'Partly cloudy', mostly: 'Mostly cloudy', rain: 'Showers', storm: 'Thunderstorms' }[cond];
  return near ? base + ', showers nearby' : base;
};

export function shape(om, metar, nowMs) {
  const offset = (om.utc_offset_seconds || -3 * 3600) * 1000;
  const local = new Date(nowMs + offset); // read with UTC getters
  const localHour = local.getUTCHours();
  // The forecast "day" runs from 6 am to 6 am, matching the page's late-night period.
  const base = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - (localHour < 6 ? 86400000 : 0));
  const baseYmd = ymdOf(base);

  const ht = om.hourly.time;
  const h0 = ht.indexOf(baseYmd + 'T00:00');
  if (h0 < 0) throw new Error('Forecast does not cover ' + baseYmd);
  const H = om.hourly;
  const hours = [];
  for (let i = h0; i < ht.length; i++) {
    const t = H.temperature_2m[i];
    if (t == null) break;
    hours.push({
      raw: t,
      c: Math.round(t),
      f: toF(t),
      cond: condFor(H.weather_code[i]),
      rain: Math.round(H.precipitation_probability[i] ?? 0),
      kt: H.wind_speed_10m[i] ?? 0,
      dir: H.wind_direction_10m[i],
      hum: H.relative_humidity_2m[i] ?? 0,
      uv: H.uv_index ? (H.uv_index[i] ?? 0) : 0
    });
  }
  const hourly = hours.map((h) => ({ c: h.c, f: h.f, cond: h.cond, rain: h.rain, wind: windStr(h.kt, h.dir) }));

  const SPANS = [[6, 12, 'morning'], [12, 18, 'day'], [18, 22, 'evening'], [22, 30, 'night']];
  const period = (dayOff, p, todayLabels) => {
    const [a, b, tod] = SPANS[p];
    const hs = hours.slice(dayOff * 24 + a, dayOff * 24 + b);
    if (!hs.length) return null;
    const temps = hs.map((h) => h.raw);
    const t = p === 1 ? Math.max(...temps) : p === 3 ? Math.min(...temps) : mean(temps);
    const cond = aggregateCond(hs.map((h) => h.cond));
    const rain = Math.max(...hs.map((h) => h.rain));
    const kt = mean(hs.map((h) => h.kt));
    const mid = hs[Math.floor(hs.length / 2)];
    const uv = Math.round(Math.max(...hs.map((h) => h.uv)));
    const night = tod === 'evening' || tod === 'night';
    return {
      id: 'p' + p,
      label: todayLabels ? ['This morning', 'This afternoon', 'This evening', 'Late night'][p] : ['Morning', 'Afternoon', 'Evening', 'Late night'][p],
      cond,
      text: todayLabels ? textFor(cond, rain, night) : shortText(cond, night),
      c: Math.round(t), f: toF(t), rain,
      wind: windStr(kt, mid.dir), mph: mph(kt),
      hum: Math.round(mean(hs.map((h) => h.hum))),
      uv: String(uv), uvTxt: uvTxt(uv),
      tod, span: [a, b]
    };
  };

  const D = om.daily;
  const d0 = D.time.indexOf(baseYmd);
  if (d0 < 0) throw new Error('Daily forecast does not cover ' + baseYmd);
  const day = (k, id) => {
    const i = d0 + k;
    if (i >= D.time.length) return null;
    const dt = parseDate(D.time[i]);
    const hs = hours.slice(k * 24 + 7, k * 24 + 19);
    const cond = hs.length ? aggregateCond(hs.map((h) => h.cond)) : condFor(D.weather_code[i]);
    const rain = Math.round(D.precipitation_probability_max[i] ?? 0);
    const hi = D.temperature_2m_max[i], lo = D.temperature_2m_min[i];
    const uv = Math.round(D.uv_index_max ? (D.uv_index_max[i] ?? 0) : 0);
    const L = label(dt);
    const dayHours = hours.slice(k * 24, k * 24 + 24);
    return {
      id, dow: L.dow, abbr: L.abbr, short: k === 0 ? 'Today' : L.abbr, num: L.num, date: L.date,
      cond, text: textFor(cond, rain, false),
      hi: Math.round(hi), lo: Math.round(lo), hiF: toF(hi), loF: toF(lo),
      rain,
      wind: windStr(D.wind_speed_10m_max[i], D.wind_direction_10m_dominant[i]),
      mph: mph(D.wind_speed_10m_max[i]),
      hum: Math.round(mean(dayHours.map((h) => h.hum))),
      uv: String(uv), uvTxt: uvTxt(uv),
      rise: isoClock(D.sunrise[i]), set: isoClock(D.sunset[i])
    };
  };

  const TODAY = day(0, 'today');
  const DAYS = [1, 2, 3, 4].map((k) => day(k, 'd' + k)).filter(Boolean);
  const EXT = [];
  for (let k = 5; k < 14; k++) {
    const d = day(k, 'x' + k);
    if (d) EXT.push({ short: d.abbr, date: d.date, cond: d.cond, text: d.text, hi: d.hi, lo: d.lo, hiF: d.hiF, loF: d.loF, rain: d.rain, wind: d.wind });
  }
  const TPERIODS = [0, 1, 2, 3].map((p) => period(0, p, true));
  const PARTS = {};
  DAYS.forEach((d, idx) => { PARTS[d.id] = [0, 1, 2, 3].map((p) => period(idx + 1, p, false)).filter(Boolean); });

  const NEXTDAY = {};
  ['today', 'd1', 'd2', 'd3', 'd4'].forEach((id, k) => {
    const i = d0 + k + 1;
    if (i < D.time.length) { const L = label(parseDate(D.time[i])); NEXTDAY[id] = L.abbr + ' ' + L.date; }
  });

  // Current conditions: airport METAR when fresh (under 3 hours old), otherwise the model's current values.
  let OBS = null;
  if (metar && typeof metar.temp === 'number' && metar.obsTime && nowMs / 1000 - metar.obsTime < 3 * 3600) {
    const t = metar.temp, td = typeof metar.dewp === 'number' ? metar.dewp : null;
    const hum = td == null ? null : Math.round(100 * Math.exp((17.625 * td) / (243.04 + td)) / Math.exp((17.625 * t) / (243.04 + t)));
    const obsLocal = new Date(metar.obsTime * 1000 + offset);
    const wdir = typeof metar.wdir === 'number' ? metar.wdir : null;
    OBS = {
      c: Math.round(t), f: toF(t), hum: hum ?? Math.round(om.current?.relative_humidity_2m ?? 0),
      wind: windStr(metar.wspd, wdir), mph: mph(metar.wspd),
      time: clock(obsLocal.getUTCHours(), obsLocal.getUTCMinutes()),
      ms: metar.obsTime * 1000,
      source: 'L.F. Wade International Airport'
    };
    const mc = metarCond(metar);
    if (mc) { OBS.cond = mc.cond; OBS.near = mc.near; }
  }
  if (!OBS && om.current) {
    const cu = om.current;
    const [hh, mm] = (cu.time.split('T')[1] || '00:00').split(':').map(Number);
    OBS = {
      c: Math.round(cu.temperature_2m), f: toF(cu.temperature_2m), hum: Math.round(cu.relative_humidity_2m),
      wind: windStr(cu.wind_speed_10m, cu.wind_direction_10m), mph: mph(cu.wind_speed_10m),
      time: clock(hh, mm), source: 'model estimate',
      cond: condFor(cu.weather_code)
    };
  }
  if (OBS && OBS.cond) {
    const rise = D.sunrise[d0] ? D.sunrise[d0].split('T')[1] : '06:30';
    const set = D.sunset[d0] ? D.sunset[d0].split('T')[1] : '18:00';
    const hm = String(localHour).padStart(2, '0') + ':' + String(local.getUTCMinutes()).padStart(2, '0');
    OBS.text = nowText(OBS.cond, hm < rise || hm >= set, OBS.near);
  }

  return {
    generated: new Date(nowMs).toISOString(),
    generatedMs: nowMs,
    updated: clock(localHour, local.getUTCMinutes()),
    baseDate: baseYmd,
    OBS, TODAY, TPERIODS, DAYS, PARTS, EXT, NEXTDAY, hourly,
    attribution: 'Forecast: Open-Meteo (CC BY 4.0). Observations: NOAA Aviation Weather Center, station TXKF.'
  };
}
