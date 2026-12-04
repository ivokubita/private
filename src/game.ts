export type Phase = 'ready' | 'playing' | 'paused' | 'results';
export type Item = 'apple' | 'can' | 'poop' | 'icecream' | 'snowball' | 'horseshoe';
export type Species = 'cat' | 'bird' | 'monkey' | 'bat' | 'crocodile' | 'mouse';
export type Caption = 'catOuch' | 'catPardon' | 'catAstrophe' | 'catApple' | 'birdBrain' | 'birdFlock' | 'birdRetreat' | 'birdWinging' |
  'monkeyBanana' | 'monkeyBusiness' | 'batEcho' | 'batNight' | 'crocSmile' | 'crocSnack' | 'mouseCheese' | 'mouseSqueak';
export type Feedback = 'quiet' | 'incoming' | 'escaped' | 'missed' | 'catTagged' | 'birdTagged' |
  'monkeyTagged' | 'batTagged' | 'crocodileTagged' | 'mouseTagged';
export interface Target {
  id: number;
  species: Species;
  x: number;
  y: number;
  radius: number;
  age: number;
  lifetime: number;
  direction: number;
}
export interface Shot {
  id: number;
  x: number;
  y: number;
  age: number;
  item: Item;
}
export interface Reaction {
  id: number;
  x: number;
  y: number;
  age: number;
  species: Species;
  item: Item;
  points: number;
  caption: Caption;
}

export const ROUND_SECONDS = 60;
export const FLIGHT_SECONDS = 0.28;
export const ITEMS: ReadonlyArray<{ id: Item; name: string; tag: string; description: string }> = [
  { id: 'apple', name: 'The classic', tag: 'APPLE', description: 'Farm fresh. Aerodynamically questionable.' },
  { id: 'can', name: 'Can-do attitude', tag: 'TIN CAN', description: 'All the clatter. None of the consequences.' },
  { id: 'poop', name: 'The dirty trick', tag: 'STINK BOMB', description: 'Compost happens. This one is pretend.' },
  { id: 'icecream', name: 'Meltdown', tag: 'ICE CREAM', description: 'A scoop of trouble. Best served airborne.' },
  { id: 'snowball', name: 'Winter ammo', tag: 'SNOWBALL', description: 'A chilly surprise, even in summer.' },
  { id: 'horseshoe', name: 'Lucky throw', tag: 'HORSESHOE', description: 'A little luck, coming right at you.' },
];

export const SCENES = [
  { id: 'orchard', name: 'sceneOrchard', latitude: 50.117, longitude: 14.412, slots: [[0.24, 0.54], [0.46, 0.44], [0.72, 0.55], [0.82, 0.35], [0.6, 0.3], [0.3, 0.32]], treeSlots: [[0.56, 0.62], [0.78, 0.62]] },
  { id: 'mountains', name: 'sceneMountains', latitude: 50.694, longitude: 15.733, slots: [[0.22, 0.56], [0.42, 0.35], [0.66, 0.52], [0.8, 0.29], [0.57, 0.25], [0.32, 0.44]], treeSlots: [[0.6, 0.66], [0.82, 0.66]] },
  { id: 'seaside', name: 'sceneSeaside', latitude: 42.641, longitude: 18.108, slots: [[0.2, 0.33], [0.44, 0.52], [0.74, 0.44], [0.82, 0.6], [0.6, 0.29], [0.3, 0.61]], treeSlots: [[0.26, 0.7], [0.48, 0.7]] },
  { id: 'meadow', name: 'sceneMeadow', latitude: 50.56, longitude: 15.183, slots: [[0.2, 0.44], [0.4, 0.3], [0.65, 0.61], [0.82, 0.41], [0.58, 0.4], [0.32, 0.59]], treeSlots: [[0.68, 0.68], [0.9, 0.68]] },
  { id: 'twilight', name: 'sceneTwilight', latitude: 48.806, longitude: 16.638, slots: [[0.23, 0.58], [0.42, 0.4], [0.7, 0.49], [0.8, 0.3], [0.57, 0.26], [0.35, 0.62]], treeSlots: [[0.47, 0.7], [0.69, 0.7]] },
  { id: 'beach', name: 'sceneBeach', latitude: 43.256, longitude: 16.634, slots: [[0.22, 0.4], [0.42, 0.55], [0.62, 0.3], [0.84, 0.36], [0.5, 0.36], [0.28, 0.6]], treeSlots: [[0.55, 0.7], [0.78, 0.7]] },
] as const;

