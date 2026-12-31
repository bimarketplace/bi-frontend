import { Metadata } from "next";
import ListingsClient from "./ListingsClient";

export const metadata: Metadata = {
  title: "My Listings | BI Marketplace",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ListingsClient />;
}
