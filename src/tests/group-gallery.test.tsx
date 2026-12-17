import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GroupGalleryPreview } from "@/widgets/group-detail/GroupGalleryPreview";
import { mapGroupGalleryImage } from "@/entities/group/mappers";
import { HttpError } from "@/shared/lib/http/httpClient";
import * as galleryApi from "@/features/groups/gallery/api/groupGallery";

vi.mock("@/features/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "me", role: "user" } }) }));
const group = { id: "group-1", isJoined: true } as Parameters<typeof GroupGalleryPreview>[0]["group"];
const image = mapGroupGalleryImage({
  id: "image-1", group_id: "group-1", uploader_id: "me", content_type: "image/png",
  size_bytes: 12, created_at: "2026-01-01T00:00:00Z", image_url: "/groups/group-1/gallery/image-1/file", can_delete: true,
});
function show(value = group) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><GroupGalleryPreview group={value} /></QueryClientProvider>);
}
describe("group gallery", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it("maps server fields only at the entity boundary", () => {
    expect(image).toMatchObject({ groupId: "group-1", uploaderId: "me", contentType: "image/png", sizeBytes: 12, canDelete: true });
  });
  it("shows loading, empty and error states", async () => {
    vi.spyOn(galleryApi, "listGroupGallery").mockImplementationOnce(() => new Promise(() => {}));
    const view = show();
    expect(screen.getByText(/galeri yükleniyor/i)).toBeInTheDocument();
    view.unmount();
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValueOnce([]);
    const empty = show();
    expect(await screen.findByText(/henüz fotoğraf yok/i)).toBeInTheDocument();
    empty.unmount();
    vi.spyOn(galleryApi, "listGroupGallery").mockRejectedValueOnce(new Error("offline"));
    show();
    expect(await screen.findByText(/galeri yüklenemedi/i)).toBeInTheDocument();
  });
  it("validates files and only offers delete when server allows it", async () => {
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValue([image]);
    vi.spyOn(galleryApi, "getGroupGalleryImageBlob").mockResolvedValue(new Blob(["x"]));
    const upload = vi.spyOn(galleryApi, "uploadGroupGalleryImage").mockResolvedValue(image);
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:test", revokeObjectURL: () => {} });
    show();
    await screen.findByRole("button", { name: /fotoğrafı sil/i });
    const input = screen.getByLabelText(/fotoğraf yükle/i);
    await userEvent.upload(input, new File(["bad"], "bad.gif", { type: "image/gif" }), { applyAccept: false });
    expect(screen.getByRole("alert")).toHaveTextContent(/yalnızca JPEG/i);
    await userEvent.upload(input, new File(["x"], "ok.png", { type: "image/png" }));
    await waitFor(() => expect(upload).toHaveBeenCalledOnce());
  });
  it("requires membership", () => {
    const list = vi.spyOn(galleryApi, "listGroupGallery");
    show({ ...group, isJoined: false });
    expect(screen.getByText(/galeriye erişim yok/i)).toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
  });
  it("hides delete when the server denies it", async () => {
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValue([{ ...image, canDelete: false }]);
    vi.spyOn(galleryApi, "getGroupGalleryImageBlob").mockRejectedValue(new Error("unavailable"));
    show();
    expect(await screen.findByText(/görsel yüklenemedi/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /fotoğrafı sil/i })).not.toBeInTheDocument();
  });
  it("shows an offline upload message without calling the API", async () => {
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValue([]);
    const upload = vi.spyOn(galleryApi, "uploadGroupGalleryImage");
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    show();
    expect(screen.getByText(/fotoğraf yüklemek için internet bağlantısı gerekli/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/fotoğraf yükle/i)).toBeDisabled();
    expect(upload).not.toHaveBeenCalled();
  });
  it.each([
    [403, /etkin üyesi/i], [409, /galeri dolu/i], [413, /en fazla 5 MB/i], [415, /yalnızca JPEG/i], [500, /tekrar deneyin/i],
  ])("explains a %i upload error", async (status, text) => {
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValue([]);
    vi.spyOn(galleryApi, "uploadGroupGalleryImage").mockRejectedValue(new HttpError("failed", status));
    show();
    await userEvent.upload(screen.getByLabelText(/fotoğraf yükle/i), new File(["x"], "ok.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });
  it("rejects files over 5 MB without calling the API", async () => {
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValue([]);
    const upload = vi.spyOn(galleryApi, "uploadGroupGalleryImage");
    show();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    await userEvent.upload(screen.getByLabelText(/fotoğraf yükle/i), big);
    expect(screen.getByRole("alert")).toHaveTextContent(/en fazla 5 MB/i);
    expect(upload).not.toHaveBeenCalled();
  });
  it("deletes an image and reports a failed delete", async () => {
    vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValueOnce([image]).mockResolvedValueOnce([image]).mockResolvedValue([]);
    vi.spyOn(galleryApi, "getGroupGalleryImageBlob").mockRejectedValue(new Error("unavailable"));
    const remove = vi.spyOn(galleryApi, "deleteGroupGalleryImage").mockRejectedValueOnce(new Error("failed")).mockResolvedValueOnce();
    show();
    await userEvent.click(await screen.findByRole("button", { name: /fotoğrafı sil/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/silinemedi/i);
    await userEvent.click(screen.getByRole("button", { name: /fotoğrafı sil/i }));
    expect(await screen.findByText(/henüz fotoğraf yok/i)).toBeInTheDocument();
    expect(remove).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("sends the raw file as the request body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "image-1" }), {
      status: 201, headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["x"], "ok.png", { type: "image/png" });
    await galleryApi.uploadGroupGalleryImage("group-1", file);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/groups\/group-1\/gallery$/);
    expect(init.body).toBe(file);
    expect(init.headers.get("Content-Type")).not.toBe("application/json");
  });
});
