# Study Timer

A quiet countdown timer for studying, made for iPhone. Plain HTML, CSS and JavaScript: no frameworks, no build step, no server.

Live: https://study-timer-nine-rose.vercel.app

## Features

- Countdown from 1 to 180 minutes, with pause and early end; drag the ring to set up to an hour
- Subjects, daily total, streak and history, saved only on the device
- Full-screen mode, landscape layout, screen kept awake while counting
- Two rings to choose from: a record that fills the middle, or a lighthouse with the record beside it
- The record spins whenever Spotify plays, with its cover still in the middle and a glass copy turning around it
- Any ring color, picked by sliding over a color field, with ten ready-made ones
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
- `ring.svg`, `scene.svg`, `stars.svg`, `tower.svg`: the ring and the lighthouse
- `nunito.woff2`: the font, under the license in `nunito-license.txt`
- `spotify.js`: Spotify sign-in and current song
- `sw.js`: offline copy
