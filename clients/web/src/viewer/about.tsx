// What a component is and takes: its name and facts, description, and an API table read from its types.
import type { ReactNode } from "react";
import { Inline, Markdown } from "./markdown";
import type { Info } from "./state";

/** The doc's description, or the component's doc comment, as Markdown. */
export const About = ({ text }: { text: string }) => (
  <div className="about">
    <Markdown text={text} />
  </div>
);

/** What the component takes, read from its types: no writing needed. */
export function Api({ types }: { types: NonNullable<Info["types"]> }) {
  return (
    <div className="api">
      <table>
        <thead>
          <tr>
            <th>Prop</th>
            <th>Type</th>
            <th>Default</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {types.map((p) => (
            <tr key={p.name}>
              <td>
                <code>{p.deprecated === undefined ? p.name : <del>{p.name}</del>}</code>
                {!p.optional && <small>required</small>}
              </td>
              <td>
                <code className="type">{p.type}</code>
              </td>
              <td className="default">{p.default && <code>{p.default}</code>}</td>
              <td>
                {p.description && <Inline text={p.description} />}
                {p.deprecated !== undefined && (
                  <div className="note">Deprecated{p.deprecated ? `: ${p.deprecated}` : ""}</div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PLATFORM: Record<string, string> = {
  web: "Web",
  "react-native": "React Native",
  ios: "iOS",
  android: "Android",
};

/** Name, status, where it runs, what it is for and what the doc adds. */
export function Head({ doc, children }: { doc: Info; children?: ReactNode }) {
  const meta = Object.entries(doc.meta ?? {});
  const links = Object.entries(doc.links ?? {}).filter(([, href]) => /^https?:\/\//.test(href));
  return (
    <header className="hero">
      <div className="crumbs">
        <a href="#/">Components</a>
        <span aria-hidden="true">/</span>
        <code>{doc.path}</code>
        {doc.platforms.map((p) => (
          <span key={p} className="chip">
            {PLATFORM[p] ?? p}
          </span>
        ))}
      </div>
      <div className="title">
        <h1 className="name">{doc.id}</h1>
        {doc.status && (
          <span className="status" data-status={doc.status.toLowerCase()}>
            {doc.status}
          </span>
        )}
      </div>
      {doc.description && <About text={doc.description} />}
      {children}
      {(meta.length > 0 || links.length > 0) && (
        <div className="facts">
          {meta.length > 0 && (
            <dl>
              {meta.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{/^https?:\/\//.test(v) ? <a href={v}>{v}</a> : v}</dd>
                </div>
              ))}
            </dl>
          )}
          {links.map(([label, href]) => (
            <a key={label} className="link" href={href} target="_blank" rel="noreferrer">
              {label}
              <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      )}
    </header>
  );
}
