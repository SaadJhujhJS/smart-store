
const express = require("express");
const router = express.Router();
const stripe = require("../config/stripe");

router.post("/create-checkout-session", async (req, res) => {
  try {
    const { productId } = req.body;

    const product = {
      name: "Test Product",
      price: 2000,
    };

    const session = await stripe.checkout.sessions.create({
      // payment_method_types removed

      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: product.name,
            },
            unit_amount: product.price,
          },
          quantity: 1,
        },
      ],

      mode: "payment",

      success_url: `${process.env.FRONTEND_URL}/success?session_id={CHECKOUT_SESSION_ID}`,

      cancel_url: `${process.env.FRONTEND_URL}/cancel`,
    });

    res.json({ url: session.url });

  } catch (error) {
    console.error("Stripe Error:", error.message);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
