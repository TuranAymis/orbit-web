export interface Group {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  imageUrl: string;
  isJoined: boolean;
}

export interface GroupStatSummary {
  weeklyPosts: number;
  activeMembers: number;
  upcomingEvents: number;
}

export interface GroupEventPreview {
  id: string;
  title: string;
  startsAt: string;
  location: string;
}

export interface GroupGalleryItem {
  id: string;
  imageUrl: string;
  alt: string;
}

export interface GroupGalleryImage {
  id: string;
  groupId: string;
  uploaderId: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  imageUrl: string;
  canDelete: boolean;
}

export interface GroupMemberPreview {
  id: string;
  name: string;
  avatarFallback: string;
  role?: string;
}

export interface GroupDetail {
  canCreateEvents: boolean;
  id: string;
  name: string;
  description: string;
  coverImageUrl: string;
  memberCount: number;
  isJoined: boolean;
  category: string;
  location: string;
  founder: string;
  stats: GroupStatSummary;
  upcomingEvents: GroupEventPreview[];
  galleryPreview: GroupGalleryItem[];
  memberPreview: GroupMemberPreview[];
}
