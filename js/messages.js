// Context-aware one-liners for the message boards.
//
// Every template is one sentence with {time} in it (and usually {name}). Templates
// carry conditions; a message is picked per time slot (every 2–3 h) from those that
// apply right now, avoiding anything shown recently. Most lines are about the time
// alone: weather, weekdays and dates add flavour, they aren't the point.
//
// The day is built around a 1:00 bedtime and a 9:30 wake-up (SLEEP, WAKE below).
//
// Syntax: {token} is filled in and glows bright; *words* glow bright too.
//   p: parts of the day   d: weekdays (0 = Sun, judged on the waking day)
//   s: special date       w: weather categories   k: temperature bands (°C, feels-like)
//   f: flags that must hold   e: a sensor event this line answers (Ambient board only)
//   top: shown whenever it applies

import { toFont } from './font5x7.js';
import { category, describe, band } from './weather.js';
import { sunTimes } from './sun.js';

export const SLEEP = 1;    // usual bedtime, hours after midnight
export const WAKE = 9.5;   // usual wake-up

// Slots: [startHour, endHour, part]. The message changes at each boundary. Hours run
// 1 → 25 so the late-night slot spans midnight (00:00–01:00 belongs to the evening before).
const SLOTS = [
  [1, 3.5, 'small'], [3.5, 6, 'small'], [6, 8, 'dawn'], [8, 9.5, 'dawn'],
  [9.5, 12, 'morning'], [12, 14.5, 'midday'], [14.5, 17, 'afternoon'],
  [17, 19.5, 'evening'], [19.5, 22, 'night'], [22, 25, 'late'],
];
const AWAKE = ['morning', 'midday', 'afternoon', 'evening', 'night', 'late'];
const DAYTIME = ['morning', 'midday', 'afternoon'];
const LATER = ['evening', 'night', 'late'];
const ASLEEP = ['small', 'dawn'];
const WET = ['drizzle', 'rain', 'downpour', 'storm'];

