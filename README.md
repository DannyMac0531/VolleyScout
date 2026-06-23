# Volley Scout

Volley Scout is an iPad-friendly volleyball coaching and scouting web app designed to run on GitHub Pages.

## Features included in this version

- Team setup
- Player numbers and roles
- Rotation 1 input
- Automatic generation of rotations 2 through 6
- 5-1 and 6-2 awareness
- Server placed behind the end line
- Receive formation presets
- Editable receive formations by dragging players
- Touch / pointer input
- Serve → pass → set → attack → outcome rally tracking
- Pass rating: 0, 1, 2, 3
- Automatic pass-rating logic
- Available hitter highlighting
- Scoreboard
- Rotation updates after side-out
- Substitution button
- Timeout view
- Match log
- Rally summaries
- Basic stats
- Rotation cards
- Opponent scouting tab
- Heat map point view
- Local browser save

## How to run locally

Open `index.html` in a browser.

## How to publish on GitHub Pages

1. Create a GitHub repository named `volley-scout` or similar.
2. Upload `index.html`, `style.css`, and `script.js`.
3. Go to Settings → Pages.
4. Set source to the main branch and root folder.
5. Open the generated GitHub Pages link on your iPad.

## Notes

This is a fully functional first web version. It is intentionally written in plain HTML/CSS/JavaScript so it can run directly on GitHub Pages without a build step.


## Updated setup flow

The setup screen now asks who is serving and who is receiving. It then asks for:

1. Serving team Rotation 1 in order:
   - Back right / server
   - Right front
   - Middle front
   - Left front
   - Back left
   - Middle back

2. Receiving team Rotation 1 in the same order.

The app then places the serving team in serve rotation with the server behind the end line and places the receiving team into its selected serve-receive formation.

## System detection

Each team can be set to Auto Detect, 5-1, or 6-2.

Auto Detect switches to 6-2 when the active roster contains either:
- two setters, or
- two right sides.

Substitutions now ask for the incoming player's number, role/position, and official court position.


## Serve-receive presets update

Serve receive now defaults to a three-person receive. The only preset choices are:

- Three-person receive
- Two-person receive
- Four-person receive

During a match, the Court screen includes quick buttons to switch the current receiving team into a 3-person, 2-person, or 4-person receive shape at any time.
