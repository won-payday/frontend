import type { PropsWithChildren } from 'react';
export function Card({ children, title }: PropsWithChildren<{ title?: string }>) { return <section className="card">{title && <h2>{title}</h2>}{children}</section>; }
