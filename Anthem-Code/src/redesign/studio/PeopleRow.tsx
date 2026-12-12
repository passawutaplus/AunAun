import { Link } from "react-router-dom";
import { proxiedImageUrl } from "@/lib/imageProxy";
import type { PersonRow } from "@/server/queries/studio";
import { profileHref } from "../main/useCreators";
import { ts } from "../text/studio";

/**
 * One person of My Studio → People and of the People page: avatar + name (to their profile), why they are here
 * ("Follows you") and "Say hi", which opens the small chat window, or the chat page on phones.
 */
export default function PeopleRow({ person, onGreet }: { person: PersonRow; onGreet: (opener: HTMLElement) => void }) {
  const name = person.username || person.display_name || "—";
  return (
    <div className="ms-evr ms-row12 ms-ppl-row">
      <Link to={profileHref(person)} className="ms-ppl-who">
        {person.avatar_url ? <img src={proxiedImageUrl(person.avatar_url, 80)} alt="" className="ms-av40" loading="lazy" decoding="async" /> : <span aria-hidden="true" className="ms-av40" />}
        <span className="ms-inbox-tx">
          <span className="ms-inbox-t">{name}</span>
          <span className="ms-oc-s">{ts("ovFollowsYou")}</span>
        </span>
      </Link>
      <button type="button" className="ms-hb2 ms-hb2-xs" onClick={(e) => onGreet(e.currentTarget)}>
        {ts("ovSayHi")}
      </button>
    </div>
  );
}
