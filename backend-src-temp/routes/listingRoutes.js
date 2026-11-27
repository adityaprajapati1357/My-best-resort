import { Router } from 'express';
import {
  getPublicListingBySlug,
  getPublicListings,
} from '../controllers/listingController.js';

const router = Router();

// Public, read-only catalogue endpoints. Write routes will be protected by admin auth.
router.get('/', getPublicListings);
router.get('/:type/:slug', getPublicListingBySlug);

export default router;
