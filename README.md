# bdaweather.com

A live, sky-driven weather site for Bermuda. The sky, clouds, rain, wind and lightning follow the real forecast and the time of day in Bermuda.

## How it works

- `public/index.html` is the site. It loads live data from `/api/weather` when it opens and refreshes it every 15 minutes. If the feed is down, it falls back to the built-in sample forecast and says so on the page.
- `functions/api/weather.js` is a Cloudflare Pages Function. It fetches:
  - the hourly and 16-day forecast from [Open-Meteo](https://open-meteo.com) for L.F. Wade International Airport
  - the latest airport observation (METAR) for station TXKF from [aviationweather.gov](https://aviationweather.gov)

  It translates both into the shape the page uses (sky states, the four parts of the day, hour by hour, the 14-day forecast) and caches the result at the edge for 15 minutes.
- `src/Main.dc.html` is the design source, exported from the design canvas. `build.py` turns it into `public/index.html`. Re-run it after design changes: `python3 build.py`.

## Deploy on Cloudflare (Workers, connected to GitHub)

1. In the Cloudflare dashboard: **Compute → Workers & Pages → Create application → Import a repository**, then pick this repository.
2. Settings:
   - Project name: **bdaweather**
   - Build command: *(leave empty)*
   - Deploy command: **npx wrangler deploy**
3. Select **Create and deploy**. The site goes live at `https://bdaweather.<your-subdomain>.workers.dev`.

`wrangler.jsonc` serves `public/` as static files and runs `worker/index.js` for `/api/weather`. Every push to `main` deploys again automatically.

The `functions/` folder also lets the same repo run on Cloudflare Pages (output directory `public`, no build command).

### Optional

- **Keep it private while testing:** Cloudflare dashboard → Zero Trust → Access → add an application for the `*.pages.dev` address.
- **Custom domain:** in the Worker's **Settings → Domains & Routes**, add a custom domain such as `weather.cahowstudio.com`, and add `bdaweather.com` once you own it.

## Data and licences

- Open-Meteo's free API is for non-commercial use and requires attribution (CC BY 4.0). A commercial site needs their paid plan.
- The forecast comes from weather models, not the Bermuda Weather Service, so it can differ from weather.bm. Official warnings stay with BWS. The page's Warnings link goes there.
- Check the feed directly at `/api/weather`.
