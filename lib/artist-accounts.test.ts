import { describe, expect, it } from "vitest";
import { artistRedirect } from "./artist-guard";
import { applicationDbError, parseArtistDetails, parseShowreel } from "./artist-application";
import { inviteArtistForWorkshop, inviteEmail, type InviteDeps, type InviteWorkshop } from "./artist-invite";

const USER = "11111111-1111-1111-1111-111111111111";

describe("artistRedirect (who may use /artist)", () => {
  it("sends people who aren't signed in to the Artist sign-in tab, back to where they were going", () => {
    expect(artistRedirect({ signedIn: false, role: null, artistStatus: null }, "/artist/profile")).toBe("/login?as=artist&next=%2Fartist%2Fprofile");
  });
  it("sends studio and admin logins to their own areas", () => {
    expect(artistRedirect({ signedIn: true, role: "studio", artistStatus: null })).toBe("/dashboard");
    expect(artistRedirect({ signedIn: true, role: "admin", artistStatus: null })).toBe("/admin");
  });
  it("sends anyone who isn't an approved artist to the application", () => {
    expect(artistRedirect({ signedIn: true, role: "user", artistStatus: null })).toBe("/artist/apply");
    expect(artistRedirect({ signedIn: true, role: "user", artistStatus: "listed" })).toBe("/artist/apply");
    expect(artistRedirect({ signedIn: true, role: "user", artistStatus: "suspended" })).toBe("/artist/apply");
  });
  it("lets approved artists in", () => {
    expect(artistRedirect({ signedIn: true, role: "user", artistStatus: "approved" })).toBeNull();
  });
});

describe("parseArtistDetails", () => {
  const ok = { name: " Meera  K ", instagram: "instagram.com/meera.k", phone: "98765 43210", whatsapp_same: "on" };
  it("cleans an application; WhatsApp can be the same as the phone", () => {
    expect(parseArtistDetails(ok, USER)).toEqual({ data: {
      name: "Meera K", instagram: "meera.k", phone: "9876543210", whatsapp: "919876543210", bio: null, showreel_url: null, experience: null, photo_url: null,
    } });
  });
  it("needs a name, Instagram and phone", () => {
    expect(parseArtistDetails({ ...ok, name: "" }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, instagram: "" }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, instagram: "not a handle" }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, phone: "" }, USER)).toHaveProperty("error");
  });
  it("checks limits, the showreel and the photo", () => {
    expect(parseArtistDetails({ ...ok, bio: "b".repeat(1001) }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, experience: "e".repeat(501) }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, showreel_url: "https://vimeo.com/123" }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, photo_url: "https://evil.example/me.jpg" }, USER)).toHaveProperty("error");
    expect(parseArtistDetails({ ...ok, whatsapp_same: "", whatsapp: "12" }, USER)).toHaveProperty("error");
  });
  it("accepts YouTube and Instagram showreels", () => {
    expect(parseShowreel("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(parseShowreel("https://www.instagram.com/reel/C1a2b3c4d5/")).toBe("https://www.instagram.com/reel/C1a2b3c4d5/");
    expect(parseShowreel("")).toBeNull();
  });
  it("turns database refusals into plain words", () => {
    expect(applicationDbError("artist_match:A7K2Q9 already on cueD with that Instagram or phone. Link instead.")).toContain("A7K2Q9");
    expect(applicationDbError('duplicate key value violates unique constraint "artist_applications_one_pending"')).toBe("You already have an application waiting.");
  });
});

