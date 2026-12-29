/** Somebody's own picture, or their first letter. */
export const Face = ({ src, name, look = "face" }: { src?: string; name: string; look?: "face" | "face-s" }) => src ? <img className={look} src={src} alt="" width={36} height={36} loading="lazy" /> : <span className={look} aria-hidden="true">{[...name.trim()][0]?.toUpperCase()}</span>;
