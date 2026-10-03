import type { Product, ProductSpec } from '@/types'
import { hashString, seeded } from '@/lib/utils'
import { stores } from './stores'
import { productPhoto } from './images'

type Row = [
  name: string,
  price: number,
  compareAt: number,
  category: string,
  stock: number,
  rating: number,
  reviews: number,
  icon: string,
  description: string,
  specs: string[],
]

const catalog: Record<string, Row[]> = {
  'store-001': [
    ['Aria ANC Wireless Headphones', 249, 299, 'Audio', 34, 4.8, 1284, 'headphones', 'Over-ear headphones with adaptive noise cancelling, 40-hour battery and a fold-flat design that fits a laptop sleeve.', ['Battery|40 hours', 'Connectivity|Bluetooth 5.3, USB-C', 'Weight|254 g']],
    ['Pulse Buds Pro', 129, 159, 'Audio', 6, 4.6, 842, 'headphones', 'True wireless earbuds with spatial audio, IPX5 sweat resistance and a pocket-sized wireless charging case.', ['Battery|8 h + 24 h case', 'Water resistance|IPX5', 'Charging|Qi wireless']],
    ['Nimbus 14 Laptop', 1299, 0, 'Computers', 12, 4.7, 391, 'laptop', 'A 1.2 kg aluminium laptop with a 14-inch 2.8K display, 16 GB of memory and all-day battery life.', ['Display|14" 2.8K, 120 Hz', 'Memory|16 GB', 'Storage|512 GB SSD']],
    ['Volt 6 Smartphone', 799, 849, 'Phones', 21, 4.5, 1102, 'smartphone', 'A 6.4-inch phone with a 50 MP main camera, two-day battery and five years of software updates.', ['Display|6.4" OLED', 'Camera|50 MP + 12 MP', 'Storage|256 GB']],
    ['Orbit Smartwatch S2', 279, 0, 'Wearables', 3, 4.4, 655, 'watch', 'Fitness tracking, sleep insights and contactless payments on a bright always-on display.', ['Battery|7 days', 'Sensors|Heart rate, SpO2', 'Case|42 mm aluminium']],
    ['Echo Mini Bluetooth Speaker', 79, 99, 'Audio', 58, 4.6, 2013, 'speaker', 'A rugged palm-sized speaker with surprisingly deep bass. Pair two for stereo.', ['Battery|14 hours', 'Rating|IP67', 'Weight|380 g']],
    ['Keyline Mechanical Keyboard', 149, 0, 'Accessories', 0, 4.8, 512, 'keyboard', 'A 75% hot-swappable keyboard with gasket mount, PBT keycaps and tri-mode wireless.', ['Layout|75%, 84 keys', 'Switches|Linear, hot-swap', 'Connection|USB-C, 2.4 GHz, BT']],
    ['Lumen 27 4K Monitor', 449, 529, 'Computers', 9, 4.7, 287, 'monitor', 'A colour-accurate 27-inch 4K IPS monitor with 90 W USB-C charging for single-cable desks.', ['Resolution|3840 × 2160', 'Colour|98% DCI-P3', 'Ports|USB-C 90 W, HDMI 2.1']],
  ],
  'store-002': [
    ['Stonewashed Linen Duvet Set', 189, 229, 'Bedding', 22, 4.9, 318, 'bed', 'Pure European flax linen, stonewashed for a soft lived-in feel from the first night.', ['Material|100% linen', 'Includes|Duvet cover + 2 pillowcases', 'Care|Machine wash 40°']],
    ['Arc Floor Lamp', 159, 0, 'Lighting', 8, 4.6, 142, 'lamp', 'A slim brass-finish floor lamp with a linen shade and warm dimmable light.', ['Height|152 cm', 'Bulb|E27, dimmable', 'Finish|Brushed brass']],
    ['Oak Lounge Chair', 489, 549, 'Furniture', 4, 4.7, 88, 'armchair', 'Solid oak frame with a woven paper-cord seat, built by a family workshop in Nazareth.', ['Material|Solid oak', 'Seat height|38 cm', 'Assembly|None required']],
    ['Waffle Cotton Bath Towels, Set of 4', 64, 0, 'Bath', 41, 4.8, 509, 'bath', 'Light, quick-drying Turkish cotton towels that get softer with every wash.', ['Material|Turkish cotton', 'Set|2 bath, 2 hand', 'Weight|480 gsm']],
    ['Cedar & Fig Soy Candle', 28, 0, 'Decor', 120, 4.7, 732, 'flame', 'Hand-poured soy wax in a reusable ceramic vessel. Notes of cedarwood, fig leaf and amber.', ['Burn time|50 hours', 'Wax|Soy', 'Wick|Cotton']],
    ['Ceramic Bud Vase Trio', 42, 52, 'Decor', 0, 4.5, 201, 'flower', 'Three wheel-thrown vases in a matte speckled glaze, each one slightly different.', ['Heights|10, 14, 18 cm', 'Material|Stoneware', 'Finish|Matte glaze']],
  ],
  'store-003': [
    ['Ridgeline 32L Daypack', 119, 139, 'Packs', 26, 4.8, 624, 'backpack', 'A ventilated daypack with a hip belt, hydration sleeve and a rain cover tucked into the base.', ['Volume|32 L', 'Weight|980 g', 'Material|Recycled ripstop']],
    ['Basecamp 2-Person Tent', 329, 0, 'Camping', 7, 4.7, 213, 'tent', 'A freestanding three-season tent that pitches in four minutes and packs to the size of a loaf.', ['Capacity|2 people', 'Packed weight|1.9 kg', 'Season|3-season']],
    ['Summit Trail Runners', 145, 0, 'Footwear', 18, 4.6, 388, 'footprints', 'Grippy, cushioned trail shoes with a rock plate and a quick-lace system.', ['Drop|6 mm', 'Weight|290 g', 'Outsole|Vibram Megagrip']],
    ['Field Compass Pro', 39, 0, 'Navigation', 64, 4.8, 455, 'compass', 'A baseplate compass with declination adjustment and a glow-in-the-dark bezel.', ['Accuracy|±1°', 'Baseplate|Acrylic', 'Includes|Lanyard']],
    ['Beacon 1000 Headlamp', 49, 59, 'Lighting', 5, 4.5, 301, 'flashlight', 'A rechargeable 1000-lumen headlamp with red night mode and a lockout switch.', ['Output|1000 lumens', 'Battery|USB-C, 10 h', 'Rating|IPX4']],
    ['Alpine Insulated Bottle', 34, 0, 'Camping', 90, 4.7, 870, 'droplet', 'Double-walled steel keeps drinks cold for 24 hours or hot for 12.', ['Capacity|750 ml', 'Material|18/8 steel', 'Lid|Leak-proof']],
  ],
  'store-004': [
    ['Daily Glow Vitamin C Serum', 38, 0, 'Skincare', 72, 4.7, 1460, 'droplet', 'A lightweight 15% vitamin C serum with ferulic acid for brighter, more even skin.', ['Size|30 ml', 'Key ingredient|15% vitamin C', 'Skin type|All']],
    ['Hydra Barrier Cream', 32, 0, 'Skincare', 48, 4.8, 980, 'leaf', 'A rich ceramide moisturiser that calms dry, irritated skin overnight.', ['Size|50 ml', 'Key ingredient|Ceramides', 'Fragrance|Free']],
    ['Neroli Eau de Parfum', 86, 98, 'Fragrance', 15, 4.6, 412, 'sparkles', 'Bright orange blossom over a soft musk base. Long-lasting and never heavy.', ['Size|50 ml', 'Notes|Neroli, bergamot, musk', 'Longevity|8+ hours']],
    ['Botanical Body Oil', 29, 0, 'Body', 3, 4.7, 356, 'flower', 'Cold-pressed jojoba and rosehip oil that sinks in fast without a greasy finish.', ['Size|100 ml', 'Base|Jojoba, rosehip', 'Vegan|Yes']],
    ['SPF 50 Daily Fluid', 26, 0, 'Skincare', 110, 4.5, 1730, 'sun', 'An invisible, non-greasy daily sunscreen that sits well under makeup.', ['Protection|SPF 50 PA++++', 'Size|50 ml', 'Finish|Matte']],
    ['The Weekend Ritual Set', 72, 92, 'Sets', 11, 4.9, 264, 'gift', 'Our best sellers in a gift box: serum, barrier cream and body oil.', ['Includes|3 full-size products', 'Packaging|Recycled box', 'Saving|22%']],
  ],
  'store-005': [
    ['Dot Grid Hardcover Notebook A5', 22, 0, 'Notebooks', 140, 4.9, 1120, 'notebook', '192 pages of 120 gsm paper that handles fountain pens without bleed-through.', ['Pages|192', 'Paper|120 gsm', 'Size|A5']],
    ['Brass Fountain Pen', 68, 0, 'Writing', 19, 4.8, 233, 'pen', 'A solid brass pen that develops a warm patina. Fine steel nib, converter included.', ['Nib|Fine, steel', 'Fill|Cartridge / converter', 'Weight|38 g']],
    ['Watercolor Field Kit, 24 Pans', 46, 54, 'Art Supplies', 27, 4.7, 389, 'palette', 'Artist-grade half pans in a metal tin with a water brush and mixing palette.', ['Colours|24 half pans', 'Grade|Artist', 'Includes|Water brush']],
    ['The Craft of Slow Work', 26, 0, 'Books', 33, 4.6, 177, 'book', 'A hardcover essay collection about patience, practice and making things by hand.', ['Format|Hardcover', 'Pages|248', 'Language|English']],
    ['Walnut Desk Organizer', 58, 0, 'Desk', 0, 4.7, 96, 'ruler', 'A solid walnut tray with slots for pens, cards and a phone stand.', ['Material|Black walnut', 'Size|30 × 12 cm', 'Finish|Oiled']],
    ['Graphite Pencil Set of 12', 18, 0, 'Art Supplies', 86, 4.8, 640, 'pencil', 'A full graphite range from 6H to 8B in a reusable tin.', ['Grades|6H–8B', 'Count|12', 'Case|Metal tin']],
  ],
  'store-006': [
    ['Ethiopia Yirgacheffe, 250 g', 19, 0, 'Coffee', 210, 4.9, 1980, 'bean', 'A washed light roast with notes of jasmine, lemon and black tea.', ['Roast|Light', 'Process|Washed', 'Notes|Jasmine, lemon']],
    ['House Espresso Blend, 1 kg', 42, 48, 'Coffee', 64, 4.8, 1320, 'bean', 'A chocolatey, low-acid blend that pulls a syrupy shot and loves milk.', ['Roast|Medium', 'Origin|Brazil, Colombia', 'Notes|Cocoa, hazelnut']],
    ['Pour-Over Brewing Kit', 54, 0, 'Equipment', 23, 4.7, 410, 'coffee', 'A ceramic dripper, glass server and 100 filters — everything for a clean cup.', ['Includes|Dripper, server, filters', 'Capacity|600 ml', 'Material|Porcelain, glass']],
    ['Double-Wall Glass Cups, Pair', 24, 0, 'Equipment', 4, 4.6, 520, 'cup', 'Borosilicate cups that keep coffee hot and your hands cool.', ['Capacity|250 ml', 'Material|Borosilicate', 'Set|2 cups']],
    ['Hojicha Roasted Green Tea', 16, 0, 'Tea', 55, 4.8, 288, 'leaf', 'A toasty, caramel-like Japanese green tea that is naturally low in caffeine.', ['Weight|100 g', 'Origin|Kyoto', 'Caffeine|Low']],
    ['Almond Croissant Box of 6', 21, 0, 'Bakery', 12, 4.9, 175, 'croissant', 'Baked fresh on Friday mornings and delivered locally the same day.', ['Count|6', 'Delivery|Local only', 'Allergens|Nuts, gluten, dairy']],
  ],
  'store-007': [
    ['Tempo Running Shoes', 135, 160, 'Running', 31, 4.7, 902, 'footprints', 'A responsive daily trainer with a nitrogen-infused midsole for tempo runs and long days.', ['Drop|8 mm', 'Weight|245 g', 'Use|Road, daily']],
    ['Featherweight Running Tee', 38, 0, 'Apparel', 94, 4.6, 615, 'shirt', 'A 90 g recycled-mesh tee that dries before you have finished stretching.', ['Weight|90 g', 'Fabric|Recycled polyester', 'Fit|Regular']],
    ['Adjustable Dumbbell 24 kg', 289, 0, 'Training', 6, 4.8, 344, 'dumbbell', 'Dial from 2.5 kg to 24 kg in seconds. Replaces fifteen pairs of weights.', ['Range|2.5–24 kg', 'Increments|2.5 kg', 'Warranty|2 years']],
    ['Thermal Training Hoodie', 79, 0, 'Apparel', 0, 4.7, 271, 'shirt', 'A brushed-back hoodie with thumbholes and a zip pocket for winter sessions.', ['Fabric|Brushed fleece', 'Pockets|Zip + kangaroo', 'Fit|Relaxed']],
    ['Polarized Sport Sunglasses', 89, 109, 'Accessories', 17, 4.5, 188, 'glasses', 'Lightweight wraparound frames with polarized lenses and a no-slip nose pad.', ['Lens|Polarized, UV400', 'Weight|26 g', 'Frame|TR90']],
    ['Commuter Bike Light Set', 45, 0, 'Accessories', 40, 4.6, 466, 'bike', 'Front and rear USB-C lights with daytime flash modes visible from 1 km.', ['Front|400 lumens', 'Rear|60 lumens', 'Battery|USB-C']],
  ],
  'store-008': [
    ['Wooden Stacking Blocks, 40 pcs', 36, 0, 'Toys', 52, 4.9, 704, 'blocks', 'Beech-wood blocks in soft, water-based colours that build fine motor skills.', ['Pieces|40', 'Material|Beech wood', 'Age|12 months+']],
    ['First Puzzle Set: Animals', 24, 0, 'Learning', 38, 4.7, 322, 'puzzle', 'Four chunky puzzles that grow from 2 to 6 pieces as little hands get better.', ['Puzzles|4', 'Pieces|2–6 each', 'Age|18 months+']],
    ['Organic Cotton Baby Romper', 29, 34, 'Baby', 3, 4.8, 410, 'baby', 'A soft GOTS-certified romper with nickel-free snaps for easy changes.', ['Fabric|Organic cotton', 'Sizes|0–24 months', 'Certified|GOTS']],
    ['Rocket Ride-On', 89, 0, 'Outdoor Play', 9, 4.6, 145, 'rocket', 'A wobble-free ride-on with quiet rubber wheels for indoor and garden adventures.', ['Age|1–3 years', 'Max load|25 kg', 'Material|Birch ply']],
    ['Story Time Picture Book Bundle', 32, 0, 'Learning', 70, 4.9, 298, 'book', 'Five award-winning picture books chosen by early-years teachers.', ['Books|5', 'Format|Board & hardcover', 'Age|2–5 years']],
    ['Bath Time Friends', 19, 0, 'Baby', 0, 4.5, 231, 'bath', 'Mould-free sealed bath toys made from natural rubber.', ['Pieces|4', 'Material|Natural rubber', 'Age|6 months+']],
  ],
}

