require('dotenv').config();
const express = require('express');
const connectDB = require('./config/db');
const cors = require('cors');
const stripe = require("./config/stripe");
const Order = require("./models/Order");
const paymentRoutes = require("./routes/paymentRoutes");
connectDB(); // Call the function to connect to the database

const app = express();

// Set CORS for frontend URL / allow single-node deploy
app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000', process.env.FRONTEND_URL],
  credentials: true
}));

app.post(
  "/api/payment/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];

    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (error) {
      console.error("Webhook signature error:", error.message);
      return res.status(400).send("Invalid webhook signature");
    }

    try {
      if (
        event.type === "checkout.session.completed" ||
        event.type === "checkout.session.async_payment_succeeded"
      ) {
        const session = event.data.object;

        if (session.payment_status === "paid") {
          await Order.findOneAndUpdate(
            {
              _id: session.metadata.orderId,
              stripeSessionId: session.id,
              paymentStatus: "Pending",
            },
            {
              $set: {
                paymentStatus: "Paid",
                paymentId: session.payment_intent,
              },
            }
          );

          console.log("Payment successful:", session.id);
        }
      }

      if (event.type === "checkout.session.expired") {
        const session = event.data.object;

        await Order.findOneAndUpdate(
          {
            _id: session.metadata.orderId,
            stripeSessionId: session.id,
            paymentStatus: "Pending",
          },
          {
            $set: {
              paymentStatus: "Failed",
            },
          }
        );

        console.log("Checkout session expired:", session.id);
      }

      res.json({ received: true });

    } catch (error) {
      console.error("Webhook processing error:", error);
      res.status(500).json({
        message: "Webhook processing failed",
      });
    }
  }
);


app.use(express.json()); // Middleware to parse JSON bodies
app.use(express.urlencoded({ extended: true })); // Middleware to parse URL-encoded bodies

app.get('/', (req, res) => {
  res.send('Backend is running!');
});

app.use('/api/auth', require('./routes/authRoutes')); // Use auth routes
app.use('/api/products', require('./routes/productRoutes')); // Use product routes
app.use('/api/orders', require('./routes/orderRoutes')); // Use order routes
app.use('/api/analytics', require('./routes/analyticsRoutes')); // Use analytics routes
app.use("/api/payment", paymentRoutes); // Use payment routes

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../frontend/build')));
  
  app.use((req, res) => {
    res.sendFile(path.resolve(__dirname, '../frontend/build/index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send('SmartStore API is running in Development mode...');
  });
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});