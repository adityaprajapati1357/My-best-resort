import { makeSeedItem } from './catalogUtils.js'

export const seedResortItems = [
  {
    slug: 'palm-grove-waterpark',
    name: 'Palm Grove Waterpark',
    location: 'Virar, Maharashtra',
    category: 'Waterpark & resort',
    price: '₹999',
    image: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=85',
    description: 'A relaxed day out with poolside fun, open spaces and activities for the whole family.',
    tag: 'Family favourite',
  },
  {
    slug: 'lakeview-nature-retreat',
    name: 'Lakeview Nature Retreat',
    location: 'Lonavala, Maharashtra',
    category: 'Nature retreat',
    price: '₹1,499',
    image: 'https://images.unsplash.com/photo-1445019980597-93fa8acb246c?auto=format&fit=crop&w=1200&q=85',
    description: 'A sample getaway surrounded by green hills and peaceful views.',
    tag: 'Nature escape',
  },
  {
    slug: 'blue-bay-resort',
    name: 'Blue Bay Resort',
    location: 'Palghar, Maharashtra',
    category: 'Resort stay',
    price: '₹1,199',
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85',
    description: 'A sample resort concept with a refreshing pool and plenty of room to unwind.',
    tag: 'Poolside stay',
  },
]

export const seedActivityItems = [
  {
    slug: 'hill-trail-and-viewpoints',
    name: 'Hill Trail & Viewpoints',
    location: 'Lonavala, Maharashtra',
    category: 'Nature & outdoors',
    price: 'From ₹499',
    image: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=85',
    description: 'Explore scenic trails and open viewpoints on a refreshing outdoor day.',
    tag: 'Outdoors',
  },
  {
    slug: 'water-adventure-day',
    name: 'Water Adventure Day',
    location: 'Palghar, Maharashtra',
    category: 'Water activities',
    price: 'From ₹699',
    image: 'https://images.unsplash.com/photo-1530053969600-caed2596d242?auto=format&fit=crop&w=1200&q=85',
    description: 'A sample activity listing for visitors looking for a splash of adventure.',
    tag: 'Adventure',
  },
  {
    slug: 'lakeside-sunset-experience',
    name: 'Lakeside Sunset Experience',
    location: 'Pawna, Maharashtra',
    category: 'Relax & explore',
    price: 'From ₹899',
    image: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=85',
    description: 'Slow down by the water and take in the changing colours of the evening sky.',
    tag: 'Slow travel',
  },
]

export const DEFAULT_HOME_CATEGORIES = {
  resorts: {
    title: 'Resorts',
    description: 'Pool days, peaceful stays and time well spent.',
    image: 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1400&q=85',
    eyebrow: '01 / STAY & UNWIND',
    enabled: true,
  },
  activities: {
    title: 'Activities',
    description: 'Fresh-air adventures and new things to try.',
    image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1400&q=85',
    eyebrow: '02 / GO & DISCOVER',
    enabled: true,
  },
}

export function makeDefaultCatalog() {
  return {
    resorts: seedResortItems.map(makeSeedItem),
    activities: seedActivityItems.map(makeSeedItem),
    homeCategories: Object.fromEntries(Object.entries(DEFAULT_HOME_CATEGORIES).map(([key, value]) => [key, { ...value }])),
  }
}
