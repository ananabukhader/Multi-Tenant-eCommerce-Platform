/**
 * Photography from Unsplash (free to use under the Unsplash License).
 * Images load from the Unsplash CDN; if one fails, ProductImage falls back
 * to the illustrated still so the page never shows a broken image.
 */
const ids: Record<string, string> = {
  // TechZone
  'prod-001-01': '1505740420928-5e560c06d30e',
  'prod-001-02': '1590658268037-6bf12165a8df',
  'prod-001-03': '1496181133206-80ce9b88a853',
  'prod-001-04': '1511707171634-5f897ff02aa9',
  'prod-001-05': '1546868871-7041f2a55e12',
  'prod-001-06': '1608043152269-423dbba4e7e1',
  'prod-001-07': '1587829741301-dc798b83add3',
  'prod-001-08': '1527443224154-c4a3942d3acf',
  // Maison Linen
  'prod-002-01': '1522771739844-6a9f6d5f14af',
  'prod-002-02': '1507473885765-e6ed057f782c',
  'prod-002-03': '1586023492125-27b2c045efd7',
  'prod-002-04': '1600369671236-e74521d4b6ad',
  'prod-002-05': '1603006905003-be475563bc59',
  'prod-002-06': '1578500494198-246f612d3b3d',
  // Atlas Outdoor
  'prod-003-01': '1553062407-98eeb64c6a62',
  'prod-003-02': '1504280390367-361c6d9f38f4',
  'prod-003-03': '1542291026-7eec264c27ff',
  'prod-003-04': '1516541196182-6bdb0516ed27',
  'prod-003-05': '1478131143081-80f7f84ca84d',
  'prod-003-06': '1602143407151-7111542de6e8',
  // Bloom & Co
  'prod-004-01': '1620916566398-39f1143ab7be',
  'prod-004-02': '1611930022073-b7a4ba5fcccd',
  'prod-004-03': '1541643600914-78b084683601',
  'prod-004-04': '1608248597279-f99d160bfcbc',
  'prod-004-05': '1556228578-8c89e6adf883',
  'prod-004-06': '1596462502278-27bfdc403348',
  // Paper Trail
  'prod-005-01': '1531346878377-a5be20888e57',
  'prod-005-02': '1583485088034-697b5bc54ccd',
  'prod-005-03': '1513364776144-60967b0f800f',
  'prod-005-04': '1544947950-fa07a98d237f',
  'prod-005-05': '1593062096033-9a26b09da705',
  'prod-005-06': '1452860606245-08befc0ff44b',
  // Roast Republic
  'prod-006-01': '1559056199-641a0ac8b55e',
  'prod-006-02': '1447933601403-0c6688de566e',
  'prod-006-03': '1495474472287-4d71bcdd2085',
  'prod-006-04': '1509042239860-f550ce710b93',
  'prod-006-05': '1544787219-7f47ccb76574',
  'prod-006-06': '1555507036-ab1f4038808a',
  // Stride Athletics
  'prod-007-01': '1600185365483-26d7a4cc7519',
  'prod-007-02': '1521572163474-6864f9cf17ab',
  'prod-007-03': '1583454110551-21f2fa2afe61',
  'prod-007-04': '1556821840-3a63f95609a7',
  'prod-007-05': '1572635196237-14b3f281503f',
  'prod-007-06': '1485965120184-e220f721d03e',
  // Little Sprout
  'prod-008-01': '1558060370-d644479cb6f7',
  'prod-008-02': '1596461404969-9ae70f2830c1',
  'prod-008-03': '1522771930-78848d9293e8',
  'prod-008-04': '1566576912321-d58ddd7a6088',
  'prod-008-05': '1512820790803-83ca734da794',
  'prod-008-06': '1515488042361-ee00e0ddd4e4',
}

const covers: Record<string, string> = {
  'store-001': '1498049794561-7780e7231661',
  'store-002': '1555041469-a586c61ea9bc',
  'store-003': '1551698618-1dfe5d97d256',
  'store-004': '1522335789203-aabd1fc54bc9',
  'store-005': '1456735190827-d1262f71b8a3',
  'store-006': '1501339847302-ac426a4a7cbb',
  'store-007': '1517836357463-d25dfeac3438',
  'store-008': '1503454537195-1dcabb73ffb9',
}

export const unsplash = (id: string, w = 900) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`

export const productPhoto = (productId: string) => (ids[productId] ? unsplash(ids[productId]) : undefined)
export const storeCover = (storeId: string) => (covers[storeId] ? unsplash(covers[storeId], 1600) : undefined)
