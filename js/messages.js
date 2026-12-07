// Context-aware one-liners for the message board.
//
// Every template is one sentence containing {name} and {time}. Templates carry
// conditions; a message is picked per time slot (every 2–2.5 h) from those that
// apply right now, weighted towards the most specific (special dates > notable
// weather > weekday > time of day), avoiding anything shown recently.
//
// Syntax: {token} is filled in and glows bright; *words* glow bright too.
//   p: time-of-day parts   d: weekdays (0 = Sun)   s: special date
//   w: weather categories  k: temperature bands   f: flags that must hold

import { toFont } from './font5x7.js';
import { category, describe, band, toC, kmh, windUnit } from './weather.js';

// Slots: [startHour, endHour, part]. The message changes at each boundary.
const SLOTS = [
  [0, 2.5, 'late'], [2.5, 5, 'late'], [5, 7.5, 'early'], [7.5, 10, 'morning'], [10, 12, 'morning'],
  [12, 14.5, 'midday'], [14.5, 17, 'afternoon'], [17, 19.5, 'evening'], [19.5, 22, 'night'], [22, 24, 'night'],
];
const WORK = ['morning', 'midday', 'afternoon'];
const DAY = ['early', 'morning', 'midday', 'afternoon', 'evening'];
const AFTER = ['evening', 'night'];
const WET = ['drizzle', 'rain', 'downpour', 'storm'];