export const TEMPLATES = [
  // ---- morning (9:30–12): just up, fresh
  { p: 'morning', t: "Morning, {name}. {time}, and today hasn't put a foot *wrong* yet." },
  { p: 'morning', t: '{time}, {name}: coffee first. Then *greatness*. Then lunch.' },
  { p: 'morning', t: '{name}, it\'s {time}. Brain finished booting. *Nice* hardware.' },
  { p: 'morning', t: "{time}, {name}: today's to-do list is a little *scared* of you." },
  { p: 'morning', t: "{time}. The world's been up for hours, {name}. You're right on *time*." },
  { p: 'morning', t: '{time}: the day is a blank file, {name}. Name it something *good*.' },
  { p: 'morning', t: '{name}, {time}. Fresh brain, fresh coffee, fresh *start*.' },
  { p: 'morning', t: '{time}, {name}: one good hour can carry the whole *day*.' },
  { p: 'morning', t: "{name}, it's {time}. Somewhere a cursor is blinking, waiting for *you*." },
  { p: 'morning', t: "Good morning, {name}. {time}: zero bugs reported so *far*." },
  { p: 'morning', t: "{time}, {name}: you're up, you're here. That's *half* the magic." },
  { p: 'morning', t: '{name}, {time}: the sun spent all morning warming the day up *for* you.' },
  { p: 'morning', t: '{time}, {name}. Big ideas are *cheaper* before noon.' },
  { p: 'morning', t: 'Morning, {name}! {time} is a great time to start something *small*.' },
  { p: 'morning', t: '{time}, {name}: the day called ahead. It says *you\'ve* got this.' },
  { p: 'morning', t: "{name}, it's {time}. The first sip of coffee is a *legal* superpower." },
  { p: 'morning', t: '{time}: fully charged and off the cable, {name}. *Same* as me.' },

  // ---- midday (12–14:30)
  { p: 'midday', t: '{time}, {name}: lunch is a *meeting* with yourself. Attend.' },
  { p: 'midday', t: "It's {time}, {name}. Halfway through the day and still *charming*." },
  { p: 'midday', t: '{name}, {time}: the morning was the trailer. Now the *movie*.' },
  { p: 'midday', t: '{time}, {name}: food first. Genius *reloads* after.' },
  { p: 'midday', t: "Lunch o'clock, {name}. {time}, and your stomach has the *floor*." },
  { p: 'midday', t: "{name}, it's {time}. A short walk is just *thinking* with legs." },
  { p: 'midday', t: '{time}, {name}: the afternoon is a *fresh* tab.' },
  { p: 'midday', t: '{time}: midday check-in, {name}. You\'re doing *better* than you think.' },
  { p: 'midday', t: "It's {time}, {name}. Eat something that grew, not something that *beeped*." },
  { p: 'midday', t: '{time}, {name}: the sun is at the top. So are *you*, apparently.' },
  { p: 'midday', t: '{name}, {time}. Second half of the day: *home* advantage.' },

  // ---- afternoon (14:30–17)
  { p: 'afternoon', t: "{time}, {name}: the post-lunch fog is temporary. *You* aren't." },
  { p: 'afternoon', t: "It's {time}, {name}. Tea has entered the *chat*." },
  { p: 'afternoon', t: '{name}, {time}: plenty of afternoon left for one *great* thing.' },
  { p: 'afternoon', t: '{time}, {name}: second wind loading. *Please* stand by.' },
  { p: 'afternoon', t: '{time}: prime hours for *finishing* things, {name}.' },
  { p: 'afternoon', t: '{name}, {time}. Ten-minute walks are *cheat codes*.' },
  { p: 'afternoon', t: "{time}, {name}: the day's still young enough to *surprise* you." },
  { p: 'afternoon', t: "It's {time}, {name}. Stretch like a cat. Nobody's *judging*." },
  { p: 'afternoon', t: "{time}, {name}: you've done more today than this clock *has*." },
  { p: 'afternoon', t: "{name}, it's {time}. Snack o'clock is a *recognised* time zone." },
  { p: 'afternoon', t: "{time}, {name}: the hard part of the day is *behind* you." },

  // ---- evening (17–19:30)
  { p: 'evening', t: "{time}, {name}. The sky's about to do its *thing*. Look up." },
  { p: 'evening', t: "It's {time}, {name}. Clocking out is also a *skill*." },
  { p: 'evening', t: '{name}, {time}: dinner ideas welcome. Toast is a *valid* answer.' },
  { p: 'evening', t: "{time}, {name}: work's done. The *fun* part of the day starts now." },
  { p: 'evening', t: "{name}, it's {time}. Call someone who makes you *laugh*." },
  { p: 'evening', t: '{time}, {name}: the evening shift is all yours. *No* manager.' },
  { p: 'evening', t: '{time}, {name}: music up, *shoulders* down.' },
  { p: 'evening', t: '{name}, {time}. Cook something. Even badly. *Especially* badly.' },
  { p: 'evening', t: "It's {time}, {name}. Hours of prime owl time *ahead*." },
  { p: 'evening', t: '{time}, {name}: the day did its job. Now it\'s *your* turn.' },

  // ---- night (19:30–22): the good hours begin
  { p: 'night', t: '{time}, {name}. The night is young and so is the *playlist*.' },
  { p: 'night', t: "{name}, it's {time}. Lights low, ideas *high*." },
  { p: 'night', t: "{time}, {name}: the city's winding down. You're just *warming* up." },
  { p: 'night', t: 'Evening, {name}. {time} is the start of your *best* hours.' },
  { p: 'night', t: '{time}, {name}: the red glow means *relax*, not stop.' },
  { p: 'night', t: "It's {time}, {name}. Nothing due. Everything *possible*." },
  { p: 'night', t: '{name}, {time}. Perfect hour for a long *read* or a short film.' },
  { p: 'night', t: '{name}, it\'s {time}. Quiet house, loud *thoughts*. Great combo.' },
  { p: 'night', t: "{time}: prime time, {name}. And you're the *show*." },
  { p: 'night', t: '{time}, {name}: dinner done? Then the night is *officially* open.' },

  // ---- late (22–01): night owl hours, entirely normal
  { p: 'late', t: '{time}, {name}. The world logged off; the good ideas just logged *in*.' },
  { p: 'late', t: "It's {time} and the house is quiet, {name}. Peak *you* hours." },
  { p: 'late', t: "{name}, it's {time}. Everyone else is asleep, so you're *winning*." },
  { p: 'late', t: '{time}, {name}: no emails, no pings, just you and the *good* stuff.' },
  { p: 'late', t: '{name}, {time} is when side projects come *alive*.' },
  { p: 'late', t: "{time}, {name}: the moon's on shift. You two make a good *team*." },
  { p: 'late', t: "It's {time}, {name}. Somewhere a cat is also awake and *plotting*." },
  { p: 'late', t: '{time}, {name}: the quietest office in town just *opened*.' },
  { p: 'late', t: '{name}, {time}: perfect hour for one more chapter. Or *three*.' },
  { p: 'late', t: '{time}, {name}. Night mode: on. Brain: *suspiciously* sharp.' },
  { p: 'late', t: "It's {time}, {name}. Tomorrow's problems are *tomorrow-you's* department." },
  { p: 'late', t: "{time}, {name}: the day's done talking. Now it *listens*." },
  { p: 'late', t: "{name}, it's {time}. Great things get built at this hour. Also *toast*." },
  { p: 'late', t: '{time}. Lo-fi beats were invented for exactly this, {name}.' },
  { p: 'late', t: '{time}, {name}: the owls checked in. All *hoots* accounted for.' },

  // ---- small hours (1–6): past bedtime, gently
  { p: 'small', t: '{time}, {name}. Even night owls *roost* eventually.' },
  { p: 'small', t: "It's {time}, {name}. Your pillow has been very *patient*." },
  { p: 'small', t: "{name}, it's {time}. Whatever it is, it looks *smaller* after sleep." },
  { p: 'small', t: '{time}, {name}. Officially tomorrow. Unofficially, *bedtime*.' },
  { p: 'small', t: "{name}, it's {time}. Dreams are free and *showing* now." },
  { p: 'small', t: '{time}, {name}: the stars have the night shift. Clock *out*.' },
  { p: 'small', t: "{name}, {time}. Write it down: it'll still be brilliant at *noon*." },
  { p: 'small', t: '{time}. Sleep is a feature, {name}, not a *bug*.' },
  { p: 'small', t: '{time}, {name}: the fridge is not a *nightlight*.' },
  { p: 'small', t: '{time}, {name}: still {wakeIn} of sleep on the table. *Grab* it.' },
  { p: 'small', t: '{time}. Shh, {name}. The house is *recharging*. You too?' },
  { p: 'small', t: '{name}, {time}: tomorrow-you just asked for a small *favour*. Bed.' },

  // ---- dawn (6–9:30): you're asleep; for the half-open eye
  { p: 'dawn', t: '{time}, {name}. Shh, still {wakeIn} of *sleep* left.' },
  { p: 'dawn', t: "It's {time}. The world is waking up so you don't *have* to, {name}." },
  { p: 'dawn', t: "{time}: early birds are out. You're the *smart* bird, {name}." },
  { p: 'dawn', t: '{name}, it\'s {time}. Snooze *responsibly*.' },
  { p: 'dawn', t: '{time}, {name}: the sun is up. Nobody said *you* had to be.' },
  { p: 'dawn', t: '{time}. Good morning, {name}. Or good *night*, if you\'re still in it.' },
  { p: 'dawn', t: "It's {time}, {name}. A whole new day, still in the *wrapper*." },
  { p: 'dawn', t: '{time}: the day has loaded, {name}. Press start when *ready*.' },
  { p: 'dawn', t: "{name}, it's {time}. Nothing urgent has happened. *Promise*." },
  { p: 'dawn', t: '{time}, {name}: the morning is being *pre-heated* for you.' },

  // ---- any waking hour
  { p: AWAKE, t: "{name}, it's {time}. That's the whole message. *Enjoy* it." },
  { p: AWAKE, t: 'Breaking: it\'s {time} and {name} is *still* excellent.' },
  { p: AWAKE, t: '{time}, {name}. This clock is *rooting* for you.' },
  { p: AWAKE, t: "{time}, {name}: you're doing better than your *to-do list* thinks." },
  { p: AWAKE, t: '{name}, {time}. Small steps still go *places*.' },
  { p: AWAKE, t: 'Plot twist, {name}: it\'s already {time}. A *good* twist.' },
  { p: AWAKE, t: '{time}, {name}: still here, still *ticking*. Same.' },
  { p: AWAKE, t: "Fun fact, {name}: it's {time}. That's the fact. It's *fun*." },
  { p: AWAKE, t: "{time}. If anyone asks, {name}, you're *exactly* on schedule." },
  { p: AWAKE, t: '{time}, {name}: you look good from here. Trust me, I\'m a *clock*.' },
  { p: AWAKE, t: '{time}, {name}. Every minute so far today: *handled*.' },
  { p: AWAKE, t: "{name}, it's {time}. I'd high-five you, but: *no* hands." },
  { p: AWAKE, t: '{time}, {name}. Two hands on a clock, zero *doubts* about you.' },

  // ---- weekdays (judged on the waking day: 00:30 on Saturday is still Friday night)
  { d: [1], p: AWAKE, t: '{time} on a Monday, {name}. Fresh week, *unlimited* plot.' },
  { d: [1], p: DAYTIME, t: "Monday, {time}, {name}: the week's first page. Write it *nicely*." },
  { d: [1], p: AWAKE, t: "{name}, it's Monday {time}. Every season needs a *pilot* episode." },
  { d: [2], p: AWAKE, t: "Tuesday, {time}, {name}: Monday's *cooler* sibling." },
  { d: [2], p: DAYTIME, t: '{time}, Tuesday. Nobody expects much from Tuesday, {name}. *Surprise* it.' },
  { d: [3], p: AWAKE, t: "Wednesday {time}, {name}: the week's *summit*. Enjoy the view." },
  { d: [3], p: AWAKE, t: "{name}, it's Wednesday. {time}, and it's *downhill* to the weekend." },
  { d: [4], p: AWAKE, t: "Thursday {time}, {name}: Friday's *opening act*." },
  { d: [4], p: AWAKE, t: '{name}, Thursday at {time}: the weekend can *smell* you coming.' },
  { d: [5], p: AWAKE, t: "It's *Friday*, {name}! {time}, and the weekend is in the *lobby*." },
  { d: [5], p: DAYTIME, t: "{name}, it's Friday {time}. The weekend lands in {wknd}." },
  { d: [5], p: LATER, t: 'Friday night, {name}. {time} and *nothing* is due.' },
  { d: [5], p: AWAKE, t: '{time} on a Friday, {name}. The week is a *highlight reel* now.' },
  { d: [6], p: AWAKE, t: "Saturday, {name}. {time} and no agenda. *Chef's kiss*." },
  { d: [6], p: DAYTIME, t: "{name}, it's Saturday {time}. Do one thing purely for *fun*." },
  { d: [6], p: LATER, t: 'Saturday night, {name}! {time}: go be *legendary*.' },
  { d: [6], p: ['dawn', 'morning'], t: 'Saturday {time}, {name}: the alarm has the day off. So do *you*.' },
  { d: [0], p: AWAKE, t: 'Sunday {time}, {name}: rest is *productive*. Look it up.' },
  { d: [0], p: DAYTIME, t: "{name}, it's Sunday {time}. Slow coffee, slower *plans*." },
  { d: [0], p: LATER, t: 'Sunday night, {name}. {time}: the week ahead is *lucky* to have you.' },
  { d: [0], p: ['dawn', 'morning'], t: 'Lazy Sunday, {name}: {time}, and pyjamas count as *formalwear*.' },

  // ---- weather (bands are °C, feels-like; tuned so 15° is a sweater, not a crisis)
  { k: ['freezing'], t: '{temp} at {time}, {name}! Even the *air* wants a blanket.' },
  { k: ['cold'], t: '{temp} at {time}, {name}. Hoodie season is *officially* open.' },
  { k: ['cold'], t: "{name}, it's {temp}. {time}: the perfect excuse for a *hot* drink." },
  { k: ['chilly'], t: '{temp} and crisp at {time}, {name}. *Sweater* weather, the good kind.' },
  { k: ['chilly'], f: ['light'], t: "{name}, {temp} outside. {time}, and the air has *opinions*." },
  { k: ['pleasant'], t: '{temp} at {time}, {name}. Weather this good should be *illegal*.' },
  { k: ['pleasant'], f: ['light', 'notWet'], t: "{name}, it's {temp} and {cond}. {time}: go collect some *sun*." },
  { k: ['pleasant'], f: ['dark', 'notWet'], t: '{time}, {name}: {temp} and calm. Open a *window*, let the night in.' },
  { k: ['warm'], t: '{temp} at {time}, {name}. Cold drinks are now *mandatory*.' },
  { k: ['warm'], f: ['light', 'notWet'], t: '{name}, {temp} out. {time}: shade is the new *VIP* section.' },
  { k: ['hot'], t: '{temp} at {time}, {name}. The sun is doing a *lot* today.' },
  { k: ['hot'], t: "{name}, it's {temp}. {time}: stay cool. *Literally*." },
  { w: ['clear'], f: ['light'], t: '{time}, {name}: not a single cloud on duty. *Blue* sky day.' },
  { w: ['clear'], f: ['dark'], t: '{name}, clear skies at {time}. The *stars* are out tonight.' },
  { w: ['cloudy'], t: "{time}, {name}: the sky's in *soft focus* today." },
  { w: ['fog'], t: '{time}, {name}. Foggy out: the world went into *airplane mode*.' },
  { w: ['drizzle'], t: "{time}, {name}: drizzle. The sky's just *misting* its plants." },
  { w: ['rain'], t: 'Rain at {time}, {name}. Chai and a window seat, *obviously*.' },
  { w: ['rain'], t: "{name}, it's raining. {time}: the best *soundtrack* is free today." },
  { w: ['downpour'], t: "{time}, {name}: it's pouring. Indoors is the new *outdoors*." },
  { w: ['storm'], t: "Thunder at {time}, {name}. The sky's doing *drum solos*." },
  { w: ['snow'], t: 'Snow at {time}, {name}! The world went *quiet* for you.' },
  { f: ['windy'], t: '{time}, {name}: {wind} winds. Hair: *dramatic*. Vibes: same.' },
  { f: ['rainLater'], p: AWAKE, t: '{time}, {name}. {rain} chance of rain later: the *umbrella* wants a walk.' },
  { f: ['uvHigh'], t: '{name}, UV hits {uv} today. {time}: sunscreen is *self-respect*.' },
  { f: ['perfect'], t: '{temp} and {cond} at {time}, {name}. It\'s *perfect* out. Go.' },
  { f: ['sunsetSoon'], t: "Sunset's at {sunset}, {name}. {time}: free *show* in the sky soon." },
  { f: ['sunsetSoon'], t: '{time}, {name}: golden hour at {sunset}. Find a *window*.' },
  { f: ['humid'], t: '{temp} and humid at {time}, {name}. The air is basically *soup*.' },
  { f: ['lengthening'], p: AWAKE, t: '{time}, {name}: the days are growing. {gain} of daylight since the *solstice*.' },

  // ---- special dates
  { s: 'newyear', t: 'Happy *New Year*, {name}! {time} on day one. Fresh *everything*.' },
  { s: 'newyear', t: '{time}, {name}: brand new year, *zero* mistakes in it.' },
  { s: 'nye', t: "*New Year's Eve*, {name}! {time}: one last lap. Make it a *good* one." },
  { s: 'nye', t: "{time} on the year's last day, {name}. What a *run*." },
  { s: 'xmaseve', t: '*Christmas Eve*, {name}. {time}, and cosy mode is fully *on*.' },
  { s: 'xmas', t: '*Merry Christmas*, {name}! {time}: eat, rest, *repeat*.' },
  { s: 'xmas', t: '{time} on *Christmas*, {name}. Zero emails, extra *dessert*.' },
  { s: 'halloween', t: 'Happy *Halloween*, {name}. {time}: guard the *snacks*.' },
  { s: 'valentines', t: "*Valentine's Day*, {name}. {time}: send someone a *nice* text." },
  { s: 'piday', t: 'Happy *Pi Day*, {name}! {time}: 3.14 slices of pie, *minimum*.' },
  { s: 'aprilfools', t: "*April 1st*, {name}. It's {time}, *allegedly*. Trust no one." },
  { s: 'fri13', t: '*Friday the 13th*, {name}. {time}, and your luck looks *fine* to me.' },
  { s: 'leap', t: '*Leap day*, {name}! A bonus {day} at {time}. *Free* day, spend it well.' },
  { s: 'monthstart', p: AWAKE, t: 'New month, {name}. {time}, and {month} is *all* yours.' },
  { s: 'monthstart', p: AWAKE, t: "{time}, {name}: page one of {month}. *Nice* handwriting so far." },

  // ---- Ambient board: what the sensors notice
  { top: true, f: ['nosenses'], t: "Hi {name}. Tap me and switch on my *senses*. It's {time}." },
  { e: 'back', t: 'Welcome back, {name}! You were gone {away}. It\'s {time}.' },
  { e: 'back', t: "{name}'s back! {time}. I *totally* didn't count the {away}." },
  { e: 'back', t: "There you are, {name}. {away} away, {time} now. *Missed* you." },
  { e: 'back', t: '{time}. {name} has re-entered the *building*. Away: {away}.' },
  { e: 'back', f: ['overnight'], t: "Good morning, {name}! It's {time}. I kept the *night* safe for you." },
  { e: 'back', f: ['overnight'], t: "{time}, {name}: you're up! The desk *missed* you." },
  { e: 'lightsOff', t: "Lights off at {time}, {name}? I'll go *red* for your eyes." },
  { e: 'lightsOff', t: '{time}, {name}: it got dark. Dimming to *ember* mode.' },
  { e: 'lightsOn', p: AWAKE, t: 'Lights on! {time}, {name}. I can *see* again.' },
  { e: 'lightsOn', p: ASLEEP, t: '{time}, {name}? Lights on *this* early? Bold.' },
  { e: 'lifted', t: 'Whoa, {name}! I get *dizzy*. It\'s {time}, put me down gently.' },
  { e: 'lifted', t: "{time}, {name}: I'm a desk clock, not a *pocket* clock." },
  { e: 'longSit', p: AWAKE, t: "{name}, you've been here {sat}. {time}: the *chair* needs a break." },
  { e: 'longSit', p: AWAKE, t: '{sat} at the desk, {name}. {time}: a *stretch* would be legendary.' },
  { f: ['knock'], t: 'Knock knock. Who\'s there? It\'s {time}, {name}. *Ta-da*.' },
  { f: ['knock'], t: 'You knocked, {name}? Fresh message, served at *{time}*.' },
  { f: ['lively'], t: "Sounds lively in here, {name}. {time}, and I'm *glowing* about it." },
  { f: ['lively'], t: '{time}, {name}: great *acoustics* in here today.' },
  { f: ['lively'], p: LATER, t: "{time}, {name}. Turn it *up*, I'll do the lights." },
  { f: ['roomDark'], p: LATER, t: '{time}, {name}. Dark room, red glow. Very *cinematic*.' },
  { f: ['roomDark'], p: AWAKE, t: '{name}, {time}: just you, me and the *dark*. Cosy.' },
];

