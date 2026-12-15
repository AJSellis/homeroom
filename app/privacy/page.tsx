import Link from 'next/link';

export const metadata = { title: 'Privacy — Homeroom' };

export default function Privacy() {
  return (
    <main className="app" style={{ maxWidth: 680, margin: '0 auto', padding: '28px 22px 60px' }}>
      <Link className="word" href="/">Homeroom</Link>
      <h1 className="t1" style={{ marginTop: 24 }}>Privacy</h1>
      <p className="notice">Draft for review by counsel before Homeroom opens to the public.</p>
      <div className="sec"><h3>What we keep</h3></div>
      <p>Your email, the profile you write, the groups you join, and what you post or send. Yearbook pages you upload stay inside that group.</p>
      <div className="sec"><h3>Who sees it</h3></div>
      <p>Only members of the groups you share. Groups are private and never indexed by search engines. Alumni of your schools can find you in search only if you turn that on.</p>
      <div className="sec"><h3>Contact details of people you invite</h3></div>
      <p>We use an email you enter only to send the invitation you asked for, plus at most two reminders. Each email has a one-click opt-out that we honor forever.</p>
      <div className="sec"><h3>Schools</h3></div>
      <p>A school that claims its page sees counts, never member lists, and can reach only alumni who choose to hear from it.</p>
      <div className="sec"><h3>What we never do</h3></div>
      <p>We don’t sell data, show ads, scrape the internet for people, or see your card or bank numbers.</p>
      <div className="sec"><h3>Your choices</h3></div>
      <p>Download your data or delete your account at any time from Settings.</p>
    </main>
  );
}
