import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/vyzun/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — VYZUN" },
      { name: "description", content: "How VYZUN collects, uses, protects and deletes your data, and how to exercise your privacy rights." },
      { property: "og:title", content: "Privacy Policy — VYZUN" },
      { property: "og:description", content: "How VYZUN handles your data and your privacy rights." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="December 21, 2026"
      intro="This policy explains what information VYZUN handles when you use the app, why, and the choices and rights you have."
      sections={[
        {
          heading: "Information we handle",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>Account details you give us: sign-in email or phone number, username, display name, bio and profile photo.</li>
              <li>Content you create: Reels, captions, posts, anonymous secrets, chat messages and Aura Cards.</li>
              <li>Settings and preferences, such as theme, language and who can contact you.</li>
              <li>Face scans: the live camera frame used for an Aura scan is processed on your device and kept on your device. Gallery uploads are not used for scans.</li>
              <li>Basic technical data needed to run and secure the service, such as device type and error reports.</li>
            </ul>
          ),
        },
        {
          heading: "How we use it",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>To provide the app's features and keep your account signed in.</li>
              <li>To keep the community safe: anonymous secrets and uploaded Reels go through moderation before they are delivered or published.</li>
              <li>To answer VYZUN AI questions. Only the question you send is shared with our AI provider, never your private chats.</li>
              <li>We do not sell your personal information.</li>
            </ul>
          ),
        },
        {
          heading: "Anonymous secrets",
          body: <p>Recipients never see who sent an anonymous secret. Sender identity is kept only to enforce blocks and safety rules.</p>,
        },
        {
          heading: "Location and the Campus Map",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>A pin is placed where you tap, not from your GPS. The spot, emoji and note you choose are public until the pin expires or you remove it.</li>
              <li>"Near Me" asks your device for your location only when you tap it. The position is rounded to about 1 km, kept on your device for that visit, and never saved or sent to other users.</li>
              <li>Map images come from OpenStreetMap, and place searches are answered by the OpenStreetMap Nominatim and Photon (Komoot) search services. They receive the area you look at or the text you search, and your IP address, as any website does.</li>
              <li>Pin views and taps are counted so pin owners can see totals. The counts do not say who viewed or tapped.</li>
            </ul>
          ),
        },
        {
          heading: "Payments",
          body: <p>Card payments are handled by a hosted checkout run by our payment provider. VYZUN does not receive or store your full card number. We keep a record of what you bought and whether a plan is active so the right features unlock.</p>,
        },
        {
          heading: "Visitor analytics and cookies",
          body: (
            <>
              <p>We use Lovable's visitor analytics. It uses no cookies, stores nothing on your device, doesn't keep IP addresses and doesn't identify visitors. Lovable collects this data for us. <a href="https://lovable.dev/privacy" target="_blank" rel="noreferrer" className="font-semibold text-cyan">Lovable's privacy policy</a> explains how it handles it.</p>
              <p>It records the pages visited, where visitors came from, their country, browser, operating system and device type, how long they stay, how fast pages load, errors, and which buttons and links are clicked. Detailed data is kept for 90 days and daily summaries for a year.</p>
              <p>We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn't identify you.</p>
              <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
              <p>The app itself saves your sign-in session, theme, language and recent searches in your browser's storage so it works on your next visit.</p>
            </>
          ),
        },
        {
          heading: "Other services we use",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>Google sign-in, if you choose it: Google tells us your name, email address and profile photo.</li>
              <li>Google Fonts supplies the app's typefaces; your browser requests them from Google.</li>
              <li>Our AI provider receives the question you send to VYZUN AI and the content sent for moderation.</li>
              <li>Tapping "Directions" on a café pin opens Google Maps with that place.</li>
            </ul>
          ),
        },
        {
          heading: "Your rights",
          body: (
            <>
              <p>Depending on where you live (for example under the GDPR in the EU and UK, or the CCPA in California), you can ask to access, correct, export or delete your data, and object to or restrict some uses.</p>
              <p>You can delete your account at any time in Settings → Delete account permanently. This removes your profile and the content linked to it.</p>
            </>
          ),
        },
        {
          heading: "Security",
          body: <p>Data is sent over encrypted connections. Access rules on our servers ensure people can only read and change what they are allowed to. Uploaded Reels are stored privately and shared only according to the privacy option you choose.</p>,
        },
        {
          heading: "Age requirement",
          body: <p>VYZUN is not intended for anyone under 13. If you believe a child under 13 has an account, contact us and we will remove it.</p>,
        },
        {
          heading: "Changes",
          body: <p>If this policy changes in a meaningful way, we will update the date above and tell you in the app.</p>,
        },
      ]}
    />
  );
}
