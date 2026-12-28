import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy | BI Marketplace",
  description: "What information BI Marketplace collects, why, and how it is protected.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 24, 2026"
      intro="This policy explains what information BI Marketplace collects when you use the app, why we need it, and who we share it with."
      sections={[
        {
          heading: "What we collect",
          body: (
            <ul className="list-disc space-y-2 pl-5">
              <li>Account details: username, email address, and your Google profile if you sign in with Google.</li>
              <li>Profile details you add: name, WhatsApp number, bio, state and local government area.</li>
              <li>Order details: items bought or sold, and the delivery name, address and phone number you enter at checkout.</li>
              <li>Messages you send in chat, including messages used to resolve a problem with an order.</li>
              <li>Payment records: wallet top-ups, escrow payments and withdrawals. Vendors also give the bank account their withdrawals are paid to.</li>
            </ul>
          ),
        },
        {
          heading: "How we use it",
          body: (
            <p>We use this information to run your account, show listings, process payments and withdrawals, deliver messages and notifications, resolve disputes, and keep the marketplace safe from fraud.</p>
          ),
        },
        {
          heading: "Who we share it with",
          body: (
            <>
              <p>The other party to an order sees what they need to complete it: a vendor sees the buyer&apos;s delivery name, address and phone number.</p>
              <p>Paystack processes card and bank payments and verifies bank accounts for withdrawals. We do not sell your information.</p>
            </>
          ),
        },
        {
          heading: "How we protect it",
          body: (
            <p>Bank account numbers are encrypted when stored and only shown masked. Payments are verified with Paystack before your wallet is credited.</p>
          ),
        },
        {
          heading: "On your device",
          body: (
            <p>The app keeps your cart and your last delivery address on your device so you do not have to retype them. Clearing your browser data removes them.</p>
          ),
        },
        {
          heading: "Your choices",
          body: (
            <p>You can update your profile at any time from Settings. To close your account or ask what information we hold about you, contact us on WhatsApp.</p>
          ),
        },
      ]}
    />
  );
}
