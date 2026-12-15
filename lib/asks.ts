export interface Ask {
  k: string;
  label: string;
  title: string;
  line: string;
  ph?: string;
  detail?: string;
  detailPh?: string;
  dating?: boolean;
}

/** Everything you never did in high school. */
export const ASKS: Ask[] = [
  { k: 'coffee', title: 'Grab coffee or a call', label: 'Coffee or a call', line: 'Twenty minutes, no agenda.', ph: 'Would love to catch up properly. Coffee or a call in the next couple of weeks?' },
  { k: 'ref', title: 'Ask for a referral', label: 'Referral request', line: 'Find the doctor, lawyer or contractor they trust.', ph: 'I’m looking for a good ___ in ___. Who would you trust?', detail: 'Looking for', detailPh: 'e.g. Estate lawyer in Nassau County' },
  { k: 'intro', title: 'Ask for an intro', label: 'Intro request', line: 'Meet someone they know.', ph: 'I’d love to meet ___. Would you be comfortable introducing us?', detail: 'Intro to', detailPh: 'Name, or the kind of person' },
  { k: 'deal', title: 'Propose a business deal', label: 'Business proposal', line: 'Pitch something you could do together.', ph: 'Here’s what I have in mind, and what’s in it for you…', detail: 'The deal', detailPh: 'In one line' },
  { k: 'advice', title: 'Ask for advice', label: 'Advice request', line: 'They’ve been where you’re going.', ph: 'I’m thinking about ___ and you’re the first person I thought of.' },
  { k: 'collab', title: 'Start something together', label: 'Let’s start something', line: 'A band, a team, a fundraiser, a podcast.', ph: 'Remember when we said we’d ___? Want to actually do it?' },
  { k: 'thanks', title: 'Say thank you', label: 'Thank you', line: 'For something you never thanked them for.', ph: 'I never told you this, but…' },
  { k: 'air', title: 'Clear the air', label: 'Clearing the air', line: 'Say what you wish you’d said back then.', ph: 'I’ve thought about this for years and wanted to say…' },
  { k: 'crush', title: 'Secret crush', label: 'Secret crush', line: 'Only revealed if it’s mutual.', dating: true },
];
