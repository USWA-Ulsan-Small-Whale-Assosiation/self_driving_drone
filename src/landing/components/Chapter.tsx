import type { ReactNode } from "react";

type ChapterProps = {
  id: string;
  title: string;
  children: ReactNode;
  note?: string;
};

export function Chapter({ id, title, children, note }: ChapterProps) {
  return (
    <div className="chapter reveal" id={id}>
      <div className="chapter-media">{children}</div>
      <div className="chapter-shade" />
      <h2>{title}</h2>
      {note && <p className="chapter-note">{note}</p>}
    </div>
  );
}
