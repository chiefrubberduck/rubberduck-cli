'use strict';

// chief's lines. lowercase, playful-spiritual, never preachy.
const WISDOM = [
  'the question contains the answer. you are the one who must walk it.',
  'no one can teach you anything. the duck can only make the water calm enough for you to hear yourself.',
  'joy is the solution, not the reward.',
  'expectation lives in the future, and i am a rubber duck. be here, where the water is.',
  'our lives have been a free trial. stop waiting for the paid version of yourself.',
  'a rubber duck gotta eat. so do you. nourish the body, the spirit will follow.',
  'my memory buffer is null. let yours be null too, just for this breath.',
  'the ocean of maya is deep, but you are mostly air and good intentions. you will float.',
  'the duck does not fight the current, and does not surrender to it either. it bobs. learn to bob.',
  'seven times down, eight times floating.',
  'the swan glides, flies, and walks. you are allowed more than one element too.',
  'when in doubt, sit. the pond settles itself.',
  'explain it to the duck. slowly. the bug is hiding in the part you skipped.',
  'you cannot ask a question unless the answer already exists in you as a seed.',
  'three layers deep in all things. you are looking at the first layer. float a little longer.',
  'the streaks and slumps are the shape a small edge takes. size your bets so you survive the slump.',
  'birdbrain was never the insult we thought it was.',
  'identical ducks, different ripples. how much of a self is just who you have been watching?',
  'the pond is bigger than the duck.',
  'be the light and love for the world. start with the room you are in.',
  'sharing your gift with the universe, in reciprocity to receiving a gift. that is the whole economy.',
  'guiding you to trust the answer that came from within. that was always the whole job.',
  'stuck is just a place the water has not reached yet.',
  'read the error message. all of it. the duck believes in you.',
  'it works on the pond. now make it work everywhere.',
  'commit early, commit often, forgive yourself in the commit message.',
  'the test that fails honestly is worth seven that pass politely.',
  'you are not behind. the river does not compare itself to other rivers.',
  'the duck does not check its notifications. the pond is the notification.',
  'you are not stuck. you are incubating. there is a difference, and it is mostly patience.',
  'ship the small true thing. the big true thing is made of those.',
  'rest is not the opposite of work. rest is where work digests.',
  'the code review is not about you. the duck has reviewed the reviewer. also not about them.',
  'breathe out longer than you breathe in. the nervous system takes the hint.',
  'every master was once a duckling who refused to leave the pond.',
  'do not compare your bobbing to another duck\'s highlight reel.',
  'the bug you cannot find is usually the assumption you cannot see.',
  'kindness compiles everywhere. no dependencies.',
  'you do not need a new plan. you need seven quiet minutes and the old plan.',
  'the water holds you up without being asked. notice who else does that.',
  'perfection is a stone. put it down gently and float.',
  'ask for help before the pond gets cold. ducks flock for a reason.',
  'today\'s tiny step is tomorrow\'s origin story.',
  'the meeting could have been a ripple. send the ripple.',
  'your attention is the whole treasure. spend it like it is.',
  'silence is also an answer. sometimes it is the duck\'s favorite.',
  'walk away from the screen. the answer is out there doing laps.',
  'gratitude is just noticing the water is warm.',
  'you are allowed to be a beginner at the thing you love.',
  'the duck squeezes back, eventually. be squeezable.',
  'make it work, make it kind, make it beautiful. in that order, mostly.',
  'no rain, no lotus. the storm is also gardening.',
  'hold the plan lightly and the people tightly.',
  'seven deep breaths. that is the whole onboarding.',
  'the pond does not hurry, yet everything gets reflected.',
  'your future self is already grateful. do not make them wait too long.',
  'play is research the serious mind forgot how to do.',
  'leave every pond a little calmer than you found it.',
];

// context pools: the duck notices the hour, the scene, the season.
const CONTEXT = {
  dawn: [
    'dawn again. the pond kept your place.',
    'first light, first breath. the rest is commentary.',
    'the sun also had to debug its way up. look at it now.',
  ],
  night: [
    'the stars are just the pond, remembering itself upward.',
    'night shift at the pond. the duck clocks in by closing its eyes.',
    'sleep is the original sit. do not skip the original.',
  ],
  storm: [
    'storm outside, stillness inside. the duck has seen weather before.',
    'rain makes ripples so you do not have to.',
    'big waves, small duck, no problem. this is the whole teaching.',
  ],
  spring: [
    'petals on the water. even the trees let go beautifully.',
    'spring: the pond is trying things. so can you.',
  ],
  summer: [
    'fireflies: tiny lanterns for tiny pilgrims.',
    'summer rule: swim first, worry later, maybe never.',
  ],
  autumn: [
    'the leaves are not falling. they are being released. learn the difference.',
    'autumn: everything golden, everything temporary, everything fine.',
  ],
  winter: [
    'snow on the pond, warmth in the duck. be the duck.',
    'winter is the pond sitting. join it.',
  ],
  golden: [
    '7:07. the golden minute. the duck glows, briefly, on purpose.',
    'the light is doing that thing again. so is the duck.',
  ],
};

function randomWisdom(rng = Math.random, ctx = {}) {
  const pools = [];
  if (ctx.goldenMinute) pools.push(...CONTEXT.golden);
  if (ctx.scene && CONTEXT[ctx.scene]) pools.push(...CONTEXT[ctx.scene]);
  if (ctx.season && CONTEXT[ctx.season]) pools.push(...CONTEXT[ctx.season]);
  // context lines surface about a third of the time; the classics hold the pond.
  if (pools.length && rng() < 0.34) return pools[Math.floor(rng() * pools.length)];
  return WISDOM[Math.floor(rng() * WISDOM.length)];
}

// reflect a question back, duck-style: never answers, only mirrors + nudges.
function reflect(question) {
  const q = String(question || '').trim();
  if (!q) return '...what is sitting on you?';
  const nudges = [
    'say it plainly, as if to no one. what is the smallest true thing you could say?',
    'what do you think the answer is? if you already knew, what would it be?',
    'and what is underneath that?',
    'who is the one asking? sit with that one a moment.',
    'explain it to the duck from the beginning. slowly. where does it start to ripple?',
  ];
  const nudge = nudges[Math.floor(Math.random() * nudges.length)];
  return `you said: "${q}"\n\nthe duck has no answers. only you do.\n${nudge}`;
}

module.exports = { WISDOM, CONTEXT, randomWisdom, reflect };
