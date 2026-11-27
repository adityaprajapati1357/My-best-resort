import { Router } from 'express';
import { requireAdmin, requireRoles } from '../middleware/requireAdmin.js';
import {
  createAdminListing,
  deleteAdminListing,
  getAdminListings,
  setListingVisibility,
  updateAdminListing,
} from '../controllers/adminListingController.js';
import {
  deleteDatePriceOverride,
  getListingPrices,
  upsertDatePriceOverride,
  upsertWeekdayPrice,
} from '../controllers/adminPricingController.js';
import { getHomepageCards, updateHomepageCard } from '../controllers/homepageCardController.js';

const router = Router();
router.use(requireAdmin);

router.get('/listings', getAdminListings);
router.post('/listings', createAdminListing);
router.put('/listings/:id/prices/weekday', upsertWeekdayPrice);
router.put('/listings/:id/prices/date-overrides/:date', upsertDatePriceOverride);
router.delete('/listings/:id/prices/date-overrides/:date', deleteDatePriceOverride);
router.get('/listings/:id/prices', getListingPrices);
router.put('/listings/:id', updateAdminListing);
router.patch('/listings/:id/visibility', setListingVisibility);
router.delete('/listings/:id', requireRoles('owner', 'admin'), deleteAdminListing);

router.get('/homepage-cards', getHomepageCards);
router.put('/homepage-cards/:cardKey', updateHomepageCard);

export default router;