const CAPTIONS: Record<Species, readonly Caption[]> = {
  cat: ['catOuch', 'catPardon', 'catAstrophe', 'catApple'],
  bird: ['birdBrain', 'birdFlock', 'birdRetreat', 'birdWinging'],
  monkey: ['monkeyBanana', 'monkeyBusiness'],
  bat: ['batEcho', 'batNight'],
  crocodile: ['crocSmile', 'crocSnack'],
  mouse: ['mouseCheese', 'mouseSqueak'],
};

/** Crocodiles and mice only lurk on the ground beneath the apple tree. */
export function isUnderTreeSpecies(species: Species): boolean {
  return species === 'crocodile' || species === 'mouse';
}

export type Rank = 'poopLord' | 'pooper' | 'pacifist' | 'blind' | 'sprayer' | 'rookie' | 'decent' | 'sniper' | 'legend';
export interface RoundStats {
  score: number;
  hits: number;
  throws: number;
  itemThrows: Readonly<Record<Item, number>>;
}

/** Funny end-of-round title. Mostly throwing poop overrides every other achievement. */
export function rateRound({ score, hits, throws, itemThrows }: RoundStats): Rank {
  const poopShare = throws ? itemThrows.poop / throws : 0;
  if (throws >= 4 && poopShare >= 0.5) return 'poopLord';
  if (throws >= 4 && poopShare >= 0.3) return 'pooper';
  if (throws === 0) return 'pacifist';
  if (hits === 0) return 'blind';
  if (throws >= 8 && hits / throws < 0.3) return 'sprayer';
  if (score < 1500) return 'rookie';
  if (score < 4000) return 'decent';
  if (score < 8000) return 'sniper';
  return 'legend';
}

export function isFlyingSpecies(species: Species): boolean {
  return species === 'bird' || species === 'bat';
}

/** Pure, normalized game state; the renderer never changes the simulation. */
function emptyItemThrows(): Record<Item, number> {
  return { apple: 0, can: 0, poop: 0, icecream: 0, snowball: 0, horseshoe: 0 };
}

export class Game {
  phase: Phase = 'ready';
  sceneIndex = -1;
  item: Item = 'apple';
  remaining = ROUND_SECONDS;
  score = 0;
  hits = 0;
  throws = 0;
  itemThrows: Record<Item, number> = emptyItemThrows();
  combo = 0;
  bestCombo = 0;
  stolen = 0;
  targets: Target[] = [];
  shots: Shot[] = [];
  reactions: Reaction[] = [];
  feedback: Feedback = 'quiet';
  feedbackPoints = 0;
  private nextId = 1;
  /** Renderer-supplied normalized under-tree positions for the current stage size. */
  treeSlots: ((sceneId: string) => ReadonlyArray<readonly [number, number]>) | null = null;
  private spawnIn = 0;
  private cooldown = 0;
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  start(): void {
    this.sceneIndex = (this.sceneIndex + 1) % SCENES.length;
    this.phase = 'playing';
    this.remaining = ROUND_SECONDS;
    this.score = this.hits = this.throws = this.combo = this.bestCombo = this.stolen = 0;
        this.itemThrows = emptyItemThrows();
    this.targets = [];
    this.shots = [];
    this.reactions = [];
    this.cooldown = 0;
    this.spawnIn = 0.65;
    this.feedback = 'incoming';
    this.feedbackPoints = 0;
    this.spawn('cat');
  }

