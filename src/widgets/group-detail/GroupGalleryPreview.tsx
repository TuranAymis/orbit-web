import { useEffect, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GroupDetail, GroupGalleryImage } from "@/entities/group/model/types";
import { useAuth } from "@/features/auth/useAuth";
import {
  deleteGroupGalleryImage, getGroupGalleryImageBlob, listGroupGallery, uploadGroupGalleryImage,
} from "@/features/groups/gallery/api/groupGallery";
import { HttpError } from "@/shared/lib/http/httpClient";
import { orbitQueryKeys } from "@/shared/lib/query/query-keys";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/EmptyState";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const TYPE_MESSAGE = "Yalnızca JPEG, PNG veya WebP fotoğraf yükleyebilirsiniz.";
const SIZE_MESSAGE = "Fotoğraf en fazla 5 MB olabilir.";

function uploadErrorMessage(error: unknown) {
  switch (error instanceof HttpError ? error.status : undefined) {
    case 403: return "Fotoğraf yüklemek için grubun etkin üyesi olmalısınız.";
    case 409: return "Galeri dolu. Yeni fotoğraf için önce bir fotoğraf silinmeli.";
    case 413: return SIZE_MESSAGE;
    case 415: return TYPE_MESSAGE;
    default: return "Fotoğraf yüklenemedi. Lütfen tekrar deneyin.";
  }
}

function GalleryThumbnail({ image }: { image: GroupGalleryImage }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void getGroupGalleryImageBlob(image.imageUrl).then((blob) => {
      if (active) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [image.imageUrl]);
  return url ? <img src={url} alt="Grup galerisi fotoğrafı" className="h-44 w-full object-cover" />
    : <div className="flex h-44 items-center justify-center bg-white/[0.04] text-sm text-muted-foreground">{failed ? "Görsel yüklenemedi" : "Görsel yükleniyor"}</div>;
}

export function GroupGalleryPreview({ group }: { group: GroupDetail }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  const allowed = group.isJoined || user?.role === "admin";
  // Uploads are for active group members only; the server enforces this too (global admin included).
  const canUpload = group.isJoined;
  const key = orbitQueryKeys.groups.gallery(group.id);
  const query = useQuery({ queryKey: key, queryFn: () => listGroupGallery(group.id), enabled: allowed, networkMode: "always", retry: false });
  const upload = useMutation({
    mutationFn: (file: File) => uploadGroupGalleryImage(group.id, file),
    onSuccess: () => { setMessage(null); void queryClient.invalidateQueries({ queryKey: key }); },
    onError: (error) => setMessage(uploadErrorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteGroupGalleryImage(group.id, id),
    onSuccess: () => setMessage(null),
    onError: () => setMessage("Fotoğraf silinemedi. Lütfen tekrar deneyin."),
    // Refresh after a failure too: someone else may have deleted the image already.
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: key }); },
  });
  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!online) { setMessage("Fotoğraf yüklemek için internet bağlantısı gerekli."); return; }
    if (!TYPES.has(file.type)) { setMessage(TYPE_MESSAGE); return; }
    if (file.size > MAX_BYTES) { setMessage(SIZE_MESSAGE); return; }
    setMessage(null);
    upload.mutate(file);
  }
  if (!allowed) return <EmptyState title="Galeriye erişim yok" description="Fotoğrafları görmek için gruba katılın." />;
  return (
    <Card className="min-w-0 border-white/10 bg-white/[0.03]">
      <CardContent className="min-w-0 space-y-4 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-foreground">Grup galerisi</h2>
          {canUpload ? (
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-within:ring-2 focus-within:ring-ring">
              {upload.isPending ? "Yükleniyor…" : "Fotoğraf yükle"}
              <input aria-label="Fotoğraf yükle" type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={upload.isPending || !online} className="sr-only" />
            </label>
          ) : null}
        </div>
        {canUpload && !online ? <p role="status" className="text-sm text-muted-foreground">Fotoğraf yüklemek için internet bağlantısı gerekli.</p> : null}
        {message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null}
        {query.isLoading ? <p role="status" className="text-sm text-muted-foreground">Galeri yükleniyor…</p> : null}
        {query.isError ? <div role="alert" className="space-y-2"><p className="text-sm text-destructive">Galeri yüklenemedi.</p><Button variant="outline" onClick={() => void query.refetch()}>Tekrar dene</Button></div> : null}
        {query.isSuccess && query.data.length === 0 ? <EmptyState title="Henüz fotoğraf yok" description="İlk fotoğrafı yükleyerek grubun galerisini başlatın." /> : null}
        {query.isSuccess && query.data.length > 0 ? <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
          {query.data.map((image) => <div key={image.id} className="min-w-0 overflow-hidden rounded-xl border border-white/10">
            <GalleryThumbnail image={image} />
            {image.canDelete ? <Button variant="ghost" className="min-h-11 w-full text-destructive" disabled={remove.isPending || !online} onClick={() => remove.mutate(image.id)} aria-label="Fotoğrafı sil">Sil</Button> : null}
          </div>)}
        </div> : null}
      </CardContent>
    </Card>
  );
}
