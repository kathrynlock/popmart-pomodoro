import type { Figure, FigureSet } from '../state/types';
import importedSets from './importedSets.generated.json' with { type: 'json' };

type Row = [id: string, name: string, color: string, file: string];

// The last figure is the set's secret.
const curatedSet = (
  set: Pick<FigureSet, 'id' | 'name' | 'series'> & { productId: string },
  rows: Row[],
) => ({
  ...set,
  box: `/boxes/${set.id}.png`,
  figures: rows.map(([id, name, color, file], index): Figure => {
    const isSecret = index === rows.length - 1;
    return {
      id,
      name,
      rarity: isSecret ? 'secret' : 'common',
      color,
      img: `/figures/${set.id}/${file}`,
      weight: isSecret ? 1 : 12,
    };
  }),
});

// The sets written by hand. scripts/sync-popmart.mjs saves newer ones to importedSets.generated.json,
// and FIGURE_SETS below has both. Saved collections use the figures' IDs, so those can't change.
export const CURATED_SETS = [
  curatedSet(
    { id: 'nyota-seasons', productId: '3080', name: 'Nyota — I Am the Seasons', series: 'Figures' },
    [
      ['ny-genesis', 'Genesis', '#FDE7C4', 'genesis.png'],
      ['ny-wisteria', 'Spring Wisteria', '#F0DCF4', 'spring-wisteria.png'],
      ['ny-bamboo', 'Bamboo After Rain', '#DCEFD3', 'bamboo-after-rain.png'],
      ['ny-summer', 'Summer Murmurs', '#D3ECEF', 'summer-murmurs.png'],
      ['ny-skies', 'Blue Skies Ahead', '#D6E7F7', 'blue-skies-ahead.png'],
      ['ny-sunseeker', 'Sunseeker', '#FCEFAE', 'sun-seeker.png'],
      ['ny-glow', 'Autumn Glow', '#FBDCB0', 'autumn-glow.png'],
      ['ny-hidden', 'Hidden In Autumn', '#F3CFAE', 'hidden-in-autumn.png'],
      ['ny-forest', 'Forest Tapestry', '#CFE3C8', 'forest-tapestry.png'],
      ['ny-snowfall', 'Snowfall Bliss', '#E4F1F8', 'snowfall-bliss.png'],
      ['ny-leisure', 'Life Of Leisure', '#EFE8F5', 'life-of-leisure.png'],
      ['ny-cloud', 'Cloudwatcher', '#DCE3EE', 'cloudwatcher.png'],
      ['ny-secret', 'Walking Into Spring', '#FFE9F0', 'walking-into-spring.png'],
    ],
  ),
  curatedSet(
    {
      id: 'nyota-all-stars',
      productId: '4706',
      name: 'Nyota — We Are All Stars',
      series: 'Figures',
    },
    [
      ['nas-bounty', 'Bounty Star', '#FCEFAE', 'bounty-star.png'],
      ['nas-sanctuary', 'Sanctuary Star', '#DCEFD3', 'sanctuary-star.png'],
      ['nas-fable', 'Fable Star', '#F0DCF4', 'fable-star.png'],
      ['nas-wishing', 'Wishing Star', '#D6E7F7', 'wishing-star.png'],
      ['nas-meteor', 'Meteor Shower', '#DCE3EE', 'meteor-shower.png'],
      ['nas-halo', 'Halo Star', '#FDE7C4', 'halo-star.png'],
      ['nas-nightlight', 'Nightlight Star', '#E5D8F2', 'nightlight-star.png'],
      ['nas-mirrorlight', 'Mirrorlight Star', '#D3ECEF', 'mirrorlight-star.png'],
      ['nas-reminiscence', 'Reminiscence Star', '#FBDCB0', 'reminiscence-star.png'],
      ['nas-melody', 'Melody Star', '#FFE0EC', 'melody-star.png'],
      ['nas-wayfinder', 'Wayfinder Star', '#CFE3C8', 'wayfinder-star.png'],
      ['nas-life-bearing', 'Life-Bearing Star', '#E4F1F8', 'life-bearing-star.png'],
      ['nas-secret', 'Dreamcatcher Star', '#FFE9F0', 'secret_dreamcatcher-star.png'],
    ],
  ),
  curatedSet(
    { id: 'nyota-fluffy-life', productId: '959', name: 'Nyota — Fluffy Life', series: 'Figures' },
    [
      ['nfl-home', 'Home', '#F7DFD6', 'home.png'],
      ['nfl-calling', 'Calling', '#F7F1E0', 'calling.png'],
      ['nfl-brave-together', 'Brave Together', '#F5EFF7', 'brave-together.png'],
      ['nfl-warm-sunlight', 'Warm Sunlight', '#F7F0CD', 'warm-sunlight.png'],
      ['nfl-unknown-road', 'Unknown Road', '#F7E4CE', 'unknown-road.png'],
      ['nfl-our-secret', 'Our Secret', '#F7C9C1', 'our-secret.png'],
      ['nfl-little-mountain', 'Little Mountain', '#F1F7D9', 'little-mountain.png'],
      ['nfl-see-love', 'See Love', '#F7DBC2', 'see-love.png'],
      ['nfl-kitten-hug', 'Kitten Hug', '#F7D6C1', 'kitten-hug.png'],
      ['nfl-a-brief-escape', 'A Brief Escape', '#F7E1C4', 'a-brief-escape.png'],
      ['nfl-lost-star', 'Lost Star', '#F7DBD1', 'lost-star.png'],
      ['nfl-daze', 'Daze', '#F7EAF0', 'daze.png'],
      [
        'nfl-cotton-candy-daydream-secret',
        'Cotton Candy Daydream',
        '#F7ECE4',
        'cotton-candy-daydream-secret.png',
      ],
    ],
  ),
  curatedSet(
    {
      id: 'nyota-growing-up',
      productId: '1720',
      name: 'Nyota — Growing Up By Your Way',
      series: 'Figures',
    },
    [
      ['ngu-growing-up', 'Growing up', '#E2F7D6', 'growing-up.jpg'],
      ['ngu-hidden-love', 'Hidden Love', '#F7D4B5', 'hidden-love.jpg'],
      ['ngu-time', 'Time', '#F7DFCA', 'time.jpg'],
      ['ngu-childhood', 'Childhood', '#DFF7EB', 'childhood.jpg'],
      ['ngu-poem', 'Poem', '#F7DEC7', 'poem.jpg'],
      ['ngu-hi', 'Hi', '#F7F0D6', 'hi.jpg'],
      ['ngu-dream', 'Dream', '#EAF7ED', 'dream.jpg'],
      ['ngu-into-my-heart', 'Into My Heart', '#E1F7C8', 'into-my-heart.jpg'],
      ['ngu-friends', 'Friends', '#F7E2CC', 'friends.jpg'],
      ['ngu-feeling', 'Feeling', '#F7E6DD', 'feeling.jpg'],
      ['ngu-thinking', 'Thinking', '#E3F7BF', 'thinking.jpg'],
      ['ngu-road', 'Road', '#AAD1F7', 'road.jpg'],
      [
        'ngu-fly-to-your-own-mountain-secret',
        'Fly to Your Own Mountain',
        '#C0D6F7',
        'fly-to-your-own-mountain-secret.jpg',
      ],
    ],
  ),
  curatedSet(
    {
      id: 'nyota-where-moments-meet',
      productId: '6268',
      name: 'Nyota — Where Moments Meet',
      series: 'Plush',
    },
    [
      ['nwm-goodnight-kitty', 'Goodnight Kitty', '#F7E7B5', 'goodnight-kitty.jpg'],
      ['nwm-hi-lumi', 'Hi Lumi', '#F7DBB7', 'hi-lumi.jpg'],
      ['nwm-3pm', '3PM', '#F7DCBC', '3pm.jpg'],
      ['nwm-let-s-draw', "Let's Draw", '#F7D9B4', 'let-s-draw.jpg'],
      ['nwm-happy-harvest', 'Happy Harvest', '#F7D7B5', 'happy-harvest.jpg'],
      ['nwm-star-catcher', 'Star Catcher', '#F7EAC0', 'star-catcher.jpg'],
      ['nwm-hopscotch', 'Hopscotch', '#F7E5C2', 'hopscotch.jpg'],
      ['nwm-sunny-nap', 'Sunny Nap', '#F7ECC3', 'sunny-nap.jpg'],
      ['nwm-spring-outing-secret', 'Spring Outing', '#F7E1D1', 'spring-outing-secret.jpg'],
    ],
  ),
  curatedSet(
    {
      id: 'nyota-chibi-maruko-chan',
      productId: '8430',
      name: 'Nyota × Chibi Maruko Chan',
      series: 'Collab figures',
    },
    [
      ['ncm-my-name-is-maruko', 'My Name is Maruko', '#F0F7C2', 'my-name-is-maruko.jpg'],
      ['ncm-rest-day', 'Rest Day', '#F7D4C6', 'rest-day.jpg'],
      ['ncm-my-no-1-friend', 'My NO.1 Friend', '#F7E3C4', 'my-no-1-friend.jpg'],
      ['ncm-eat-well', 'Eat Well', '#F7DBB8', 'eat-well.jpg'],
      ['ncm-the-best-grandpa', 'The Best Grandpa', '#ECF7D0', 'the-best-grandpa.jpg'],
      ['ncm-daydreaming', 'Daydreaming', '#F7F0EB', 'daydreaming.jpg'],
      ['ncm-i-m-rich', "I'm Rich", '#F7D7B3', 'i-m-rich.jpg'],
      ['ncm-focus-on-sleep', 'Focus on Sleep', '#F7D1B7', 'focus-on-sleep.jpg'],
      ['ncm-sooo-lucky', 'Sooo Lucky', '#F7DDB3', 'sooo-lucky.jpg'],
      ['ncm-grow-taller', 'Grow Taller', '#F7E3B2', 'grow-taller.jpg'],
      ['ncm-that-s-my-sister', "That's My Sister", '#F7EAD1', 'that-s-my-sister.jpg'],
      [
        'ncm-marathons-are-the-worst',
        'Marathons Are the Worst',
        '#EFF7CD',
        'marathons-are-the-worst.jpg',
      ],
      [
        'ncm-here-comes-the-wind-secret-edition',
        'Here Comes the Wind',
        '#E9F7D5',
        'here-comes-the-wind-secret-edition.jpg',
      ],
    ],
  ),
];

