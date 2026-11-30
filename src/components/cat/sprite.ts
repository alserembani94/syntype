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
 * The colours are theme roles (editor.css, .cat), so the cat follows every theme.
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
} satisfies Record<string, string[]>

export type FrameName = keyof typeof FRAMES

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
