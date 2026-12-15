import Link from 'next/link';

export const metadata = { title: 'Terms — Homeroom' };

export default function Terms() {
  return (
    <main className="app" style={{ maxWidth: 680, margin: '0 auto', padding: '28px 22px 60px' }}>
      <Link className="word" href="/">Homeroom</Link>
      <h1 className="t1" style={{ marginTop: 24 }}>Terms of use</h1>
      <p className="notice">Draft for review by counsel before Homeroom opens to the public.</p>
      <div className="sec"><h3>Who can use Homeroom</h3></div>
      <p>You must be 18 or older. You use your real name and the name people knew you by.</p>
      <div className="sec"><h3>Groups and invitations</h3></div>
      <p>Every invitation comes from a member. Invite only people you actually went to school, camp, a team or work with. Homeroom does not search the internet for people or buy contact lists. Anyone can opt out of invitations for good from any invitation email.</p>
      <div className="sec"><h3>How to behave</h3></div>
      <p>No harassment, spam, selling to classmates who didn’t ask, or posting other people’s private information. Group admins can remove posts and members. Repeated reports can close your account.</p>
      <div className="sec"><h3>Dating</h3></div>
      <p>Dating features are off unless you turn them on, only show mutual interest, and can be turned off by a school in its official groups.</p>
      <div className="sec"><h3>Events and payments</h3></div>
      <p>Event hosts set prices and refund windows. Payments are handled by our payment partner; Homeroom never sees or stores card or bank numbers.</p>
      <div className="sec"><h3>Your content</h3></div>
      <p>You own what you post. You let Homeroom show it to the groups you post it in. Delete your account any time from Settings.</p>
    </main>
  );
}
