# iPhone Clock

An always-on desk clock for an iPhone docked in landscape (built for an iPhone XS: 812×375 pt, OLED).
Pure-black background so unlit pixels stay off, red night palette, burn-in protection, works offline.

**Live:** https://jribh.com/iphone-clock/

| Float | Dot Matrix | Message Board | Ambient |
| --- | --- | --- | --- |
| Heavy rounded numerals in pink, lavender and purple; grey colon dots blend where they overlap a digit. Uses the system SF Pro Rounded on Apple devices. | 5×7 LED digits (HD44780 character set, slashed zero) with dim unlit cells, a fitted bloom on lit dots, and a small AM/PM label. | A 22-column character LCD in the same dot-matrix look, showing a message for you that changes every 2–3 hours. Your name, the time and live data glow bright; the rest glows dimmer. | The Message Board, aware of the room: sound lights all four screen edges, and the message reacts when you wave, pick the phone up, leave, come back or switch the lights off. Uses the camera, mic and motion sensors (all optional, see below). |

## Set up on the iPhone

1. Open the live URL in **Safari** → Share → **Add to Home Screen**. Launching from the home-screen icon runs it full screen with no browser bars.
2. Turn **Portrait Orientation Lock** off so it lays out in landscape.
3. Keep **Low Power Mode** off (it forces Auto-Lock to 30 s).
4. The app asks iOS to keep the screen on (Screen Wake Lock, iOS 18.4+). For a phone that's always on a charger, the most reliable option is also **Settings → Display & Brightness → Auto-Lock → Never**.
5. To hide the **home indicator** (the white bar at the bottom), use **Guided Access**: Settings → Accessibility → Guided Access → on, set a passcode, and set its *Display Auto-Lock* to **Never**. Open the clock, triple-click the side button → **Start**. Triple-click again and enter the passcode to leave. iOS doesn't let web apps hide the bar themselves. Guided Access also keeps the screen on and stops stray swipes from leaving the app.
6. Leave **Auto-Brightness** on (Settings → Accessibility → Display & Text Size). iOS uses the ambient light sensor to dim the panel in a dark room. Web apps can't read that sensor, so the clock's own night mode is time-based and stacks on top.

## Using it

- **Swipe** left/right (or up/down) to change style. Your choice is remembered.
- **Tap** to open settings; tap outside the panel (or wait 15 s) to close.
  - **Night mode**: Auto / Off / On.
  - **Night hours**: when the red palette fades in and out (default 8pm → 6am, 30-minute fades).
  - **Night brightness**: how bright the red palette is.
  - **Location** (weather, sunset): optional. Tap **Use location** once. The position is rounded to ~1 km and stored on the device only. It's used for local sunset (the colours warm and dim from sunset until night hours) and for the Message Board's weather.
  - **Senses** (Ambient only): Camera / Mic / Motion, each on or off. iOS asks for permission the first time.
  - **Time format**: 12 h / 24 h.
- Desktop: arrow keys change style, Space opens settings.

## Message Board

Each message is one to three short sentences with the current time in it (about 7 in 10 also use your name). Most are simply about the time; weather, weekdays and special dates (New Year, Christmas, Halloween, Pi Day, a new month…) add flavour now and then. The tone is dry and wholesome: gently sarcastic, never smug, no countdowns of the year.

The day is built around a **1am bedtime and a 9:30am wake-up** (`SLEEP` / `WAKE` in `js/messages.js`): 10pm–1am are prime night-owl hours, not a nudge to bed; after 1am it gets gently sleepy; 6–9:30am is quiet, for a half-open eye. The time inside the message stays live; the message itself changes at 1am, 3:30am, 6am, 8am, 9:30am, noon, 2:30pm, 5pm, 7:30pm and 10pm.

