db = db.getSiblingDB('ecom_products');

db.createUser({
  user: 'ecom',
  pwd: 'ecom_dev_password',
  roles: [{ role: 'readWrite', db: 'ecom_products' }],
});

db.createCollection('products');
db.products.createIndex({ slug: 1 }, { unique: true });
db.products.createIndex({ category: 1 });
db.products.createIndex({ name: 'text', description: 'text' });

print('Mongo init complete: ecom_products DB, ecom user, products collection with indexes');
