# home-apps

Small browser apps for use around the house.

**Live site: https://rubensworks.github.io/home-apps/**

## Tools

| App | Description |
| --- | --- |
| [Voice Repeater](https://rubensworks.github.io/home-apps/voice-repeater/) | Record a short spoken message and replay it with a fixed pause between plays until you press stop. |
| [Soundboard](https://rubensworks.github.io/home-apps/soundboard/) | Record sounds, give each a voice effect (such as a high-pitched Smurf voice), and play them with one tap. Sounds are saved in the browser. |

## Games

Games for kids of about 4, listed at **https://rubensworks.github.io/home-apps/games/**. Most need no reading because instructions are spoken, and none of them have a way to lose.

| Game | Description |
| --- | --- |
| [Animal Memory](https://rubensworks.github.io/home-apps/games/animal-memory/) | A memory game with animal cards: a matching pair plays the animal's sound, a wrong pair plays a fart. Real recorded sounds or the original synthesized ones. |
| [Balloon Pop](https://rubensworks.github.io/home-apps/games/balloon-pop/) | Pop floating balloons; each pop plays a note and sometimes drops a surprise. |
| [Peekaboo Garden](https://rubensworks.github.io/home-apps/games/peekaboo-garden/) | Tap the animals that peek out of their holes. |
| [Feed the Animals](https://rubensworks.github.io/home-apps/games/feed-the-animals/) | Drag the right food to each hungry animal. |
| [Color Sort](https://rubensworks.github.io/home-apps/games/color-sort/) | Sort toys into the basket of the same color. |
| [Shape Sorter](https://rubensworks.github.io/home-apps/games/shape-sorter/) | Drag shapes into their matching holes. |
| [Shadow Match](https://rubensworks.github.io/home-apps/games/shadow-match/) | Drag each picture onto its shadow. |
| [Count With Me](https://rubensworks.github.io/home-apps/games/count-with-me/) | Count the objects together and pick the right number. |
| [Plus and Minus](https://rubensworks.github.io/home-apps/games/plus-minus/) | Add and take away with small numbers, always with objects to count. Starts with adding within 5 and works up to 10. |
| [Copy the Colors](https://rubensworks.github.io/home-apps/games/copy-the-colors/) | Watch a sequence of colored pads and play it back. |
| [Rainbow Xylophone](https://rubensworks.github.io/home-apps/games/xylophone/) | Play a rainbow xylophone freely or follow along with simple songs. Songs change only when their button is held, so quick taps never switch them by accident. |
| [Finger Paint](https://rubensworks.github.io/home-apps/games/finger-paint/) | Paint with fingers, a rainbow brush and stamps. The drawing is kept between visits. |

Games share a small kit in `apps/games/shared/` (start screen, sounds, speech, confetti, drag and drop). The real animal sounds are CC0 recordings from Freesound; see `apps/games/animal-memory/sounds/CREDITS.md`.

## Offline and home screen

Every app works without internet. The first time you open any page of the site online, it saves the whole site (about 1 MB) on the device.

To add an app to an iPhone home screen, open it in Safari, tap Share, then **Add to Home Screen**. Then open it once from the home screen while online: home screen apps keep their own storage, separate from Safari, so they save their own offline copy.

- After a change is deployed, the new version downloads in the background the next time you open an app online, and shows up the time after that.
- Recordings in the Voice Repeater and the Soundboard belong to where they were made: recordings made in Safari don't show up in the home screen app, and the other way around.

## Adding an app

Each app is a folder of static files under `apps/`, with no build step. To add one:

1. Create `apps/<app-name>/index.html` (plus any scripts and styles next to it), or `apps/games/<game-name>/` for a game.
2. Link it from `apps/index.html` (or `apps/games/index.html` for a game) and from the tables above.
3. For a home screen icon, add a `manifest.webmanifest`, icons in `apps/icons/` (180, 192 and 512 px PNGs) and the same `<head>` tags as the other apps, including `offline.js`. The deploy warns about pages without a manifest.

## Deployment

Every push to `master` publishes the `apps/` folder to GitHub Pages through `.github/workflows/pages.yml`. Before uploading, `tools/offline.py` writes the list of files and a version into the service worker (`apps/sw.js`), so new and changed files are cached for offline use automatically.
This needs a one-time setting: **Settings > Pages > Build and deployment > Source: GitHub Actions**.

## Running locally

```sh
python3 -m http.server --directory apps 8000
```

Then open http://localhost:8000/. Browsers allow microphone access on `localhost` and on HTTPS sites only.
