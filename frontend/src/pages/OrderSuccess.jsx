
import React, { useEffect, useState, useContext } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { AuthContext } from "../context/AuthContext";
import { clearCart } from "../redux/cartSlice";

const OrderSuccess = () => {
  const [searchParams] = useSearchParams();
  const { user } = useContext(AuthContext);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const containerStyle = {
    maxWidth: '600px',
    margin: '50px auto',
    padding: '50px 30px',
    background: '#18181b',
    borderRadius: '16px',
    border: '1px solid rgba(255, 255, 255, 0.05)',
    boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
    textAlign: 'center'
  };


  const [message, setMessage] = useState("Verifying your payment...");

  useEffect(() => {
    const verifyOrder = async () => {
      try {
        const sessionId = searchParams.get("session_id");

        if (!sessionId || !user) {
          setMessage("Unable to verify payment.");
          return;
        }

        const response = await fetch("/api/orders/myorders", {
          headers: {
            Authorization: `Bearer ${user.token}`,
          },
        });

        if (!response.ok) {
          throw new Error("Unable to fetch orders");
        }

        const orders = await response.json();

        const order = orders.find(
          (item) => item.stripeSessionId === sessionId
        );

        if (order?.paymentStatus === "Paid") {
          dispatch(clearCart());
          setMessage("Your payment was successful! Your order is confirmed.");
        } else {
          setMessage(
            "Payment is still being verified. Please refresh shortly."
          );
        }
      } catch (error) {
        console.error(error);
        setMessage("Unable to verify your payment.");
      }
    };

    verifyOrder();
  }, [searchParams, user, dispatch]);

  return (
    <div style={containerStyle}>
      <h2 style={{ fontSize: '2.5rem', marginBottom: '20px', color: '#10b981' }}>{message}</h2>
      <button onClick={() => navigate("/myorders")}>
        View My Orders
      </button>
    </div>
  );
};

export default OrderSuccess;