export const TEMPLATES = [
  // ---- late night (00:00–05:00)
  { p: 'late', t: "It's {time}, {name}: even your bugs are asleep." },
  { p: 'late', t: '{time} and still up, {name}? Bold. Drink *water*.' },
  { p: 'late', t: 'Nothing good gets decided at {time}, {name}. *Bed*.' },
  { p: 'late', t: '{name}, every idea feels genius at {time}: verify at noon.' },
  { p: 'late', t: '{time}, {name}: the *moon* has the night shift, clock out.' },
  { p: 'late', t: "Psst {name}, it's {time}: tomorrow-you wants *sleep*." },
  { p: 'late', t: '{time}: prime hours for owls, raccoons and {name}.' },
  { p: 'late', t: "{name}, it's {time}: the internet will still exist at 9." },
  { p: 'late', t: 'Still awake at {time}, {name}? Your *pillow* filed a complaint.' },
  { p: 'late', t: '{time}, {name}: even the servers are in low power mode.' },
  { p: 'late', t: '{name}, {time} is not a deadline, it is a *warning*.' },
  { p: ['late', 'night'], f: ['dark'], t: '{temp} and dark at {time}, {name}: *blanket* o\'clock.' },
  { p: 'late', t: "{time}, {name}. Whatever it is, it'll be smaller after *sleep*." },
  { p: 'late', t: '{name}, at {time} the only thing compiling is *regret*.' },
  { p: 'late', t: "{time}: the hour of 'just one more', {name}. It's never one." },
  { p: 'late', t: '{time}, {name}: the fridge light is not a *sunrise*.' },
  { p: 'late', t: '{name}, {time} is when tabs multiply. *Close* the laptop.' },
  { p: 'late', t: 'Night owl report: {name}, still online at {time}.' },
  { p: 'late', t: '{time}, {name}: write the idea down, then *sleep* on it.' },
  { p: 'late', t: "{name}, it's {time}: your alarm is already judging you." },
  { p: 'late', t: 'The {time} club has one member, {name}: *you*.' },
  { p: 'late', t: '{time}, {name}: stars on, *lights* off.' },
  { p: 'late', t: "{name}, it's {time}: dreams are free, go collect some." },
  { p: 'late', t: '{time} and wide awake, {name}? Breathe in 4, out *8*.' },
  { p: 'late', t: 'Technically, {time} is morning, {name}. Still: *bed*.' },
  { p: 'late', t: '{name}, {time}: the bugs will look smaller in *daylight*.' },

  // ---- early morning (05:00–07:30)
  { p: 'early', t: 'Up at {time}, {name}? The sun barely beat you.' },
  { p: 'early', t: 'Good morning {name}: {time}, and today is *unwritten*.' },
  { p: 'early', t: '{time}, {name}: *coffee* first, ambition second.' },
  { p: 'early', t: "Rise and shine, {name}: it's {time} and the world is quiet." },
  { p: 'early', t: "{name}, it's {time}: early bird mode *activated*." },
  { p: 'early', t: 'Morning {name}! At {time}, do the *hard thing* first.' },
  { p: 'early', t: '{time}, {name}: stretch, sip, then *conquer*.' },
  { p: 'early', t: '{name}, {time}: no notifications yet, enjoy the *silence*.' },
  { p: 'early', t: '{time}, {name}: the day is a fresh *save file*.' },
  { p: 'early', t: 'Morning {name}: {temp} and {cond} at {time}, dress for it.' },
  { p: 'early', t: '{time} and {temp} out, {name}: today tops out at {hi}.' },
  { p: 'early', f: ['beforeSunrise'], t: "Sunrise is at {sunrise}, {name}: you're early at {time}." },
  { p: 'early', t: '{time}, {name}: the sunrise called, it is *impressed*.' },
  { p: 'early', t: "{name}, {time}: the world is still loading. You're *ahead*." },
  { p: 'early', t: 'Early start, {name}? {time}: *hydrate*, then caffeinate.' },
  { p: 'early', t: '{time}, {name}: open the curtains, let the day *in*.' },
  { p: 'early', t: "{name}, it's {time}: make the bed, win the *first* battle." },
  { p: 'early', t: 'Morning {name}: {time} is the *quietest* hour, use it.' },
  { p: 'early', t: '{time}, {name}: five minutes of nothing before everything.' },
  { p: 'early', t: 'Hey {name}, {time}: the *kettle* believes in you.' },
  { p: 'early', t: '{name}, at {time} even emails are asleep. Think *freely*.' },
  { p: 'early', t: 'Good morning {name}! {time}, and no meetings exist yet.' },
  { p: 'early', t: '{time}, {name}: plan the day before it plans *you*.' },
  { p: 'early', t: '{time}, {name}: the early bird gets the *quiet*.' },
  { p: 'early', t: '{name}, {time}: slow breakfast, fast *brain*.' },
  { p: 'early', f: ['dark'], t: '{time} and still dark, {name}: you beat the *sun* up.' },

  // ---- morning (07:30–12:00)
  { p: 'morning', t: '{time}, {name}: deep work hours are now *open*.' },
  { p: 'morning', t: 'Morning {name}! At {time} your brain is in *beast mode*.' },
  { p: 'morning', t: "It's {time}, {name}: eat the *frog* before it eats you." },
  { p: 'morning', t: "{name}, {time}: the inbox can wait, ideas can't." },
  { p: 'morning', t: 'Coffee number two at {time}, {name}? No judgement.' },
  { p: 'morning', t: 'Good morning {name}: {time} on a {day}, all systems *go*.' },
  { p: 'morning', t: "Hey {name}, it's {time}: one small *win* before lunch?" },
  { p: 'morning', t: "{time}, {name}: ship something, even if it's tiny." },
  { p: 'morning', t: "{name}, it's {time}: close 12 tabs, open one *idea*." },
  { p: 'morning', t: '{time}, {name}: future-you will thank present-you.' },
  { p: 'morning', t: '{temp} and {cond} at {time}, {name}: good *focus* weather.' },
  { p: 'morning', t: '{temp} at {time}, {hi} later: a *layers* day, {name}.' },
  { p: 'morning', t: '{time}, {name}: *focus* now, scroll later.' },
  { p: 'morning', t: "{name}, it's {time}: make the *list*, then ignore half." },
  { p: 'morning', t: 'Status at {time}: {name} is caffeinated and *dangerous*.' },
  { p: 'morning', t: '{time}, {name}: single-tasking is a *superpower*.' },
  { p: 'morning', t: 'Morning {name}! {time}: notifications off, brain *on*.' },
  { p: 'morning', t: "{time}, {name}: do the thing you're *avoiding* first." },
  { p: 'morning', t: "{name}, it's {time}: that meeting could be an *email*." },
  { p: 'morning', t: '{time} and the coffee is working, {name}. *Probably*.' },
  { p: 'morning', t: '{name}, at {time} your attention is *premium*. Spend well.' },
  { p: 'morning', t: '{time}, {name}: posture check. Yes, *you*.' },
  { p: 'morning', t: '{time}, {name}: momentum beats *motivation*.' },
  { p: 'morning', t: '{name}, {time}: one deep breath, then *dive* in.' },
  { p: 'morning', t: "{time}, {name}: your brain's best hours are *now*." },
  { p: 'morning', t: 'Hey {name}, {time}: *progress* over perfection today.' },
  { p: 'morning', t: "{name}, it's {time}. Glasses of water so far: *one*?" },
  { p: 'morning', t: '{time}, {name}: big task, small first *step*.' },

  // ---- midday (12:00–14:30)
  { p: 'midday', t: "{time}, {name}: lunch isn't optional, it's *strategy*." },
  { p: 'midday', t: 'Halfway there, {name}: {time} and still standing.' },
  { p: 'midday', t: "{name}, it's {time}: stand up, stretch, look far away." },
  { p: 'midday', t: "Lunch o'clock, {name}: {time} and your stomach agrees." },
  { p: 'midday', t: "{name}, {time}: drink *water*, you're mostly made of it." },
  { p: 'midday', t: '{time}, {name}: morning done, afternoon *negotiable*.' },
  { p: 'midday', t: "{name}, it's {time}: eat away from the screen today." },
  { p: 'midday', t: "It's {time}, {name}: feed the human, then the backlog." },
  { p: 'midday', t: "{time}: half the day gone, {name}, and that's okay." },
  { p: 'midday', f: ['notWet', 'light'], k: ['mild', 'warm'], t: '{temp} and {cond} at {time}: eat outside, {name}.' },
  { p: 'midday', t: '{time}, {name}: lunch break, not a *keyboard* picnic.' },
  { p: 'midday', t: '{time}, {name}: halfway mark. *Refuel* for round two.' },
  { p: 'midday', t: 'Snack check at {time}, {name}: *protein* beats a crash.' },
  { p: 'midday', t: '{name}, {time}: step outside for 10, the screen will wait.' },
  { p: 'midday', t: '{time}, {name}: look 20 feet away for *20 seconds*.' },
  { p: 'midday', t: "{name}, it's {time}: chew slowly, emails can't *chase* you." },
  { p: 'midday', t: "{time}, {name}: what's for lunch is a valid *priority*." },
  { p: 'midday', t: '{name}, {time}: the afternoon is a fresh *tab*.' },
  { p: 'midday', t: '{time} and hungry? Classic {name}. Eat something *green*.' },
  { p: 'midday', t: '{name}, at {time} a walk counts as *productivity*.' },
  { p: 'midday', t: '{time}, {name}: reply to one message, then go *eat*.' },
  { p: 'midday', t: 'Lunch at {time}, {name}? Leftovers are *meal prep*.' },
  { p: 'midday', f: ['light', 'notWet'], t: '{time}, {name}: go borrow some *vitamin D*.' },
  { p: 'midday', t: '{name}, {time}: the second half starts *now*.' },

  // ---- afternoon (14:30–17:00)
  { p: 'afternoon', t: 'The {time} slump is real, {name}: walk it off.' },
  { p: 'afternoon', t: "{name}, it's {time}: *tea* time and a second wind." },
  { p: 'afternoon', t: '{time}, {name}: finish one thing before starting two.' },
  { p: 'afternoon', t: 'Afternoon {name}: {time}, energy low, *standards* high.' },
  { p: 'afternoon', t: '{time} and the finish line is in sight, {name}.' },
  { p: 'afternoon', t: '{name}, at {time} a short *walk* beats a third coffee.' },
  { p: 'afternoon', t: "{time}, {name}: answer that message you've been dodging." },
  { p: 'afternoon', t: '{name}, {time}: snack, stretch, one more *push*.' },
  { p: 'afternoon', t: 'Check-in, {name}: {time}, shoulders *down*, jaw unclenched.' },
  { p: 'afternoon', t: '{time}, {name}: three small tasks or one good one?' },
  { p: 'afternoon', f: ['notWet', 'light'], t: '{temp} and {cond}, {name}: {time} is *walk* weather.' },
  { p: 'afternoon', t: '{time}, {name}: the afternoon wall is made of *paper*.' },
  { p: 'afternoon', t: "{name}, it's {time}: one more *task*, then a victory lap." },
  { p: 'afternoon', t: '{time}, {name}: drink *water*, headaches are messengers.' },
  { p: 'afternoon', t: 'Afternoon {name}! {time}: perfect hour for *boring* tasks.' },
  { p: 'afternoon', t: '{time}, {name}: open a window, *reboot* the brain.' },
  { p: 'afternoon', t: '{name}, {time}: tidy the desk, tidy the *mind*.' },
  { p: 'afternoon', t: "{time} already, {name}? Time flies when you're *busy*." },
  { p: 'afternoon', t: "{name}, it's {time}: write tomorrow's first task *now*." },
  { p: 'afternoon', t: '{time}, {name}: a 10-minute *nap* is a legit strategy.' },
  { p: 'afternoon', t: '{name}, {time}: if it takes 2 minutes, do it *now*.' },
  { p: 'afternoon', t: 'Afternoon check, {name}: {time}. Eaten? *Moved*? Good.' },
  { p: 'afternoon', t: "{name}, {time}: you're closer to *done* than you think." },
  { p: 'afternoon', t: '{time}, {name}: the coffee wore off, the *talent* did not.' },
  { p: 'afternoon', t: "{time}, {name}: future plans? Today's *done* list first." },

  // ---- evening (17:00–19:30)
  { p: 'evening', t: '{time}, {name}: close the laptop, open a window.' },
  { p: 'evening', t: "Evening {name}! {time} is for things that aren't *work*." },
  { p: 'evening', t: "{name}, it's {time}: what went *right* today?" },
  { p: 'evening', t: 'Clocking out at {time}, {name}? You earned it.' },
  { p: 'evening', t: '{time} and winding down, {name}: you did *good*.' },
  { p: 'evening', t: '{name}, {time}: dinner, music, zero notifications.' },
  { p: 'evening', t: '{time}, {name}: a good time to call someone you like.' },
  { p: 'evening', t: "{name}, it's {time}: cook something, even if it's toast." },
  { p: 'evening', t: '{time}, {name}: log off like you *mean* it.' },
  { p: 'evening', t: '{temp}, {cond} evening, {name}: {time}, *cosy* mode.' },
  { p: 'evening', f: ['dark'], t: '{time} and dark already, {name}: lamps on, pace down.' },
  { p: 'evening', t: '{time}, {name}: the workday is *over*. Tell your brain.' },
  { p: 'evening', t: "{name}, it's {time}: go outside, look at the *sky*." },
  { p: 'evening', t: '{time}, {name}, dinner ideas: anything but *cereal*.' },
  { p: 'evening', t: 'Evening {name}! {time}, perfect for a *slow* walk.' },
  { p: 'evening', t: '{name}, {time}: work stays at work, even at *home*.' },
  { p: 'evening', t: '{time}, {name}: put on music. The *good* one.' },
  { p: 'evening', t: "{name}, it's {time}: text a friend back, they *miss* you." },
  { p: 'evening', t: '{time}, {name}: your hobbies are *calling*. Pick up.' },
  { p: 'evening', t: '{name}, {time}: nothing productive required. *Promise*.' },
  { p: 'evening', t: '{time}, {name}: today is done. Tomorrow can *wait*.' },
  { p: 'evening', t: '{name}, at {time} the couch is officially *open*.' },
  { p: 'evening', t: 'Evening plan, {name}: {time}, food, fun, *feet up*.' },
  { p: 'evening', t: '{name}, {time}: celebrate one *small* win from today.' },
  { p: 'evening', t: "{time}, {name}: the best views aren't on *screens*." },
  { p: 'evening', t: '{time}, {name}: recharge *yourself*, not just the phone.' },

  // ---- night (19:30–24:00)
  { p: 'night', t: '{time}, {name}: screens down soon, *sleep* says thanks.' },
  { p: 'night', t: 'Good evening {name}: {time}, time to *unplug*.' },
  { p: 'night', t: '{name}, {time}: plan tomorrow in 3 bullets, then *rest*.' },
  { p: 'night', t: '{time} already, {name}? The day flew. So did you.' },
  { p: 'night', t: 'Wind-down mode, {name}: {time}, dim lights, slow thoughts.' },
  { p: 'night', t: '{name}, {time}: read 10 pages of something not glowing.' },
  { p: 'night', t: "It's {time}, {name}: the to-do list can sleep too." },
  { p: 'night', t: '{time}, {name}: that email reads better at 9am.' },
  { p: 'night', t: '{time}, {name}: brush, alarm, lights, *legend*.' },
  { p: 'night', t: "{name}, it's {time}: doomscrolling is not a sleep aid." },
  { p: 'night', t: '{temp} outside at {time}, {name}: *blanket* weather.' },
  { p: 'night', t: '{name}, tomorrow hits {hiTmrw}: it is {time}, rest up.' },
  { p: 'night', t: '{time}, {name}: blue light out, *books* in.' },
  { p: 'night', t: "{time}, {name}: tomorrow's problems are *tomorrow's*." },
  { p: 'night', t: '{time}, {name}: stretch for 5 minutes, *sleep* for 8 hours.' },
  { p: 'night', t: '{name}, {time}: one episode means *one* episode.' },
  { p: 'night', t: '{time}, {name}: progress saved. Time to *quit* the game.' },
  { p: 'night', t: "{name}, it's {time}: cool room, dark room, *sleepy* room." },
  { p: 'night', t: "{time}, {name}: jot tomorrow's top *three*, then rest." },
  { p: 'night', t: "{name}, at {time} the best feature is *airplane mode*." },
  { p: 'night', t: '{time}, {name}: something good happened today. Name *one*.' },
  { p: 'night', t: "{name}, it's {time}: set the alarm, *forgive* it in advance." },
  { p: 'night', t: '{time}, {name}: lights low, *thoughts* slower.' },
  { p: 'night', t: 'Late-ish, {name}: {time}. Snacks now are a *trap*.' },
  { p: 'night', t: "{name}, {time}: park the thoughts, they'll be there at *9*." },
  { p: 'night', t: '{time} and quiet, {name}: the *best* kind of evening.' },

  // ---- weekdays
  { d: [1], p: WORK, t: 'Monday at {time}, {name}: the week is a blank *canvas*.' },
  { d: [1], p: DAY, t: '{name}, Monday, {time}: small steps still *count*.' },
  { d: [1], p: DAY, t: "It's Monday, {name}: {time}, everyone is rebooting." },
  { d: [2], p: DAY, t: 'Tuesday, {time}, {name}: the most *underrated* day.' },
  { d: [2], p: DAY, t: "{time} on a Tuesday, {name}: Monday's chaos, no surprises." },
  { d: [3], p: DAY, t: 'Wednesday {time}, {name}: halfway up the *hill*.' },
  { d: [3], p: DAY, t: "{name}, it's hump day: {time}, downhill from here." },
  { d: [4], p: DAY, t: 'Thursday {time}, {name}: *Friday* is loading.' },
  { d: [4], p: DAY, t: '{name}, Thursday at {time}: finish strong, weekend is near.' },
  { d: [5], p: DAY, t: "It's *Friday*, {name}! {time}: ship it, then celebrate." },
  { d: [5], p: WORK, t: '{name}, Friday at {time}: no new fires, only *weekend*.' },
  { d: [5], p: WORK, t: 'Friday {time}, {name}: the *weekend* lands in {wknd}.' },
  { d: [5], p: DAY, t: 'TGIF {name}: {time}, and this week is almost *history*.' },
  { d: [6], p: DAY, t: 'Saturday, {name}: {time} and nowhere to be. *Perfect*.' },
  { d: [6], p: DAY, t: "{name}, it's Saturday {time}: do one thing just for *fun*." },
  { d: [6], p: ['early', 'morning'], t: 'Slow Saturday, {name}: {time}, no alarms, no agenda.' },
  { d: [0], p: DAY, t: 'Sunday {time}, {name}: recharging is not *lazy*.' },
  { d: [0], p: DAY, t: "{name}, it's Sunday {time}: plan lightly, rest *heavily*." },
  { d: [0], p: AFTER, t: 'Sunday {time}, {name}: set up Monday-you for a *win*.' },
  { d: [1], p: DAY, t: 'Monday {time}, {name}: strong coffee, *gentle* goals.' },
  { d: [1], p: WORK, t: 'Monday at {time}, {name}: just win *this* hour.' },
  { d: [2], p: DAY, t: 'Tuesday {time}, {name}: momentum day, keep *rolling*.' },
  { d: [2], p: WORK, t: "{name}, it's {time} on Tuesday: quiet day, big *progress*." },
  { d: [3], p: DAY, t: "Midweek {time}, {name}: you're *halfway* there." },
  { d: [3], p: WORK, t: '{name}, Wednesday {time}: *adjust* the plan.' },
  { d: [4], p: DAY, t: '{name}, Thursday {time}: almost Friday, still *focused*.' },
  { d: [4], p: AFTER, t: 'Thursday at {time}, {name}: make plans for the *weekend*.' },
  { d: [5], p: WORK, t: '{name}, Friday {time}: never deploy on a *Friday*.' },
  { d: [5], p: AFTER, t: 'Friday night, {name}: {time} and the week is *done*.' },
  { d: [6], p: ['early', 'morning'], t: 'Saturday {time}, {name}: sleep in, *guilt* out.' },
  { d: [6], p: AFTER, t: 'Saturday night, {name}! {time}: go do something *fun*.' },
  { d: [6], p: ['midday', 'afternoon'], t: "{name}, Saturday at {time}: chores can wait, *joy* can't." },
  { d: [0], p: ['early', 'morning'], t: 'Lazy Sunday, {name}: {time}, *pyjamas* are a dress code.' },
  { d: [0], p: ['morning', 'midday'], t: '{name}, Sunday {time}: brunch is a meal *and* a mood.' },
  { d: [0], p: AFTER, t: 'Sunday night, {name}: {time}, pack the bag, *rest* the head.' },
  { d: [0], p: ['afternoon'], t: 'Sunday {time}, {name}: slow coffee, *slow* thoughts.' },
  { d: [0, 6], p: ['early', 'morning'], t: "{name}, it's the *weekend*: {time}, no alarms needed." },

  // ---- weather
  { w: ['clear'], f: ['light'], t: 'Clear skies and {temp}, {name}: get some *sun*, {time}.' },
  { w: ['clear'], f: ['light'], t: '{name}, {time}: {temp} and not a cloud in sight.' },
  { w: ['clear'], f: ['dark'], t: 'Clear and {temp} at {time}, {name}: the *stars* are on.' },
  { w: ['cloudy'], t: '{temp} and {cond} at {time}, {name}: moody sky, clear mind.' },
  { w: ['cloudy'], f: ['light'], t: 'Grey skies, {temp}, {time}: prime *focus* weather, {name}.' },
  { w: ['fog'], t: 'Foggy at {time}, {name}: {temp} and very mysterious.' },
  { w: ['fog'], t: "{name}, it's {temp} and *foggy*: {time}, world in soft focus." },
  { w: ['drizzle'], t: 'Drizzle, {temp}, {time}: {name}, a *hood* will do.' },
  { w: ['drizzle'], t: "{name}, it's drizzling at {time}: nature's *mist mode*." },
  { w: ['rain'], t: "It's raining, {name}: {temp} at {time}, *tea* weather." },
  { w: ['rain'], t: 'Rain at {time}, {name}: *umbrella*, or embrace the chaos.' },
  { w: ['rain'], t: '{name}, {temp} and rainy at {time}: the plants are thrilled.' },
  { w: ['downpour'], t: "It's pouring at {time}, {name}: {temp}, stay *inside*." },
  { w: ['storm'], t: 'Thunderstorms at {time}, {name}: stay in, *unplug*, chill.' },
  { w: ['storm'], t: "{name}, stormy and {temp}: {time}, nature's doing *bass drops*." },
  { w: ['snow'], t: 'Snow at {time}, {name}! {temp}: hot drink, warm socks.' },
  { w: ['snow'], t: "{name}, it's snowing: {temp} at {time}, the world went *quiet*." },
  { k: ['hot'], t: "It's {temp} at {time}, {name}: *water* is your best friend." },
  { k: ['hot'], t: 'Feels like {feels} at {time}, {name}: shade is a *lifestyle*.' },
  { k: ['hot'], t: 'Scorching {temp} at {time}, {name}: the AC deserves a raise.' },
  { k: ['warm'], f: ['light', 'notWet'], t: '{temp} at {time}, {name}: *t-shirt* weather, officially.' },
  { k: ['cold'], t: '{temp} at {time}, {name}: jacket on, *main character* mode.' },
  { k: ['cold', 'freezing'], t: '{name}, {temp} feels like {feels} at {time}: *layers*.' },
  { k: ['freezing'], t: '{temp} at {time}, {name}: even penguins would stay in.' },
  { f: ['windy'], t: 'Windy at {time}, {name}: {wind} gusts, hold your *hat*.' },
  { f: ['windy'], t: '{name}, {wind} winds and {temp} at {time}: stay *grounded*.' },
  { f: ['rainLater'], t: "{name}, {rain} chance of rain soon: it's {time}, take an *umbrella*." },
  { f: ['rainLater'], t: 'Dry at {time}, {name}, but {rain} odds of *rain* later.' },
  { f: ['uvHigh'], t: 'UV hits {uv} today, {name}: *sunscreen* at {time} is self-care.' },
  { f: ['perfect'], t: '{temp}, {cond}, {time}: *perfect*, {name}. Go out.' },
  { f: ['perfect'], t: "{name}, it's {temp} and lovely at {time}: this weather is a *gift*." },
  { f: ['sunsetSoon'], t: 'Sunset at {sunset}, {name}: {time} now, *golden hour* soon.' },
  { f: ['sunsetSoon'], t: "The sun clocks out at {sunset}, {name}: catch it, it's {time}." },
  { f: ['humid'], t: '{temp} and sticky at {time}, {name}: the air is basically *soup*.' },
  { w: ['clear'], f: ['light'], t: '{time}, {name}: blue sky, {temp}. *Sunglasses* on.' },
  { w: ['clear'], f: ['dark'], t: '{name}, {temp} and clear at {time}: look *up* tonight.' },
  { w: ['cloudy'], t: '{name}, {cond} and {temp} at {time}: cosy *hoodie* day.' },
  { w: ['cloudy'], t: 'Cloud cover at {time}, {name}: {temp}, very *cinematic*.' },
  { w: ['fog'], t: '{time}, {name}: fog outside, {temp}, drive *slowly*.' },
  { w: ['rain'], t: '{time}, {name}: {temp}, rain on the window, *lo-fi* on.' },
  { w: ['rain'], p: AFTER, t: '{name}, rain at {time}: perfect excuse to stay *in*.' },
  { w: ['drizzle'], t: 'Light rain at {time}, {name}: {temp}, not worth the *drama*.' },
  { w: ['downpour'], t: "{name}, it's bucketing down at {time}: {temp}, *boots* on." },
  { w: ['storm'], t: 'Thunder at {time}, {name}: charge the *important* stuff.' },
  { w: ['snow'], t: '{name}, snow and {temp} at {time}: *snowman* or soup?' },
  { k: ['hot'], t: '{temp} at {time}, {name}: move slow, drink *cold*.' },
  { k: ['warm'], f: ['notWet'], t: '{name}, {temp} at {time}: windows open, *ice* in the glass.' },
  { k: ['mild'], f: ['light', 'notWet'], t: '{temp} at {time}, {name}: not hot, not cold. *Ideal*.' },
  { k: ['cool'], t: '{name}, {temp} at {time}: light *jacket* weather.' },
  { k: ['cold'], t: 'Brr, {temp} at {time}, {name}: *tea* is a heating system.' },
  { k: ['freezing'], t: "{name}, it's {temp} at {time}: frosty out, *gloves* on." },
  { f: ['windy'], t: "{time}, {name}: {wind} winds, bad hair day isn't your *fault*." },
  { f: ['uvHigh'], t: '{name}, UV is {uv} at {time}: shade, hat, *SPF*.' },
  { f: ['rainLater'], p: DAY, t: '{time}, {name}: dry now, {rain} chance of *rain* later.' },
  { p: AFTER, t: "{name}, it's {time}: tomorrow brings {hiTmrw}, plan the *outfit*." },
  { p: ['early', 'morning'], t: '{time}, {name}: high of {hi}, low of {lo}, *layers* win.' },
  { p: AFTER, f: ['dark'], t: '{time}, {name}: {temp} out and the *lamps* are on.' },

  // ---- informative
  { p: DAY, t: 'Day {doy} of {year}, {name}: {time}, make it *count*.' },
  { p: DAY, t: '{name}, {left} days left in {year}: {time}, no pressure.' },
  { p: WORK, t: 'Week {week}, {day}, {time}: steady *progress*, {name}.' },
  { p: ['early', 'morning'], t: '{name}, {daylight} of daylight today: {time}, use it.' },
  { p: DAY, t: '{time} on {day}, {name}: {month} is {monthPct} done.' },
  { p: DAY, t: '{name}, {year} is {yearPct} done: {time}, *finish* strong.' },
  { p: DAY, t: 'Week {week} of 52, {name}: {time}, keep it *steady*.' },
  { p: DAY, t: "{left} days to go in {year}, {name}: {time}, start that *thing*." },
  { p: ['morning', 'midday', 'afternoon'], f: ['light'], t: 'Sunset at {sunset}, {name}: {time} now, plan the *walk*.' },
  { p: DAY, t: 'Daylight: {sunrise} to {sunset}. It is {time}, {name}.' },
  { p: [...DAY, 'night'], t: "{name}, it's {time}. That's it. That's the *message*." },
  { p: [...DAY, 'night'], t: "Breaking news: it's {time}, and {name} is doing *great*." },
  { p: [...DAY, 'night'], t: '{time}, {name}: this clock believes in *you*.' },
  { p: [...DAY, 'night'], t: "{time}, {name}: you're doing better than the *to-do list* says." },
  { p: DAY, t: "Plot twist, {name}: it's already {time}." },

  // ---- special dates
  { s: 'newyear', t: 'Happy *New Year*, {name}! {time} on day one: fresh start.' },
  { s: 'nye', t: 'Last day of {year}, {name}: {time}, finish it in *style*.' },
  { s: 'xmaseve', t: '*Christmas Eve*, {name}: {time}, cosy mode fully on.' },
  { s: 'xmas', t: '*Merry Christmas*, {name}! {time}: eat, rest, repeat.' },
  { s: 'halloween', t: 'Happy *Halloween*, {name}: {time}, spooky hours ahead.' },
  { s: 'valentines', t: "Happy *Valentine's*, {name}: {time}, send a nice text." },
  { s: 'piday', t: 'Happy *Pi Day*, {name}: {time}, have 3.14 slices of pie.' },
  { s: 'aprilfools', t: "*April 1st*, {name}: it's {time}, allegedly. Trust no one." },
  { s: 'fri13', t: '*Friday the 13th*, {name}: {time}, avoid ladders today.' },
  { s: 'leap', t: '*Leap day*, {name}! A bonus {day}: {time}, spend it well.' },
  { s: 'monthstart', p: DAY, t: 'New month, {name}: {month} starts now, {time}.' },
  { s: 'monthend', p: DAY, t: 'Last day of {month}, {name}: {time}, close it out *strong*.' },
  { s: 'newyear', t: 'New year, {name}! {time}: *resolutions* optional.' },
  { s: 'nye', t: "New Year's Eve, {name}: {time}, the year's final *lap*." },
  { s: 'xmaseve', t: "{name}, it's {time} on *Christmas Eve*: cookies out?" },
  { s: 'xmas', t: '{time} on *Christmas*, {name}: zero emails, extra dessert.' },
  { s: 'halloween', t: "{name}, it's {time} on *Halloween*: guard the snacks." },
  { s: 'valentines', t: "{time}, {name}: *Valentine's Day*, be kind to you too." },
  { s: 'piday', t: '{time} on *Pi Day*, {name}: 3.14 reasons to eat pie.' },
  { s: 'aprilfools', t: '{name}, {time}: today, *question everything*. Even this.' },
  { s: 'fri13', t: '{time}, {name}: *Friday the 13th*, walk around ladders.' },
  { s: 'monthstart', p: DAY, t: "{name}, it's {time} on day one of {month}: *fresh* page." },
  { s: 'monthend', p: DAY, t: '{month} wraps up today, {name}: {time}, *tie* loose ends.' },
];

