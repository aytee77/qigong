# Qigong Zürich Albisrieden

Personal website for Qigong Events in Zürich.

## Managing Events

Upcoming Qigong events are pulled automatically from the Hochneun website —
no manual editing of `events.json` required.

The dates are maintained on [hochneun.ch](https://www.hochneun.ch/angebote-details?kachel=18)
(Kachel «Qi-Gong», id 18) and served as plain JSON by the open endpoint
`https://admin.hochneun.ch/api/v1/termine`. The sync script (`fetch-events.js`):

- keeps only the dates of Kachel 18 («Qi-Gong»),
- drops events that are already in the past,
- reads the Swiss time notation used on the website («9-9.45 Uhr», «19 - 21 Uhr»),
- respects the `Europe/Zurich` timezone (DST-aware `+01:00` / `+02:00` offsets),
- refuses to write when the API is unreachable or lists no dates, so the published
  page never goes empty (fail loudly instead).

To refresh `events.json` from hochneun.ch and regenerate the upcoming-events
list and Schema.org structured data in `index.html`:

```bash
npm run update   # fetch events + regenerate index.html
npm test         # unit tests for time parsing and timezone offsets
```

There are no dependencies to install (plain Node.js 20+, `fetch` is built in).

Then commit and push `events.json` and `index.html`.

### Automatic updates

`.github/workflows/update-events.yml` runs the tests and `npm run update` once a week
(every Friday, 12:00 UTC) and commits any changes automatically, so the
published site stays up to date without manual work. You can also trigger it
manually from the Actions tab
(*Update events from Hochneun website → Run workflow*).

### Configuration

The `CONFIG` block at the top of `fetch-events.js` controls the sync:

| Option | Purpose |
| --- | --- |
| `apiUrl` | The Hochneun JSON endpoint (env override `QIGONG_API_URL`) |
| `kachelId` | Which Kachel counts as Qigong (18) |
| `horizonDays` | How far into the future to look |
| `maxEvents` | How many upcoming dates to publish |
| `defaultStartTime` / `defaultDurationMinutes` | Fallback if the API time is unreadable |
| `descriptionMode` | `config` = fixed text below, `website` = text maintained on hochneun.ch |
| `name`, `location`, `description`, `organizer`, `price`, `priceCurrency` | Static details applied to every date |

### Where the dates come from

Dates are maintained in the Hochneun admin area and appear on
[hochneun.ch → Angebote → Qi-Gong](https://www.hochneun.ch/angebote-details?kachel=18).
The scraper reads the same public JSON the website uses:

```bash
curl 'https://admin.hochneun.ch/api/v1/termine?ab=2026-12-17&bis=2028-01-21'
curl 'https://admin.hochneun.ch/api/v1/kacheln/18'   # static Qi-Gong details
```

If no new dates are entered there, the website keeps showing the old list — that is
the intended behaviour (better an old date than an empty section).

