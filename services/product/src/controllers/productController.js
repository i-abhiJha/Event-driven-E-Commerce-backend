const { validationResult } = require('express-validator');
const Product = require('../models/Product');
const cache = require('../config/cache');

function checkValidation(req) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const err = new Error('Validation failed');
    err.status = 400;
    err.code = 'VALIDATION_ERROR';
    err.message = errors.array().map((e) => `${e.path}: ${e.msg}`).join(', ');
    throw err;
  }
}

async function list(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.category) filter.category = req.query.category.toLowerCase();
    if (req.query.q) filter.$text = { $search: req.query.q };
    if (req.query.minPrice || req.query.maxPrice) {
      filter.price = {};
      if (req.query.minPrice) filter.price.$gte = Number(req.query.minPrice);
      if (req.query.maxPrice) filter.price.$lte = Number(req.query.maxPrice);
    }

    const [items, total] = await Promise.all([
      Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Product.countDocuments(filter),
    ]);

    res.json({
      items,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
}

async function getOne(req, res, next) {
  try {
    const { idOrSlug } = req.params;

    const cached = await cache.get(idOrSlug);
    if (cached) {
      console.log(`[cache] HIT product:${idOrSlug}`);
      res.set('X-Cache', 'HIT');
      return res.json({ product: cached });
    }

    console.log(`[cache] MISS product:${idOrSlug}`);
    const product = await Product.findOne({
      $or: [{ slug: idOrSlug }, ...(idOrSlug.match(/^[0-9a-f]{24}$/) ? [{ _id: idOrSlug }] : [])],
    });
    if (!product) {
      const err = new Error('Product not found');
      err.status = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    const json = product.toJSON();
    await cache.set(idOrSlug, json);
    if (json.slug !== idOrSlug) await cache.set(json.slug, json);
    if (json.id !== idOrSlug) await cache.set(json.id, json);

    res.set('X-Cache', 'MISS');
    res.json({ product: json });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    checkValidation(req);
    const product = await Product.create({ ...req.body, createdBy: req.user.id });
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    checkValidation(req);
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!product) {
      const err = new Error('Product not found');
      err.status = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await cache.invalidateMany([product.id, product.slug]);
    res.json({ product });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      const err = new Error('Product not found');
      err.status = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await cache.invalidateMany([product.id, product.slug]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

module.exports = { list, getOne, create, update, remove };
