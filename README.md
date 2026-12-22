# Study Timer

A quiet countdown timer for studying, made for iPhone. Plain HTML, CSS and JavaScript: no frameworks, no build step, no server.

Live: https://study-timer-nine-rose.vercel.app

## Features

- Countdown from 1 to 180 minutes, with pause and early end
- Subjects, daily total, streak and history, saved only on the device
- Full-screen mode, landscape layout, screen kept awake while counting
- A turntable that plays along whenever Spotify does, with the cover and song
- Works offline once opened

On iPhone, use Share > Add to Home Screen to run it without Safari's bars.

## Run it

    npx serve .

Any static file server works. Opening `index.html` directly doesn't, because the scripts are modules.

## Test and deploy

    node test.mjs
    git push

Vercel deploys every push to `main`.

## Files

- `app.js`: screen, sounds, sheets
- `core.js`: timer, streak and history logic, covered by `test.mjs`
- `vinyl.js`: draws the record
- `spotify.js`: Spotify sign-in and current song
- `sw.js`: offline copy
