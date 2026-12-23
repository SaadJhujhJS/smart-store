
const express = require("express");
const router = express.Router();

const stripe = require("../config/stripe");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { protect } = require("../middleware/authMiddleware");

router.post("/create-checkout-session", protect, async (req, res) => {
  let order;

  try {
    const { items, address } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({
        message: "Your cart is empty",
      });
    }

    if (
      !address ||
      !address.fullName ||
      !address.street ||
      !address.city ||
      !address.postalCode ||
      !address.country
    ) {
      return res.status(400).json({
        message: "Please provide a complete shipping address",
      });
    }

    // Get actual products from MongoDB
    const orderItems = await Promise.all(
      items.map(async (item) => {
        const productId = item.productId || item._id || item.id;
        const qty = Number(item.qty);

        if (!productId || !Number.isInteger(qty) || qty < 1) {
          throw new Error("Invalid cart item");
        }

        const product = await Product.findById(productId);

        if (!product) {
          throw new Error("Product not found");
        }

        if (product.stock < qty) {
          throw new Error(
            `Insufficient stock for ${product.name}`
          );
        }

        return {
          productId: product._id,
          name: product.name,
          price: product.price,
          qty,
        };
      })
    );

    // Calculate total using database prices
    const totalAmount = orderItems.reduce(
      (total, item) => total + item.price * item.qty,
      0
    );

    // Create pending order
    order = await Order.create({
      userId: req.user._id,

      items: orderItems.map((item) => ({
        productId: item.productId,
        qty: item.qty,
        price: item.price,
      })),

      totalAmount,
      address,
      paymentStatus: "Pending",
      status: "Pending",
    });

    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      mode: "payment",

      line_items: orderItems.map((item) => ({
        price_data: {
          currency: "usd",
          product_data: {
            name: item.name,
          },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.qty,
      })),

      client_reference_id: order._id.toString(),

      metadata: {
        orderId: order._id.toString(),
      },

      success_url: `${process.env.FRONTEND_URL}/ordersuccess?session_id={CHECKOUT_SESSION_ID}`,

      cancel_url: `${process.env.FRONTEND_URL}/checkout`,
    });

    // Save Stripe session ID
    order.stripeSessionId = session.id;
    await order.save();

    res.json({
      url: session.url,
    });

  } catch (error) {
    console.error("Stripe Checkout Error:", error);

    // Remove pending order if session creation failed
    if (order && !order.stripeSessionId) {
      await Order.findByIdAndDelete(order._id);
    }

    res.status(500).json({
      message: error.message || "Payment initialization failed",
    });
  }
});

module.exports = router;
