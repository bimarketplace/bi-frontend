"use client";

import React from "react";
import { useCart } from "@/context/CartContext";
import CartModal from "@/components/cart/CartModal";

const CartFloat = () => {
  const { isCartOpen, closeCart } = useCart();

  return (
    isCartOpen ? <CartModal onClose={closeCart} /> : null
  );
};

export default CartFloat;
