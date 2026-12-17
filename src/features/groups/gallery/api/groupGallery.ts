import { mapGroupGalleryImage } from "@/entities/group/mappers";
import { httpClient } from "@/shared/lib/http/httpClient";

type GalleryPayload = Parameters<typeof mapGroupGalleryImage>[0];
const galleryPath = (groupId: string) => `/groups/${encodeURIComponent(groupId)}/gallery`;

export async function listGroupGallery(groupId: string) {
  const images = await httpClient.get<GalleryPayload[]>(galleryPath(groupId));
  return images.map(mapGroupGalleryImage);
}

export async function uploadGroupGalleryImage(groupId: string, file: File) {
  // The backend takes the raw image as the request body, not multipart form data.
  return mapGroupGalleryImage(await httpClient.post<GalleryPayload>(galleryPath(groupId), file));
}

export async function deleteGroupGalleryImage(groupId: string, imageId: string) {
  await httpClient.delete(`${galleryPath(groupId)}/${encodeURIComponent(imageId)}`);
}

export async function getGroupGalleryImageBlob(imageUrl: string) {
  return httpClient.getBlob(imageUrl);
}
