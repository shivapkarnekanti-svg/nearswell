import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy and data" };

export default function Privacy() {
  return (
    <main className="app" style={{ padding: "calc(24px + env(safe-area-inset-top)) 20px 40px", gap: 16, lineHeight: 1.55 }}>
      <Link href="/" className="ul lk">Back to Nearswell</Link>
      <h1 className="h1">Privacy and data</h1>
      <h2 className="sh">Your location</h2>
      <p>
        Nearswell uses your location only to find the nearest town. Your position is rounded to about 5 km before it is sent to our server, and we do not store it. Your chosen place and
        settings are kept on your device only.
      </p>
      <h2 className="sh">Where trends come from</h2>
      <p>
        Public news headlines from local news outlets and from the{" "}
        <a className="ul lk" href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer">GDELT Project</a>, weather alerts from the US National Weather Service, local events
        from Ticketmaster, and search trends from Google Trends, grouped by story. We show the headline, the publisher and a link to the original article, and we do not copy the articles.
        Every headline passes an automatic family-safe filter before you see it.
      </p>
      <p>
        News coverage data courtesy of the{" "}
        <a className="ul lk" href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer">GDELT Project</a>.
      </p>
      <h2 className="sh">Place data</h2>
      <p>
        Place names and positions come from{" "}
        <a className="ul lk" href="https://www.geonames.org" target="_blank" rel="noopener noreferrer">GeoNames</a>, licensed under Creative Commons Attribution 4.0.
      </p>
    </main>
  );
}
