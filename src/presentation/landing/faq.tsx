"use client";

import { useState } from "react";
import { Icon } from "../ui/icon";

const faqs: [question: string, answer: string][] = [
  [
    "How accurate are the sizes?",
    "Muat scales every model to the dimensions you confirm. LiDAR room scans are typically accurate within 1–2 cm; manual rooms are only as accurate as the measurements entered.",
  ],
  [
    "Do I need an iPhone with LiDAR?",
    "No. You can import a KIRI Engine scan or build your room manually with exact wall, door and window dimensions on any supported device.",
  ],
  [
    "What does Hi3D do?",
    "Hi3D turns your furniture photos into detailed 3D models. Muat then scales that model to the verified width, depth and height.",
  ],
  [
    "Can I use screenshots from Shopee, Lazada or IKEA?",
    "Yes. Upload a screenshot or paste a listing link. Muat will read the name, price and dimensions for you to check before generating the model.",
  ],
  [
    "Is my room scan private?",
    "Yes. Rooms are private by default. Only people you deliberately share a room link or seller confirmation with can view it.",
  ],
  [
    "Which languages are supported?",
    "Muat is available in English, Bahasa Melayu and Chinese, with centimetres and feet/inches supported for measurements.",
  ],
];

export function FAQ() {
  const [open, setOpen] = useState<number[]>([0]);
  const toggle = (index: number) =>
    setOpen((items) => (items.includes(index) ? items.filter((item) => item !== index) : [...items, index]));

  return (
    <section className="faq ruled" id="faq">
      <div className="shell faq__inner">
        <div className="faq__intro">
          <span className="section-index">06 / FAQ</span>
          <h2>
            Good questions.
            <br />
            Straight answers.
          </h2>
          <p>
            Still curious? Write to <a href="mailto:hello@muat.my">hello@muat.my</a>
          </p>
        </div>
        <div className="faq__list">
          {faqs.map(([question, answer], index) => {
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
