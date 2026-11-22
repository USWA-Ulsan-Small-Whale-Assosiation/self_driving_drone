import type { ReactNode } from "react";

type SectionHeadingProps = {
  title: string;
  children?: ReactNode;
};

export function SectionHeading({ title, children }: SectionHeadingProps) {
  return (
    <div className="head reveal">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
