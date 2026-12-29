/** The reviewer's own picture, or their first letter. */
export const Face = ({ src, name }: { src?: string; name: string }) => src ? <img className="face" src={src} alt="" width={36} height={36} loading="lazy" /> : <span className="face" aria-hidden="true">{[...name.trim()][0]?.toUpperCase()}</span>;
