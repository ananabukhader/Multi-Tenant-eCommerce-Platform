// Decorative visuals. The course data has no images, so photos are picked per category and the
// product id chooses one of them (the same product always shows the same photo). Store colours,
// monograms and covers are derived from the store id. Photography: Unsplash (Unsplash License).
import {
  Baby, Blocks, BookOpen, Coffee, Cpu, Dumbbell, Flower2, Footprints, Gem, Package, Shirt, Sofa, Sparkles,
} from 'lucide-react';
import { initials } from './utils.js';

export const unsplash = (id, w = 900) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`;

export const categoryMeta = {
  Apparel: { icon: Shirt, blurb: 'Tees, hoodies, everyday wear', tone: '#eef1f6', accent: '#3f5a8a', photos: ['1521572163474-6864f9cf17ab', '1556821840-3a63f95609a7'] },
  Baby: { icon: Baby, blurb: 'Rompers, bath time, first toys', tone: '#fdf1ec', accent: '#c46a4f', photos: ['1522771930-78848d9293e8', '1515488042361-ee00e0ddd4e4'] },
  Beauty: { icon: Sparkles, blurb: 'Skincare and fragrance', tone: '#fbecf1', accent: '#b4506f', photos: ['1620916566398-39f1143ab7be', '1611930022073-b7a4ba5fcccd', '1541643600914-78b084683601', '1608248597279-f99d160bfcbc', '1556228578-8c89e6adf883', '1596462502278-27bfdc403348'] },
  Books: { icon: BookOpen, blurb: 'Notebooks, novels, art', tone: '#fbf3e2', accent: '#a06c12', photos: ['1531346878377-a5be20888e57', '1583485088034-697b5bc54ccd', '1513364776144-60967b0f800f', '1544947950-fa07a98d237f', '1593062096033-9a26b09da705', '1452860606245-08befc0ff44b'] },
  Electronics: { icon: Cpu, blurb: 'Audio, laptops, phones', tone: '#e9f0fc', accent: '#1f5fbf', photos: ['1505740420928-5e560c06d30e', '1590658268037-6bf12165a8df', '1496181133206-80ce9b88a853', '1511707171634-5f897ff02aa9', '1546868871-7041f2a55e12', '1608043152269-423dbba4e7e1', '1587829741301-dc798b83add3', '1527443224154-c4a3942d3acf'] },
  Footwear: { icon: Footprints, blurb: 'Boots, trainers, trail shoes', tone: '#eef3ef', accent: '#2f6b4f', photos: ['1542291026-7eec264c27ff', '1600185365483-26d7a4cc7519'] },
  Garden: { icon: Flower2, blurb: 'Pots, plants, outdoor living', tone: '#e8f3ec', accent: '#2f6b4f', photos: ['1578500494198-246f612d3b3d', '1608248597279-f99d160bfcbc', '1504280390367-361c6d9f38f4'] },
  Grocery: { icon: Coffee, blurb: 'Coffee, tea, bakery', tone: '#f4ebe4', accent: '#7a4a2a', photos: ['1559056199-641a0ac8b55e', '1447933601403-0c6688de566e', '1495474472287-4d71bcdd2085', '1509042239860-f550ce710b93', '1544787219-7f47ccb76574', '1555507036-ab1f4038808a'] },
  Home: { icon: Sofa, blurb: 'Linen, lighting, furniture', tone: '#f6efe9', accent: '#9a6b4f', photos: ['1522771739844-6a9f6d5f14af', '1507473885765-e6ed057f782c', '1586023492125-27b2c045efd7', '1600369671236-e74521d4b6ad', '1603006905003-be475563bc59'] },
  Jewelry: { icon: Gem, blurb: 'Rings, watches, accessories', tone: '#f3eefb', accent: '#6b4fa0', photos: ['1541643600914-78b084683601', '1546868871-7041f2a55e12', '1572635196237-14b3f281503f'] },
  Sports: { icon: Dumbbell, blurb: 'Training, running, outdoor', tone: '#eeeef1', accent: '#2a2a33', photos: ['1583454110551-21f2fa2afe61', '1485965120184-e220f721d03e', '1553062407-98eeb64c6a62', '1504280390367-361c6d9f38f4', '1602143407151-7111542de6e8'] },
  Toys: { icon: Blocks, blurb: 'Wooden toys, puzzles, games', tone: '#fdf0e5', accent: '#d06a24', photos: ['1558060370-d644479cb6f7', '1596461404969-9ae70f2830c1', '1566576912321-d58ddd7a6088', '1512820790803-83ca734da794'] },
};

const fallbackMeta = { icon: Package, blurb: '', tone: '#f5f5f4', accent: '#57534e', photos: [] };
export const metaFor = (category) => categoryMeta[category] ?? fallbackMeta;

/** Photo URL for a product card or detail view. */
export function productPhoto(product, width = 900) {
  const { photos } = metaFor(product.category);
  if (!photos.length) return undefined;
  return unsplash(photos[product.id % photos.length], width);
}

const palette = [
  { color: '#1f5fbf', tint: '#e9f0fc' },
  { color: '#9a6b4f', tint: '#f6efe9' },
  { color: '#2f6b4f', tint: '#e8f3ec' },
  { color: '#b4506f', tint: '#fbecf1' },
  { color: '#a06c12', tint: '#fbf3e2' },
  { color: '#7a4a2a', tint: '#f4ebe4' },
  { color: '#2a2a33', tint: '#eeeef1' },
  { color: '#d06a24', tint: '#fdf0e5' },
];

const covers = [
  '1498049794561-7780e7231661', '1555041469-a586c61ea9bc', '1551698618-1dfe5d97d256', '1522335789203-aabd1fc54bc9',
  '1456735190827-d1262f71b8a3', '1501339847302-ac426a4a7cbb', '1517836357463-d25dfeac3438', '1503454537195-1dcabb73ffb9',
];

/** Colour, tint, monogram and cover photo for a store ({ id, name }). */
export function storeLook(store) {
  const i = (Number(store.id) - 1) % palette.length;
  return {
    ...palette[i],
    monogram: initials(store.name) || 'S',
    cover: unsplash(covers[(Number(store.id) * 3) % covers.length], 1600),
  };
}
