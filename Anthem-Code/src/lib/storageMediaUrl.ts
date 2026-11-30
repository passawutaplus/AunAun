import {
  sharedStorage,
  SHARED_MEDIA_BUCKET,
} from "@/integrations/supabase/sharedStorageClient";

// Private files (chat, collab plans, CVs) are not shown from here: use useMediaUrl / useSignedStorageUrl
// (hooks/useSignedStorageUrl.ts), which signs refs of the private bucket (lib/privateMediaRef.ts).

/** Public URL for objects in the shared media bucket (portfolio gallery, assets). */
export function storageMediaPublicUrl(path: string): string {
  const normalized = path.replace(/^project-media\//, "");
  const { data } = sharedStorage.storage.from(SHARED_MEDIA_BUCKET).getPublicUrl(normalized);
  return data.publicUrl;
}

export { SHARED_MEDIA_BUCKET };
