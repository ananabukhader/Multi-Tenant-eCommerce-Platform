// Presentation layer for /api/search (public). Also the composition root of the module.
import { Router } from 'express';
import { query } from '../../core/db.js';
import { es } from '../../core/elastic.js';
import { logger } from '../../core/logger.js';
import { validate } from '../../core/middleware/validate.js';
import { createSearchRepository } from './search.repository.js';
import { createSearchService } from './search.service.js';
import { searchQuery } from './schemas.js';

export function createSearchRouter({ service }) {
  const router = Router();

  router.get('/', validate({ query: searchQuery }), async (req, res, next) => {
    try {
      const { items, meta } = await service.search(req.validQuery);
      res.json({ data: items, meta });
    } catch (e) { next(e); }
  });

  return router;
}

const searchRepo = createSearchRepository({ query });
const service = createSearchService({ es, searchRepo, logger });

export const basePath = '/api/search';
export const router = createSearchRouter({ service });