// Second sentences: a live fact appended to the message when it fits, so the board
// carries a little more information. Same conditions as templates.
export const TAILS = [
  { t: 'Outside: {temp} and {cond}.' },
  { t: "It's {temp} out, feels like {feels}." },
  { p: ['early', 'morning', 'midday'], t: 'Today: high of {hi}, low of {lo}.' },
  { p: ['afternoon', 'evening', 'night', 'late'], t: 'Tomorrow peaks at {hiTmrw}.' },
  { f: ['rainLater'], t: 'Rain odds in the next hours: {rain}.' },
  { f: ['light'], p: ['morning', 'midday', 'afternoon'], t: 'Sunset today is at {sunset}.' },
  { f: ['sunsetSoon'], t: 'Sunset is at {sunset}, catch it.' },
  { f: ['beforeSunrise'], t: 'Sunrise comes at {sunrise}.' },
  { f: ['windy'], t: 'Wind is gusting at {wind}.' },
  { f: ['uvHigh'], t: 'UV index today: {uv}.' },
  { p: ['early', 'morning', 'midday', 'afternoon', 'evening'], t: 'Today is {dayPct} done already.' },
  { t: '{month} is {monthPct} done.' },
  { t: '{year} is {yearPct} done.' },
  { t: 'This is week {week} of 52.' },
  { t: 'Only {left} days left in {year}.' },
  { t: "It's day {doy} of {year}." },
  { p: ['early', 'morning'], t: 'You get {daylight} of daylight today.' },
  { d: [5], t: 'The weekend starts in {wknd}.' },
];

