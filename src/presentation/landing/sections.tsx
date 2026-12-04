import Link from "next/link";
import { Icon } from "../ui/icon";
import { Brand, Button, PoweredByHi3D } from "../ui/primitives";
import { FitDiagram, ModelDiagram, RoomDiagram } from "./diagrams";
import { RoomEditorPreview } from "./room-editor-preview";

export function Hero() {
  return (
    <>
      <section className="hero ruled">
        <div className="shell hero__inner">
          <div className="hero__copy">
            <div className="kicker">
              <span>01</span> Furniture that fits your life
            </div>
            <h1>See it fit before you buy it.</h1>
            <p className="hero__body">
              Snap any sofa, table or wardrobe — in store or from a listing. Muat turns it into a true-to-size 3D model
              and places it in your room, so you know it fits before you pay.
            </p>
            <div className="hero__buttons">
              <Button href="/app">Try the room planner</Button>
              <Button href="#sellers" variant="secondary">
                For furniture sellers
              </Button>
            </div>
            <div className="powered">
              <Icon name="spark" size={15} /> Powered by <b>Hi3D</b>
              <span /> Used by 40+ Malaysian sellers
            </div>
          </div>
          <div className="hero__visual">
            <div className="browser">
              <div className="browser__top">
                <i />
                <i />
                <i />
                <span>app.muat.my/rooms/living-room</span>
              </div>
              <RoomEditorPreview />
            </div>
            <div className="hero__note">
              Your room. The real dimensions.
              <br />A confident yes.
            </div>
          </div>
        </div>
      </section>
      <section className="metrics">
        <div className="shell metrics__grid">
          <div>
            <strong>32%</strong>
            <span>
              fewer returns for
              <br />
              pilot sellers
            </span>
          </div>
          <div>
            <strong>1 in 3</strong>
            <span>
              buyers caught a fit problem
              <br />
              before paying
            </span>
          </div>
          <div>
            <strong>~60 s</strong>
            <span>
              from photo to
              <br />
              3D model
            </span>
          </div>
        </div>
      </section>
    </>
  );
}

const sellerNames = ["Jati Muar Living", "Rumah Rotan Co.", "Seri Perabot", "Teak & Tenun", "Lantai Home", "Perabot Ah Seng"];