  pause(): void {
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume(): void {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  select(item: Item): void {
    this.item = item;
  }

  throwAt(x: number, y: number): boolean {
    if (this.phase !== 'playing' || this.cooldown > 0) return false;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return false;
    this.shots.push({ id: this.nextId++, x, y, age: 0, item: this.item });
    this.throws++;
    this.itemThrows[this.item]++;
    this.cooldown = 0.3;
    return true;
  }

  update(dt: number): void {
    if (this.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    // Clip to round end so hidden tabs or delayed frames cannot spawn after the bell.
    const elapsed = Math.min(dt, this.remaining);
    this.remaining = Math.max(0, this.remaining - elapsed);
    this.cooldown = Math.max(0, this.cooldown - elapsed);
    for (const reaction of this.reactions) reaction.age += elapsed;
    this.reactions = this.reactions.filter((reaction) => reaction.age < 1.25);
    for (const target of this.targets) {
      target.age += elapsed;
      if (isFlyingSpecies(target.species)) {
        target.x += target.direction * elapsed * 0.065;
      }
    }
    for (const shot of this.shots) {
      shot.age += elapsed;
      if (shot.age >= FLIGHT_SECONDS) this.land(shot);
    }
    this.shots = this.shots.filter((shot) => shot.age < FLIGHT_SECONDS);
    this.targets = this.targets.filter((target) => {
      if (target.age < target.lifetime) return true;
      this.stolen++;
      this.combo = 0;
      this.feedback = 'escaped';
      return false;
    });
    this.spawnIn -= elapsed;
    if (this.spawnIn <= 0 && this.remaining > 0) {
      if (this.targets.length < 5) this.spawn();
      const progress = 1 - this.remaining / ROUND_SECONDS;
      this.spawnIn = 0.95 - progress * 0.4 + this.random() * 0.5;
    }
    if (this.remaining === 0) {
      this.phase = 'results';
      this.targets = [];
      this.shots = [];
    }
  }

  private spawn(species?: Species): void {
    if (!species) {
      const choice = this.random();
      species = choice < 0.42 ? 'cat' : choice < 0.60 ? 'bird' : choice < 0.74 ? 'monkey' : choice < 0.82 ? 'bat' : choice < 0.91 ? 'crocodile' : 'mouse';
    }
    const flying = isFlyingSpecies(species);
    const scene = SCENES[Math.max(0, this.sceneIndex)];
    const provided = isUnderTreeSpecies(species) ? this.treeSlots?.(scene.id) : undefined;
    const slots: ReadonlyArray<readonly [number, number]> = isUnderTreeSpecies(species)
      ? (provided?.length ? provided : scene.treeSlots)
      : scene.slots;
    const available = slots.filter(([x, y]) =>
      !this.targets.some((target) => Math.hypot(target.x - x, target.y - y) < 0.2));
    if (available.length === 0) return;
    const slot = available[Math.floor(this.random() * available.length)];
    this.targets.push({
      id: this.nextId++,
      species,
      x: slot[0],
      y: flying ? slot[1] - 0.08 : slot[1],
      radius: flying ? 0.065 : 0.071,
      age: 0,
      lifetime: flying ? 4.1 : 3.4,
      direction: slot[0] > 0.5 ? -1 : 1,
    });
  }

  private land(shot: Shot): void {
    const target = this.targets
      .filter((candidate) => candidate.age < candidate.lifetime)
      .sort((a, b) => b.y - a.y)
      .find((candidate) => Math.hypot(candidate.x - shot.x, candidate.y - shot.y) <= candidate.radius * 1.3);
    if (!target) {
      this.combo = 0;
      this.feedback = 'missed';
      return;
    }
    this.targets = this.targets.filter((candidate) => candidate.id !== target.id);
    this.hits++;
    this.combo++;
    this.bestCombo = Math.max(this.combo, this.bestCombo);
    const multiplier = Math.min(4, 1 + Math.floor((this.combo - 1) / 3));
    const points = (isFlyingSpecies(target.species) ? 150 : 100) * multiplier;
    this.score += points;
    const captions = CAPTIONS[target.species];
    this.reactions.push({
      id: this.nextId++, x: target.x, y: target.y, age: 0,
      species: target.species, item: shot.item, points,
      caption: captions[Math.floor(this.random() * captions.length)],
    });
    const feedback: Record<Species, Feedback> = {
      cat: 'catTagged', bird: 'birdTagged', monkey: 'monkeyTagged', bat: 'batTagged', crocodile: 'crocodileTagged', mouse: 'mouseTagged',
    };
    this.feedback = feedback[target.species];
    this.feedbackPoints = points;
  }
}