// Data tokens glow bright; context words ({day}, {month}, {year}) stay normal.
const QUIET = new Set(['day', 'month', 'year']);

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
TEMPLATES.forEach((t) => (t.id = hash(t.t)));
TAILS.forEach((t) => (t.id = hash(t.t)));

/* ---------------- context ---------------- */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function fmtTime(d, hour24) {
  const m = String(d.getMinutes()).padStart(2, '0');
  if (hour24) return `${String(d.getHours()).padStart(2, '0')}:${m}`;
  return `${((d.getHours() + 11) % 12) + 1}:${m}${d.getHours() < 12 ? 'am' : 'pm'}`;
}

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 864e5 + 1) / 7);
}

export function slotOf(d) {
  const h = d.getHours() + d.getMinutes() / 60;
  const i = SLOTS.findIndex(([a, b]) => h >= a && h < b);
  return { index: i, part: SLOTS[i][2], key: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}#${i}` };
}

/**
 * Everything a template might need, for the moment `d`.
 * opts: { name, hour24, weather (from weather.js) | null, sun: { sunrise, sunset } | null }
 */
export function context(d, { name, hour24, weather, sun }) {
  const now = d.getTime();
  const y = d.getFullYear();
  const mo = d.getMonth();
  const date = d.getDate();
  const dow = d.getDay();
  const h = d.getHours() + d.getMinutes() / 60;
  const daysInMonth = new Date(y, mo + 1, 0).getDate();
  const start = new Date(y, 0, 1);
  const doy = Math.round((new Date(y, mo, date) - start) / 864e5) + 1;
  const daysInYear = new Date(y, 1, 29).getMonth() === 1 ? 366 : 365;

  const tokens = {
    name,
    time: fmtTime(d, hour24),
    day: DAYS[dow],
    month: MONTHS[mo],
    year: String(y),
    doy: String(doy),
    left: String(daysInYear - doy),
    week: String(isoWeek(d)),
    monthPct: `${Math.round((date / daysInMonth) * 100)}%`,
    yearPct: `${Math.round((doy / daysInYear) * 100)}%`,
    dayPct: `${Math.round((h / 24) * 100)}%`,
  };
  if (dow === 5 && h < 22) tokens.wknd = `${Math.ceil(24 - h)} hours`;

  const flags = new Set();
  const special = new Set();
  const md = `${mo + 1}-${date}`;
  const SPECIAL = { '1-1': 'newyear', '12-31': 'nye', '12-24': 'xmaseve', '12-25': 'xmas', '10-31': 'halloween', '2-14': 'valentines', '3-14': 'piday', '4-1': 'aprilfools', '2-29': 'leap' };
  if (SPECIAL[md]) special.add(SPECIAL[md]);
  if (dow === 5 && date === 13) special.add('fri13');
  if (date === 1 && mo !== 0) special.add('monthstart');
  if (date === daysInMonth && mo !== 11) special.add('monthend');

  // Sun: prefer the forecast's times, else the computed ones.
  const rise = weather?.today?.sunrise ?? sun?.sunrise?.getTime?.();
  const set = weather?.today?.sunset ?? sun?.sunset?.getTime?.();
  let dark = h < 6.5 || h >= 18.5;
  if (rise && set) {
    dark = now < rise || now > set;
    tokens.sunrise = fmtTime(new Date(rise), hour24);
    tokens.sunset = fmtTime(new Date(set), hour24);
    const len = Math.round((set - rise) / 60000);
    tokens.daylight = `${Math.floor(len / 60)}h ${String(len % 60).padStart(2, '0')}m`;
    if (set - now > 0 && set - now <= 75 * 60000) flags.add('sunsetSoon');
    if (rise - now > 0 && rise - now <= 3 * 3600e3) flags.add('beforeSunrise');
  } else if (weather) {
    dark = !weather.isDay;
  }
  flags.add(dark ? 'dark' : 'light');

  let wx = null;
  if (weather) {
    const cat = category(weather.code);
    wx = { cat, band: band(weather.feels) };
    const deg = (v) => `${Math.round(v)}°`;
    Object.assign(tokens, {
      temp: deg(weather.temp),
      feels: deg(weather.feels),
      hi: deg(weather.today.hi),
      lo: deg(weather.today.lo),
      cond: describe(weather.code),
      wind: `${Math.round(weather.wind)} ${windUnit}`,
      uv: String(Math.round(weather.today.uv)),
      hiTmrw: deg(weather.tomorrow.hi),
    });
    const wet = WET.includes(cat) || cat === 'snow';
    if (!wet) flags.add('notWet');
    if (kmh(weather.wind) >= 30) flags.add('windy');
    if (weather.humidity >= 80 && toC(weather.temp) >= 24) flags.add('humid');
    if (weather.today.uv >= 7 && h < 16 && !dark) flags.add('uvHigh');
    const c = toC(weather.temp);
    if (!wet && weather.code <= 2 && c >= 18 && c <= 25 && kmh(weather.wind) < 20 && !dark) flags.add('perfect');
    const soon = weather.hourly.filter((x) => x.t > now && x.t <= now + 6 * 3600e3);
    const pop = Math.max(0, ...soon.map((x) => x.pop));
    if (!wet && pop >= 50) {
      flags.add('rainLater');
      tokens.rain = `${pop}%`;
    }
  }

  return { d, dow, slot: slotOf(d), flags, special, wx, tokens, hour24 };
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
    else if (m[2]) push(m[2], true);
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
 * always centred). Lines are filled
 * across the board (ragged right), avoiding a stub last line and lines that end on
 * "the", "a"…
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

