import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Use | BI Marketplace",
  description: "The rules for buying and selling on BI Marketplace, including how escrow payments work.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      updated="December 24, 2026"
      intro="These terms explain the rules for buying and selling on BI Marketplace. By creating an account or placing an order, you agree to them."
      sections={[
        {
          heading: "Your account",
          body: (
            <>
              <p>You must give accurate details and keep your password private. You are responsible for activity on your account.</p>
              <p>We may suspend accounts that break these terms, misuse the platform, or put other users at risk.</p>
            </>
          ),
        },
        {
          heading: "Listing products",
          body: (
            <>
              <p>Vendors may only list items or services they have the right to sell. Listings must describe the item honestly, with a real photo and the full price.</p>
              <p>Illegal, counterfeit, stolen or dangerous goods are not allowed and will be removed.</p>
            </>
          ),
        },
        {
          heading: "How escrow payments work",
          body: (
            <>
              <p>Buyers pay from their BI Marketplace wallet. When an order is placed, the payment is held in escrow and is not released to the vendor straight away.</p>
              <p>Once the buyer confirms receipt, the payment is released to the vendor after a short hold. If the buyer neither confirms nor reports a problem, the payment is released automatically on the date shown on the order.</p>
              <p>Only confirm receipt once you have the item and are happy with it. Confirming starts the release of the payment to the vendor.</p>
            </>
          ),
        },
        {
          heading: "Delivery",
          body: (
            <p>Buyers and vendors arrange delivery in the order chat, either as a meetup or by dispatch rider. Any delivery fee is agreed between them and paid on delivery; it is not part of the escrow payment.</p>
          ),
        },
        {
          heading: "Problems with an order",
          body: (
            <p>If an item does not arrive or is not as described, report an issue from the order before confirming receipt. The payment stays in escrow while our team reviews the order chat and decides the outcome, which may be a refund to the buyer or release to the vendor.</p>
          ),
        },
        {
          heading: "Wallet and withdrawals",
          body: (
            <>
              <p>Wallet top-ups are processed by Paystack and appear once the payment is verified.</p>
              <p>Vendors can withdraw their available balance to a Nigerian bank account in their name. New bank accounts have a short waiting period before the first withdrawal, and withdrawals are subject to minimum and daily limits.</p>
            </>
          ),
        },
        {
          heading: "Fees",
          body: (
            <p>BI Marketplace may take a commission from completed sales. The commission is shown on the vendor&apos;s order before payment is released.</p>
          ),
        },
        {
          heading: "Changes to these terms",
          body: (
            <p>We may update these terms as the marketplace grows. The date at the top shows the latest version. Continuing to use BI Marketplace after a change means you accept the updated terms.</p>
          ),
        },
      ]}
    />
  );
}
