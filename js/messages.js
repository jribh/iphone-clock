// Context-aware one-liners for the message boards.
//
// Every template is one to three short sentences with {time} in it (about 70% use {name}). Templates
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
  // ---- morning (9:30am–noon): just up
  { p: 'morning', t: "Good *morning*. It's {time}, which still counts as morning, and I will defend that in *court*." },
  { p: 'morning', t: "{time}, {name}. The world has been up for hours, and has *achieved* very little. You haven't missed *much*." },
  { p: 'morning', t: "It's {time}. Coffee first, decisions second, emails a distant and entirely *optional* third." },
  { p: 'morning', t: "*Morning*, {name}. It's {time}. Today is a blank page, which is either inspiring or *mildly* threatening." },
  { p: 'morning', t: "{time}, {name}. Your brain is still *loading*. Please avoid any big decisions until it reaches *100%*." },
  { p: 'morning', t: "It's {time}. The birds have been *shouting* since sunrise, {name}. You, very sensibly, *ignored* them." },
  { p: 'morning', t: "{time}, {name}. The to-do list is ready when you are. It's very *patient*. And a bit *smug*." },
  { p: 'morning', t: "Good *morning*. It's {time}. The kettle believes in you, and honestly that's *enough* to go on." },
  { p: 'morning', t: "{time}. A fresh day, {name}, with no *mistakes* in it yet. Let's see how long *that* lasts." },
  { p: 'morning', t: "It's {time}, {name}. The sun did all the hard work of getting up early, so you *didn't* have to." },
  { p: 'morning', t: "{time}. Somewhere, a cursor is blinking at an empty page, waiting for you. *No* rush. *Mostly*." },
  { p: 'morning', t: "*Morning*. {time} is a good time to start something small and *pretend* that was the plan all along." },
  { p: 'morning', t: "It's {time}. The first sip of coffee, {name}: the closest thing to a superpower that's still *legal*." },

  // ---- midday (noon–2:30pm)
  { p: 'midday', t: "It's {time}, {name}. Lunch is a meeting with yourself, and for once you can't *decline* it." },
  { p: 'midday', t: "{time}, {name}. The morning was the *trailer*. This is the actual film. Popcorn is *optional*." },
  { p: 'midday', t: "Lunch o'clock, {name}. It's {time}, and your stomach has been making some very *compelling* arguments." },
  { p: 'midday', t: "{time}. *Halfway* through the day, {name}. If anyone asks how it's going, *fine* is a complete sentence." },
  { p: 'midday', t: "It's {time}. A short walk is just *thinking* with legs. The *legs* have been asking." },
  { p: 'midday', t: "{time}, {name}. Eat something that grew rather than something that *beeped*." },
  { p: 'midday', t: "It's {time}. The sun is at its highest point, {name}, and showing off a little, *honestly*." },
  { p: 'midday', t: "{time}, {name}. The *afternoon* is a fresh tab. Try not to open nineteen more tabs *immediately*." },
  { p: 'midday', t: "It's {time}, {name}. Food *first*. Good ideas have a strict *no empty stomach* policy." },

  // ---- afternoon (2:30–5pm)
  { p: 'afternoon', t: "{time}. The *post-lunch* slump has arrived exactly on schedule. It's the only thing today that *has*." },
  { p: 'afternoon', t: "It's {time}, {name}. Tea has entered the chat, and it would like to *speak* to whoever is in charge." },
  { p: 'afternoon', t: "{time}. Plenty of afternoon left for one good thing. Or several *mediocre* ones. Your *call*." },
  { p: 'afternoon', t: "It's {time}, {name}. Second wind is loading. Estimated time remaining: *unclear*. Please *hold*." },
  { p: 'afternoon', t: "{time}. Prime hours for finishing things, {name}, or at least for *thinking* about finishing things." },
  { p: 'afternoon', t: "It's {time}, {name}. A ten-minute walk is a cheat code that almost nobody *uses*. Suspicious, *really*." },
  { p: 'afternoon', t: "{time}. Stretch like a cat. Nobody's *judging*. Well, I am, but I'm only a *clock*." },
  { p: 'afternoon', t: "It's {time}. Snack o'clock is a *recognised* time zone, {name}. I looked it up. *Thoroughly*." },
  { p: 'afternoon', t: "{time}, {name}. The hard part of the day is behind you, and the *easy* part hasn't noticed yet." },

  // ---- evening (5–7:30pm)
  { p: 'evening', t: "It's {time}. The sky is about to do its *sunset* thing. Every day, and it still gets *applause*." },
  { p: 'evening', t: "{time}. Clocking out is a skill, {name}, and like every skill it gets *easier* with practice." },
  { p: 'evening', t: "It's {time}, {name}. Dinner ideas are *welcome*. Toast is a valid answer. Toast is *always* a valid answer." },
  { p: 'evening', t: "{time}, {name}. Work is done, or at least it has agreed to *stop* talking to you for the night." },
  { p: 'evening', t: "It's {time}. Call someone who makes you laugh, {name}. I only know the *one* joke, and it's about time." },
  { p: 'evening', t: "{time}, {name}. Music up, *shoulders* down. If your shoulders were already down, *lower*." },
  { p: 'evening', t: "It's {time}, {name}. Cook something. Even badly. *Especially* badly." },
  { p: 'evening', t: "{time}. Your *favourite* hours are coming. I can tell, because you get *suspiciously* busy around ten." },

  // ---- night (7:30–10pm)
  { p: 'night', t: "It's {time}, {name}. The night is young, the playlist is younger, and nobody needs anything from you *tonight*." },
  { p: 'night', t: "{time}. The city is winding down. You, as usual, are just *warming* up. I've *noticed*." },
  { p: 'night', t: "It's {time}, {name}. I've gone red, which means *relax*, not stop. Traffic lights could *learn* from me." },
  { p: 'night', t: "{time}. Nothing is due. *Everything* is possible. Mostly snacks are possible, but *still*." },
  { p: 'night', t: "It's {time}, {name}. Perfect hour for a short film, or a *long* one you'll later describe as short." },
  { p: 'night', t: "{time}, {name}. Quiet house, loud *thoughts*. Write the good ones down before they *wander* off." },
  { p: 'night', t: "It's {time}. Dinner's done, the dishes are *thinking* about it, and the night is open." },
  { p: 'night', t: "{time}. Prime time, {name}. Most people are *watching* TV. You're watching a *clock*." },

  // ---- late (10pm–1am): night owl hours, entirely normal
  { p: 'late', t: "It's {time}, {name}. The world has logged off, and the good ideas are finally logging *in*." },
  { p: 'late', t: "{time}, {name}. The house is *quiet*. This is the part of the day that actually *belongs* to you." },
  { p: 'late', t: "It's {time}, {name}. No emails, no pings, no *meetings*. Just you, me, and whatever *this* project is." },
  { p: 'late', t: "{time}. Side *projects* come alive around now. Nobody knows why. *Science* stopped asking years ago." },
  { p: 'late', t: "It's {time}. The moon is on shift, {name}, and you two seem to get *along* rather well." },
  { p: 'late', t: "{time}, {name}. Somewhere, a cat is also wide awake and *plotting* something. You are not *alone*." },
  { p: 'late', t: "It's {time}, {name}. One more chapter, you said. I've been *counting*. I'm not going to say *anything*." },
  { p: 'late', t: "{time}. Night mode is on, {name}, and somehow your brain is *sharper* than it was at noon." },
  { p: 'late', t: "It's {time}. Tomorrow's problems belong to *tomorrow-you*. They're quite *good* at this, apparently." },
  { p: 'late', t: "{time}, {name}. Great *things* have been built at this hour. Also a great deal of *toast*." },
  { p: 'late', t: "It's {time}. Lo-fi beats were *invented* for exactly this moment, {name}. The *rain sounds* are standing by." },
  { p: 'late', t: "{time}. The owls have all checked in. Every hoot is *accounted* for. *Carry on*, {name}." },

  // ---- small hours (1–6am): past bedtime, gently
  { p: 'small', t: "It's {time}, {name}. Even night owls roost *eventually*. The *pillow* has been very understanding." },
  { p: 'small', t: "{time}. Officially it's tomorrow, {name}. Unofficially, it's *bedtime*. I'm not nagging. *Much*." },
  { p: 'small', t: "It's {time}. Whatever it is, it'll look *smaller* after some sleep. *Most* things do." },
  { p: 'small', t: "{time}, {name}. Write the brilliant idea down. It'll still be *brilliant* at noon. *Probably*." },
  { p: 'small', t: "It's {time}. Sleep is a feature, {name}, not a *bug*. No need to file a *ticket* about it." },
  { p: 'small', t: "{time}. The fridge light is not a *sunrise*. I know it's *convincing* at this hour." },
  { p: 'small', t: "It's {time}, {name}. You've still got {wakeIn} of sleep on the table. That's a *good* deal." },
  { p: 'small', t: "{time}. The whole house is recharging, {name}. So am I, *technically*. *You* could join us." },
  { p: 'small', t: "It's {time}. Tomorrow-you has asked for one small *favour*. It's bed. The *favour* is bed." },

  // ---- dawn (6–9:30am): you're asleep; for the half-open eye
  { p: 'dawn', t: "It's {time}, {name}. Shh. There's still {wakeIn} of sleep left. I'll keep an eye on *things*." },
  { p: 'dawn', t: "{time}. The world is getting up so that you *don't* have to, {name}. Teamwork, *really*." },
  { p: 'dawn', t: "It's {time}. The early *birds* are out, {name}. You're the *other* kind of bird." },
  { p: 'dawn', t: "{time}, {name}. The sun is up. Nobody said *you* had to be. I checked the rules *twice*." },
  { p: 'dawn', t: "It's {time}. A whole new day, still in its *wrapper*. No need to *open* it yet." },
  { p: 'dawn', t: "{time}. Nothing urgent has *happened*. I'd tell you. I've been watching *very* closely." },
  { p: 'dawn', t: "It's {time}, {name}. The morning is being *pre-heated* for you. It'll be ready around *half nine*." },

  // ---- any waking hour
  { p: AWAKE, t: "It's {time}, {name}. That's the whole *message*. I had a longer one, but it was *mostly* filler." },
  { p: AWAKE, t: "{time}. The to-do list is being harsh again. It's not *always* right, {name}. It's a *list*." },
  { p: AWAKE, t: "It's {time}. Small steps still go *places*. Slowly, with snacks, but *places*." },
  { p: AWAKE, t: "{time}, {name}. Still here, still telling the time, still *slightly* proud of my font." },
  { p: AWAKE, t: "Fun fact: it's {time}. That's the fact. I never said it was a *very* fun fact." },
  { p: AWAKE, t: "It's {time}, {name}. If anyone asks, you're *exactly* on schedule. I'll *back you up* on that." },
  { p: AWAKE, t: "{time}, {name}. I'd offer a high five, but I'm a *rectangle*." },
  { p: AWAKE, t: "It's {time}. I'm a *clock*. I have exactly one job, and I'm *nailing* it, if I may say so." },
  { p: AWAKE, t: "{time}. Time flies, {name}. It has never once told me where it's *going*. *Rude*." },

  // ---- weekdays (judged on the waking day: 12:30am on Saturday is still Friday night)
  { d: [1], p: AWAKE, t: "It's Monday, {name}, {time}. The week has started whether we *agreed* to it or not." },
  { d: [1], p: AWAKE, t: "{time} on a Monday, {name}. Every week needs a pilot episode, and this one is still *finding* its tone." },
  { d: [2], p: AWAKE, t: "Tuesday, {time}. Monday's quieter sibling. Nobody expects much of Tuesday, which is its *secret*." },
  { d: [2], p: AWAKE, t: "It's {time} on a Tuesday. Not a Monday, not yet a *Friday*. A perfectly *respectable* day." },
  { d: [3], p: AWAKE, t: "Wednesday, {time}. The top of the week. It's all *downhill* to the weekend from here, {name}." },
  { d: [3], p: AWAKE, t: "It's {time}, and it's Wednesday. *Halfway* there. The week is now *closer* to its end than its start." },
  { d: [4], p: AWAKE, t: "Thursday, {time}, {name}. Friday's opening act. Not the headliner, but *solid* warm-up material." },
  { d: [4], p: AWAKE, t: "It's {time} on a Thursday, {name}. The *weekend* can smell you coming. Act *natural*." },
  { d: [5], p: AWAKE, t: "It's *Friday*, {name}. {time}, and the weekend is waiting in the lobby, *pretending* not to look at you." },
  { d: [5], p: DAYTIME, t: "{time} on a Friday, {name}. The *weekend* lands in {wknd}. Not that anyone's *counting*." },
  { d: [5], p: LATER, t: "*Friday* night. It's {time}, nothing is due, and the week can *officially* go and sit down." },
  { d: [6], p: AWAKE, t: "*Saturday*, {name}. It's {time} and there is no agenda. I checked *twice*, just to be sure." },
  { d: [6], p: LATER, t: "It's Saturday night, {name}. {time}. Go and do something *fun*. I'll hold the *fort*." },
  { d: [6], p: ['dawn', 'morning'], t: "Saturday, {time}. The alarm has the day off, {name}. So do *you*. Act *accordingly*." },
  { d: [0], p: AWAKE, t: "Sunday, {time}, {name}. Rest is productive. I read that somewhere *reliable*. *Probably*." },
  { d: [0], p: DAYTIME, t: "It's *Sunday*. {time}. Slow coffee, slower plans, and *zero* explanations required for any of it." },
  { d: [0], p: LATER, t: "*Sunday* night. It's {time}. Monday is on its way, but it's *slow*, and we can hear it coming." },

  // ---- weather (bands are °C, feels-like; 15° is a sweater, not a crisis)
  { k: ['freezing'], t: "It's {temp} at {time}, {name}. Even the *air* has asked for a blanket. Somebody *lend* it one." },
  { k: ['cold'], t: "{temp} at {time}. Hoodie season is *officially* open. The ceremony will be held *indoors*, with tea." },
  { k: ['cold'], t: "It's {temp} out. {time}, and the perfect excuse for a hot drink. Not that you ever *need* one, {name}." },
  { k: ['chilly'], t: "{temp} and crisp at {time}, {name}. Sweater weather, the good kind, before the air starts having *opinions*." },
  { k: ['pleasant'], t: "{temp} at {time}. Weather this nice feels like it should come with *terms* and conditions." },
  { k: ['pleasant'], f: ['light', 'notWet'], t: "It's {temp} and {cond} at {time}. Go outside. The sun asked about you. *Specifically*." },
  { k: ['pleasant'], f: ['dark', 'notWet'], t: "{time}, {name}. {temp} and calm outside. Open a window and let a little of the *night* in." },
  { k: ['warm'], t: "{temp} at {time}. Cold drinks are now medically *recommended*. By me. A *clock*." },
  { k: ['warm'], f: ['light', 'notWet'], t: "It's {temp} out, {name}. At {time}, shade is basically a *VIP* section with free entry." },
  { k: ['hot'], t: "{temp} at {time}, {name}. The sun is doing a lot today. Somebody should tell it to *relax*." },
  { w: ['clear'], f: ['light'], t: "{time}, {name}. Not a *single* cloud on duty today. They've all called in *sick*, apparently." },
  { w: ['clear'], f: ['dark'], t: "Clear skies at {time}. The stars are out, and they're doing their *best* up there." },
  { w: ['cloudy'], t: "It's {time}. The sky has gone soft-focus today, like it's *filming* a flashback." },
  { w: ['fog'], t: "Fog at {time}. The whole world went into airplane mode and didn't *tell* anyone." },
  { w: ['drizzle'], t: "{time}, {name}. Light drizzle outside. Not quite rain. The sky is just *misting* its plants." },
  { w: ['rain'], t: "It's raining at {time}. Chai and a window seat are now *mandatory*. House *rules*." },
  { w: ['rain'], t: "{time}, {name}. Rain on the window: the best free soundtrack in town, with *no* adverts." },
  { w: ['downpour'], t: "It's pouring at {time}. Indoors is the new *outdoors*. *Enjoy* it responsibly, {name}." },
  { w: ['storm'], t: "Thunder at {time}. The sky is doing drum *solos*. Nobody *asked*, but here we are." },
  { w: ['snow'], t: "Snow at {time}, {name}! The whole world went *quiet*. It's *showing* off a bit, if I'm honest." },
  { f: ['windy'], t: "{time}. {wind} winds outside. Hair: *dramatic*. Any plans involving hats: *also* dramatic." },
  { f: ['rainLater'], p: AWAKE, t: "It's {time}, {name}. {rain} chance of rain later. The umbrella would like to be *included* this time." },
  { f: ['uvHigh'], t: "UV hits {uv} today, {name}. At {time}, sunscreen is basically a *personality* trait." },
  { f: ['perfect'], t: "{temp} and {cond} at {time}. It's *genuinely* perfect outside. This is not a *drill*." },
  { f: ['sunsetSoon'], t: "Sunset is at {sunset}. It's {time}, so there's a free *show* soon. Any west *window* will do." },
  { f: ['sunsetSoon'], t: "{time}, {name}. Golden hour arrives at {sunset}. *Everyone* looks good in it. *Even* me." },
  { f: ['humid'], t: "{temp} and humid at {time}, {name}. The air is basically *soup*. Lukewarm *soup*, at that." },
  { f: ['lengthening'], p: AWAKE, t: "{time}, {name}. The days are growing again: {gain} more daylight since the *solstice*." },

  // ---- special dates
  { s: 'newyear', t: "Happy New Year, {name}! It's {time} on day one. A brand new year, with *zero* mistakes in it so far." },
  { s: 'newyear', t: "{time}, {name}. New year, same clock. I've made no *resolutions*. I'm *already* very good at telling the time." },
  { s: 'nye', t: "New Year's Eve, {name}. It's {time}. One last lap of the year. *Some* confetti." },
  { s: 'xmaseve', t: "It's Christmas Eve. {time}, and *cosy mode* is fully on. Biscuits count as a *valid* dinner tonight." },
  { s: 'xmas', t: "Merry Christmas, {name}! It's {time}. Zero emails, *extra dessert*. Those are the *rules*." },
  { s: 'halloween', t: "Happy *Halloween*, {name}. It's {time}. Guard the snacks, and trust *nobody* wearing a sheet." },
  { s: 'valentines', t: "Valentine's Day. It's {time}. Send someone a nice text. I would, but I'm a *clock*." },
  { s: 'piday', t: "Happy Pi Day, {name}! It's {time}. The *recommended* dose is 3.14 slices of *pie*." },
  { s: 'aprilfools', t: "April 1st, {name}. It's {time}, *allegedly*. Trust no one today. Not even me. *Especially* me." },
  { s: 'fri13', t: "Friday the 13th. It's {time}. Your luck looks *fine* to me. Maybe skip the *ladders*, {name}." },
  { s: 'leap', t: "Leap day, {name}! A bonus {day} at {time}. Use it *wisely*. Or *unwisely*." },
  { s: 'monthstart', p: AWAKE, t: "New month. It's {time} and {month} is all yours. Fresh page, same *handwriting*. That's *fine*." },
  { s: 'monthstart', p: AWAKE, t: "{time}. Day one of {month}. The calendar turned the page *neatly*, for once." },

  // ---- Ambient board: things the sensors just noticed (shown straight away)
  { top: true, f: ['nosenses'], t: "Hi, {name}. It's {time}. Tap me and switch on my senses, and I'll stop *guessing* about the room." },
  { e: 'back', t: "Welcome back, {name}. You were gone {away}. It's {time} now. I didn't *move*." },
  { e: 'back', t: "Oh, there you are, {name}. {away} away. It's {time}. I kept your seat *warm*." },
  { e: 'back', t: "{name} has *re-entered* the building. It's {time}. Gone for {away}. Nobody else *came* by." },
  { e: 'back', t: "It's {time}, and you're back after {away}. I'd ask where you went, but I'm a *clock*." },
  { e: 'back', f: ['overnight'], t: "Good morning, {name}! It's {time}. I kept watch all night. Nothing *happened*. *Riveting* stuff." },
  { e: 'back', f: ['overnight'], t: "{time}, and {name} is up! The desk was very quiet *without* you. I've been *talking* to the wall." },
  { e: 'left', t: "Off you go, {name}. It's {time}. I'll be right here, keeping *very* still." },
  { e: 'left', t: "{time}. {name} has left the *building*. I'll just be over here, *glowing* quietly to myself." },
  { e: 'left', p: ASLEEP, t: "Goodnight, {name}. It's {time}. I'll keep watch. Nothing gets past *me*. Except *time*." },
  { e: 'lightsOff', t: "Lights off at {time}? Very *dramatic*. Very cosy. Like a submarine, but *nicer*." },
  { e: 'lightsOff', t: "It just got dark at {time}, {name}. I'll be your *night-light*. It's a *promotion*." },
  { e: 'lightsOn', p: AWAKE, t: "Lights on! It's {time}, {name}, and I can *see* again. Not that I was *worried*." },
  { e: 'lightsOn', p: ASLEEP, t: "It's {time}, and the lights are on. *Bold* choice. I'm not judging. *Slightly*." },
  { e: 'lifted', t: "Whoa, {name}! I get dizzy. It's {time}. Please put me down *gently*. I'm a desk *clock*." },
  { e: 'lifted', t: "{time}, {name}. I'm a desk clock, not a *pocket* clock. But fine. *Hello from up here*." },
  { e: 'lifted', t: "Up we go, {name}. It's {time}. The view is *lovely* from up here. Please don't *drop* me." },
  { e: 'putDown', t: "Thank you, {name}. Back on the dock at {time}. Solid *ground*. Let's never *speak* of this." },
  { e: 'putDown', t: "Home again. It's {time}, {name}, and I'm *charging*, which is my favourite thing to do." },
  { e: 'longSit', p: AWAKE, t: "You've been here {sat}, {name}. It's {time}. The chair would like a short *break* from you." },
  { e: 'longSit', p: AWAKE, t: "{sat} at the desk. It's {time}. Stand up, stretch, look at something *far* away." },
  { e: 'bang', t: "What was that? It's {time}, {name}. I *jumped*. Well, I would have, if I *could*." },
  { e: 'bang', t: "{time}, {name}. Something went bump. I'm choosing to believe it was *nothing*." },
  { e: 'company', t: "Oh, hello! It's {time}. {name}, you've brought *company*. I'd have *tidied* up a bit." },
  { e: 'company', t: "It's {time}. Hi to the *guest*. {name}, they seem nice. I'm a *good* judge of faces." },
  { e: 'leanIn', t: "Leaning in, {name}? It's {time}. It's just the time. I promise there's no *small print*." },
  { e: 'lively', t: "Sounds *lively* in here, {name}. It's {time}. I'll handle the *lights*, you handle the volume." },
  { e: 'lively', p: LATER, t: "It's {time}. Turn it up. The neighbours are a *problem* for tomorrow." },
  { f: ['knock'], t: "Knock knock. Who's there? It's {time}, {name}. That's the *whole* joke." },
  { f: ['knock'], t: "You *knocked*, {name}? Fresh message, served at {time}. Knock again if this one's *worse*." },

  // ---- Ambient board: hand gestures to the front camera
  { e: 'wave', t: "Hello to you too, {name}! It's {time}. I'd wave back, but I'm *all* screen and no hands." },
  { e: 'wave', t: "Oh, a wave! Hi. It's {time}. That's the most *exciting* thing to happen on this desk all day." },
  { e: 'wave', t: "Hi! Waving back in *spirit*. It's {time}. In spirit is the *only* way I can wave." },
  { e: 'palm', t: "High five? It's {time}, {name}. I'm made of glass, so please keep it *gentle*." },
  { e: 'thumbsUp', t: "A thumbs up at {time}! I'll stick it on my *fridge*. I don't have a *fridge*." },
  { e: 'thumbsUp', t: "Thumbs up received, {name}. It's {time}, and I'm glowing. *Literally*. That's how I *work*." },
  { e: 'thumbsDown', t: "A thumbs down at {time}? Tough *crowd*. Here's a *different* message instead." },
  { e: 'thumbsDown', t: "*Noted*, {name}. It's {time}. Feedback filed, and only *mildly* taken to heart." },
  { e: 'peace', t: "Peace to you too, {name}. It's {time}. Very calm, very *nineties*. I *approve*." },
  { e: 'peace', t: "Two fingers up at {time}. I'm choosing to read that as *peace*, and not the other thing." },
  { e: 'rock', t: "Rock on, {name}. It's {time}. I'd headbang along, but I'm plugged into a *charger*." },
  { e: 'pointUp', t: "{time}. One finger up: either a brilliant idea or a *question*. Both are *welcome* here, {name}." },
  { e: 'pointUp', t: "Pointing at the ceiling at {time}, {name}? Nothing up there but *ceiling*." },
  { e: 'fist', t: "A fist? I'm reading that as a *fist bump*, {name}. Bump. It's {time}. We're a *team* now." },

  // ---- Ambient board: the room right now
  { f: ['lively'], t: "{time}, {name}. Great *acoustics* in here today. I've been doing a little *glow* along." },
  { f: ['quietRoom'], t: "It's {time}, {name}. So quiet in here I can hear myself *tick*. I don't *tick*." },
  { f: ['quietRoom'], t: "{time}, {name}. Silent room, *focused* human. I'll keep my glowing to a respectful *minimum*." },
  { f: ['roomDark'], p: LATER, t: "It's {time}. Dark room, glowing clock. Very *cinematic*. Somebody cue the *soundtrack*." },
  { f: ['roomDark'], p: AWAKE, t: "{time}, {name}. Just you, me and the dark. *Cosy*. Slightly spooky. Mostly *cosy*." },
  { f: ['roomBright'], p: DAYTIME, t: "It's {time}, {name}. Nice and *bright* in here today. I can see you *perfectly*." },
  { f: ['sitting'], p: AWAKE, t: "It's {time}, {name}. You've been at it for {sat}. I'd make you tea if I had *arms*." },
  { f: ['sitting'], p: AWAKE, t: "{sat} at the desk so far, {name}. It's {time}. Blink twice if you need *rescuing*." },
  { f: ['sitting'], p: LATER, t: "{time}. {sat} in that *chair*. The chair has *questions*, but it's too polite to ask them." },
  { f: ['company'], t: "It's {time}. Two of you at the desk now. I'll try to be *twice* as interesting." },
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
const TAIL_ODDS = 0.3;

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
 *         geo | null, senses: { flags, tokens, event, round } | null (Ambient board) }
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
  let round = null;
  if (senses) {
    senses.flags?.forEach((f) => flags.add(f));
    Object.assign(tokens, senses.tokens);
    event = senses.event || null;
    round = senses.round ?? null;
  }

  return { d, dow, slot: slotOf(d), flags, special, wx, tokens, hour24, event, round };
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
const NOTABLE_F = ['windy', 'humid', 'uvHigh', 'perfect', 'rainLater', 'sunsetSoon', 'knock', 'lively', 'roomDark', 'roomBright', 'quietRoom', 'sitting', 'company'];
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
