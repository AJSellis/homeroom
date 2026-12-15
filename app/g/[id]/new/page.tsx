import { notFound, redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, getGroup, LIFE_TYPES } from '@/lib/hr';
import { BOARD_TYPES } from '@/lib/db/schema';
import { createBoard, createEvent, createPost, uploadPhotos } from '@/lib/actions/content';

export const dynamic = 'force-dynamic';

const LIFE_PH: Record<string, string> = {
  'New job': 'Where you landed and what you’re doing',
  Wedding: 'Who, when, and a photo later if you like',
  'New baby': 'Name, date, and how everyone’s doing',
  Moved: 'Where you live now',
  Retired: 'After how long, and what’s next',
  'In memory': 'What you remember about them',
};

export default async function NewThing({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string; e?: string; life?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const { kind = 'post', e, life } = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  if (!(await access(u, g)).member) redirect(`/g/${g.id}`);
  const hid = <input type="hidden" name="groupId" value={g.id} />;
  const err = e ? <div className="err">{e}</div> : null;
  const to = <div style={{ fontWeight: 600, fontSize: 15, margin: '12px 0 4px' }}>Posting to {g.name}</div>;

  if (kind === 'event')
    return (
      <Shell>
        <Back href={`/g/${g.id}?t=events`}>{g.name}</Back>
        <h1 className="t1">Plan an event</h1>
        {to}
        <form action={createEvent}>
          {hid}
          <label className="fl" htmlFor="title">Event name</label>
          <input className="field" id="title" name="title" placeholder="e.g. Class reunion" />
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
            <div><label className="fl" htmlFor="date">Date</label><input className="field" type="date" id="date" name="date" /></div>
            <div><label className="fl" htmlFor="time">Time (Eastern)</label><input className="field" type="time" id="time" name="time" defaultValue="19:00" /></div>
          </div>
          <label className="fl" htmlFor="location">Location</label>
          <input className="field" id="location" name="location" placeholder="Shown to members only" />
          <label className="fl" htmlFor="details">Details</label>
          <textarea className="field" id="details" name="details" placeholder="What to expect, who’s hosting, who can come" />
          <label className="chk"><input type="checkbox" name="tix" /> Sell tickets</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
            <div><label className="fl" htmlFor="price">Price per ticket ($)</label><input className="field" id="price" name="price" inputMode="decimal" placeholder="85" /></div>
            <div><label className="fl" htmlFor="capacity">Capacity</label><input className="field" id="capacity" name="capacity" inputMode="numeric" placeholder="150" /></div>
          </div>
          <label className="fl" htmlFor="includes">What’s included</label>
          <input className="field" id="includes" name="includes" placeholder="e.g. Dinner, open bar" />
          <label className="fl" htmlFor="refund">Refunds</label>
          <select className="field" id="refund" name="refund" defaultValue="30">
            <option value="30">Full refund until 30 days before</option>
            <option value="7">Full refund until 7 days before</option>
            <option value="0">No refunds</option>
          </select>
          {err}
          <Submit>Publish to {g.name}</Submit>
        </form>
      </Shell>
    );

  if (kind === 'poll')
    return (
      <Shell>
        <Back href={`/g/${g.id}`}>{g.name}</Back>
        <h1 className="t1">Ask the group</h1>
        {to}
        <form action={createPost}>
          {hid}
          <input type="hidden" name="kind" value="poll" />
          <label className="fl" htmlFor="title">Question</label>
          <input className="field" id="title" name="title" placeholder="e.g. Which Sunday works for the picnic?" />
          <div className="fl">Choices</div>
          {[0, 1, 2, 3].map((i) => (
            <input key={i} className="field" name="opt" placeholder={`Choice ${i + 1}`} style={{ marginBottom: 8 }} aria-label={`Choice ${i + 1}`} />
          ))}
          {err}
          <Submit>Post poll</Submit>
        </form>
      </Shell>
    );

  if (kind === 'life') {
    const t = LIFE_TYPES.includes(life || '') ? life! : 'New job';
    return (
      <Shell>
        <Back href={`/g/${g.id}`}>{g.name}</Back>
        <h1 className="t1">Share a life event</h1>
        {to}
        <div className="seg" style={{ marginTop: 12 }}>
          {LIFE_TYPES.map((x) => (
            <a key={x} href={`?kind=life&life=${encodeURIComponent(x)}`} className="tg" style={x === t ? { borderColor: 'var(--red)' } : { color: 'var(--ink)' }}>{x}</a>
          ))}
        </div>
        <form action={createPost}>
          {hid}
          <input type="hidden" name="kind" value="life" />
          <input type="hidden" name="life" value={t} />
          {t === 'In memory' ? (
            <>
              <label className="fl" htmlFor="who">Who are you remembering?</label>
              <input className="field" id="who" name="who" placeholder="Classmate’s full name" />
              <div className="notice"><b>Before you post</b><span>Please make sure the family is comfortable with this being shared. Classmates can light a candle and leave memories.</span></div>
            </>
          ) : null}
          <label className="fl" htmlFor="body">{t === 'In memory' ? 'A few words' : 'Tell your classmates'}</label>
          <textarea className="field" id="body" name="body" placeholder={LIFE_PH[t]} />
          {err}
          <Submit>Share with {g.name}</Submit>
        </form>
      </Shell>
    );
  }

  if (kind === 'board')
    return (
      <Shell>
        <Back href={`/g/${g.id}?t=board`}>{g.name} board</Back>
        <h1 className="t1">Post to the board</h1>
        {to}
        <form action={createBoard}>
          {hid}
          <div className="fl">What kind of post?</div>
          <div className="seg">
            {BOARD_TYPES.map((t, i) => (
              <label key={t}><input type="radio" name="type" value={t} defaultChecked={!i} />{t}</label>
            ))}
          </div>
          <label className="fl" htmlFor="title">Headline</label>
          <input className="field" id="title" name="title" placeholder="e.g. Looking for a family lawyer" />
          <label className="fl" htmlFor="body">Details</label>
          <textarea className="field" id="body" name="body" placeholder="What you offer or need, where, and how to reach you" />
          {err}
          <Submit>Post to the board</Submit>
          <p className="foot">Board posts are visible to members only. No paid ads. Up to 5 a day.</p>
        </form>
      </Shell>
    );

  if (kind === 'photos') {
    const d = await db();
    const albums = await d.select().from(schema.albums).where(eq(schema.albums.groupId, g.id));
    return (
      <Shell>
        <Back href={`/g/${g.id}?t=photos`}>{g.name} photos</Back>
        <h1 className="t1">Add photos</h1>
        <form action={uploadPhotos}>
          {hid}
          <label className="fl" htmlFor="albumId">Album</label>
          <select className="field" id="albumId" name="albumId" defaultValue={albums.find((a) => a.kind === 'photos')?.id ?? ''}>
            {albums.map((a) => (
              <option key={a.id} value={a.id}>{a.title}{a.kind === 'pairs' ? ' (then and now)' : ''}</option>
            ))}
            <option value="">New album…</option>
          </select>
          <label className="fl" htmlFor="newAlbum">New album name <span className="opt">(only for a new album)</span></label>
          <input className="field" id="newAlbum" name="newAlbum" placeholder="e.g. Senior trip" />
          <label className="chk"><input type="checkbox" name="pair" /> Make it a then-and-now album (two photos at a time)</label>
          <label className="fl" htmlFor="photos">Photos</label>
          <input className="field" style={{ paddingTop: 12 }} type="file" id="photos" name="photos" accept="image/*" multiple />
          <label className="fl" htmlFor="caption">Caption <span className="opt">(optional)</span></label>
          <input className="field" id="caption" name="caption" placeholder="e.g. Senior trip, Washington" />
          {err}
          <Submit pending="Uploading…">Upload</Submit>
        </form>
      </Shell>
    );
  }

  return (
    <Shell>
      <Back href={`/g/${g.id}`}>{g.name}</Back>
      <h1 className="t1">Write a post</h1>
      {to}
      <form action={createPost}>
        {hid}
        <label className="fl" htmlFor="title">Title <span className="opt">(optional)</span></label>
        <input className="field" id="title" name="title" placeholder="e.g. Class photo" />
        <label className="fl" htmlFor="body">Your post</label>
        <textarea className="field" id="body" name="body" placeholder="Share an update or ask a question" />
        <label className="fl" htmlFor="photo">Photo <span className="opt">(optional)</span></label>
        <input className="field" style={{ paddingTop: 12 }} type="file" id="photo" name="photo" accept="image/*" />
        {err}
        <Submit>Post to {g.name}</Submit>
      </form>
    </Shell>
  );
}
