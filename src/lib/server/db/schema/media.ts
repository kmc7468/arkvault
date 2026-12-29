import type { ColumnType, Generated } from "kysely";

export interface ThumbnailTable {
  id: Generated<number>;
  directory_id: number | null;
  file_id: number | null;
  category_id: number | null;
  path: string;
  updated_at: Date;
  encrypted_content_iv: string | null; // Base64
}

// Playable copies of videos which browsers can't play
export interface VideoRenditionTable {
  id: Generated<number>;
  file_id: number;
  path: string;
  content_type: string;
  video_codec: string; // e.g. hvc1.1.6.L93.B0
  audio_codec: string | null; // e.g. mp4a.40.2
  encrypted_content_hash: string; // Base64
  created_at: ColumnType<Date, Date, never>;
}

declare module "./index" {
  interface Database {
    thumbnail: ThumbnailTable;
    video_rendition: VideoRenditionTable;
  }
}
