import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';

export async function buildCartResponse(userId) {
  const cart = await Cart.findOne({ userId });
  if (!cart || cart.items.length === 0) {
    return { items: [], itemCount: 0, subtotal: 0 };
  }

  const ids = cart.items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: ids } });
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const items = [];
  let subtotal = 0;
  let itemCount = 0;
  let pruned = false;

  for (const entry of cart.items) {
    const product = productMap.get(String(entry.productId));
    if (!product) {
      pruned = true;
      continue;
    }

    const unitPrice = product.price;
    const lineTotal = unitPrice * entry.quantity;
    subtotal += lineTotal;
    itemCount += entry.quantity;

    items.push({
      productId: String(product._id),
      quantity: entry.quantity,
      unitPrice,
      lineTotal,
      product: {
        _id: String(product._id),
        name: product.name,
        slug: product.slug,
        brand: product.brand,
        category: product.category,
        price: product.price,
        stock: product.stock,
        imageUrl: product.imageUrl,
      },
      stockWarning:
        product.stock === 0
          ? 'Out of stock'
          : entry.quantity > product.stock
          ? `Only ${product.stock} left in stock`
          : null,
    });
  }

  if (pruned) {
    cart.items = items.map((i) => ({ productId: i.productId, quantity: i.quantity }));
    await cart.save();
  }

  return { items, itemCount, subtotal };
}