/** Would `t` fit on the board for the whole slot (allowing for the longest time string)? */
const PLAIN = new Set(['name', 'time']);
const WORST_TOKENS = (c) => ({ ...c.tokens, time: WORST_TIME[!!c.hour24] });

/**
 * The full message: template `t` plus, when it fits, one live fact from TAILS that
 * doesn't repeat what the template already says. `seed` keeps the choice stable.
 */
export function compose(t, c, cols, rows, seed = '') {
  const own = new Set(tokensOf(t).filter((k) => !PLAIN.has(k)));
  const dull = (k) => /^(0|100)%$/.test(c.tokens[k]); // "2026 is 0% done"
  const tails = TAILS.filter((x) => applies(x, c) && !tokensOf(x).some((k) => own.has(k) || dull(k)))
    .map((x) => ({ x, r: hash(seed + x.id) }))
    .sort((a, b) => (a.r < b.r ? -1 : 1));
  for (const { x } of tails) {
    const join = (tokens) => [...fill(t, tokens), { ch: ' ', hi: false }, ...fill(x, tokens)];
    if (layout(join(WORST_TOKENS(c)), cols, rows)) return join(c.tokens);
  }
  return fill(t, c.tokens);
}

export function fits(t, c, cols, rows) {
  const tokens = { ...c.tokens, time: WORST_TIME[!!c.hour24] };
  return !!layout(fill(t, tokens), cols, rows);
}

