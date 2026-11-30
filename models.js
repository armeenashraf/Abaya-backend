const mongoose = require('mongoose');
const { Schema, model, models } = mongoose;

const User = models.User || model('User', new Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true, trim: true },
  password: String,
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
}, { timestamps: true }));

const Product = models.Product || model('Product', new Schema({
  name: { type: String, required: true },
  category: { type: String, required: true },
  price: { type: Number, required: true },
  oldPrice: Number,
  images: [String],
  description: String,
  sizes: { type: [String], default: ['S', 'M', 'L', 'XL'] },
  stock: { type: Number, default: 20 },
  featured: { type: Boolean, default: false },
  rating: { type: Number, default: 4.8 },
}, { timestamps: true }));

const Order = models.Order || model('Order', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  items: [{ product: { type: Schema.Types.ObjectId, ref: 'Product' }, name: String, image: String, price: Number, qty: Number, size: String }],
  total: Number,
  address: String,
  phone: String,
  status: { type: String, enum: ['Pending', 'Packed', 'Shipped', 'Delivered', 'Cancelled'], default: 'Pending' },
}, { timestamps: true }));

module.exports = { User, Product, Order };
