import React from "react";
import Link from "next/link";

const features = [
  ["01", "Clear pricing", "See a transparent estimate before you book."],
  ["02", "Stay in the loop", "Follow delivery status from pickup to drop-off."],
  ["03", "Verified partners", "Local delivery professionals, thoughtfully matched."],
  ["04", "You stay in control", "Review the details before confirming a delivery."]
];

export default function Home() {
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="status-dot" /> LOCAL DELIVERY, REIMAGINED</span>
          <h1>Your day moves.<br /><em>We move with it.</em></h1>
          <p>Book a trusted local delivery in minutes. Thoughtful service, clear pricing, and updates you can count on.</p>
          <form className="search" action="/booking">
            <label>
              <span>FROM</span>
              <input name="pickup" aria-label="Pickup location" placeholder="Pickup address" required />
            </label>
            <label>
              <span>TO</span>
              <input name="destination" aria-label="Destination" placeholder="Delivery address" required />
            </label>
            <button className="button" type="submit">Get started <span aria-hidden="true">→</span></button>
          </form>
          <div className="hero-proof"><span className="avatar-stack" aria-hidden="true"><i>R</i><i>A</i><i>K</i></span><span><strong>Made for your neighborhood</strong><small>Reliable local delivery, without the guesswork.</small></span></div>
        </div>
        <div className="hero-visual" aria-label="Illustrated pickup delivery map">
          <div className="map-grid" aria-hidden="true">
            <span className="map-street street-one" /><span className="map-street street-two" /><span className="map-street street-three" />
            <span className="map-park"><i>NEIGHBORHOOD<br />GARDEN</i></span>
            <span className="map-route"><i /><i /></span>
            <span className="map-pin pickup-pin"><i>1</i></span>
            <span className="map-pin destination-pin"><i>2</i></span>
            <span className="map-label label-start">Koramangala</span>
            <span className="map-label label-end">Indiranagar</span>
          </div>
          <div className="delivery-card">
            <div className="delivery-card-top"><span className="delivery-icon" aria-hidden="true">↗</span><span><strong>Sample local delivery</strong><small>Route preview · Bengaluru</small></span><span className="delivery-status">PREVIEW</span></div>
            <div className="delivery-card-bottom"><span><small>ESTIMATED FARE</small><strong>From ₹149</strong></span><span className="delivery-divider" /><span><small>ESTIMATED TIME</small><strong>~42 minutes</strong></span><Link href="/fare" aria-label="Calculate your delivery fare">→</Link></div>
          </div>
          <span className="visual-caption">YOUR CITY, A LITTLE CLOSER <span>·</span> 12.9° N, 77.6° E</span>
        </div>
      </section>

      <section className="section intro-section">
        <div className="section-heading">
          <span className="eyebrow">THE PICKUP DIFFERENCE</span>
          <h2>Less wondering.<br /><em>More getting there.</em></h2>
        </div>
        <div className="feature-grid">
          {features.map(([number, title, text]) => <article className="feature" key={number}><span className="feature-number">{number}</span><h3>{title}</h3><p>{text}</p></article>)}
        </div>
      </section>

      <section className="cta-section">
        <div><span className="eyebrow">A BETTER WAY TO SEND</span><h2>Good things are<br />already on the way.</h2><p>Start with a pickup and let us take it from here.</p></div>
        <Link className="button button-light" href="/booking">Book a delivery <span aria-hidden="true">↗</span></Link>
      </section>
    </main>
  );
}