describe("inviteArtistForWorkshop (once per workshop)", () => {
  const future = "2030-01-05T11:00:00+05:30";
  function setup(over: Partial<InviteWorkshop> = {}, sendOk = true) {
    const row: InviteWorkshop = {
      id: "w1", song: "Sample song", title: "Sample song", starts_at: future, duration_minutes: 120, price_inr: 800, artist_notified_at: null,
      studio: "Vins Dance Co", hall: "Hall A", artist: { name: "Himanshu Dulani", code: "HMN6DL", status: "listed" }, email: "himanshu@example.com", ...over,
    };
    const outbox: { to: string; subject: string; html: string }[] = [];
    const deps: InviteDeps = {
      site: "https://www.getcued.in",
      now: Date.parse("2029-12-01T00:00:00Z"),
      load: async () => ({ ...row }),
      claim: async () => { if (row.artist_notified_at) return false; row.artist_notified_at = "now"; return true; },
      release: async () => { row.artist_notified_at = null; },
      send: async (m) => { if (sendOk) outbox.push(m); return sendOk; },
    };
    return { row, outbox, deps };
  }

  it("queues one invite for a listed artist with their cueD ID and the claim link; saving again sends nothing more", async () => {
    const { outbox, deps, row } = setup();
    expect(await inviteArtistForWorkshop(deps, "w1")).toBe("sent");
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("himanshu@example.com");
    expect(outbox[0].subject).toBe("Vins Dance Co listed your workshop on cueD");
    expect(outbox[0].html).toContain("HMN6DL");
    expect(outbox[0].html).toContain("https://www.getcued.in/artist/apply?code=HMN6DL");
    expect(outbox[0].html).toContain("Hall A");
    expect(row.artist_notified_at).not.toBeNull();
    expect(await inviteArtistForWorkshop(deps, "w1")).toBe("already_sent");
    expect(outbox).toHaveLength(1);
  });
  it("switching artist (stamp reset) sends to the new artist", async () => {
    const { outbox, deps, row } = setup();
    await inviteArtistForWorkshop(deps, "w1");
    row.artist_notified_at = null;
    row.artist = { name: "Sonali B", code: "S8NA88", status: "approved" };
    row.email = "sonali@example.com";
    expect(await inviteArtistForWorkshop(deps, "w1")).toBe("sent");
    expect(outbox.map((m) => m.to)).toEqual(["himanshu@example.com", "sonali@example.com"]);
    expect(outbox[1].html).toContain("https://www.getcued.in/artist\"");
    expect(outbox[1].html).not.toContain("/artist/apply");
  });
  it("skips quietly with no email, for past workshops and suspended artists", async () => {
    expect(await inviteArtistForWorkshop(setup({ email: null }).deps, "w1")).toBe("no_email");
    expect(await inviteArtistForWorkshop(setup({ starts_at: "2020-01-01T10:00:00Z" }).deps, "w1")).toBe("past");
    expect(await inviteArtistForWorkshop(setup({ artist: { name: "X", code: "ABCDEF", status: "suspended" } }).deps, "w1")).toBe("no_artist");
  });
  it("releases the stamp when the email can't go out, so a later try can send", async () => {
    const { deps, row } = setup({}, false);
    expect(await inviteArtistForWorkshop(deps, "w1")).toBe("send_failed");
    expect(row.artist_notified_at).toBeNull();
  });
  it("escapes everything a studio typed", () => {
    const { row } = setup({ song: "<script>x</script>", studio: "A & B" });
    const { html, subject } = inviteEmail(row, "https://www.getcued.in");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B");
    expect(subject).toBe("A & B listed your workshop on cueD");
  });
});

describe("artist photo uploads (artists/{user_id}/…)", () => {
  const BASE = "https://xyz.supabase.co/storage/v1/object/public/workshop-media/";
  const FILE = "22222222-2222-2222-2222-222222222222";
  it("only counts photos in the person's own artist folder", async () => {
    const { isOwnArtistMedia, mediaArtist, isOwnMedia } = await import("./media");
    expect(mediaArtist(`${BASE}artists/${USER}/${FILE}.webp`, BASE)).toBe(USER);
    expect(isOwnArtistMedia(`${BASE}artists/${USER}/${FILE}.jpg`, USER, false, BASE)).toBe(true);
    expect(isOwnArtistMedia(`${BASE}artists/${USER}/${FILE}.jpg`, FILE, false, BASE)).toBe(false);
    expect(isOwnArtistMedia(`${BASE}artists/${USER}/${FILE}.mp4`, USER, false, BASE)).toBe(false);
    expect(isOwnArtistMedia(`${BASE}artists/${USER}/../${FILE}/${FILE}.jpg`, USER, false, BASE)).toBe(false);
    // An artist photo is never a studio's upload.
    expect(isOwnMedia(`${BASE}artists/${USER}/${FILE}.jpg`, USER, false, BASE)).toBe(false);
  });
});
