require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Product, Order } = require('./models');
const { ensureAdmin, seedProducts } = require('./seed');

const app = express();
const origins = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: '2mb' }));

// Cached connection so Vercel serverless functions reuse it between requests
let ready;
async function connect() {
  if (mongoose.connection.readyState === 1) return;
  if (!ready) {
    ready = mongoose.connect(process.env.MONGO_URI).then(async () => {
      await ensureAdmin();
      await seedProducts();
    }).catch((e) => { ready = null; throw e; });
  }
  await ready;
}
app.use(async (req, res, next) => {
  try { await connect(); next(); }
  catch (e) { console.error(e); res.status(500).json({ message: 'Database connection failed. Check MONGO_URI and Atlas network access.' }); }
});

const h = (fn) => (req, res) => fn(req, res).catch((e) => res.status(400).json({ message: e.message }));
const sign = (u) => jwt.sign({ id: u._id, role: u.role }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: '7d' });
const pub = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });
const auth = (req, res, next) => {
  try {
    req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET || 'dev-secret');
    next();
  } catch { res.status(401).json({ message: 'Please log in first' }); }
};
const admin = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ message: 'Admins only' }));

app.get('/', (req, res) => res.json({ ok: true, name: 'Abaya Store API' }));

/* ---------- Auth ---------- */
app.post('/api/auth/register', h(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6) throw new Error('Enter your name, email and a password of at least 6 characters');
  if (email.toLowerCase() === (process.env.ADMIN_EMAIL || '').toLowerCase()) throw new Error('This email is reserved');
  if (await User.findOne({ email: email.toLowerCase() })) throw new Error('An account with this email already exists');
  const u = await User.create({ name, email, password: bcrypt.hashSync(password, 10), role: 'user' }); // role is always "user"
  res.json({ token: sign(u), user: pub(u) });
}));

app.post('/api/auth/login', h(async (req, res) => {
  const { email, password, role } = req.body;
  const u = await User.findOne({ email: (email || '').toLowerCase() });
  if (!u || !bcrypt.compareSync(password || '', u.password)) throw new Error('Wrong email or password');
  if (role === 'admin' && u.role !== 'admin') throw new Error('This is not an admin account');
  if (role !== 'admin' && u.role === 'admin') throw new Error('Admins sign in from the Admin tab');
  res.json({ token: sign(u), user: pub(u) });
}));

app.get('/api/auth/me', auth, h(async (req, res) => {
  const u = await User.findById(req.user.id);
  if (!u) throw new Error('User not found');
  res.json(pub(u));
}));

/* ---------- Products ---------- */
app.get('/api/products', h(async (req, res) => {
  const { category, q, sort } = req.query;
  const f = {};
  if (category && category !== 'All') f.category = category;
  if (q) f.name = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const s = { low: { price: 1 }, high: { price: -1 }, new: { createdAt: -1 } }[sort] || { featured: -1, createdAt: -1 };
  res.json(await Product.find(f).sort(s));
}));
app.get('/api/products/:id', h(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p) throw new Error('Product not found');
  res.json(p);
}));
app.post('/api/products', auth, admin, h(async (req, res) => res.json(await Product.create(req.body))));
app.put('/api/products/:id', auth, admin, h(async (req, res) => res.json(await Product.findByIdAndUpdate(req.params.id, req.body, { new: true }))));
app.delete('/api/products/:id', auth, admin, h(async (req, res) => { await Product.findByIdAndDelete(req.params.id); res.json({ ok: true }); }));
app.post('/api/admin/reseed', auth, admin, h(async (req, res) => { await seedProducts(true); res.json({ ok: true }); }));

/* ---------- Orders ---------- */
app.post('/api/orders', auth, h(async (req, res) => {
  const { items, address, phone } = req.body;
  if (!items?.length || !address || !phone) throw new Error('Add items, an address and a phone number');
  const found = await Product.find({ _id: { $in: items.map((i) => i.id) } });
  const lines = items.map((i) => {
    const p = found.find((x) => String(x._id) === String(i.id));
    if (!p) throw new Error('A product in your cart is no longer available');
    return { product: p._id, name: p.name, image: p.images?.[0] || '', price: p.price, qty: Math.max(1, +i.qty || 1), size: i.size };
  });
  const total = lines.reduce((a, l) => a + l.price * l.qty, 0);
  res.json(await Order.create({ user: req.user.id, items: lines, total, address, phone }));
}));
app.get('/api/orders/mine', auth, h(async (req, res) => res.json(await Order.find({ user: req.user.id }).sort({ createdAt: -1 }))));
app.get('/api/orders', auth, admin, h(async (req, res) => res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 }))));
app.put('/api/orders/:id', auth, admin, h(async (req, res) => res.json(await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true }))));

app.get('/api/stats', auth, admin, h(async (req, res) => {
  const [products, orders, users, rev] = await Promise.all([
    Product.countDocuments(), Order.countDocuments(), User.countDocuments({ role: 'user' }),
    Order.aggregate([{ $match: { status: { $ne: 'Cancelled' } } }, { $group: { _id: null, t: { $sum: '$total' } } }]),
  ]);
  res.json({ products, orders, users, revenue: rev[0]?.t || 0 });
}));

module.exports = app;
if (require.main === module) app.listen(process.env.PORT || 5000, () => console.log('API running on port ' + (process.env.PORT || 5000)));
