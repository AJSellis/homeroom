import { Shell } from '@/components/Shell';
import { CodeFlow } from '@/components/CodeFlow';
import { whoInvited } from '../../actions';

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await whoInvited(token);
  if (!inv)
    return (
      <Shell bare>
        <h1 className="t1">This link has expired</h1>
        <p className="sub">Ask the classmate who sent it for a new one.</p>
      </Shell>
    );
  return (
    <Shell bare>
      <div className="eyebrow">Who’s in your homeroom?</div>
      <h1 className="t1">{inv.by ? `${inv.by} invited you to ${inv.group.name}` : `Join ${inv.group.name}`}</h1>
      <p className="sub">{inv.note || 'Catch up with classmates, share an update, or see what everyone’s been talking about.'}</p>
      <CodeFlow purpose="invite" token={token} cta="Accept invitation" emailLabel="Your email address" />
      <p className="tagline">Everyone’s still in your homeroom.</p>
    </Shell>
  );
}
