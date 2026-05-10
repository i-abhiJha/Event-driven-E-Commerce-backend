const express = require('express');
const { body, param } = require('express-validator');
const productController = require('../controllers/productController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.get('/', productController.list);
router.get('/:idOrSlug', productController.getOne);

router.post(
  '/',
  authenticate,
  [
    body('name').isString().trim().isLength({ min: 1, max: 200 }),
    body('description').optional().isString().isLength({ max: 5000 }),
    body('price').isFloat({ min: 0 }),
    body('stock').optional().isInt({ min: 0 }),
    body('category').isString().trim().notEmpty(),
    body('images').optional().isArray(),
    body('attributes').optional().isObject(),
  ],
  productController.create,
);

router.patch(
  '/:id',
  authenticate,
  [
    param('id').isMongoId(),
    body('name').optional().isString().trim().isLength({ min: 1, max: 200 }),
    body('description').optional().isString().isLength({ max: 5000 }),
    body('price').optional().isFloat({ min: 0 }),
    body('stock').optional().isInt({ min: 0 }),
    body('category').optional().isString().trim().notEmpty(),
  ],
  productController.update,
);

router.delete('/:id', authenticate, [param('id').isMongoId()], productController.remove);

module.exports = router;
