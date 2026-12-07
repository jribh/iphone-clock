# iPhone Clock

An always-on desk clock for an iPhone docked in landscape (built for an iPhone XS: 812×375 pt, OLED).
Pure-black background so unlit pixels stay off, red night palette, burn-in protection, works offline.

**Live:** https://jribh.github.io/iphone-clock/

| Float | Dot Matrix |
| --- | --- |
| Heavy rounded numerals in pink, lavender and purple; grey colon dots blend where they overlap a digit. Uses the system SF Pro Rounded on Apple devices. | 5×7 LED digits (HD44780 character set, slashed zero) with dim unlit cells, a fitted bloom on lit dots, and a small AM/PM label. |

## Set up on the iPhone

1. Open the live URL in **Safari** → Share → **Add to Home Screen**. Launching from the home-screen icon runs it full screen with no browser bars.
2. Turn **Portrait Orientation Lock** off so it lays out in landscape.
3. Keep **Low Power Mode** off (it forces Auto-Lock to 30 s).
4. The app asks iOS to keep the screen on (Screen Wake Lock, iOS 18.4+). For a phone that's always on a charger, the most reliable option is also **Settings → Display & Brightness → Auto-Lock → Never**.
5. Leave **Auto-Brightness** on (Settings → Accessibility → Display & Text Size). iOS uses the ambient light sensor to dim the panel in a dark room. Web apps can't read that sensor, so the clock's own night mode is time-based and stacks on top.

## Using it

- **Swipe** left/right (or up/down) to change style. Your choice is remembered.
- **Tap** to open settings; tap outside the panel (or wait 15 s) to close.
  - **Night mode**: Auto / Off / On.
  - **Night hours**: when the red palette fades in and out (default 22:00 → 07:00, 30-minute fades).
  - **Night brightness**: how bright the red palette is.
  - **Warm evening from sunset**: optional. Uses your location once, stores it rounded to ~1 km on the device only, and warms and dims the colours from local sunset until night hours begin.
  - **Time format**: 12 h / 24 h.
- Desktop: arrow keys change style, Space opens settings.

## What it does for the OLED

- Background and every unused pixel is `#000`.
- Night palette is deep red (red sub-pixels only), with adjustable brightness.
- **Pixel shift:** the whole clock drifts by up to ±6 × ±4 px along a slow path, moving once a minute, so the same pixels aren't lit forever.
- No animation runs between minute changes, so it's idle almost all the time.

## Debug URL parameters

`?style=matrix&time=13:51&night=1&h24=1&inset=0,44,21,44`

| Param | Effect |
| --- | --- |
| `style` | `float` or `matrix` |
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
js/styles/*.js      clock faces
sw.js               offline support (network-first)
tools/make_icons.py regenerates icons/ (needs Pillow)
fonts/              Nunito Black subset, used only where SF Pro Rounded isn't available (SIL OFL, see fonts/OFL.txt)
```
