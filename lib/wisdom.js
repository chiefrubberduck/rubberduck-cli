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
];

function randomWisdom(rng = Math.random) {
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

module.exports = { WISDOM, randomWisdom, reflect };