// Weather lines are for waking hours: nobody needs the temperature at 3am.
TEMPLATES.forEach((t) => { if ((t.k || t.w) && !t.p) t.p = AWAKE; });

// Second sentences: a live fact added to some messages when it fits. Same conditions
// as templates. Only shown now and then, so most messages stay about the time.
export const TAILS = [
  { p: AWAKE, t: 'Outside: {temp} and {cond}.' },
  { p: AWAKE, t: "It's {temp} out, feels like {feels}." },
  { p: ['morning', 'midday'], t: 'Today tops out at {hi}.' },
  { p: LATER, t: 'Tomorrow peaks at {hiTmrw}.' },
  { f: ['rainLater'], p: AWAKE, t: '{rain} chance of rain soon.' },
  { f: ['light'], p: DAYTIME, t: 'Sunset is at {sunset}.' },
  { d: [5], p: DAYTIME, t: 'The weekend starts in {wknd}.' },
  { f: ['lengthening'], p: AWAKE, t: 'Daylight is up {gain} since the solstice.' },
  { p: ASLEEP, t: 'Alarm-free for {wakeIn} more.' },
];
const TAIL_ODDS = 0.4;

// Data tokens glow bright; context words ({day}, {month}) stay normal.
const QUIET = new Set(['day', 'month']);

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
TEMPLATES.forEach((t) => (t.id = hash(t.t).toString(36)));
TAILS.forEach((t) => (t.id = hash(t.t).toString(36)));

