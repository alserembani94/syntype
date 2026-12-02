/**
 * The status-bar cat's frames, drawn as text so a change reads as a diff. Each
 * frame is 16 × 12 cells, drawn at 2 CSS px a cell (32 × 24): whole pixels stay
 * sharp on every screen. Original art for Syntype.
 *
 *   .  transparent
 *   o  outline   (--muted-foreground)
 *   f  fill      (--card)
 *   e  eyes      (--primary)
 *
 * The colours are theme roles (fill-… utilities in Cat.tsx), so the cat follows every theme.
 */
export const CELLS = { w: 16, h: 12 } as const

export const FRAMES = {
  sit: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '........ofefefo.',
    '.....oooofffffo.',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  blink: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '........offfffo.',
    '.....oooofffffo.',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  walk1: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '.o......ofefefo.',
    '..ooooooofffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..ooooooooooooo.',
    '...o.o....o.o...',
    '..o...o..o...o..',
  ],
  walk2: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '.o......ofefefo.',
    '..ooooooofffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..ooooooooooooo.',
    '...o.o....o.o...',
    '...o.o....o.o...',
  ],
  walk3: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '.o......ofefefo.',
    '..ooooooofffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..ooooooooooooo.',
    '....o.o..o.o....',
    '....o.o..o.o....',
  ],
  walk4: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '.o......ofefefo.',
    '..ooooooofffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..offfffffffffo.',
    '..ooooooooooooo.',
    '...o.o....o.o...',
    '....o.o..o.o....',
  ],
  groom1: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '........offfffo.',
    '.....ooooffffoo.',
    '....offfffffffo.',
    '....offffffffoo.',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  groom2: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '........offffoo.',
    '.....oooofffffo.',
    '....offffffffoo.',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  stretch1: [
    '................',
    '................',
    'o...............',
    '.oooooo.........',
    '.offfffoo.......',
    '.offfffffo.....o',
    '.offfffffoo...oo',
    '.ooofffffofooofo',
    '..oofffffofffffo',
    '..o.oooooofefefo',
    '..o.o....offfffo',
    '..o.o.oooooooooo',
  ],
  stretch2: [
    '................',
    'o...............',
    'o...............',
    '.oooooo.........',
    '.offfffoo.......',
    '.offfffffo.....o',
    '.offfffffoo...oo',
    '.ooofffffofooofo',
    '..oofffffofffffo',
    '..o.oooooofefefo',
    '..o.o....offfffo',
    '..o.o.oooooooooo',
  ],
  sleep: [
    '............ooo.',
    '..............o.',
    '.............o..',
    '............ooo.',
    '................',
    '.........o.....o',
    '.........oo...oo',
    '...ooooooofooofo',
    '..offffffffffffo',
    'o.offffffffofofo',
    '.ooffffffffffffo',
    '..oooooooooooooo',
  ],
  wait: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........ofefefo.',
    '........offfffo.',
    '.....oooofffffo.',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  swish1: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........ofefefo.',
    '........offfffo.',
    '.....oooofffffo.',
    'o...offffffffo..',
    'o...offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  swish2: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........ofefefo.',
    '........offfffo.',
    '.....oooofffffo.',
    '...ooffffffffo..',
    '..o.offffffffo..',
    '..o.offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  half: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........ofofofo.',
    '........ofefefo.',
    '.....oooofffffo.',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  knead1: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '........ofefefo.',
    '.....oooofffffo.',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoooo..',
    '....ooooooo..o..',
  ],
  knead2: [
    '........o.....o.',
    '........oo...oo.',
    '........ofooofo.',
    '........offfffo.',
    '........ofefefo.',
    '.....oooofffffo.',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffooooffo..',
    '....oooo..oooo..',
  ],
  bump: [
    '.........o.....o',
    '.........oo...oo',
    '.........ofooofo',
    '.........offfffo',
    '.........offfffo',
    '.....ooooofffffo',
    '....offffffffo..',
    '....offffffffo..',
    '.o..offffffffo..',
    '.o..offffffffo..',
    '..oooffoffoffo..',
    '....oooooooooo..',
  ],
  sleepy: [
    '............ooo.',
    '..............o.',
    '.............o..',
    '............ooo.',
    '................',
    '.........o.....o',
    '.........oo...oo',
    '...ooooooofooofo',
    '..offffffffffffo',
    'o.offffffffefefo',
    '.ooffffffffffffo',
    '..oooooooooooooo',
  ],
} satisfies Record<string, string[]>

export type FrameName = keyof typeof FRAMES

/**
 * The ghost's head (docs/design-system.md, Ghost): Syncat's ghost on the ghost's cursor, a solid
 * silhouette whose eyes are holes, drawn in one colour (never the player's) at 2 px a cell.
 * 9 × 6 cells: small enough to sit in the gap between lines, solid so it reads as a cat, not an "H".
 */
export const GHOST_HEAD = ['o.......o', 'oo.....oo', 'ooooooooo', 'oo.ooo.oo', 'ooooooooo', '.ooooooo.']

/** The heart the cat sends when petted (Cat.tsx), also on the brand page and its Syncat image. */
export const HEART = ['oo.oo', 'ooooo', '.ooo.', '..o..']

/** A small pixel grid as one SVG path, one unit a cell. */
export const gridPath = (rows: string[], dx = 0, dy = 0) => rows.flatMap((row, y) => [...row].map((c, x) => (c === 'o' ? `M${x + dx} ${y + dy}h1v1h-1z` : ''))).join('')

/** What the cat does: its frames in order, and frames per second. */
export const POSES = {
  sit: { frames: ['sit'], fps: 1 },
  blink: { frames: ['blink'], fps: 1 },
  walk: { frames: ['walk1', 'walk2', 'walk3', 'walk4'], fps: 8 },
  /** The walk at full tilt: the "you're fast" sprint. */
  dash: { frames: ['walk1', 'walk2', 'walk3', 'walk4'], fps: 16 },
  groom: { frames: ['groom1', 'groom2'], fps: 4 },
  stretch: { frames: ['stretch1', 'stretch2', 'stretch2', 'stretch2', 'stretch1'], fps: 4 },
  sleep: { frames: ['sleep'], fps: 1 },
  /** Sitting up, looking toward the code: waiting for the player to come back. */
  wait: { frames: ['wait'], fps: 1 },
  swish: { frames: ['swish1', 'wait', 'swish2', 'wait', 'swish1', 'wait', 'swish2', 'wait'], fps: 6 },
  // Petting (Cat.tsx, PETS): eyes shut to purr; a slow blink; kneading; a head bump while waiting;
  // a sleepy peek while dozing.
  purr: { frames: ['blink'], fps: 1 },
  slowBlink: { frames: ['half', 'blink', 'blink', 'blink', 'half'], fps: 4 },
  knead: { frames: ['knead1', 'knead2', 'knead1', 'knead2', 'knead1', 'knead2'], fps: 4 },
  bump: { frames: ['bump'], fps: 1 },
  sleepy: { frames: ['sleep', 'sleepy', 'sleepy', 'sleep'], fps: 3 },
} satisfies Record<string, { frames: FrameName[]; fps: number }>

export type Pose = keyof typeof POSES

/** One SVG path per colour for a frame, offset `dx` cells to the right (frames sit side by side in a sheet). */
export function framePaths(name: FrameName, dx = 0): Record<'o' | 'f' | 'e', string> {
  const paths = { o: '', f: '', e: '' }
  FRAMES[name].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x] as keyof typeof paths
      if (c in paths) paths[c] += `M${x + dx} ${y}h1v1h-1z`
    }
  })
  return paths
}
