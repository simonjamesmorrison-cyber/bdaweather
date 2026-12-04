# bdaweather.com

A live, sky-driven weather site for Bermuda. The sky, clouds, rain, wind and lightning follow the real forecast and the time of day in Bermuda.

## How it works

- `public/index.html` is the site. It loads live data from `/api/weather` when it opens and refreshes it every 15 minutes. If the feed is down, it falls back to the built-in sample forecast and says so on the page.
- `functions/api/weather.js` is a Cloudflare Pages Function. It fetches:
  - the hourly and 16-day forecast from [Open-Meteo](https://open-meteo.com) for L.F. Wade International Airport
  - the latest airport observation (METAR) for station TXKF from [aviationweather.gov](https://aviationweather.gov)

  It translates both into the shape the page uses (sky states, the four parts of the day, hour by hour, the 14-day forecast) and caches the result at the edge for 15 minutes.
- `src/Main.dc.html` is the design source, exported from the design canvas. `build.py` turns it into `public/index.html`. Re-run it after design changes: `python3 build.py`.

## Deploy on Cloudflare Pages (connected to GitHub)

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and pick this repository.
2. Build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: **public**
3. Select **Save and Deploy**. The site is live at `https://<project-name>.pages.dev` in about a minute. The `functions/` folder is picked up automatically.

Every push to `main` deploys again automatically.

### Optional

- **Keep it private while testing:** Cloudflare dashboard → Zero Trust → Access → add an application for the `*.pages.dev` address.
- **Custom domain:** in the Pages project, open **Custom domains** and add `bdaweather.com` once you own it.

## Data and licences

- Open-Meteo's free API is for non-commercial use and requires attribution (CC BY 4.0). A commercial site needs their paid plan.
- The forecast comes from weather models, not the Bermuda Weather Service, so it can differ from weather.bm. Official warnings stay with BWS. The page's Warnings link goes there.
- Check the feed directly at `/api/weather`.