/* ---------------- context ---------------- */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function fmtTime(d, hour24) {
  const m = String(d.getMinutes()).padStart(2, '0');
  if (hour24) return `${String(d.getHours()).padStart(2, '0')}:${m}`;
  return `${((d.getHours() + 11) % 12) + 1}:${m}${d.getHours() < 12 ? 'am' : 'pm'}`;
}

/** A duration in minutes, as "45 min" or "2h 05m". */
export function fmtDur(min) {
  min = Math.max(1, Math.round(min));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}h`;
}

/** The waking day `d` belongs to: until SLEEP o'clock it's still the evening before. */
function wakingDay(d) {
  return new Date(d.getTime() - SLEEP * 3600e3);
}

export function slotOf(d) {
  let h = d.getHours() + d.getMinutes() / 60;
  if (h < SLEEP) h += 24;
  const i = SLOTS.findIndex(([a, b]) => h >= a && h < b);
  const w = wakingDay(d);
  return { index: i, part: SLOTS[i][2], key: `${w.getFullYear()}-${w.getMonth() + 1}-${w.getDate()}#${i}` };
}

const daylight = (d, geo) => {
  const s = sunTimes(d, geo.lat, geo.lon);
  return s.sunrise && s.sunset ? s.sunset - s.sunrise : null;
};

