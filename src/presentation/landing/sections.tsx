import Link from "next/link";
import { getT } from "../i18n/server";
import { Lines } from "../i18n/lines";
import { Icon } from "../ui/icon";
import { Brand, Button, PoweredByHi3D } from "../ui/primitives";
import { FitDiagram, ModelDiagram, RoomDiagram } from "./diagrams";
import { Reveal } from "./reveal";
import { RoomEditorPreview } from "./room-editor-preview";

export async function Hero() {
  const t = await getT();
  return (
    <>
      <section className="hero ruled">
        <div className="shell hero__inner">
          <div className="hero__copy">
            <div className="kicker hero__in" style={{ "--i": 0 } as React.CSSProperties}>
              <span>01</span> {t("hero.kicker")}
            </div>
            <h1 className="hero__in" style={{ "--i": 1 } as React.CSSProperties}>
              {t("hero.title")}
            </h1>
            <p className="hero__body hero__in" style={{ "--i": 2 } as React.CSSProperties}>
              {t("hero.body")}
            </p>
            <div className="hero__buttons hero__in" style={{ "--i": 3 } as React.CSSProperties}>
              <Button href="/signup">{t("hero.cta")}</Button>
              <Button href="#sellers" variant="secondary">
                {t("hero.ctaSellers")}
              </Button>
            </div>
            <p className="hero__note-free hero__in" style={{ "--i": 4 } as React.CSSProperties}>
              <Icon name="check" size={14} /> {t("hero.note")}
            </p>
            <div className="powered hero__in" style={{ "--i": 5 } as React.CSSProperties}>
              <Icon name="spark" size={15} /> {t("hero.powered")} <b>Hi3D</b>
              <span /> {t("hero.used")}
            </div>
          </div>
          <div className="hero__visual hero__in hero__in--visual" style={{ "--i": 2 } as React.CSSProperties}>
            <div className="browser">
              <div className="browser__top">
                <i />
                <i />
                <i />
                <span>{t("preview.url")}</span>
              </div>
              <RoomEditorPreview />
            </div>
            <div className="hero__note">
              <Lines text={t("hero.caption")} />
            </div>
          </div>
        </div>
      </section>
      <section className="metrics">
        <div className="shell metrics__grid">
          <Reveal>
            <strong>32%</strong>
            <span>
              <Lines text={t("metrics.returns")} />
            </span>
          </Reveal>
          <Reveal delay={90}>
            <strong>{t("metrics.caught.value")}</strong>
            <span>
              <Lines text={t("metrics.caught")} />
            </span>
          </Reveal>
          <Reveal delay={180}>
            <strong>{t("metrics.time.value")}</strong>
            <span>
              <Lines text={t("metrics.time")} />
            </span>
          </Reveal>
        </div>
      </section>
    </>
  );
}

const sellerNames = ["Jati Muar Living", "Rumah Rotan Co.", "Seri Perabot", "Teak & Tenun", "Lantai Home", "Perabot Ah Seng"];

