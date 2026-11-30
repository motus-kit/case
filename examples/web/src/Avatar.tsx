export function Avatar({ src, size = 48 }: { src: string; size?: number }) {
  return (
    <img src={src} alt="" width={size} height={size} style={{ borderRadius: "50%", display: "block" }} />
  );
}
