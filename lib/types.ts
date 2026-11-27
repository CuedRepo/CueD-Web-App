export type Level = "Beginner" | "Intermediate" | "Advanced" | "Open level";
export const LEVELS: Level[] = ["Beginner", "Intermediate", "Advanced", "Open level"];

export type Studio = {
  id: string;
  slug: string;
  name: string;
  area: string | null;
  instagram: string | null;
  website: string | null;
  description: string | null;
};

export type Workshop = {
  id: string;
  title: string;
  studio: Pick<Studio, "slug" | "name" | "area">;
  choreographer_name: string;
  style: string;
  level: Level;
  starts_at: string; // ISO
  duration_minutes: number;
  price_inr: number | null;
  registration_url: string | null;
  song: string | null;
  video_url: string | null;
  capacity: number | null;
  seats_filled: number;
  interested: number;
  trending: boolean;
  is_sample: boolean;
  status?: "pending" | "approved" | "rejected";
};
