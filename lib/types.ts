import type { PriceTier } from "./price-tiers";
import type { BookingState } from "./booking-status";

export type Studio = {
  id: string;
  slug: string;
  name: string;
  area: string | null;
  instagram: string | null;
  website: string | null;
  description: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** no_refunds | 24h_full | 48h_full | custom, or null for the cueD default. Use policyText() from lib/policy.ts. */
  refund_policy_preset?: string | null;
  refund_policy?: string | null;
  // Studio page profile (feature C). All optional so older rows and sample data stay valid.
  about?: string | null;
  phone?: string | null;
  /** Digits only, Indian numbers as 91XXXXXXXXXX. */
  whatsapp?: string | null;
  hours?: string | null;
  google_maps_url?: string | null;
  /** Typed in by the studio or admin from Google Maps (1 to 5), with the date it was last changed. */
  google_rating?: number | null;
  google_review_count?: number | null;
  rating_updated_at?: string | null;
  /** Keys from lib/facilities.ts. */
  facilities?: string[];
  cover_image_url?: string | null;
  /** Not on cueD yet: its listings are copied from its own site (migration 0030). */
  unclaimed?: boolean;
};

/** A teacher shown on a studio page. Display only: no styles, levels or logins. */
export type Teacher = {
  id: string;
  studio_id: string;
  name: string;
  instagram: string | null;
  photo_url: string | null;
  sort: number;
};

/** A photo of a studio's space, shown in the Gallery on its page (migration 0022). */
export type StudioPhoto = {
  id: string;
  studio_id: string;
  url: string;
  sort: number;
};

/** A hall a studio rents out (migration 0024). Visible to studios, approved artists and the admin; never public. */
export type StudioHall = {
  id: string;
  studio_id: string;
  name: string;
  capacity_people: number | null;
  size_sqft: number | null;
  floor: string | null;
  /** Keys from lib/facilities.ts. */
  facilities: string[];
  photo_url: string | null;
  notes: string | null;
  active: boolean;
  sort: number;
  /** Weekly open ranges, weekday 0 = Monday, "HH:MM" Bengaluru time. */
  hours: { weekday: number; opens: string; closes: string }[];
};

/** A blocked time of a hall. `reason` is private to the studio and the admin. */
export type HallBlock = { id: string; hall_id: string; starts_at: string; ends_at: string; reason: string | null };

export type Booking = {
  id: string;
  name: string;
  phone: string;
  email: string;
  age: number | null;
  amount_inr: number;
  list_price_inr?: number | null;
  coupon_discount_inr?: number;
  coupon?: { code: string } | null;
  status: "pending" | "paid" | "test" | "failed";
  created_at: string;
  workshop: { title: string; choreographer_name: string; starts_at: string };
};

export type Workshop = {
  id: string;
  title: string;
  /** phone and whatsapp feed the "Contact the studio" line on a full workshop. */
  studio: Pick<Studio, "slug" | "name" | "area" | "refund_policy_preset" | "refund_policy" | "phone" | "whatsapp">;
  choreographer_name: string;
  starts_at: string; // ISO
  duration_minutes: number;
  price_inr: number | null;
  registration_url: string | null;
  song: string | null;
  video_url: string | null;
  /** Uploaded poster in the workshop-media bucket (migration 0019). Without one, cards draw a poster from the artist and song. */
  poster_url?: string | null;
  /** Where cards centre the poster, on the faces in it: a CSS object-position such as "48% 30%" (migration 0034). */
  poster_focus?: string | null;
  /** The linked artist's photo from the artist directory (choreographers.photo_url): the card image when there's no poster. */
  artist_photo_url?: string | null;
  /** "file" (uploaded clip), "youtube" or "instagram", worked out from video_url (lib/video.ts). */
  video_kind?: "file" | "youtube" | "instagram" | null;
  /** Player URL: the YouTube or Instagram embed, or the clip itself for an upload. */
  video_embed_url?: string | null;
  /** The artist's Instagram handle, without @. */
  artist_instagram?: string | null;
  /** A second choreographer teaching with the main artist (a collab, migration 0040): their name and handle. */
  collab_name?: string | null;
  collab_instagram?: string | null;
  /** Early bird / phase prices before the regular price_inr (migration 0044); see lib/price-tiers.ts. */
  price_tiers?: PriceTier[] | null;
  capacity: number | null;
  seats_filled: number;
  interested: number;
  trending: boolean;
  is_sample: boolean;
  /** False when the studio can't take payments yet, so the card shows "Booking opens soon" instead of Book. */
  booking_open?: boolean;
  status?: "pending" | "approved" | "rejected";
  /** Worked out from the clock when the list was loaded (lib/booking-status.ts). */
  booking_state?: BookingState;
  /** When the class ends (ISO). */
  ends_at?: string;
  /**
   * Set when the listing was copied from the studio's own website because the studio hasn't joined cueD yet
   * (lib/import-runner.ts). Such cards say "Unclaimed" and send dancers to registration_url to book.
   */
  external_source?: string | null;
};