/** Minutes of daylight gained since the last winter solstice, while days are getting longer. */
function daylightGain(d, geo) {
  if (!geo) return null;
  const y = d.getFullYear();
  const north = geo.lat >= 0;
  // Shortest day: ~21 Dec in the north, ~21 Jun in the south.
  let ref = north ? new Date(y, 11, 21) : new Date(y, 5, 21);
  if (ref > d) ref = north ? new Date(y - 1, 11, 21) : new Date(y - 1, 5, 21);
  if ((d - ref) / 864e5 > 182) return null; // past midsummer: days are getting shorter
  const a = daylight(ref, geo);
  const b = daylight(d, geo);
  return a && b ? (b - a) / 60000 : null;
}

/**
 * Everything a template might need, for the moment `d`.
 * opts: { name, hour24, weather (from weather.js) | null, sun: { sunrise, sunset } | null,
 *         geo | null, senses: { flags, tokens, event } | null (Ambient board) }
 */
export function context(d, { name, hour24, weather, sun, geo, senses }) {
  const now = d.getTime();
  const y = d.getFullYear();
  const mo = d.getMonth();
  const date = d.getDate();
  const wd = wakingDay(d);
  const dow = wd.getDay();
  const h = d.getHours() + d.getMinutes() / 60;

  const tokens = {
    name,
    time: fmtTime(d, hour24),
    day: DAYS[d.getDay()],
    month: MONTHS[mo],
  };
  if (dow === 5 && h >= WAKE && h < 17.5) tokens.wknd = fmtDur((18 - h) * 60);
  if (h >= SLEEP && h < WAKE) {
    tokens.wakeIn = fmtDur((WAKE - h) * 60);
  }

  const flags = new Set();
  const special = new Set();
  const md = `${mo + 1}-${date}`;
  const SPECIAL = { '1-1': 'newyear', '12-31': 'nye', '12-24': 'xmaseve', '12-25': 'xmas', '10-31': 'halloween', '2-14': 'valentines', '3-14': 'piday', '4-1': 'aprilfools', '2-29': 'leap' };
  if (SPECIAL[md]) special.add(SPECIAL[md]);
  if (d.getDay() === 5 && date === 13) special.add('fri13');
  if (date === 1 && mo !== 0) special.add('monthstart');

  // Sun: prefer the forecast's times, else the computed ones.
  const rise = weather?.today?.sunrise ?? sun?.sunrise?.getTime?.();
  const set = weather?.today?.sunset ?? sun?.sunset?.getTime?.();
  let dark = h < 6.5 || h >= 18.5;
  if (rise && set) {
    dark = now < rise || now > set;
    tokens.sunrise = fmtTime(new Date(rise), hour24);
    tokens.sunset = fmtTime(new Date(set), hour24);
    if (set - now > 0 && set - now <= 75 * 60000) flags.add('sunsetSoon');
  } else if (weather) {
    dark = !weather.isDay;
  }
  flags.add(dark ? 'dark' : 'light');

  const gain = daylightGain(d, geo);
  if (gain != null && gain >= 2) {
    tokens.gain = fmtDur(gain);
    flags.add('lengthening');
  }

  let wx = null;
  if (weather) {
    const cat = category(weather.code);
    wx = { cat, band: band(weather.feels) };
    const deg = (v) => `${Math.round(v)}°C`;
    Object.assign(tokens, {
      temp: deg(weather.temp),
      feels: deg(weather.feels),
      hi: deg(weather.today.hi),
      lo: deg(weather.today.lo),
      cond: describe(weather.code),
      wind: `${Math.round(weather.wind)} km/h`,
      uv: String(Math.round(weather.today.uv)),
      hiTmrw: deg(weather.tomorrow.hi),
    });
    const wet = WET.includes(cat) || cat === 'snow';
    if (!wet) flags.add('notWet');
    if (weather.wind >= 30) flags.add('windy');
    if (weather.humidity >= 80 && weather.temp >= 26) flags.add('humid');
    if (weather.today.uv >= 8 && h < 16 && !dark) flags.add('uvHigh');
    const c = weather.feels;
    if (!wet && weather.code <= 2 && c >= 20 && c <= 28 && weather.wind < 20 && !dark) flags.add('perfect');
    const soon = weather.hourly.filter((x) => x.t > now && x.t <= now + 6 * 3600e3);
    const pop = Math.max(0, ...soon.map((x) => x.pop));
    if (!wet && pop >= 50) {
      flags.add('rainLater');
      tokens.rain = `${pop}%`;
    }
  }

  let event = null;
  if (senses) {
    senses.flags?.forEach((f) => flags.add(f));
    Object.assign(tokens, senses.tokens);
    event = senses.event || null;
  }

  return { d, dow, slot: slotOf(d), flags, special, wx, tokens, hour24, event };
}