export async function LogoCloud() {
  const t = await getT();
  return (
    <section className="logos ruled">
      <div className="logos__label-wrap">
        <p className="section-label">{t("logos.label")}</p>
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

export async function Features() {
  const t = await getT();
  const features = [
    { n: "01", key: "feature1", visual: <RoomDiagram /> },
    { n: "02", key: "feature2", visual: <ModelDiagram /> },
    { n: "03", key: "feature3", visual: <FitDiagram /> },
  ] as const;
  return (
    <section className="features ruled" id="how">
      <div className="shell">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="section-index">{t("features.index")}</span>
              <h2>
                <Lines text={t("features.title")} />
              </h2>
            </div>
            <p>{t("features.intro")}</p>
          </div>
        </Reveal>
        <div className="feature-list">
          {features.map((feature, index) => (
            <Reveal key={feature.key}>
              <article className={`feature ${index % 2 ? "feature--reverse" : ""}`}>
                <div className="feature__visual">{feature.visual}</div>
                <div className="feature__copy">
                  <span className="feature__number">{feature.n}</span>
                  <p className="eyebrow">{t(`${feature.key}.eyebrow`)}</p>
                  <h3>{t(`${feature.key}.title`)}</h3>
                  <p>{t(`${feature.key}.body`)}</p>
                  <ul>
                    {(["p1", "p2", "p3"] as const).map((p) => (
                      <li key={p}>
                        <Icon name="check" size={15} />
                        {t(`${feature.key}.${p}`)}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function SellerProcess() {
  const t = await getT();
  const steps = [
    { n: "01", icon: "layers", key: "sellers.step1" },
    { n: "02", icon: "spark", key: "sellers.step2" },
    { n: "03", icon: "scan", key: "sellers.step3" },
  ] as const;
  return (
    <section className="seller-process" id="sellers">
      <div className="shell">
        <Reveal className="seller-process__intro">
          <span className="section-index">{t("sellers.index")}</span>
          <h2>
            <Lines text={t("sellers.title")} />
          </h2>
          <p>{t("sellers.intro")}</p>
          <Button href="#pricing" variant="light">
            {t("sellers.cta")}
          </Button>
        </Reveal>
        <div className="seller-steps">
          {steps.map((step, i) => (
            <Reveal key={step.n} delay={i * 110}>
              <article>
                <span>{t("sellers.stepLabel", { n: Number(step.n) })}</span>
                <div className="step-icon">
                  <Icon name={step.icon} size={28} />
                </div>
                <h3>{t(`${step.key}.title`)}</h3>
                <p>{t(`${step.key}.body`)}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function Testimonials() {
  const t = await getT();
  return (
    <section className="testimonials ruled">
      <div className="shell">
        <span className="section-index">{t("stories.index")}</span>
        <Reveal>
          <div className="quote-main">
            <div className="quote-mark">“</div>
            <blockquote>{t("stories.main")}</blockquote>
            <div className="person">
              <span>AR</span>
              <p>
                <b>Aina Rahman</b>
                <small>{t("stories.main.role")}</small>
              </p>
            </div>
          </div>
        </Reveal>
        <div className="quote-grid">
          <Reveal>
            <article>
              <blockquote>{t("stories.q2")}</blockquote>
              <div className="person">
                <span>DT</span>
                <p>
                  <b>{t("stories.q2.name")}</b>
                  <small>{t("stories.q2.role")}</small>
                </p>
              </div>
            </article>
          </Reveal>
          <Reveal delay={110}>
            <article>
              <blockquote>{t("stories.q3")}</blockquote>
              <div className="person">
                <span>HO</span>
                <p>
                  <b>{t("stories.q3.name")}</b>
                  <small>{t("stories.q3.role")}</small>
                </p>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export async function Pricing() {
  const t = await getT();
  const plans = [
    { key: "plan.buyer", price: t("plan.buyer.price"), suffix: "", href: "/signup", featured: false },
    { key: "plan.seller", price: "RM 99", suffix: t("pricing.month"), href: "/signup", featured: true },
    { key: "plan.showroom", price: "RM 299", suffix: t("pricing.month"), href: "/contact?topic=showroom", featured: false },
  ] as const;
  return (
    <section className="pricing ruled" id="pricing">
      <div className="shell">
        <Reveal>
          <div className="section-head section-head--pricing">
            <div>
              <span className="section-index">{t("pricing.index")}</span>
              <h2>
                <Lines text={t("pricing.title")} />
              </h2>
            </div>
            <p>{t("pricing.intro")}</p>
          </div>
        </Reveal>
        <div className="plans">
          {plans.map((plan, i) => (
            <Reveal key={plan.key} delay={i * 100}>
              <article className={`plan-card ${plan.featured ? "plan-card--featured" : ""}`}>
                {plan.featured && <div className="recommended">{t("pricing.recommended")}</div>}
                <p className="eyebrow">{t(`${plan.key}.name`)}</p>
                <div className="plan-card__price">
                  {plan.price}
                  <small>{plan.suffix}</small>
                </div>
                <p className="plan-card__desc">{t(`${plan.key}.desc`)}</p>
                <Link href={plan.href} className="plan-card__button">
                  {t(`${plan.key}.cta`)}
                  <Icon name="arrow" />
                </Link>
                <ul>
                  {(["f1", "f2", "f3", "f4"] as const).map((f) => (
                    <li key={f}>
                      <Icon name="check" size={15} />
                      {t(`${plan.key}.${f}`)}
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function Closing() {
  const t = await getT();
  return (
    <section className="closing">
      <div className="closing__lines" />
      <Reveal className="shell closing__inner">
        <div className="kicker kicker--inverse">
          <span>07</span> {t("closing.kicker")}
        </div>
        <h2>
          <Lines text={t("closing.title")} />
        </h2>
        <div className="closing__actions">
          <Button href="/signup" variant="light">
            {t("hero.cta")}
          </Button>
          <Button href="#sellers" variant="secondary">
            {t("hero.ctaSellers")}
          </Button>
        </div>
      </Reveal>
    </section>
  );
}

export async function Footer() {
  const t = await getT();
  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer__top">
          <div className="footer__brand">
            <Brand href="#top" />
            <p>
              <Lines text={t("footer.company")} />
            </p>
            <a href="mailto:hello@muat.my">hello@muat.my</a>
            <PoweredByHi3D className="powered powered--footer" size={14} />
          </div>
          <div className="footer__links">
            <div>
              <b>{t("footer.product")}</b>
              <Link href="/signup">{t("footer.planner")}</Link>
              <a href="#how">{t("footer.fit")}</a>
            </div>
            <div>
              <b>{t("footer.sellers")}</b>
              <a href="#sellers">{t("footer.catalogue")}</a>
              <a href="#sellers">{t("footer.qr")}</a>
              <a href="#pricing">{t("nav.pricing")}</a>
            </div>
            <div>
              <b>{t("footer.resources")}</b>
              <a href="#faq">{t("footer.faq")}</a>
            </div>
          </div>
        </div>
        <div className="footer__bottom">
          <span>{t("footer.copyright")}</span>
          <span>{t("footer.made")}</span>
        </div>
      </div>
    </footer>
  );
}
