import type { AnimalId } from "./animals.ts";
import type { Milestone, Power } from "./types.ts";

export const MILESTONES: Milestone[] = [
  {
    d: 200,
    title: "Twilight Zone begins",
    facts: ["Sunlight fades fast from here on. It gets harder to see."],
  },
  {
    d: 332.35,
    label: "332.35 m",
    title: "Deepest scuba dive on record",
    facts: ["Egyptian diver Ahmed Gabr set the record in 2014."],
  },
  { d: 1000, title: "Midnight Zone begins", facts: ["Sunlight does not reach this depth."] },
  { d: 3800, title: "The Titanic", facts: ["This is the depth where the Titanic lies."] },
  { d: 4000, title: "Abyssal Zone begins", facts: ["The water is nearly freezing."] },
  {
    d: 6000,
    title: "Hadal Zone begins",
    facts: ["More people have been to the Moon than to the Hadal Zone."],
  },
  {
    d: 10916,
    title: "Historic crewed dive",
    facts: ["A deep-sea submersible reached this depth in 1960."],
  },
  {
    d: 10935,
    label: "10,935 \u00b1 6 m",
    title: "Challenger Deep",
    facts: ["You have reached the deepest spot of the Mariana Trench."],
    final: true,
  },
];
const ZONES = [
  { d: 0, name: "Sunlight Zone" },
  { d: 200, name: "Twilight Zone" },
  { d: 1000, name: "Midnight Zone" },
  { d: 4000, name: "Abyssal Zone" },
  { d: 6000, name: "Hadal Zone" },
];
export function zoneAt(depth: number) {
  let z = ZONES[0];
  for (const q of ZONES) if (depth >= q.d) z = q;
  return z;
}

// Final quiz: [source, question, correct, wrong, wrong]
export const QUIZ_BANK: [AnimalId | "anglerfish" | `m${number}`, string, string, string, string][] =
  [
    ["m200", "At what depth does the Twilight Zone begin?", "200 m", "50 m", "1,000 m"],
    [
      "m332.35",
      "Who set the record for the deepest scuba dive?",
      "Ahmed Gabr",
      "James Cameron",
      "Jacques Cousteau",
    ],
    [
      "m1000",
      "Why is the Midnight Zone pitch black?",
      "Sunlight does not reach that depth",
      "The water is full of ink",
      "Fish block the light",
    ],
    [
      "m3800",
      "What lies at a depth of about 3,800 m?",
      "The Titanic",
      "An underwater volcano",
      "The deepest point on Earth",
    ],
    [
      "m4000",
      "What is the water like in the Abyssal Zone?",
      "Near freezing",
      "Boiling hot",
      "Warm like a bath",
    ],
    [
      "m6000",
      "Which statement about the Hadal Zone is true?",
      "More people have been to the Moon than to the Hadal Zone",
      "It is full of sunlight",
      "It starts at 600 m",
    ],
    ["m10916", "When did humans first reach 10,916 m?", "1960", "2014", "1912"],
    [
      "orca",
      "What kind of animal is an orca?",
      "The largest dolphin species",
      "A small shark",
      "A type of seal",
    ],
    [
      "leatherback",
      "How deep does the leatherback sea turtle often dive?",
      "More than 1 km",
      "Only 10 m",
      "It cannot dive",
    ],
    [
      "sperm",
      "What record does the sperm whale hold?",
      "Largest toothed predator",
      "Largest fish in the sea",
      "Largest jellyfish",
    ],
    ["gulper", "What color is the glow on a gulper eel\u2019s tail?", "Pink", "Green", "Blue"],
    [
      "tripod",
      "What does the tripod fish use its stilts for?",
      "Walking on the ocean floor",
      "Catching birds",
      "Fighting sharks",
    ],
    [
      "comb",
      "Which statement about comb jellies is true?",
      "They are not related to jellyfish",
      "They are a kind of jellyfish",
      "They are plants",
    ],
    [
      "snailfish",
      "What helps the Mariana snailfish survive the pressure?",
      "A chemical in its cells",
      "A hard shell",
      "Air bubbles in its body",
    ],
    [
      "amphipod",
      "Why are hadal amphipods larger than those in shallow water?",
      "Deep-sea gigantism",
      "They eat whales",
      "The cold makes them swell",
    ],
  ];
