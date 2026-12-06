#!/usr/bin/env python3
"""Build public/index.html from the design source (src/Main.dc.html).

The design file is the canvas artboard: an HTML template with {{holes}}, <sc-for>/<sc-if>
blocks and a `class Component extends DCLogic` script. This script:
  1. wires the component to live data (window.WX, loaded from /api/weather),
  2. wraps the template in a tiny React renderer so it runs as a normal web page.
Run:  python3 build.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).parent
src = (ROOT / 'src/Main.dc.html').read_text()

# Nav links point at canvas artboards; on the site they go to weather.bm until those pages exist.
NAV = {
    'Forecast.dc.html': 'https://weather.bm/forecastPublicExtended.asp',
    'Marine.dc.html': 'https://weather.bm/marineforecast.asp',
    'Tropical.dc.html': 'https://weather.bm/tropical.asp',
    'Radar.dc.html': 'https://weather.bm/graphics.asp',
    'Climate.dc.html': 'https://weather.bm/climate.asp',
    'Warnings.dc.html': 'https://weather.bm/currentwarnings.asp',
}
for k, v in NAV.items():
    src = src.replace('href="%s"' % k, 'href="%s"' % v)

helmet = re.search(r'<helmet>(.*?)</helmet>', src, re.S).group(1)
xdc = re.search(r'<x-dc>(.*?)</x-dc>', src, re.S).group(1)
xdc = re.sub(r'<helmet>.*?</helmet>', '', xdc, flags=re.S).strip()
script = re.search(r'<script type="text/x-dc" data-dc-script[^>]*>(.*?)</script>', src, re.S).group(1)
link = re.search(r'<link[^>]+>', helmet).group(0)
css = re.search(r'<style>(.*?)</style>', helmet, re.S).group(1)


def rep(text, old, new, count=1):
    n = text.count(old)
    if n != count:
        raise SystemExit('Patch failed (%d matches, expected %d): %s' % (n, count, old[:90]))
    return text.replace(old, new)


# ---------- live-data patches to the component ----------
s = script
s = rep(s, '    const H = now.h;\n', "    const H = now.h;\n    const W = (typeof window !== 'undefined' && window.WX) || null;\n")
s = rep(s, '    const OBS = {', '    const OBS = (W && W.OBS) || {')
s = rep(s, '    const TODAY = {', '    const TODAY = (W && W.TODAY) || {')
s = rep(s, '    const TPERIODS = [', '    const TPERIODS = (W && W.TPERIODS && W.TPERIODS.every(Boolean) && W.TPERIODS) || [')
s = rep(s, '    const DAYS = [', '    const DAYS = (W && W.DAYS && W.DAYS.length === 4 && W.DAYS) || [')
s = rep(s, '    const EXT = [', '    const EXT = (W && W.EXT) || [')
s = rep(s, '    const futureParts = (d) => {\n', '    const futureParts = (d) => {\n      if (W && W.PARTS && W.PARTS[d.id] && W.PARTS[d.id].length === 4) return W.PARTS[d.id];\n')
# Real hourly values in hour by hour (and the mobile day pages)
s = rep(s, '    const makeHours = (hi, lo, condAt, rainAt, windAt, start, hl, nextDay) => {\n      const out = [];\n',
        '    const makeHours = (hi, lo, condAt, rainAt, windAt, start, hl, nextDay, dayOff) => {\n      const out = [];\n'
        '      const HR = (W && W.hourly) ? W.hourly.slice((dayOff || 0) * 24) : null;\n'
        '      if (HR) { const oc = condAt, ow = windAt; condAt = (hh) => (HR[hh] ? HR[hh].cond : oc(hh)); windAt = (hh) => (HR[hh] ? HR[hh].wind : ow(hh)); }\n')
s = rep(s, '        const c = Math.round(lo + (hi - lo) * frac);\n',
        '        const R = HR ? HR[hh] : null;\n        const c = R ? R.c : Math.round(lo + (hi - lo) * frac);\n')
s = rep(s, '        let rain = rainAt(hh) + (h24 >= 12 && h24 < 18 ? 10 : 0) - (h24 < 6 || h24 >= 22 ? 10 : 0);\n',
        '        let rain = R ? R.rain : rainAt(hh) + (h24 >= 12 && h24 < 18 ? 10 : 0) - (h24 < 6 || h24 >= 22 ? 10 : 0);\n')
s = rep(s, "t: hourLabel(h24), temp: deg(c), rain:", "t: hourLabel(h24), temp: deg(c, R ? R.f : null), rain:")
s = rep(s, "', ' + deg(c) + ', rain '", "', ' + deg(c, R ? R.f : null) + ', rain '")
s = rep(s, ", Hx, P ? P.span : null, NEXTDAY.today)", ", Hx, P ? P.span : null, NEXTDAY.today, 0)")
s = rep(s, ", 6, P ? P.span : null, NEXTDAY[D.id])", ", 6, P ? P.span : null, NEXTDAY[D.id], +D.id.slice(1))")
s = rep(s, ", 6, null, NEXTDAY[sd.id])", ", 6, null, NEXTDAY[sd.id], +sd.id.slice(1))")
# Dates and labels that were written for the 21 Oct sample
s = rep(s, "'Today and tonight · Wednesday 21 Oct'", "'Today and tonight · ' + TODAY.dow + ' ' + TODAY.date")
s = rep(s, "meta: 'Forecast issued 5:30 am Wednesday'", "meta: W ? 'Forecast updated ' + W.updated : 'Forecast issued 5:30 am Wednesday'")
s = rep(s, "meta: 'Forecast issued 5:30 am',", "meta: W ? 'Forecast updated ' + W.updated : 'Forecast issued 5:30 am',")
s = rep(s, "'Observed ' + OBS.time + ', L.F. Wade International Airport'",
        "'Observed ' + OBS.time + ', ' + (OBS.source === 'model estimate' ? 'model estimate' : 'L.F. Wade International Airport')")
s = rep(s, "    const NEXTDAY = {", "    const NEXTDAY = (W && W.NEXTDAY) || {")
s = rep(s, "[{ short: 'Wed', date: '21 Oct', cond: TODAY.cond, text: 'Mix of sun and cloud, chance of showers',",
        "[{ short: TODAY.abbr, date: TODAY.date, cond: TODAY.cond, text: TODAY.text || 'Mix of sun and cloud, chance of showers',")
s = rep(s, "temp: deg(P.c), cond: P.text", "temp: deg(P.c, P.f), cond: P.text")
# Data source note
s = rep(s, "      accent: accent,\n", "      accent: accent,\n      dataNote: W ? 'Live data · Updated ' + W.updated + ' · Forecast: Open-Meteo · Obs: aviationweather.gov' : 'Sample data · Live feed unavailable',\n")
if '21 Oct' in s.split('const EXT')[0].split('// BWS public forecast')[1].split('const ICONS')[1]:
    raise SystemExit('A hard-coded 21 Oct label remains in the component')

# ---------- template patches ----------
x = xdc
x = rep(x, '<span>14-day forecast</span></button>\n</div>',
        '<span>14-day forecast</span></button>\n<span class="datanote" style="margin-left: auto; font-size: 12px; font-weight: 500; opacity: .85; text-shadow: 0 1px 8px rgba(4,12,32,.6)">{{dataNote}}</span>\n</div>')

page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>bdaweather</title>
<meta name="description" content="Live weather for Bermuda.">
<meta name="theme-color" content="#081A3A">
{link}
<style>
:root{{--ground:#081A3A;--ink:#FFFFFF;--pink:#F7A8C4;color-scheme:dark}}
html,body{{margin:0;background:var(--ground);color:var(--ink)}}
body{{font-family:"DM Sans",system-ui,sans-serif}}
{css}
.datanote{{display:inline}}
/* Live site: main menu hidden for now */
.mainnav,.burger{{display:none!important}}
@media (max-width:760px){{.datanote{{flex:1 1 100%;margin-left:0!important;padding-bottom:6px}}}}
.pv{{position:fixed;left:calc(10px + env(safe-area-inset-left,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:40;font:500 13px "DM Sans",system-ui,sans-serif;color:#0B2447}}
.pv>button{{width:36px;height:36px;display:flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.82);color:#0B2447;box-shadow:0 6px 18px rgba(0,0,0,.3);cursor:pointer;opacity:.75}}
.pv>button:hover,.pv>button[aria-expanded="true"]{{opacity:1}}
@media (max-width:760px){{.pv{{display:none}}}}
.pv-panel{{position:absolute;left:0;bottom:48px;width:220px;padding:14px;border-radius:16px;background:#fff;box-shadow:0 16px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:10px}}
.pv-panel label{{display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#46526B}}
.pv-panel select{{min-height:36px;border:1px solid #C9CFDA;border-radius:10px;padding:0 8px;font:500 14px "DM Sans",system-ui,sans-serif;color:#0B2447;background:#fff;color-scheme:light}}
.pv-panel .chk{{flex-direction:row;align-items:center;gap:8px}}
.boot{{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font:700 14px "DM Sans",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#FFD3E1}}
</style>
</head>
<body>
<div id="app"><div class="boot">bdaweather.com</div></div>
<template id="tpl">{x}</template>

<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>
(function () {{
  const H = React.createElement;
  const EV = {{ onclick: 'onClick', onwheel: 'onWheel', onpointerdown: 'onPointerDown', onpointermove: 'onPointerMove', onpointerup: 'onPointerUp', onpointerleave: 'onPointerLeave', onchange: 'onChange', onkeydown: 'onKeyDown' }};
  const VOID = {{ img: 1, input: 1, br: 1, hr: 1, meta: 1, link: 1 }};
  const ONE = /^\\s*\\{{\\{{\\s*([^}}]+?)\\s*\\}}\\}}\\s*$/;
  const ANY = /\\{{\\{{\\s*([^}}]+?)\\s*\\}}\\}}/g;
  function look(scope, path) {{
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\\d+(\\.\\d+)?$/.test(path)) return +path;
    let v = scope;
    for (const k of path.split('.')) {{ if (v == null) return undefined; v = v[k]; }}
    return v;
  }}
  function val(str, scope) {{
    const m = str.match(ONE);
    if (m) return look(scope, m[1]);
    if (str.indexOf('{{{{') < 0) return str;
    return str.replace(ANY, (_, p) => {{ const v = look(scope, p); return v == null ? '' : String(v); }});
  }}
  const camel = (t) => t.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  function styleObj(str) {{
    const o = {{}};
    String(str || '').split(';').forEach((d) => {{
      const i = d.indexOf(':'); if (i < 0) return;
      let k = d.slice(0, i).trim(); const v = d.slice(i + 1).trim(); if (!k) return;
      if (k.startsWith('--')) {{ o[k] = v; return; }}
      if (k.startsWith('-webkit-')) {{ const r = camel(k.slice(8)); k = 'Webkit' + r.charAt(0).toUpperCase() + r.slice(1); }}
      else k = camel(k);
      o[k] = v;
    }});
    return o;
  }}
  function kids(node, scope) {{
    const out = [];
    node.childNodes.forEach((c, i) => {{ const r = build(c, scope, i); if (r !== null && r !== undefined && r !== false) out.push(r); }});
    return out;
  }}
  function build(node, scope, key) {{
    if (node.nodeType === 3) {{
      const t = node.nodeValue;
      if (!t.trim() && t.indexOf('\\n') >= 0) return null;
      return t.indexOf('{{{{') >= 0 ? val(t, scope) : t;
    }}
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    if (tag === 'sc-for') {{
      const list = val(node.getAttribute('list') || '', scope) || [];
      const as = node.getAttribute('as') || 'item';
      return list.map((it, i) => {{ const sc = Object.create(scope); sc[as] = it; sc.$index = i; return H(React.Fragment, {{ key: i }}, ...kids(node, sc)); }});
    }}
    if (tag === 'sc-if') {{
      return val(node.getAttribute('value') || '', scope) ? H(React.Fragment, {{ key: key }}, ...kids(node, scope)) : null;
    }}
    const props = {{ key: key }};
    for (const a of Array.from(node.attributes)) {{
      let n = a.name; let v = val(a.value, scope);
      if (n.startsWith('hint-')) continue;
      if (EV[n]) {{ props[EV[n]] = v; continue; }}
      if (n === 'class') n = 'className';
      else if (n === 'for') n = 'htmlFor';
      else if (n.startsWith('aria-') || n.startsWith('data-')) {{}}
      else if (n.indexOf('-') >= 0) n = camel(n);
      if (n === 'style') v = styleObj(v);
      props[n] = v;
    }}
    if (tag === 'a' && /^https?:/.test(props.href || '')) {{ props.target = '_blank'; props.rel = 'noopener'; }}
    const ch = VOID[tag] ? [] : kids(node, scope);
    return ch.length ? H(tag, props, ...ch) : H(tag, props);
  }}

  const tplRoot = document.getElementById('tpl').content.firstElementChild;
  class DCLogic extends React.Component {{
    constructor(p) {{ super(p); this.state = {{}}; }}
    render() {{ return build(tplRoot, this.renderVals(), 'root'); }}
  }}

{s}

  // Scene preview controls are hidden unless the page is opened with ?preview
  let PREVIEW = false; try {{ PREVIEW = new URLSearchParams(location.search).has('preview'); }} catch (e) {{}}
  const TODS = ['auto', 'dawn', 'morning', 'day', 'dusk', 'evening', 'night'];
  const WXS = ['auto', 'sunny', 'sunbreaks', 'partly', 'mostly', 'rain', 'storm'];
  const WINDS = ['auto', 'calm', 'breezy', 'windy'];
  class App extends React.Component {{
    constructor(p) {{ super(p); this.state = {{ open: false, timeOfDay: 'auto', weather: 'auto', wind: 'auto', warningActive: false }}; }}
    render() {{
      const st = this.state;
      const sel = (id, lbl, key, opts) => H('label', {{ htmlFor: id }}, lbl,
        H('select', {{ id: id, value: st[key], onChange: (e) => this.setState({{ [key]: e.target.value }}) }}, opts.map((o) => H('option', {{ key: o, value: o }}, o))));
      return H(React.Fragment, null,
        H(Component, {{ timeOfDay: st.timeOfDay, weather: st.weather, wind: st.wind, warningActive: st.warningActive }}),
        PREVIEW && H('div', {{ className: 'pv' }},
          st.open ? H('div', {{ className: 'pv-panel', role: 'group', 'aria-label': 'Scene preview' }},
            sel('pv-tod', 'Time of day', 'timeOfDay', TODS),
            sel('pv-wx', 'Weather', 'weather', WXS),
            sel('pv-wind', 'Wind', 'wind', WINDS),
            H('label', {{ className: 'chk', htmlFor: 'pv-warn' }}, H('input', {{ id: 'pv-warn', type: 'checkbox', checked: st.warningActive, onChange: (e) => this.setState({{ warningActive: e.target.checked }}) }}), 'Active warning')
          ) : null,
          H('button', {{ type: 'button', title: 'Scene preview', 'aria-label': st.open ? 'Close scene preview' : 'Scene preview', 'aria-expanded': st.open ? 'true' : 'false', onClick: () => this.setState({{ open: !st.open }}) }},
            H('svg', {{ width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', 'aria-hidden': 'true' }}, H('path', {{ d: 'M4 7h10M18 7h2M4 17h4M12 17h8' }}), H('circle', {{ cx: 16, cy: 7, r: 2 }}), H('circle', {{ cx: 10, cy: 17, r: 2 }})))
        )
      );
    }}
  }}

  // Live data: load /api/weather, render, then refresh every 15 minutes.
  async function loadWX() {{
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {{
      const r = await fetch('/api/weather', {{ signal: ctl.signal }});
      const j = await r.json();
      if (r.ok && j && !j.error && j.TODAY) window.WX = j;
    }} catch (e) {{ /* keep the last good data, or the sample data */ }}
    finally {{ clearTimeout(timer); }}
  }}
  const root = ReactDOM.createRoot(document.getElementById('app'));
  loadWX().then(() => root.render(H(App)));
  setInterval(loadWX, 15 * 60 * 1000);
}})();
</script>
</body>
</html>
'''
out = ROOT / 'public/index.html'
out.parent.mkdir(exist_ok=True)
out.write_text(page)
print('Wrote', out, len(page), 'bytes')