export const FIGURE_SETS: FigureSet[] = [
  ...CURATED_SETS,
  ...importedSets.map((set) => ({
    ...set,
    // JSON imports know a rarity only as text.
    figures: set.figures.map((figure): Figure => ({
      ...figure,
      rarity: figure.rarity === 'secret' ? 'secret' : 'common',
    })),
  })),
];

const figuresById = new Map(
  FIGURE_SETS.flatMap((set) => set.figures.map((fig) => [fig.id, { fig, set }] as const)),
);
export const findFigure = (id: string) => figuresById.get(id);

// Rarer figures weigh less.
export function pickRandomFigure({ figures }: FigureSet): Figure {
  let left = Math.random() * figures.reduce((sum, { weight }) => sum + weight, 0);
  const picked = figures.find(({ weight }) => (left -= weight) <= 0) ?? figures[0];
  if (!picked) throw new Error('This set has no figures.');
  return picked;
}

export const BLIND_BOXES = [
  { color: '#FFB8D6', name: 'blush' },
  { color: '#8FC4EE', name: 'sky' },
  { color: '#F4E77E', name: 'butter' },
  { color: '#BEE887', name: 'meadow' },
  { color: '#D8C2F2', name: 'lilac' },
  { color: '#FFBC7E', name: 'apricot' },
] as const;