export const OCTO_SPEECH = [
  "Oh, human! Perfect timing. I just got all the spices ready.",
  "But you came here in a brave effort to save your species from a threat you call “climate change.” I want to reward that bravery.",
  "I am very powerful, and I could help you save your world, but only if you prove that you also have an appreciation for my world…",
  "Otherwise, I will eat you.",
  "So, little diver\u2026 answer my questions about the deep. Get them all right, and I will help you. Get one wrong, and you are dinner.",
];
// Pages 0..3 are the transcription of the final voice line; skipping past page 3 cuts the audio.
export const OCTO_VOICE_LAST_PAGE = 3;

export const RIDDLES = [
  {
    q: "I have a mouth but never speak and a bed but never sleep. What am I?",
    a: ["A river", "A clam", "A wreck"],
    c: 0,
  },
  {
    q: "I make my own light, yet I have no fire. What word describes me?",
    a: ["Phosphate", "Bioluminescent", "Magnetic"],
    c: 1,
  },
  {
    q: "The deeper you go, the more of me presses on you. What am I?",
    a: ["Darkness", "Silence", "Pressure"],
    c: 2,
  },
  {
    q: "Eight arms, three hearts, blue blood. Who am I?",
    a: ["Octopus", "Crab", "Starfish"],
    c: 0,
  },
  {
    q: "The deepest point in the trench is named after a ship. What is it called?",
    a: ["Titan Rift", "Challenger Deep", "Nautilus Hole"],
    c: 1,
  },
];

// Mini game depths (markers on the depth gauge).
export const CHALLENGES = [{ d: 1050 }, { d: 5000 }, { d: 10935 }];

export const POWERS: Power[] = [
  {
    id: "fins",
    name: "Webbed Fins",
    desc: "Steer 25% faster",
    apply: (r) => {
      r.move *= 1.25;
    },
  },
  {
    id: "torch",
    name: "Flare Torch",
    desc: "Light radius +90",
    apply: (r) => {
      r.light += 90;
    },
  },
  {
    id: "tank",
    offerGroup: "air",
    name: "Spare Tank",
    desc: "Full refill and +30 max air",
    apply: (r) => {
      r.maxAir += 30;
      r.air = r.maxAir;
    },
  },
  {
    id: "quiet",
    offerGroup: "disturbance",
    name: "Quiet Kick",
    desc: "Disturbance gain × 0.6",
    apply: (r) => {
      r.distMul *= 0.6;
    },
  },
  {
    id: "jet",
    name: "Jet Boots",
    desc: "Dash cooldown × 0.6",
    apply: (r) => {
      r.dashCd *= 0.6;
    },
  },
  {
    id: "patch",
    offerGroup: "air",
    name: "Emergency Canister",
    desc: "Instantly restores 40 air",
    apply: (r) => {
      r.air = Math.min(r.maxAir, r.air + 40);
    },
  },
];
export const TITANIC_POWERS: Power[] = [
  {
    id: "lantern",
    name: "White Star Lantern",
    desc: "+150 light radius and +20 max air",
    apply: (r) => {
      r.light += 150;
      r.maxAir += 20;
      r.air += 20;
    },
  },
  {
    id: "brass",
    name: "Brass Hull Plate",
    desc: "Hits cost 40% less air",
    apply: (r) => {
      r.hitMul *= 0.6;
    },
  },
  {
    id: "whistle",
    offerGroup: "disturbance",
    name: "Lifeboat Whistle",
    desc: "Halves disturbance now, then reduces future gains by 25%",
    apply: (r) => {
      r.dist *= 0.5;
      r.distMul *= 0.75;
    },
  },
];

export const DARK_LANE_CALLS = [
  "All the way left!",
  "Center left!",
  "Center!",
  "Center right!",
  "All the way right!",
];
export const DARK_LANE_VOICES = [
  "darkness_mini_big_left",
  "darkness_mini_little_left",
  "center",
  "darkness_mini_little_right",
  "darkness_mini_big_right",
] as const;