- **Variety:** the last 240 messages (about three weeks) are avoided, while the least-recent quarter of options stays in play so the order never becomes a fixed rotation. Special dates and notable weather (rain, fog, a perfect day, sunset soon) get a boost; everything else competes evenly.
- **Weather:** from [Open-Meteo](https://open-meteo.com) (free, no account), refreshed every 30 minutes, only after you tap **Use location**. Only the rounded coordinates are sent. Always °C and km/h. Temperature lines are chosen by how warm it feels, tuned for a warm climate (under 11 °C cold, 11–18 chilly, 18–27 pleasant, 27–33 warm, 33+ hot), and only appear in waking hours.
- **Layout:** left-aligned and filled across the width, up to 7 lines. Every message is checked to fit with the longest possible values filled in, so nothing ever overflows. The board shows only the rows a message needs, so it always sits in the vertical middle.
- **Live facts:** now and then (about 3 in 10 messages, when there's room) a short second sentence is added: the weather, sunset, tomorrow's high, the weekend countdown on Fridays, daylight gained since the winter solstice, or at night how long until the 9:30am alarm.
- Your name lives in `DEFAULTS.name` in `js/app.js`. Messages are in `js/messages.js` (`{token}` and `*words*` glow bright).

## Ambient

The fourth style is the Message Board plus whatever the phone can sense about the room. Turn senses on in settings (tap the screen); the board asks for them until you do.

| Sense | What it does |
| --- | --- |
| **Camera** (front) | *Presence:* an on-device face detector, plus movement. Come back after 3+ minutes away and it says welcome back and how long you were gone (good morning, after a night away). After 20 minutes it may mention how long you've been sitting, after two hours it suggests a stretch. It notices a second face (company) and someone leaning in to read. *Gestures:* wave hello, hold up a palm (high five), thumbs up or down, peace sign, rock sign, point up or make a fist, and the board answers. *Light:* the board notices the lights going off or on and says so (it never changes the screen's brightness; night mode follows the night hours). iOS gives web apps no light sensor, so the camera stands in. |
| **Mic** | Sound gives all four screen edges a soft glow: each edge follows the overall level and leans into its own band (lows warm along the bottom, highs cool along the top, mids violet on the sides). Quiet sounds stay faint. It learns the room's normal hum, so a fan or the AC stays dark. Silence is pure black. Sustained sound (music, a call) makes the room "lively", a sudden bang gets a reaction, and a long silence gets noticed too. |
| **Motion** | Pick the phone up and the message changes at once; put it back and it says thanks. Knock twice on the desk for a new message. Typing nearby counts as you being there. |

**Sensors are read sparingly, so the phone stays cool.** While Ambient is on screen the camera runs at 10 fps and is checked for light and movement once a second, for faces every 2 seconds, and for hands once a second (about 6 times a second for a few seconds once a hand shows up, so a wave isn't missed). Hands aren't looked for when nobody's there or the room is dark. Sound is read 15 times a second and the glow is drawn at 20 fps, only while there's sound. Events change the message immediately; with nothing going on, a fresh message comes every 20 minutes while you're there. Everything stops on the other styles and when the screen is off. iOS shows its green (camera) and orange (mic) dots while they're in use.

**Privacy:** frames and audio never leave the phone. Each camera frame is shrunk to 48×36 brightness values and passed through on-device face and hand models (MediaPipe, in `vendor/mediapipe/`, about 18 MB, downloaded the first time Ambient runs with the camera on), then discarded; audio is reduced to a few loudness numbers.

**Notes:** the thresholds (how dark is "dark", how wide a wave is) are set from first principles and may need tuning on the real phone. Settings shows a live readout (`Face seen`, `Hand in view`, `Lit room (34)`, `Sound 12`…) to help. If iOS stops asking and a sense says *blocked*, allow it again in Settings → Apps → Safari, under *Settings for Websites* (Camera, Microphone) and *Motion & Orientation Access*. Any tap counts as you being there.

## What it does for the OLED

- Background and every unused pixel is `#000`.
- Night palette is deep red (red sub-pixels only), with adjustable brightness.
- **Pixel shift:** the whole clock drifts by up to ±6 × ±4 px along a slow path, moving once a minute, so the same pixels aren't lit forever.
- No animation runs between minute changes, so it's idle almost all the time.

## Debug URL parameters

`?style=matrix&time=13:51&night=1&h24=1&inset=0,44,21,44`

`?style=ambient&event=back&glow=0.6,0.3,0.2&hud=1`

| Param | Effect |
| --- | --- |
| `style` | `float`, `matrix`, `board` or `ambient` |
| `time` | freeze the clock at `HH:MM`, 24-hour, e.g. `13:51` for 1:51pm (also disables pixel shift) |
| `night` | force the night factor, `0`–`1` |
| `h24` | `1` for 24-hour display |
| `inset` | fake safe-area insets `top,right,bottom,left` (iPhone XS landscape is `0,44,21,44`) |
| `hud` | `1` opens settings and keeps them open |
| `glow` | Ambient: hold the edge glow at `low,mid,high` (each `0`–`1`) |
| `event` | Ambient: fake a sensor event: `back`, `left`, `lightsOff`, `lightsOn`, `lifted`, `putDown`, `longSit`, `bang`, `company`, `leanIn`, `lively`, `knock`, or a gesture: `wave`, `palm`, `thumbsUp`, `thumbsDown`, `peace`, `rock`, `pointUp`, `fist` |

## Adding a style

Create `js/styles/<name>.js` exporting `{ id, name, create() }`, where `create()` returns
`{ el, update(time), layout(env), theme(nightFactor, nightLevel), destroy() }`, then add it to `STYLES` in `js/app.js` and to `ASSETS` in `sw.js`.

## Files

```
index.html          page + settings panel
css/app.css         all styling
js/app.js           clock tick, night logic, gestures, settings, wake lock, pixel shift
js/sun.js           sunrise/sunset
js/weather.js       Open-Meteo forecast, cached on the device
js/messages.js      Message Board templates, context, line layout
js/sensors.js       Ambient: camera (light, faces, gestures) / mic / motion
js/font5x7.js       5×7 LCD font shared by Dot Matrix and Message Board
js/styles/*.js      clock faces
sw.js               offline support (network-first)
tools/make_icons.py regenerates icons/ (needs Pillow)
vendor/mediapipe/   on-device face + gesture models (Apache 2.0, see NOTICE.md)
fonts/              Nunito Black subset, used only where SF Pro Rounded isn't available (SIL OFL, see fonts/OFL.txt)
```
