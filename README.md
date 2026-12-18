# Touchline

Full-screen football scores site with live scores, tables, full match stats, club and player profiles, favorites, history, brackets and news.

## Features

- **Scores** for today, any date, top leagues or all competitions.
- **278 competitions across 66 countries and regions**, with real logos or flags in the sidebar and directory.
- **Full-season fixtures** for every league and cup, loaded only when you open a competition, club fixtures tab, or match date.
- **Tables** with combined and separate phase tables for Apertura/Clausura and split leagues.
- **Tournament pages** with a knockout bracket: main-draw tree with future round placeholders, and compact earlier rounds.
- **One club profile per club**: domestic league, cups and European competitions together with squad, stats, fixtures and season history. History covers every league and continental competition the club played in, not only its current league.
- **League history** with past champions and runners-up.
- **Player pages** with photos, career totals and season-by-season records.
- **News** from 11 sources: BBC, The Guardian, Sky Sports, ESPN, CBS Sports, Yahoo Sports, The Independent, Football365, talkSPORT, FourFourTwo and Sporting News.
- Favorites, search and responsive layouts for phone and desktop.

## Data sources

- **ESPN** public football APIs: scores, standings, fixtures, statistics, teams, players and match details.
- **TheSportsDB** (free key `123`): player photos.
- **RSS feeds**: football news.

Some competitions (for example Cyprus and Malta) have older latest seasons in ESPN's public data. The app always shows ESPN's latest published season for each competition and displays a notice when that season is behind the current year.

## Run locally

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

## Production build

```bash
npm run build
PORT=4173 npm start   # http://127.0.0.1:4173
```

## Stack

React 19, React Router 7, Vite 8, TypeScript, lucide-react, Fontsource. The API middleware runs inside Vite in development and through `server/index.mjs` in production.