/* ---------------- templates → text ---------------- */

const asList = (v) => (v == null ? null : Array.isArray(v) ? v : [v]);
const tokensOf = (t) => [...t.t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

/** Does template `t` apply in context `c`? (Ignores whether it fits on the board.) */
export function applies(t, c) {
  const p = asList(t.p);
  if (p && !p.includes(c.slot.part)) return false;
  if (t.d && !t.d.includes(c.dow)) return false;
  if (t.s && !c.special.has(t.s)) return false;
  if (t.e && t.e !== c.event?.type) return false;
  if (t.w && !(c.wx && t.w.includes(c.wx.cat))) return false;
  if (t.k && !(c.wx && t.k.includes(c.wx.band))) return false;
  if (t.f && !t.f.every((f) => c.flags.has(f))) return false;
  return tokensOf(t).every((k) => c.tokens[k] != null);
}

/** Fill a template: returns [{ ch, hi }] in font-safe characters. */
export function fill(t, tokens) {
  const out = [];
  const push = (s, hi) => { for (const ch of toFont(s)) out.push({ ch, hi }); };
  const re = /\{(\w+)\}|\*([^*]+)\*|([^{*]+)/g;
  let m;
  while ((m = re.exec(t.t))) {
    if (m[1]) push(String(tokens[m[1]]), !QUIET.has(m[1]));
    else if (m[2]) push(m[2].replace(/\{(\w+)\}/g, (_, k) => tokens[k]), true);
    else push(m[3], false);
  }
  return out;
}

/* ---------------- line layout ---------------- */

const SHORT_END = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'or', 'at', 'is', 'in', 'on']);

