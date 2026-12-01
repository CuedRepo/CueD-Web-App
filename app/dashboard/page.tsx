import Link from "next/link";
import { getStudioBookings, getStudioWorkshops } from "@/lib/data";
import { requireStudioPage, pickerOrder } from "@/lib/dashboard";
import { fmtDay, istDay } from "@/lib/format";
import { istTime } from "@/lib/tickets";
import { avgFillPercent, revenueWindowStart, upcomingFill, weeklyRevenue } from "@/lib/analytics";
import { getWorkshopStats } from "@/lib/studio-stats";
import { RevenueChart } from "@/components/RevenueChart";
import { FillChart } from "@/components/FillChart";
import { FillGauge, RegistrationsChart, SourceSplitChart } from "@/components/WorkshopCharts";
import { LegacyAnchorRedirect } from "@/components/DashTabs";
import { ArtistEarnings, EarningsSplit } from "@/components/EarningsSplit";
import { getStudioEarnings } from "@/lib/earnings";
import { testBookingsAllowed } from "@/lib/bookings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · cueD" };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Overview tab: graphical analytics only. All workshops, or one picked with ?w=. */
export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const workshops = await getStudioWorkshops(studioId, 30);
  const options = pickerOrder(workshops);
  const one = workshops.find((w) => w.id === sp.w);

  const picker = (
    <form method="get" className="wsfilter">
      <label className="field">Workshop
        <select id="ov-w" name="w" defaultValue={one?.id ?? ""}>
          <option value="">All workshops</option>
          {options.map((w) => <option key={w.id} value={w.id}>{fmtDay(istDay(w.starts_at))} · {istTime(w.starts_at)} · {w.choreographer_name}{w.song ? ` · ${w.song}` : ""}</option>)}
        </select>
      </label>
      <button className="btn ghost" type="submit">Show</button>
    </form>
  );

  if (one) {
    const [st, earn] = await Promise.all([getWorkshopStats(db, studioId, one), getStudioEarnings(db, studioId, testBookingsAllowed, one.id)]);
    const share = earn.workshopShare ?? earn.defaultShare;
    const tiles: [string | number, string][] = [
      [st.registrations, "registrations"],
      [st.capacity ? `${st.filled}/${st.capacity}` : st.filled, st.fillPercent == null ? "spots filled" : `spots filled · ${st.fillPercent}%`],
      [inr(st.paidInr), "paid to you"],
      [st.testCount ? `${st.testCount} · ${inr(st.testInr)}` : 0, "pay at studio"],
      [st.interested, "interested"],
      [st.checkedIn, "checked in"],
      [st.couponUses ? `${st.couponUses} · ${inr(st.couponInr)}` : 0, "coupon uses · discount given"],
    ];
    return (
      <>
        <LegacyAnchorRedirect />
        {picker}
        <p className="wshead"><b>{one.choreographer_name}</b>{one.song ? ` · ♪ ${one.song}` : ""} · {fmtDay(istDay(one.starts_at))}, {istTime(one.starts_at)}
          {" "}<Link href={`/dashboard/registrations?w=${one.id}`}>View registrations →</Link></p>
        <div className="tiles">{tiles.map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}</div>
        <div className="charts">
          <RegistrationsChart points={st.timeline} />
          <FillGauge filled={st.filled} capacity={st.capacity} />
          <SourceSplitChart sources={st.sources} />
          <EarningsSplit artistInr={earn.artistInr} studioInr={earn.studioInr} artistPercent={share} onlineInr={earn.onlineInr} atStudioInr={earn.atStudioInr} offlineInr={earn.offlineInr} offlineSpots={earn.offlineSpots} />
        </div>
        <p className="fine" style={{ marginTop: 10 }}>{earn.workshopShare == null ? `Uses your default split (artist ${share}%).` : `This workshop has its own split (artist ${share}%).`}{" "}
          <Link href={`/submit?id=${one.id}`}>Change it for this workshop</Link> · <Link href="/dashboard/workshops#split">Change the default</Link></p>
      </>
    );
  }

  const [bookings, { data: paidData }, earn] = await Promise.all([
    getStudioBookings(studioId),
    // Paid bookings for the revenue chart: only the columns it needs. Test bookings and free (₹0) bookings never count.
    db.from("bookings").select("amount_inr, paid_at, created_at").eq("studio_id", studioId).eq("status", "paid").gt("amount_inr", 0).gte("created_at", revenueWindowStart()).limit(5000),
    getStudioEarnings(db, studioId, testBookingsAllowed),
  ]);
  const upcomingLive = workshops.filter((w) => w.status === "approved" && Date.parse(w.starts_at) > Date.now());
  const revenue = bookings.filter((b) => b.status === "paid").reduce((n, b) => n + b.amount_inr, 0);
  const fill = avgFillPercent(upcomingLive);
  // Tiles count upcoming live workshops only, the same set the admin overview uses.
  const tiles: [string | number, string][] = [
    [upcomingLive.length, "upcoming"],
    [bookings.length, "registrations"],
    [inr(revenue), "paid to you"],
    [upcomingLive.reduce((n, w) => n + w.interested, 0), "interested"],
    [upcomingLive.reduce((n, w) => n + w.seats_filled, 0), "spots filled"],
    [fill == null ? "–" : `${fill}%`, "avg fill"],
  ];
  return (
    <>
      <LegacyAnchorRedirect />
      {picker}
      {sp.added && <p className="ok">Published · it&apos;s live on Workshops</p>}
      <div className="tiles">{tiles.map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}</div>
      <div className="charts" id="analytics">
        <RevenueChart weeks={weeklyRevenue((paidData ?? []) as { amount_inr: number; paid_at: string | null; created_at: string }[])} />
        <FillChart rows={upcomingFill(workshops)} />
        <EarningsSplit artistInr={earn.artistInr} studioInr={earn.studioInr} artistPercent={earn.artistPercent ?? earn.defaultShare} onlineInr={earn.onlineInr} atStudioInr={earn.atStudioInr} offlineInr={earn.offlineInr} offlineSpots={earn.offlineSpots} note="all your workshops so far" />
        <ArtistEarnings rows={earn.byArtist} />
      </div>
      <p className="fine" style={{ marginTop: 10 }}>Default split: artist {earn.defaultShare}%, studio {100 - earn.defaultShare}%. Workshops can have their own split.{" "}
        <Link href="/dashboard/workshops#split">Change the default</Link></p>
    </>
  );
}