export function LogoCloud() {
  return (
    <section className="logos ruled">
      <div className="logos__label-wrap">
        <p className="section-label">Trusted by furniture sellers from Muar to Penang</p>
      </div>
      <div className="logos__ticker">
        <div className="logos__track">
          {/* duplicated twice for a seamless loop */}
          {[0, 1].map((pass) =>
            sellerNames.map((name, i) => (
              <span key={`${pass}-${name}`} className={`logo-type logo-type--${i}`} aria-hidden={pass === 1 ? "true" : undefined}>
                {name}
              </span>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

const features = [
  {
    n: "01",
    eyebrow: "Create your space",
    title: "Bring your real room.",
    body: "Scan with LiDAR, import a KIRI Engine model, or draw it wall by wall. One real-world measurement keeps everything true to scale.",
    points: ["Doors, windows and fixtures detected", "Calibrated to exact centimetres", "Works without a LiDAR device"],
    visual: <RoomDiagram />,
  },
  {
    n: "02",
    eyebrow: "From photo to model",
    title: "Snap it, Hi3D builds it.",
    body: "Use a store photo or marketplace screenshot. AI reads the product details, then Hi3D builds and scales your model to the exact size.",
    points: ["Shopee, Lazada, IKEA and more", "AI-filled dimensions you can verify", "Accurate texture and colour"],
    visual: <ModelDiagram />,
  },
  {
    n: "03",
    eyebrow: "Know before checkout",
    title: "Fit check before you pay.",
    body: "Muat checks more than the wall. See tight walkways, blocked door swings, furniture overlaps and delivery access before money changes hands.",
    points: ["Clear, explainable fit results", "Compare options side by side", "Share with the seller to confirm"],
    visual: <FitDiagram />,
  },
];

export function Features() {
  return (
    <section className="features ruled" id="how">
      <div className="shell">
        <div className="section-head">
          <div>
            <span className="section-index">02 / HOW IT WORKS</span>
            <h2>
              Made for real homes,
              <br />
              not perfect floor plans.
            </h2>
          </div>
          <p>From a Cheras condo to a rented room in Bukit Jalil, Muat brings confidence to every centimetre.</p>
        </div>
        <div className="feature-list">
          {features.map((feature, index) => (
            <article className={`feature ${index % 2 ? "feature--reverse" : ""}`} key={feature.title}>
              <div className="feature__visual">{feature.visual}</div>
              <div className="feature__copy">
                <span className="feature__number">{feature.n}</span>
                <p className="eyebrow">{feature.eyebrow}</p>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
                <ul>
                  {feature.points.map((point) => (
                    <li key={point}>
                      <Icon name="check" size={15} />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SellerProcess() {
  return (
    <section className="seller-process" id="sellers">
      <div className="shell">
        <div className="seller-process__intro">
          <span className="section-index">03 / FOR SELLERS</span>
          <h2>
            Fewer returns in
            <br />
            three simple steps.
          </h2>
          <p>Turn product photos into an interactive showroom. Give buyers the confidence to say yes.</p>
          <Button href="#pricing" variant="light">
            Explore Muat for sellers
          </Button>
        </div>
        <div className="seller-steps">
          <article>
            <span>01</span>
            <div className="step-icon">
              <Icon name="layers" size={28} />
            </div>
            <h3>Add your product</h3>
            <p>Upload photos, price and exact W × D × H dimensions.</p>
          </article>
          <article>
            <span>02</span>
            <div className="step-icon">
              <Icon name="spark" size={28} />
            </div>
            <h3>Hi3D builds the model</h3>
            <p>A polished, true-to-scale 3D model is ready in your catalogue.</p>
          </article>
          <article>
            <span>03</span>
            <div className="step-icon">
              <Icon name="scan" size={28} />
            </div>
            <h3>Put a QR tag in store</h3>
            <p>Buyers try the exact item at home and send you a room snapshot.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

export function Testimonials() {
  return (
    <section className="testimonials ruled">
      <div className="shell">
        <span className="section-index">04 / STORIES</span>
        <div className="quote-main">
          <div className="quote-mark">“</div>
          <blockquote>
            I measured my condo wall wrong by 15 cm. Muat caught it before I paid for the sofa — that&apos;s RM 1,300 I
            didn&apos;t have to fight to refund.
          </blockquote>
          <div className="person">
            <span>AR</span>
            <p>
              <b>Aina Rahman</b>
              <small>Homeowner, Cheras</small>
            </p>
          </div>
        </div>
        <div className="quote-grid">
          <article>
            <blockquote>
              “Planned my whole rented room in Bukit Jalil on my phone. The desk and wardrobe fit on the first try.”
            </blockquote>
            <div className="person">
              <span>DT</span>
              <p>
                <b>Daniel Tan</b>
                <small>Student, Bukit Jalil</small>
              </p>
            </div>
          </article>
          <article>
            <blockquote>“Exchange requests dropped by a third after we added Muat QR tags to our showroom.”</blockquote>
            <div className="person">
              <span>HO</span>
              <p>
                <b>Encik Hafiz Osman</b>
                <small>Owner, Jati Muar Living</small>
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

const plans = [
  {
    name: "Buyer",
    price: "Free",
    desc: "For anyone planning a room.",
    cta: "Start planning",
    href: "/app",
    features: ["Unlimited rooms", "5 AI furniture models / month", "Full fit check", "Share to WhatsApp"],
  },
  {
    name: "Seller",
    price: "RM 99",
    suffix: "/ month",
    desc: "For independent furniture sellers.",
    cta: "Start 14-day trial",
    href: "#top",
    featured: true,
    features: ["50 product models / month", "Hosted catalogue page", "Printable QR tags", "Customer room confirmations"],
  },
  {
    name: "Showroom",
    price: "RM 299",
    suffix: "/ month",
    desc: "For teams with multiple outlets.",
    cta: "Talk to us",
    href: "mailto:hello@muat.my",
    features: ["Unlimited product models", "Multiple outlets and teams", "Fit-issue analytics", "Priority support"],
  },
];

export function Pricing() {
  return (
    <section className="pricing ruled" id="pricing">
      <div className="shell">
        <div className="section-head section-head--pricing">
          <div>
            <span className="section-index">05 / PRICING</span>
            <h2>
              Start with a room.
              <br />
              Grow into a showroom.
            </h2>
          </div>
          <p>No setup fees. Seller plans include a 14-day trial. All prices in Malaysian Ringgit.</p>
        </div>
        <div className="plans">
          {plans.map((plan) => (
            <article className={`plan-card ${plan.featured ? "plan-card--featured" : ""}`} key={plan.name}>
              {plan.featured && <div className="recommended">Recommended</div>}
              <p className="eyebrow">{plan.name}</p>
              <div className="plan-card__price">
                {plan.price}
                <small>{plan.suffix}</small>
              </div>
              <p className="plan-card__desc">{plan.desc}</p>
              <Link href={plan.href} className="plan-card__button">
                {plan.cta}
                <Icon name="arrow" />
              </Link>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Icon name="check" size={15} />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="closing">
      <div className="closing__lines" />
      <div className="shell closing__inner">
        <div className="kicker kicker--inverse">
          <span>07</span> Ready when your room is
        </div>
        <h2>
          Muat tak?
          <br />
          Find out before you pay.
        </h2>
        <div className="closing__actions">
          <Button href="/app" variant="light">
            Try the room planner
          </Button>
          <Button href="#sellers" variant="secondary">
            For furniture sellers
          </Button>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer__top">
          <div className="footer__brand">
            <Brand href="#top" />
            <p>
              Muat Technologies
              <br />
              Kuala Lumpur, Malaysia
            </p>
            <a href="mailto:hello@muat.my">hello@muat.my</a>
            <PoweredByHi3D className="powered powered--footer" size={14} />
          </div>
          <div className="footer__links">
            <div>
              <b>Product</b>
              <Link href="/app">Room planner</Link>
              <a href="#how">Fit check</a>
              <a href="#top">Languages</a>
            </div>
            <div>
              <b>Sellers</b>
              <a href="#sellers">Catalogue</a>
              <a href="#sellers">QR tags</a>
              <a href="#pricing">Pricing</a>
            </div>
            <div>
              <b>Resources</b>
              <a href="#faq">FAQ</a>
              <a href="#top">Privacy</a>
              <a href="#top">Terms</a>
            </div>
          </div>
        </div>
        <div className="footer__bottom">
          <span>© 2026 Muat Technologies</span>
          <span>Made in Malaysia for Malaysian homes.</span>
          <div>
            <a href="#top">Instagram</a>
            <a href="#top">TikTok</a>
            <a href="#top">LinkedIn</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
