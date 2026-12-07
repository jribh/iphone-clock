# iPhone Clock

An always-on desk clock for an iPhone docked in landscape (built for an iPhone XS: 812×375 pt, OLED).
Pure-black background so unlit pixels stay off, red night palette, burn-in protection, works offline.

**Live:** https://jribh.com/iphone-clock/

| Float | Dot Matrix | Message Board |
| --- | --- | --- |
| Heavy rounded numerals in pink, lavender and purple; grey colon dots blend where they overlap a digit. Uses the system SF Pro Rounded on Apple devices. | 5×7 LED digits (HD44780 character set, slashed zero) with dim unlit cells, a fitted bloom on lit dots, and a small AM/PM label. | A 19-column character LCD in the same dot-matrix look, showing a message for you that changes every 2–2.5 hours. Your name, the time and live data glow bright; the rest glows dimmer. |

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
  - **Night hours**: when the red palette fades in and out (default 22:00 → 07:00, 30-minute fades).
  - **Night brightness**: how bright the red palette is.
  - **Location** (weather, sunset): optional. Tap **Use location** once. The position is rounded to ~1 km and stored on the device only. It's used for local sunset (the colours warm and dim from sunset until night hours) and for the Message Board's weather.
  - **Time format**: 12 h / 24 h.
- Desktop: arrow keys change style, Space opens settings.

## Message Board

Each message is one sentence with your name and the current time, picked from about 300 templates by time of day, day of the week, weather, sunrise/sunset and special dates (New Year, Christmas, Halloween, Friday the 13th, month start/end…). The time inside the message stays live; the message itself changes at 00:00, 02:30, 05:00, 07:30, 10:00, 12:00, 14:30, 17:00, 19:30 and 22:00.

- **Variety:** the last 240 messages (about three weeks) are avoided, while the least-recent quarter of options stays in play so the order never becomes a fixed rotation. Special dates and notable weather (rain, snow, heat, high UV, a perfect day, sunset soon) get priority.
- **Weather:** from [Open-Meteo](https://open-meteo.com) (free, no account), refreshed every 30 minutes, only after you tap **Use location**. Only the rounded coordinates are sent. Without a location, messages use time, day and date only. °F/mph in US time zones, °C/km/h elsewhere.
- **Layout:** left-aligned and filled across the width, up to 6 lines. The board shows only the rows a message needs, so it always sits in the vertical middle.
- **Live facts:** when there's room, a short second sentence is added: weather, sunset, tomorrow's high, or how far through the day/month/year you are.
- Your name lives in `DEFAULTS.name` in `js/app.js`. Messages are in `js/messages.js` (`{token}` and `*words*` glow bright).

## What it does for the OLED

- Background and every unused pixel is `#000`.
- Night palette is deep red (red sub-pixels only), with adjustable brightness.
- **Pixel shift:** the whole clock drifts by up to ±6 × ±4 px along a slow path, moving once a minute, so the same pixels aren't lit forever.
- No animation runs between minute changes, so it's idle almost all the time.

## Debug URL parameters

`?style=matrix&time=13:51&night=1&h24=1&inset=0,44,21,44`

| Param | Effect |
| --- | --- |
| `style` | `float`, `matrix` or `board` |
| `time` | freeze the clock at `HH:MM` (also disables pixel shift) |
| `night` | force the night factor, `0`–`1` |
| `h24` | `1` for 24-hour |
| `inset` | fake safe-area insets `top,right,bottom,left` (iPhone XS landscape is `0,44,21,44`) |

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
js/font5x7.js       5×7 LCD font shared by Dot Matrix and Message Board
js/styles/*.js      clock faces
sw.js               offline support (network-first)
tools/make_icons.py regenerates icons/ (needs Pillow)
fonts/              Nunito Black subset, used only where SF Pro Rounded isn't available (SIL OFL, see fonts/OFL.txt)
```