/**
 * Break chars into left-aligned lines for a cols×rows board.
 *
 * The fewest lines that fit are used (the board shows only those rows, so the block is
 * always centred). Lines are filled across the board (ragged right), avoiding a stub
 * last line and lines that end on "the", "a"…
 */
export function layout(chars, cols, rows) {
  const words = [];
  let cur = [];
  for (const c of chars) {
    if (c.ch === ' ') { if (cur.length) words.push(cur); cur = []; }
    else cur.push(c);
  }
  if (cur.length) words.push(cur);
  if (!words.length || words.some((w) => w.length > cols)) return null;

  const text = words.map((w) => w.map((c) => c.ch).join(''));
  const lens = words.map((w) => w.length);
  const lineLen = (a, b) => lens.slice(a, b).reduce((x, y) => x + y, 0) + (b - a - 1);

  for (let L = 1; L <= rows; L++) {
    if (L > words.length) break;
    let best = null;
    const go = (start, left, acc) => {
      if (left === 1) {
        if (lineLen(start, lens.length) > cols) return;
        const lines = [...acc, [start, lens.length]];
        const ls = lines.map(([a, b]) => lineLen(a, b));
        // Fill every line across the board; the last may be shorter, but not a stub.
        let score = ls.slice(0, -1).reduce((sc, l) => sc + (cols - l) ** 2, 0);
        const last = ls[ls.length - 1];
        if (lines.length > 1 && last < cols / 3) score += 60 + (cols / 3 - last) ** 2;
        lines.forEach(([a, b]) => {
          if (b - a > 1 && SHORT_END.has(text[b - 1].toLowerCase())) score += 6;
        });
        if (!best || score < best.score) best = { score, lines };
        return;
      }
      for (let end = start + 1; end <= lens.length - (left - 1); end++) {
        if (lineLen(start, end) > cols) break;
        go(end, left - 1, [...acc, [start, end]]);
      }
    };
    go(0, L, []);
    if (best) {
      return best.lines.map(([a, b]) => {
        const line = [];
        for (let i = a; i < b; i++) {
          if (i > a) line.push({ ch: ' ', hi: false });
          line.push(...words[i]);
        }
        return line;
      });
    }
  }
  return null;
}

