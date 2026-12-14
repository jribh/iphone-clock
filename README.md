# iPhone Clock

An always-on desk clock for an iPhone docked in landscape (built for an iPhone XS: 812×375 pt, OLED).
Pure-black background so unlit pixels stay off, red night palette, burn-in protection, works offline.

**Live:** https://jribh.com/iphone-clock/

| Float | Dot Matrix | Message Board | Ambient |
| --- | --- | --- | --- |
| Heavy rounded numerals in pink, lavender and purple; grey colon dots blend where they overlap a digit. Uses the system SF Pro Rounded on Apple devices. | 5×7 LED digits (HD44780 character set, slashed zero) with dim unlit cells, a fitted bloom on lit dots, and a small AM/PM label. | A 19-column character LCD in the same dot-matrix look, showing a message for you that changes every 2–3 hours. Your name, the time and live data glow bright; the rest glows dimmer. | The Message Board, aware of the room: sound lights the screen edges, it dims when you leave and greets you when you're back, and a dark room turns night mode on. Uses the camera, mic and motion sensors (all optional, see below). |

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
  - **Night hours**: when the red palette fades in and out (default 20:00 → 06:00, 30-minute fades).
  - **Night brightness**: how bright the red palette is.
  - **Location** (weather, sunset): optional. Tap **Use location** once. The position is rounded to ~1 km and stored on the device only. It's used for local sunset (the colours warm and dim from sunset until night hours) and for the Message Board's weather.
  - **Senses** (Ambient only): Camera / Mic / Motion, each on or off. iOS asks for permission the first time.
  - **Time format**: 12 h / 24 h.
- Desktop: arrow keys change style, Space opens settings.

## Message Board

Each message is one sentence with the current time in it, usually addressed to you by name. Most are simply about the time; weather, weekdays and special dates (New Year, Christmas, Halloween, Pi Day, a new month…) add flavour now and then. The tone is light and upbeat: no countdowns of the year.

The day is built around a **1:00 bedtime and a 9:30 wake-up** (`SLEEP` / `WAKE` in `js/messages.js`): 22:00–01:00 are prime night-owl hours, not a nudge to bed; after 01:00 it gets gently sleepy; 06:00–09:30 is quiet, for a half-open eye. The time inside the message stays live; the message itself changes at 01:00, 03:30, 06:00, 08:00, 09:30, 12:00, 14:30, 17:00, 19:30 and 22:00.

- **Variety:** the last 240 messages (about three weeks) are avoided, while the least-recent quarter of options stays in play so the order never becomes a fixed rotation. Special dates and notable weather (rain, fog, a perfect day, sunset soon) get a boost; everything else competes evenly.
- **Weather:** from [Open-Meteo](https://open-meteo.com) (free, no account), refreshed every 30 minutes, only after you tap **Use location**. Only the rounded coordinates are sent. Always °C and km/h. Temperature lines are chosen by how warm it feels, tuned for a warm climate (under 11 °C cold, 11–18 chilly, 18–27 pleasant, 27–33 warm, 33+ hot), and only appear in waking hours.
- **Layout:** left-aligned and filled across the width, up to 6 lines. The board shows only the rows a message needs, so it always sits in the vertical middle.
- **Live facts:** now and then (about 4 in 10 messages, when there's room) a short second sentence is added: the weather, sunset, tomorrow's high, the weekend countdown on Fridays, daylight gained since the winter solstice, or at night how long until the 9:30 alarm.
- Your name lives in `DEFAULTS.name` in `js/app.js`. Messages are in `js/messages.js` (`{token}` and `*words*` glow bright).

## Ambient

The fourth style is the Message Board plus whatever the phone can sense about the room. Turn senses on in settings (tap the screen); the board asks for them until you do.

| Sense | What it does |
| --- | --- |
| **Camera** (front) | *Presence:* looks for movement. After ~8 minutes with no sign of you the board dims to 30%; when you're back after 12+ minutes it says welcome back and how long you were gone (and good morning, after a night away). After two hours at the desk it suggests a stretch. *Light:* a dark room fades the night palette in within a minute, whatever the hour, and says so; lights on again fades it out. iOS gives web apps no light sensor, so the camera stands in. |
| **Mic** | Sound lights the screen edges: low sounds glow warm from the bottom, highs cool from the top, the middle of the spectrum from the sides. It learns the room's normal hum, so a fan or the AC stays dark. Silence is pure black. Sustained sound (music, a call) makes the room "lively", and the messages notice. |
| **Motion** | Knock twice on the desk for a new message. Picking the phone up gets a reaction. Typing nearby counts as you being there. |

**Nothing runs continuously.** The camera opens for ~2.5 s at a time: every 2 min while you're here, every 40 s after you leave (so the greeting is quick), every 90 s after half an hour away, and every 3 min in a dark room during sleeping hours. A change in the light is double-checked 20 s later. The mic listens for 5 s every 20 s while you're here (less when away or asleep) and stays open only while there's sound worth showing, closing 40 s after it goes quiet. A sound or a desk knock while you're away triggers an early camera check. iOS shows its green (camera) and orange (mic) dots while they're in use.

**Privacy:** frames and audio never leave the phone. Each camera frame is shrunk to 48×36 brightness values, compared and discarded; audio is reduced to three loudness numbers.

**Notes:** the thresholds (how dark is "dark", how much movement is "you") are set from first principles and may need tuning on the real phone. Settings shows a live readout (`Lit room (34)`, `Listening 12`…) to help. If iOS stops asking and a sense says *blocked*, allow it again in Settings → Apps → Safari, under *Settings for Websites* (Camera, Microphone) and *Motion & Orientation Access*. Sitting very still for a long time can read as being away; any tap or desk movement counts as you being there.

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
| `time` | freeze the clock at `HH:MM` (also disables pixel shift) |
| `night` | force the night factor, `0`–`1` |
| `h24` | `1` for 24-hour |
| `inset` | fake safe-area insets `top,right,bottom,left` (iPhone XS landscape is `0,44,21,44`) |
| `hud` | `1` opens settings and keeps them open |
| `glow` | Ambient: hold the edge glow at `low,mid,high` (each `0`–`1`) |
| `event` | Ambient: fake a sensor event: `back`, `lightsOff`, `lightsOn`, `lifted`, `longSit`, `knock` |
| `away` | Ambient: `1` shows the dimmed, nobody-here board |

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
js/sensors.js       Ambient: camera / mic / motion, with adaptive polling
js/font5x7.js       5×7 LCD font shared by Dot Matrix and Message Board
js/styles/*.js      clock faces
sw.js               offline support (network-first)
tools/make_icons.py regenerates icons/ (needs Pillow)
fonts/              Nunito Black subset, used only where SF Pro Rounded isn't available (SIL OFL, see fonts/OFL.txt)
```
