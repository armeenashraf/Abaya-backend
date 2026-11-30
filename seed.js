const bcrypt = require('bcryptjs');
const { User, Product } = require('./models');

/*
  IMAGES: paste real photo URLs (Cloudinary / Unsplash / your own) into the arrays below,
  or edit them later from the Admin panel. Empty = the site shows an elegant illustrated placeholder.
*/
const PHOTOS = {
  abaya1: [], abaya2: [], abaya3: [], abaya4: [], abaya5: [], abaya6: [],
  pash1: [], pash2: [], pash3: [], hij1: [], hij2: [], hij3: [],
};

const P = (key, name, category, price, oldPrice, description, featured = true) =>
  ({ name, category, price, oldPrice, description, featured, images: PHOTOS[key] });

const products = [
  P('abaya1', 'Midnight Nida Abaya', 'Abaya', 14500, 17500, 'Breathable Nida fabric with a flowing A-line cut and hand-finished cuffs. Made for long days and longer evenings.'),
  P('abaya2', 'Pearl Butterfly Abaya', 'Abaya', 18900, 22000, 'A wide butterfly silhouette with pearl-beaded cuffs. Floats when you walk.'),
  P('abaya3', 'Noor Embroidered Kimono Abaya', 'Abaya', 21500, 25000, 'Open-front kimono abaya with tonal gold thread embroidery along the sleeves.'),
  P('abaya4', 'Royal Velvet Open Abaya', 'Abaya', 26500, 31000, 'Soft-touch velvet with a satin lining, designed for winter weddings and dinners.'),
  P('abaya5', 'Sahara Linen Abaya', 'Abaya', 12500, null, 'Lightweight linen blend in sand. Cool in summer heat, easy to wash.', false),
  P('abaya6', 'Rose Dust Crepe Abaya', 'Abaya', 15900, 18500, 'Matte crepe in dusty rose with a clean closed front and soft draping.', false),
  P('pash1', 'Cashmere Pashmina Shawl - Sand', 'Pashmina', 9800, 12000, 'Hand-woven pashmina with a featherlight feel and a natural fringe edge.'),
  P('pash2', 'Pashmina Wrap - Wine', 'Pashmina', 10500, null, 'A deep wine pashmina that wraps twice and stays put.'),
  P('pash3', 'Embroidered Pashmina - Emerald', 'Pashmina', 13900, 16500, 'Fine pashmina with a hand-embroidered border in emerald and gold.', false),
  P('hij1', 'Silk Satin Hijab - Ivory', 'Hijab', 4500, 5500, 'Smooth satin with a subtle sheen. Stays in place without slipping.'),
  P('hij2', 'Instant Jersey Hijab - Black', 'Hijab', 2900, null, 'Slip-on jersey hijab with a built-in inner cap. Ready in ten seconds.', false),
  P('hij3', 'Chiffon Hijab Set - Dusk', 'Hijab', 5200, 6500, 'Three chiffon hijabs in coordinated dusk shades, with matching under caps.', false),
];

async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@abayaluxe.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'ChangeMe@12345';
  let admin = await User.findOne({ email });
  if (!admin) return User.create({ name: 'Store Admin', email, password: bcrypt.hashSync(password, 10), role: 'admin' });
  // Admin credentials always follow the environment variables - nobody can change them from the app.
  if (admin.role !== 'admin' || !bcrypt.compareSync(password, admin.password)) {
    admin.role = 'admin';
    admin.password = bcrypt.hashSync(password, 10);
    await admin.save();
  }
}

async function seedProducts(force = false) {
  if (force) await Product.deleteMany({});
  if (force || (await Product.countDocuments()) === 0) await Product.insertMany(products);
}

module.exports = { ensureAdmin, seedProducts };
