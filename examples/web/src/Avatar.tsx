export type AvatarProps = {
  /** The person's name: read aloud, and the initials when there's no picture. */
  name: string;
  /** A square picture. Without one, the initials show. */
  src?: string | undefined;
  /** Width and height, in pixels. */
  size?: number;
};

/** A person's picture, or their initials. */
export function Avatar({ name, src, size = 48 }: AvatarProps) {
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (src) return <img className="avatar" src={src} alt={name} style={style} />;
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  return (
    <span className="avatar" role="img" aria-label={name} style={style}>
      {initials.toUpperCase()}
    </span>
  );
}
