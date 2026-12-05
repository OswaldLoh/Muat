import { Fragment } from "react";

/** Renders text with "\n" as line breaks. Dictionary headings use it so each language can break lines where it reads best. */
export function Lines({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {line}
        </Fragment>
      ))}
    </>
  );
}
