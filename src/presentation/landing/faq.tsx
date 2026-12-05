"use client";

import Link from "next/link";
import { useState } from "react";
import { Lines } from "../i18n/lines";
import { useT } from "../i18n/provider";
import { Icon } from "../ui/icon";

const FAQ_COUNT = 6;

export function FAQ() {
  const t = useT();
  const [open, setOpen] = useState<number[]>([0]);
  const toggle = (index: number) =>
    setOpen((items) => (items.includes(index) ? items.filter((item) => item !== index) : [...items, index]));

  return (
    <section className="faq ruled" id="faq">
      <div className="shell faq__inner">
        <div className="faq__intro">
          <span className="section-index">{t("faq.index")}</span>
          <h2>
            <Lines text={t("faq.title")} />
          </h2>
          <p>
            {t("faq.more")} <Link href="/contact">{t("faq.contact")}</Link>
          </p>
        </div>
        <div className="faq__list">
          {Array.from({ length: FAQ_COUNT }, (_, index) => {
            const question = t(`faq.q${index + 1}` as "faq.q1");
            const answer = t(`faq.a${index + 1}` as "faq.a1");
            const isOpen = open.includes(index);
            return (
              <div className={`faq-item ${isOpen ? "faq-item--open" : ""}`} key={question}>
                <button type="button" onClick={() => toggle(index)} aria-expanded={isOpen}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <b>{question}</b>
                  <Icon name="chevron" />
                </button>
                {isOpen && <p>{answer}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
