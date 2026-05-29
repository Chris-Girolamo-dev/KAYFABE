// ============================================================================
// Kayfabe — shared types. The single source of truth for the data model.
// The engine reads these; content files produce them. No story lives here.
// ============================================================================

export type Stat = 'str' | 'tec' | 'cha' | 'sta';

export type ArchetypeId = 'powerhouse' | 'highflyer' | 'technician' | 'brawler';

export interface Archetype {
  id: ArchetypeId;
  name: string;
  blurb: string;
  stats: StatBlock;
}

export interface StatBlock {
  str: number;
  tec: number;
  cha: number;
  sta: number;
}

export type Alignment = 'face' | 'heel' | 'neutral';

// ----------------------------------------------------------------------------
// Roster & relationships
// ----------------------------------------------------------------------------

export interface Character {
  id: string;
  name: string;
  archetype: ArchetypeId;
  stats: StatBlock;
  bio: string;
  /** Non-wrestlers (e.g. the promoter) cannot be booked in matches. */
  combatant: boolean;
}

export interface Relationship {
  heat: number; // rivalry intensity, 0+
  trust: number; // alliance strength, 0+
}

/** Narrative tier derived from heat. */
export type RelationshipTier =
  | 'neutral'
  | 'friction'
  | 'rivalry'
  | 'bloodfeud'
  | 'nemesis';

// ----------------------------------------------------------------------------
// Game state — the authoritative save shape (PRD §6)
// ----------------------------------------------------------------------------

export interface PlayerState {
  name: string;
  archetype: ArchetypeId;
  stats: StatBlock;
  faceRep: number;
  heelRep: number;
}

export type FlagValue = boolean | number | string;

export interface GameState {
  saveVersion: number;
  player: PlayerState;
  relationships: Record<string, Relationship>; // keyed by charId
  flags: Record<string, FlagValue>;
  currentSceneId: string;
  chapter: number;
}

// ----------------------------------------------------------------------------
// Effects & conditions (declarative, pure)
// ----------------------------------------------------------------------------

export type Effect =
  | { type: 'adjustHeat'; charId: string; delta: number }
  | { type: 'adjustTrust'; charId: string; delta: number }
  | { type: 'adjustRep'; face?: number; heel?: number }
  | { type: 'setFlag'; key: string; value: FlagValue }
  | { type: 'adjustStat'; stat: Stat; delta: number };

/** A condition reads state and returns whether something is allowed/visible. */
export type Condition = (state: GameState) => boolean;

// ----------------------------------------------------------------------------
// Scenes & choices (the narrative engine)
// ----------------------------------------------------------------------------

export interface Choice {
  id: string;
  label: string;
  /** Only shown if condition passes. Absent = always shown. */
  condition?: Condition;
  effects: Effect[];
  next: string; // scene id
}

export interface Scene {
  id: string;
  chapter: number;
  title: string;
  /** Body may be static text or a function that interpolates state. */
  body: string | ((state: GameState) => string);
  /** A scene can BE a match instead of presenting choices. */
  match?: MatchDefinition;
  choices?: Choice[];
  /** Routing for match scenes, resolved by outcome. */
  onMatchWin?: string;
  onMatchLoss?: string;
  /** Effects applied once when the scene is entered (e.g. progression bumps). */
  onEnter?: Effect[];
  /** Marks an arc/chapter terminus for the summary screen. */
  isEnding?: boolean;
}

// ----------------------------------------------------------------------------
// Match system (combat)
// ----------------------------------------------------------------------------

export interface MatchDefinition {
  opponentId: string;
  opponentHpBonus?: number;
  stipulation?: string;
  /** Extra effects applied on win, on top of scene routing. */
  onWinEffects?: Effect[];
  /** Extra effects applied on loss (e.g. a lost feud raises rival heat). */
  onLossEffects?: Effect[];
}

export type MatchAction = 'strike' | 'grapple' | 'finisher';

export interface Combatant {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  momentum: number;
  stats: StatBlock;
}

export interface MatchState {
  player: Combatant;
  opponent: Combatant;
  log: string[];
  /** null = ongoing; otherwise the match is over. */
  outcome: 'win' | 'loss' | null;
  /** Whose turn: the player chooses, then the opponent reacts. */
  turn: 'player' | 'opponent';
}

// ----------------------------------------------------------------------------
// Content registry
// ----------------------------------------------------------------------------

export interface ChapterMeta {
  number: number;
  title: string;
  /** Scene id the chapter begins on (used by Ch.1 start / new game). */
  startSceneId: string;
}

export interface ContentRegistry {
  scenes: Record<string, Scene>;
  characters: Record<string, Character>;
  chapters: ChapterMeta[];
  archetypes: Record<ArchetypeId, Archetype>;
  startSceneId: string;
}