function buildSpecs(raw: string[]): ProductSpec[] {
  return raw.map((s) => {
    const [label, value] = s.split('|')
    return { label, value }
  })
}

const now = Date.now()

export const products: Product[] = stores.flatMap((store) =>
  (catalog[store.id] ?? []).map((row, i): Product => {
    const [name, price, compareAt, category, stock, rating, reviews, icon, description, specs] = row
    const id = `prod-${store.id.slice(-3)}-${String(i + 1).padStart(2, '0')}`
    const rand = seeded(hashString(id))
    return {
      id,
      storeId: store.id,
      name,
      description,
      price,
      compareAtPrice: compareAt > 0 ? compareAt : undefined,
      category,
      stock,
      sku: `${store.monogram.replace('&', 'C')}-${category.slice(0, 3).toUpperCase()}-${1000 + i * 37}`,
      rating,
      reviewCount: reviews,
      icon,
      tone: store.tint,
      accent: store.color,
      status: 'active',
      sales: Math.round(reviews * (0.6 + rand() * 0.8)),
      specs: buildSpecs(specs),
      createdAt: new Date(now - Math.round(rand() * 300) * 86_400_000).toISOString(),
      imageUrl: productPhoto(id),
    }
  }),
)

export const productCategories = Array.from(new Set(products.map((p) => p.category))).sort()
