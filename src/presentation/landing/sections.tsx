import Link from "next/link";
import { getT } from "../i18n/server";
import { Lines } from "../i18n/lines";
import { Icon } from "../ui/icon";
import { Brand, Button, PoweredByHi3D } from "../ui/primitives";
import { FitDiagram, ModelDiagram, RoomDiagram } from "./diagrams";
import { Reveal } from "./reveal";
import { DEMO_VIDEOS, VideoDemoButton } from "../ui/video-demo";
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
              <Button href="/login">{t("hero.cta")}</Button>
            </div>
            <p className="hero__note-free hero__in" style={{ "--i": 4 } as React.CSSProperties}>
              <Icon name="check" size={14} /> {t("hero.note")}
            </p>
            <div className="powered hero__in" style={{ "--i": 5 } as React.CSSProperties}>
              <Icon name="spark" size={15} /> {t("hero.powered")} <b>Hi3D</b>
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
            <strong>{t("metrics.free.value")}</strong>
            <span>
              <Lines text={t("metrics.free")} />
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

export async function QuoteBand() {
  const t = await getT();
  return (
    <section className="quote-band ruled">
      <Reveal className="shell">
        <blockquote>{t("quote.band")}</blockquote>
      </Reveal>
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
                  {feature.key === "feature2" && (
                    <VideoDemoButton
                      src={DEMO_VIDEOS.imageTo3d}
                      eyebrow={t("feature2.videoEyebrow")}
                      label={t("feature2.video")}
                      className="feature__video"
                    />
                  )}
                </div>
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
        </div>
      </div>
    </section>
  );
}

export async function Pricing() {
  const t = await getT();
  const plans = [
    { key: "plan.buyer", price: t("plan.buyer.price"), suffix: "", href: "/login", featured: false },
    { key: "plan.plus", price: "RM 19", suffix: t("pricing.month"), href: "/login", featured: true },
    { key: "plan.designer", price: "RM 49", suffix: t("pricing.month"), href: "/login", featured: false },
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

const TEAM = [
  { id: "casper", name: "Casper", github: "CasperNg-2004", linkedin: "https://www.linkedin.com/in/ng-yin-hern-02b629391/" },
  { id: "oswald", name: "Oswald", github: "OswaldLoh", linkedin: "https://www.linkedin.com/in/oswald-loh-490272229" },
  { id: "gyapxun", name: "Gyap Xun", github: "gx040502", linkedin: "https://www.linkedin.com/in/tan-gyap-xun-23506536b" },
  { id: "sinyen", name: "Sin Yen", github: "sinyen04", linkedin: "https://www.linkedin.com/in/yee-sin-yen-832207372/" },
] as const;

export async function About() {
  const t = await getT();
  return (
    <section className="about ruled" id="about">
      <div className="shell">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="section-index">{t("about.index")}</span>
              <h2>
                <Lines text={t("about.title")} />
              </h2>
            </div>
            <p>{t("about.intro")}</p>
          </div>
        </Reveal>
        <div className="about__grid">
          {TEAM.map((m, i) => (
            <Reveal key={m.name} delay={i * 80}>
              <article className="about__card">
                <span className="about__avatar" aria-hidden="true">
                  {m.name
                    .split(" ")
                    .map((w) => w[0])
                    .join("")}
                </span>
                <h3>{m.name}</h3>
                <p className="about__role">{t(`about.role.${m.id}`)}</p>
                <p className="about__bio">{t(`about.bio.${m.id}`)}</p>
                <div className="about__links">
                  {m.github && (
                    <a href={`https://github.com/${m.github}`} target="_blank" rel="noopener noreferrer">
                      GitHub <Icon name="arrow" size={14} />
                    </a>
                  )}
                  {m.linkedin && (
                    <a href={m.linkedin} target="_blank" rel="noopener noreferrer">
                      LinkedIn <Icon name="arrow" size={14} />
                    </a>
                  )}
                </div>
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
          <Button href="/login" variant="light">
            {t("hero.cta")}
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
              <Link href="/login">{t("footer.planner")}</Link>
              <a href="#how">{t("footer.fit")}</a>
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
