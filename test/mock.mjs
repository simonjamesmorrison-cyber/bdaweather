import { shape } from '../functions/api/weather.js';
export function mockOM(nowMs) {
  const off = -4 * 3600; // Bermuda AST in Dec
  const local = new Date(nowMs + off * 1000);
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 86400000;
  const time = [], t = [], rh = [], pp = [], wc = [], ws = [], wd = [], uv = [];
  for (let i = 0; i < 17 * 24; i++) {
    const d = new Date(start + i * 3600000); const h = d.getUTCHours();
    time.push(d.toISOString().slice(0, 16));
    t.push(19 + 3 * Math.cos(2 * Math.PI * (h - 14) / 24) + Math.sin(i / 30));
    rh.push(70 + 10 * Math.sin(i / 7)); pp.push(Math.max(0, Math.round(30 + 30 * Math.sin(i / 11))));
    const codes = [0, 1, 2, 3, 61, 80, 95, 2, 1, 3]; wc.push(codes[Math.floor(i / 9) % codes.length]);
    ws.push(8 + 10 * Math.abs(Math.sin(i / 20))); wd.push((i * 7) % 360); uv.push(h > 8 && h < 16 ? 4 : 0);
  }
  const dtime = [], dmax = [], dmin = [], dpp = [], dws = [], dwd = [], sr = [], ss = [], duv = [], dwc = [];
  for (let k = 0; k < 17; k++) {
    const ymd = time[k * 24].slice(0, 10); dtime.push(ymd);
    const sl = t.slice(k * 24, k * 24 + 24); dmax.push(Math.max(...sl)); dmin.push(Math.min(...sl));
    dpp.push(Math.max(...pp.slice(k * 24, k * 24 + 24))); dws.push(Math.max(...ws.slice(k * 24, k * 24 + 24))); dwd.push(45 + k * 20);
    sr.push(ymd + 'T07:02'); ss.push(ymd + 'T17:21'); duv.push(4); dwc.push(3);
  }
  return { utc_offset_seconds: off,
    hourly: { time, temperature_2m: t, relative_humidity_2m: rh, precipitation_probability: pp, weather_code: wc, wind_speed_10m: ws, wind_direction_10m: wd, uv_index: uv },
    daily: { time: dtime, weather_code: dwc, temperature_2m_max: dmax, temperature_2m_min: dmin, precipitation_probability_max: dpp, wind_speed_10m_max: dws, wind_direction_10m_dominant: dwd, sunrise: sr, sunset: ss, uv_index_max: duv },
    current: { time: time[24 + local.getUTCHours()], temperature_2m: 20.4, relative_humidity_2m: 72, wind_speed_10m: 11, wind_direction_10m: 230, weather_code: 2 } };
}
const now = Date.now();
const metar = { clouds: [{ cover: 'BKN', base: 2500 }], temp: 20.6, dewp: 15.1, wdir: 240, wspd: 12, obsTime: Math.floor(now / 1000) - 1800 };
const out = shape(mockOM(now), metar, now);
for (const hr of [2, 9, 15, 21]) { // also check edge times
  const fake = Date.UTC(2026, 11, 4, hr + 4, 10); const o = shape(mockOM(fake), null, fake);
  console.log('local', hr, '->', o.baseDate, o.TPERIODS.map(p => p && p.label + ' ' + p.c).join(' | '), '| obs', o.OBS.source);
}
console.log(JSON.stringify({ OBS: out.OBS, TODAY: out.TODAY, P0: out.TPERIODS[0], D1: out.DAYS[0], EXT0: out.EXT[0], ext: out.EXT.length, hourly: out.hourly.length, NEXTDAY: out.NEXTDAY, parts: Object.keys(out.PARTS) }, null, 1));
import { writeFileSync } from 'fs'; writeFileSync(new URL('./wx.json', import.meta.url), JSON.stringify(out));
import { metarCond } from '../functions/api/weather.js';
console.log('metar', [
  metarCond({ clouds: [{ cover: 'FEW' }, { cover: 'BKN' }] }), metarCond({ clouds: [{ cover: 'SCT' }], wxString: 'VCSH' }),
  metarCond({ clouds: [{ cover: 'BKN' }], wxString: '-SHRA' }), metarCond({ clouds: [{ cover: 'CLR' }] }), metarCond({ wxString: 'TSRA' }), metarCond({})
].map((x) => JSON.stringify(x)).join(' '));
