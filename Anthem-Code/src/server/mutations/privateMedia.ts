/** Uploads into the private bucket (lib/privateMediaRef.ts). Returns the ref to store in the database. */
import { supabase } from "@/integrations/supabase/client";
import { PRIVATE_MEDIA_BUCKET, privateMediaRef } from "@/lib/privateMediaRef";

export async function uploadPrivateMedia(path: string, body: Blob | File, contentType: string): Promise<string> {
  const { error } = await supabase.storage
    .from(PRIVATE_MEDIA_BUCKET)
    .upload(path, body, { upsert: false, contentType: contentType || "application/octet-stream" });
  if (error) throw error;
  return privateMediaRef(path);
}
