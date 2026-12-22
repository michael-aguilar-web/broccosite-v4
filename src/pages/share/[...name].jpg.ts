import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';

/** Pictures for shared links, shown whole inside the 1200 × 630 card that apps use. */
const WIDTH = 1200;
const HEIGHT = 630;

export async function getStaticPaths() {
  const items = await getCollection('coolStuff', ({ data }) => !data.draft);
  return [
    { params: { name: 'games/apex' }, props: { file: 'src/assets/games/apex.webp', background: '#f1f0e9', margin: 90 } },
    { params: { name: 'games/tft' }, props: { file: 'src/assets/games/tft.webp', background: '#f1f0e9', margin: 0 } },
    ...items.map((item) => ({
      params: { name: `cool-stuff/${item.id}` },
      props: { file: item.data.cover.replace('../../', 'src/'), background: '#e3f6e9', margin: 0 },
    })),
  ];
}

interface Props {
  file: string;
  background: string;
  margin: number;
}

export const GET: APIRoute<Props> = async ({ props: { file, background, margin } }) => {
  const { width, height } = await sharp(file).metadata();
  // A picture that is almost card-shaped fills the card, so it gets no thin bars at the edges.
  const nearlyCardShaped = Math.abs(width / height / (WIDTH / HEIGHT) - 1) < 0.1;
  const picture = await sharp(file)
    .resize(WIDTH - margin * 2, HEIGHT - margin * 2, { fit: nearlyCardShaped ? 'cover' : 'contain', background })
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background })
    .flatten({ background })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Response(new Uint8Array(picture), { headers: { 'Content-Type': 'image/jpeg' } });
};
