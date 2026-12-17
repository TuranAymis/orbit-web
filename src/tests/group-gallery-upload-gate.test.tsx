import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { GroupGalleryPreview } from "@/widgets/group-detail/GroupGalleryPreview";
import * as galleryApi from "@/features/groups/gallery/api/groupGallery";

vi.mock("@/features/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "admin-1", role: "admin" } }) }));

const notJoinedGroup = { id: "group-1", isJoined: false } as Parameters<typeof GroupGalleryPreview>[0]["group"];

describe("group gallery upload gate", () => {
  it("lets a global admin who is not a member view the gallery but not upload", async () => {
    const list = vi.spyOn(galleryApi, "listGroupGallery").mockResolvedValue([]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><GroupGalleryPreview group={notJoinedGroup} /></QueryClientProvider>);

    expect(await screen.findByText(/henüz fotoğraf yok/i)).toBeInTheDocument();
    expect(list).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText(/fotoğraf yükle/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/fotoğraf yükle/i)).not.toBeInTheDocument();
  });
});