// How strongly a template competes when it applies. Special dates nearly always show
// up on the day; notable weather comes next, then weekday- and weather-flavoured lines.
const NOTABLE_W = ['fog', 'drizzle', 'rain', 'downpour', 'snow', 'storm'];
const NOTABLE_K = ['freezing', 'cold', 'hot'];
const NOTABLE_F = ['windy', 'humid', 'uvHigh', 'perfect', 'rainLater', 'sunsetSoon', 'beforeSunrise'];
const WX_TOKEN = /\{(temp|feels|hi|lo|cond|wind|uv|hiTmrw|rain)\}/;
function weight(t) {
  if (t.s) return 40;
  if (t.w?.some((w) => NOTABLE_W.includes(w)) || t.f?.some((f) => NOTABLE_F.includes(f))) return 6;
  if (t.k?.some((k) => NOTABLE_K.includes(k))) return 5;
  if (t.w || t.k || t.d || WX_TOKEN.test(t.t)) return 2;
  return 1;
}


/** Pick a template for context `c`, avoiding the most recently shown ids (newest first in `recent`). */
export function choose(c, recent, cols, rows) {
  const ok = TEMPLATES.filter((t) => applies(t, c) && fits(t, c, cols, rows));
  if (!ok.length) return null;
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
  const pool = ok.filter((t) => !avoid.has(t.id));
  const w = pool.map(weight);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) if ((r -= w[i]) <= 0) return pool[i];
  return pool[pool.length - 1];
}

export const byId = (id) => TEMPLATES.find((t) => t.id === id);
