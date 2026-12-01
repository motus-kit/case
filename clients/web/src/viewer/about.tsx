// What a component is and takes: its description and an API table read from its types.
import type { Info } from "./state";

/** Inline `code` in a doc comment reads as code. */
export const Words = ({ text }: { text: string }) =>
  text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={part + String(i)}>{part}</code> : part));

/** The doc's description, or the component's doc comment: paragraphs split by a blank line. */
export function About({ text }: { text: string }) {
  return (
    <div className="about">
      {text.split(/\n\s*\n/).map((para) => (
        <p key={para}>
          <Words text={para} />
        </p>
      ))}
    </div>
  );
}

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
                {p.description && <Words text={p.description} />}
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