/* ---------------- choosing ---------------- */

const WORST_TIME = { false: '12:59pm', true: '23:59' };
const PLAIN = new Set(['name', 'time']);
const WORST_TOKENS = (c) => ({ ...c.tokens, time: WORST_TIME[!!c.hour24] });

/**
 * The full message: template `t` plus, now and then (when it fits), one live fact from
 * TAILS that doesn't repeat what the template already says. `seed` keeps it stable.
 */
export function compose(t, c, cols, rows, seed = '') {
  if (t.e || t.top || hash(`${seed}|tail`) / 2 ** 32 >= TAIL_ODDS) return fill(t, c.tokens);
  const own = new Set(tokensOf(t).filter((k) => !PLAIN.has(k)));
  const tails = TAILS.filter((x) => applies(x, c) && !tokensOf(x).some((k) => own.has(k)))
    .map((x) => ({ x, r: hash(seed + x.id) }))
    .sort((a, b) => a.r - b.r);
  for (const { x } of tails) {
    const join = (tokens) => [...fill(t, tokens), { ch: ' ', hi: false }, ...fill(x, tokens)];
    if (layout(join(WORST_TOKENS(c)), cols, rows)) return join(c.tokens);
  }
  return fill(t, c.tokens);
}

export function fits(t, c, cols, rows) {
  return !!layout(fill(t, WORST_TOKENS(c)), cols, rows);
}

// How strongly a template competes when it applies. Special dates nearly always show up
// on the day; notable weather and things the sensors noticed come next. Everything
// else (time of day, weekday, ordinary weather) competes evenly, so most messages are
// simply about the time.
const NOTABLE_W = ['fog', 'drizzle', 'rain', 'downpour', 'snow', 'storm'];
const NOTABLE_F = ['windy', 'humid', 'uvHigh', 'perfect', 'rainLater', 'sunsetSoon', 'knock', 'lively', 'roomDark'];
function weight(t) {
  if (t.s) return 40;
  if (t.w?.some((w) => NOTABLE_W.includes(w)) || t.f?.some((f) => NOTABLE_F.includes(f))) return 3;
  if (t.k?.some((k) => k === 'freezing' || k === 'hot')) return 2;
  return 1;
}

function pick(pool) {
  const w = pool.map(weight);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) if ((r -= w[i]) <= 0) return pool[i];
  return pool[pool.length - 1];
}

/** Pick a template for context `c`, avoiding the most recently shown ids (newest first in `recent`). */
export function choose(c, recent, cols, rows) {
  const ok = TEMPLATES.filter((t) => applies(t, c) && fits(t, c, cols, rows));
  if (!ok.length) return null;
  // A sensor event or a setup hint wins outright; prefer one not shown lately.
  const urgent = ok.filter((t) => t.e || t.top);
  if (urgent.length) {
    const fresh = urgent.filter((t) => !recent.slice(0, 6).includes(t.id));
    const pool = (fresh.length ? fresh : urgent);
    // Lines written for this exact situation (e.g. coming back in the morning) go first.
    const best = Math.max(...pool.map((t) => (t.f || []).length));
    return pick(pool.filter((t) => (t.f || []).length === best));
  }
  // Exclude recent history, newest first, but keep a quarter of the options open so the
  // order never settles into a fixed rotation.
  const ids = new Set(ok.map((t) => t.id));
  const keep = Math.max(1, Math.ceil(ok.length / 4));
  const avoid = new Set();
  for (const id of recent) {
    if (!ids.has(id)) continue;
    if (avoid.size >= ok.length - keep) break;
    avoid.add(id);
  }
  return pick(ok.filter((t) => !avoid.has(t.id)));
}

export const byId = (id) => TEMPLATES.find((t) => t.id === id);
