import type { Row } from "./market";
import { Btn, Icon, useApp } from "./ui";
import { tx } from "./words";

/** A button for every file that was paid for. */
export function Download({ items }: { items: Row[] }) {
  const { m, me, act, toast } = useApp();
  const files = items.filter((i) => i.kind === "digital");
  if (!files.length) return null;
  return (
    <div className="acts start">
      {files.map((i) => (
        <Btn key={i.id} onClick={() => act(async () => toast(`${tx("พรีวิว: จะได้ไฟล์", "Preview: you would get")} ${((await m.call(me, "file_for", i.id)) as string).replace(/^https:\/\//, "")}`))}>
          <Icon name="save" />Download{files.length > 1 && ` ${i.title}`}
        </Btn>
      ))}
    </div>
  );
}
